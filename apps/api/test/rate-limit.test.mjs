import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { build } from 'esbuild';
import { Miniflare } from 'miniflare';

/**
 * IP당 요청 제한 (D1 카운터). 한도는 기본값(생성 10, 열기 30)을 그대로 쓴다.
 * 테스트마다 다른 IP를 써서 서로의 카운터가 섞이지 않게 한다.
 */

const hour = 60 * 60 * 1_000;
let mf;
let db;

before(async () => {
  const bundle = await build({
    entryPoints: ['test/worker-fixture.ts'],
    bundle: true,
    format: 'esm',
    write: false,
  });
  mf = new Miniflare({
    workers: [
      {
        config: {
          name: 'hashbox-rate-limit-test',
          compatibilityDate: '2024-11-01',
          manifest: {
            mainModule: 'index.js',
            modules: { 'index.js': { type: 'esm', contents: bundle.outputFiles[0].text } },
          },
          env: {
            WEB_ORIGIN: { type: 'text', value: 'http://localhost:5173' },
            DB: { type: 'd1', id: 'hashbox-rate-limit-test' },
            BLOBS: { type: 'r2', name: 'hashbox-rate-limit-test' },
          },
        },
      },
    ],
  });
  db = await mf.getD1Database('DB');
  const migrations = (await readdir('migrations')).filter((n) => n.endsWith('.sql')).sort();
  for (const migration of migrations) {
    const sql = await readFile('migrations/' + migration, 'utf8');
    const statements = sql
      .replace(/^\s*--[^\n]*$/gm, '')
      .split(';')
      .filter((s) => s.trim());
    await db.batch(statements.map((statement) => db.prepare(statement)));
  }
});

after(async () => {
  await mf?.dispose();
});

function create(ip) {
  return mf.dispatchFetch('http://localhost/api/shares', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: JSON.stringify({ kind: 'text', size: 16, expiresIn: 3600, maxViews: 1 }),
  });
}

function open(ip, id = 'AAAAAAAAAAAAAAAA') {
  return mf.dispatchFetch('http://localhost/api/shares/' + id + '/open', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: '{}',
  });
}

async function expectLimited(response) {
  assert.equal(response.status, 429);
  const retryAfter = Number(response.headers.get('retry-after'));
  assert.ok(retryAfter >= 1 && retryAfter <= 60, 'Retry-After ' + retryAfter);
  const body = await response.json();
  assert.equal(body.error.code, 'RATE_LIMITED');
}

test('creation: 10 per minute per IP, the 11th gets 429', async () => {
  for (let i = 0; i < 10; i++) {
    const res = await create('198.51.100.1');
    assert.equal(res.status, 201, 'request ' + (i + 1));
    await res.body?.cancel();
  }
  await expectLimited(await create('198.51.100.1'));
  // 다른 IP는 영향 없음
  const other = await create('198.51.100.2');
  assert.equal(other.status, 201);
  await other.body?.cancel();
});

test('open: 30 per minute per IP, counted separately from creation', async () => {
  for (let i = 0; i < 30; i++) {
    const res = await open('198.51.100.3');
    assert.equal(res.status, 404, 'request ' + (i + 1)); // 없는 상자: 제한 통과 후 404
    await res.body?.cancel();
  }
  await expectLimited(await open('198.51.100.3'));
  const res = await create('198.51.100.3');
  assert.equal(res.status, 201);
  await res.body?.cancel();
});

test('the IP is stored only as a SHA-256 hash', async () => {
  const ip = '203.0.113.7';
  const res = await create(ip);
  await res.body?.cancel();
  const { results } = await db.prepare('SELECT key FROM rate_limits').all();
  assert.ok(results.length > 0);
  for (const { key } of results) assert.ok(!key.includes('203.0.113'), key);
  const hash = createHash('sha256').update(ip).digest('base64url');
  assert.ok(results.some(({ key }) => key === 'create:' + hash));
});

test('a new window resets the count', async () => {
  const ip = '203.0.113.8';
  for (let i = 0; i < 10; i++) await (await create(ip)).body?.cancel();
  await expectLimited(await create(ip));
  // 현재 창을 1분 전으로 옮기면 지금 창은 비어 있다
  const hash = createHash('sha256').update(ip).digest('base64url');
  await db
    .prepare('UPDATE rate_limits SET window_start = window_start - 60000 WHERE key = ?1')
    .bind('create:' + hash)
    .run();
  const res = await create(ip);
  assert.equal(res.status, 201);
  await res.body?.cancel();
});

test('scheduled cleanup removes counters older than one hour', async () => {
  const now = Date.now();
  await db
    .prepare('INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1), (?3, ?4, 1)')
    .bind('create:old', now - hour - 60_000, 'create:recent', now - 60_000)
    .run();
  const worker = await mf.getWorker();
  await worker.scheduled({ scheduledTime: new Date(now), cron: '*/10 * * * *' });
  const keys = (await db.prepare('SELECT key FROM rate_limits').all()).results.map((r) => r.key);
  assert.ok(!keys.includes('create:old'));
  assert.ok(keys.includes('create:recent'));
});
