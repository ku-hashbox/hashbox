import type {
  CreateShareRequest,
  CreateShareResponse,
  ErrorResponse,
  ManageResponse,
  ShareMetaResponse,
} from '@hashbox/shared';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: ErrorResponse | null,
  ) {
    super(body?.error.message ?? `API ${status}`);
  }
}

export async function health(): Promise<boolean> {
  const res = await fetch(`${API_BASE}/api/health`);
  return res.ok;
}

export async function createShare(req: CreateShareRequest): Promise<CreateShareResponse> {
  throw new Error('TODO(FE1): createShare');
}

export async function uploadBlob(id: string, uploadToken: string, blob: Uint8Array): Promise<void> {
  throw new Error('TODO(FE1): uploadBlob');
}

/** 오류 응답을 ApiError로 바꾼다. JSON이 아니면 body는 null */
async function toReceiveError(res: Response): Promise<ApiError> {
  let body: ErrorResponse | null = null;
  try {
    body = (await res.json()) as ErrorResponse;
  } catch {
    /* no JSON body */
  }
  return new ApiError(res.status, body);
}

/** 상태 조회. 차감 없음 (카톡 미리보기 봇이 호출해도 안전) */
export async function getShare(id: string): Promise<ShareMetaResponse> {
  const res = await fetch(`${API_BASE}/api/shares/${id}`);
  if (!res.ok) throw await toReceiveError(res);
  return (await res.json()) as ShareMetaResponse;
}

/**
 * 열기 (차감 요청). 성공 시 암호문 바이트.
 * 실패 시 ApiError (401 WRONG_PASSWORD, 410 CONSUMED 등).
 * 응답을 받지 못하면 fetch가 TypeError를 던진다.
 * 이 요청은 횟수를 줄이므로 자동 재시도하지 않는다 (fetch 1회).
 */
export async function openShare(id: string, authToken?: string): Promise<Uint8Array> {
  const res = await fetch(`${API_BASE}/api/shares/${id}/open`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(authToken !== undefined ? { authToken } : {}),
  });
  if (!res.ok) throw await toReceiveError(res);
  return new Uint8Array(await res.arrayBuffer());
}

export async function getManage(manageToken: string): Promise<ManageResponse> {
  throw new Error('TODO(FE1): getManage');
}

export async function revokeShare(manageToken: string): Promise<void> {
  throw new Error('TODO(FE1): revokeShare');
}
