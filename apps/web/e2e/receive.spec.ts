import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { enc, getMeta, makeShare, revoke } from './helpers';

/**
 * 받기 화면 E2E (#38, 개발 기획서 10장 · 계획 9-3 T1~T16).
 * 메시지 문구는 StatusMessage.tsx와 같다.
 */

const OPEN = { name: '열기', exact: true };

/** /s/ 링크를 연다. 경로(#열쇠 포함)를 그대로 쓴다 */
async function visit(page: Page, path: string) {
  await page.goto(path);
}

/** 새 탭을 연다. 같은 문서에서 해시만 바꾸는 탐색을 피하려고 쓴다 */
async function freshPage(page: Page): Promise<Page> {
  return page.context().newPage();
}

/** POST /open 요청 횟수를 센다 */
function countOpenRequests(page: Page) {
  let count = 0;
  page.on('request', (req) => {
    if (req.method() === 'POST' && req.url().includes('/open')) count += 1;
  });
  return () => count;
}

test.describe('받기 화면', () => {
  test('T1 텍스트 1회: 가려진 상태로 열리고, 보기·복사가 되며, 저장소에 쓰지 않는다', async ({
    page,
  }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('카톡 E2E 텍스트'), views: 1 });
    await visit(page, s.path);

    await expect(page.getByRole('button', OPEN)).toBeVisible();
    await expect(page.getByText('1회')).toBeVisible();
    await page.getByRole('button', OPEN).click();

    await expect(page.getByText('••••••••')).toBeVisible();
    await expect(page.getByText('카톡 E2E 텍스트')).toHaveCount(0);
    await page.getByRole('button', { name: '보기', exact: true }).click();
    await expect(page.getByText('카톡 E2E 텍스트')).toBeVisible();
    await expect(page.getByText('이 페이지를 닫으면 다시 볼 수 없어요.')).toBeVisible();

    // 열쇠는 주소창에서 지워진다
    expect(page.url()).not.toContain('#');
    // 평문은 저장소에 없다
    const stored = await page.evaluate(() => ({
      local: Object.keys(localStorage).length,
      session: Object.keys(sessionStorage).length,
    }));
    expect(stored).toEqual({ local: 0, session: 0 });
  });

  test('T2 같은 링크를 다시 열면 "이미 열람됨"이 나온다', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('한 번만'), views: 1 });
    await visit(page, s.path);
    await page.getByRole('button', OPEN).click();
    await expect(page.getByText('한 번만')).toHaveCount(0); // 가림 상태

    // 같은 페이지에서 해시만 바꾸면 같은 문서 탐색이라 앱이 다시 시작되지 않는다.
    // 카톡에서 링크를 다시 누른 상황은 새 탭(새 문서)으로 여는 것이다.
    const second = await freshPage(page);
    await second.goto(s.path);
    await expect(second.getByText(/이미 열람된 링크예요/)).toBeVisible();
  });

  test('T3 링크 끝을 잘라 열면 원본 링크 안내 (열기 버튼 없음, 횟수 그대로)', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('x'), views: 3 });
    const openCount = countOpenRequests(page);
    await visit(page, s.path.slice(0, -1));
    await expect(page.getByText(/열쇠가 없거나 잘렸어요/)).toBeVisible();
    await expect(page.getByRole('button', OPEN)).toHaveCount(0);
    expect(openCount()).toBe(0);
    expect((await getMeta(s.id)).viewsLeft).toBe(3);
  });

  test('T17 열쇠 없이 열람 가능한 상자를 열어도 열기·차감은 없다', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('x'), views: 3 });
    const openCount = countOpenRequests(page);
    await page.goto(`/s/${s.id}`); // # 없음
    await expect(page.getByText(/열쇠가 없거나 잘렸어요/)).toBeVisible();
    await expect(page.getByRole('button', OPEN)).toHaveCount(0);
    expect(openCount()).toBe(0);
    expect((await getMeta(s.id)).viewsLeft).toBe(3);
  });

  test('T18 열람이 끝난 상자를 잘린 링크로 열면 "이미 열람됨"', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('x'), views: 1 });
    await visit(page, s.path);
    await page.getByRole('button', OPEN).click();
    await expect(page.getByRole('button', { name: '보기', exact: true })).toBeVisible();

    const second = await freshPage(page);
    await second.goto(s.path.slice(0, -1));
    await expect(second.getByText(/이미 열람된 링크예요/)).toBeVisible();
  });

  test('T2b 열람 후 같은 탭을 새로고침하면 "이미 열람됨" (링크 오류가 아님)', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('한 번만 보기'), views: 1 });
    await visit(page, s.path);
    await page.getByRole('button', OPEN).click();
    await expect(page.getByRole('button', { name: '보기', exact: true })).toBeVisible();

    await page.reload(); // 새로고침 후에는 주소에 # 이 없다
    await expect(page.getByText(/이미 열람된 링크예요/)).toBeVisible();
    await expect(page.getByText(/열쇠가 없거나 잘렸어요/)).toHaveCount(0);
    await expect(page.getByRole('button', OPEN)).toHaveCount(0);
  });

  test('T19 보안: 열쇠가 요청에 실리지 않고, 저장소·쿠키에 남지 않는다', async ({
    page,
    context,
  }) => {
    // 1회 상자: 열람 후 새로고침하면 "이미 열람됨"이 되어야 한다
    const s = await makeShare({ kind: 'text', content: enc.encode('보안 점검 본문'), views: 1 });
    const sent: string[] = [];
    page.on('request', (req) => {
      sent.push(req.url());
      const body = req.postData();
      if (body) sent.push(body);
    });

    await visit(page, s.path);
    await page.getByRole('button', OPEN).click();
    await expect(page.getByRole('button', { name: '보기', exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText(/이미 열람된 링크예요/)).toBeVisible();

    const linkKey = s.path.split('#')[1];
    expect(sent.some((text) => text.includes(linkKey))).toBe(false);
    expect(page.url()).not.toContain('#');

    const stored = await page.evaluate(() => ({
      local: Object.keys(localStorage).length,
      session: Object.keys(sessionStorage).length,
    }));
    expect(stored).toEqual({ local: 0, session: 0 });
    expect(await context.cookies()).toEqual([]);
  });

  test('T4 열쇠 한 글자 변조 시 "열쇠가 맞지 않아요"', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('x'), views: 3 });
    const last = s.path.slice(-1);
    await visit(page, s.path.slice(0, -1) + (last === 'A' ? 'B' : 'A'));
    await page.getByRole('button', OPEN).click();
    await expect(page.getByText(/열쇠가 맞지 않아요/)).toBeVisible();
  });

  test('T9/T10 비밀번호: 틀리면 남은 시도 횟수, 맞으면 열린다 (차감은 맞을 때만)', async ({
    page,
  }) => {
    const s = await makeShare({
      kind: 'text',
      content: enc.encode('비밀번호 상자 본문'),
      views: 3,
      password: 'e2e-pass-1234',
    });
    await visit(page, s.path);

    await page.getByLabel('비밀번호').fill('wrong-pass');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await expect(page.getByText(/남은 시도 4회/)).toBeVisible();
    expect((await getMeta(s.id)).viewsLeft).toBe(3);

    await page.getByLabel('비밀번호').fill('e2e-pass-1234');
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await page.getByRole('button', { name: '보기', exact: true }).click();
    await expect(page.getByText('비밀번호 상자 본문')).toBeVisible();
    expect((await getMeta(s.id)).viewsLeft).toBe(2);
  });

  test('T10b 빈 비밀번호는 제출되지 않는다', async ({ page }) => {
    const s = await makeShare({
      kind: 'text',
      content: enc.encode('x'),
      views: 3,
      password: 'abc-1234',
    });
    await visit(page, s.path);
    await page.getByRole('button', { name: '열기', exact: true }).click();
    await expect(page.getByText('비밀번호를 입력해 주세요.')).toBeVisible();
    expect((await getMeta(s.id)).viewsLeft).toBe(3);
  });

  test('T11 비밀번호 5번 틀리면 잠긴다', async ({ page }) => {
    const s = await makeShare({
      kind: 'text',
      content: enc.encode('x'),
      views: 10,
      password: 'lock-1234',
    });
    // 틀린 시도를 API로 5번 보낸다 (입력 화면 5번 반복 대신)
    for (let i = 0; i < 5; i++) {
      await fetch(`http://localhost:8787/api/shares/${s.id}/open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authToken: 'A'.repeat(43) }),
      });
    }
    await visit(page, s.path);
    await expect(page.getByText(/비밀번호를 5번 틀려 삭제됐어요/)).toBeVisible();
  });

  test('T6 파기된 링크', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('x'), views: 3 });
    await revoke(s.manageToken);
    await visit(page, s.path);
    await expect(page.getByText('보낸 사람이 파기한 링크예요.')).toBeVisible();
  });

  test('T14 업로드 전(pending) 링크는 "없는 링크"', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('x'), skipUpload: true });
    await visit(page, s.path);
    await expect(page.getByText('없는 링크예요.')).toBeVisible();
  });

  test('T5 만료: 시간 경과가 필요해서 자동화하지 않음', async () => {
    test.skip(
      true,
      '만료는 실제 시간 경과 또는 서버 시각 조작이 필요하다. 로컬에서 자동화 방법 미확정 [미확인]',
    );
  });

  test('T12 열기 버튼을 두 번 빠르게 눌러도 POST /open은 한 번만 나간다', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('더블클릭'), views: 3 });
    await visit(page, s.path);
    const openCount = countOpenRequests(page);
    await page.getByRole('button', OPEN).dblclick();
    await expect(page.getByRole('button', { name: '보기', exact: true })).toBeVisible();
    expect(openCount()).toBe(1);
    expect((await getMeta(s.id)).viewsLeft).toBe(2);
  });

  test('T13 링크를 열기만 해도(열기 버튼 전) 횟수는 줄지 않는다', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('x'), views: 3 });
    await visit(page, s.path);
    await expect(page.getByRole('button', OPEN)).toBeVisible();
    // 새 탭으로 한 번 더 열어도 조회만 된다
    const second = await freshPage(page);
    await second.goto(s.path);
    await expect(second.getByRole('button', OPEN)).toBeVisible();
    expect((await getMeta(s.id)).viewsLeft).toBe(3);
  });

  test('T16 응답 전 네트워크 오류: 자동 재시도 없이 안내', async ({ page }) => {
    const s = await makeShare({ kind: 'text', content: enc.encode('x'), views: 3 });
    await visit(page, s.path);
    const openCount = countOpenRequests(page);
    await page.route('**/open', (route) => route.abort());
    await page.getByRole('button', OPEN).click();
    await expect(page.getByText(/결과를 확인하지 못했어요/)).toBeVisible();
    expect(openCount()).toBe(1);
  });

  test('T7 .env: 목록과 원문 바이트 그대로의 다운로드', async ({ page }) => {
    const original = 'export DB_PASSWORD="my pass"\n# 주석\nKAKAO_API_KEY=abcd1234efgh\nBAD LINE\n';
    const s = await makeShare({ kind: 'env', content: enc.encode(original), views: 3 });
    await visit(page, s.path);
    await page.getByRole('button', OPEN).click();

    await expect(page.getByText('DB_PASSWORD')).toBeVisible();
    await expect(page.getByText('KAKAO_API_KEY')).toBeVisible();
    await expect(page.getByText('abcd1234efgh')).toHaveCount(0); // 기본 가림

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '.env 파일 다운로드', exact: true }).click(),
    ]);
    const saved = await readFile(await download.path());
    expect(saved.equals(Buffer.from(original, 'utf8'))).toBe(true);
  });

  test('T8 파일: 이름과 크기, 원본과 같은 바이트로 다운로드', async ({ page }) => {
    const bytes = new Uint8Array(4096).map((_, i) => (i * 37) & 0xff);
    const s = await makeShare({ kind: 'file', content: bytes, name: 'cert-e2e.pem', views: 3 });
    await visit(page, s.path);
    await page.getByRole('button', OPEN).click();

    await expect(page.getByText('cert-e2e.pem')).toBeVisible();
    await expect(page.getByText('4096 바이트')).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '다운로드', exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('cert-e2e.pem');
    const saved = await readFile(await download.path());
    expect(saved.equals(Buffer.from(bytes))).toBe(true);
  });

  test('존재하지 않는 상자 id는 "없는 링크"', async ({ page }) => {
    await page.goto('/s/unknown-share-id-xyz#AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
    await expect(page.getByText('없는 링크예요.')).toBeVisible();
  });
});
