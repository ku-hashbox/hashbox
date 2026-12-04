import { encryptPayload, type PlainHeader, type ShareKind } from '@hashbox/shared';

/**
 * E2E 테스트용 상자 생성. 보내기 화면(FE1)에 의존하지 않고 API를 직접 호출한다.
 * 암호화는 실제 shared/crypto를 쓰므로, 받기 화면이 실제로 복호화하는 것과 같은 데이터가 된다.
 */
export const API = 'http://localhost:8787';
export const WEB = 'http://localhost:5173';

export interface MadeShare {
  id: string;
  linkKey: string;
  /** 받기 링크 경로 (baseURL 기준): /s/{id}#{linkKey} */
  path: string;
  manageToken: string;
}

export async function makeShare(opts: {
  kind: ShareKind;
  content: Uint8Array;
  name?: string;
  views?: 1 | 3 | 5 | 10;
  expiresIn?: 600 | 3600 | 86400 | 604800;
  password?: string;
  /** true면 업로드하지 않는다 (pending 상태 시나리오) */
  skipUpload?: boolean;
}): Promise<MadeShare> {
  const header: PlainHeader =
    opts.kind === 'file'
      ? { v: 1, kind: 'file', name: opts.name ?? 'file.bin', size: opts.content.length }
      : { v: 1, kind: opts.kind };

  const enc = await encryptPayload(
    header,
    opts.content,
    opts.password ? { password: opts.password } : {},
  );

  const created = await fetch(`${API}/api/shares`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: opts.kind,
      size: enc.blob.length,
      expiresIn: opts.expiresIn ?? 3600,
      maxViews: opts.views ?? 1,
      ...(enc.password ? { password: enc.password } : {}),
    }),
  });
  if (!created.ok) throw new Error(`create failed ${created.status}: ${await created.text()}`);
  const { id, uploadToken, manageToken } = (await created.json()) as {
    id: string;
    uploadToken: string;
    manageToken: string;
  };

  if (!opts.skipUpload) {
    const up = await fetch(`${API}/api/shares/${id}/blob`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/octet-stream',
        Authorization: `Bearer ${uploadToken}`,
      },
      body: enc.blob,
    });
    if (up.status !== 204) throw new Error(`upload failed ${up.status}`);
  }

  return { id, linkKey: enc.linkKey, path: `/s/${id}#${enc.linkKey}`, manageToken };
}

/** 조회만 한다 (차감 없음). viewsLeft 확인용 */
export async function getMeta(id: string): Promise<{ status: string; viewsLeft: number }> {
  const res = await fetch(`${API}/api/shares/${id}`);
  return (await res.json()) as { status: string; viewsLeft: number };
}

export async function revoke(manageToken: string): Promise<void> {
  const res = await fetch(`${API}/api/manage`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${manageToken}` },
  });
  if (res.status !== 204) throw new Error(`revoke failed ${res.status}`);
}

export const enc = new TextEncoder();
