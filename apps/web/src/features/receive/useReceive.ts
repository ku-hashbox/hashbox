import { useEffect, useRef, useState } from 'react';
import {
  DecryptError,
  InvalidInputError,
  computeAuthToken,
  decryptPayload,
  parseLinkKey,
  type ShareMetaResponse,
} from '@hashbox/shared';
import { ApiError, getShare, openShare } from '../../lib/api';
import type { ReceiveState } from './types';

type Meta = ShareMetaResponse;

/** GET 결과 → 화면 상태 (개발 기획서 5-7, 8-3) */
function stateFromMeta(meta: Meta): ReceiveState {
  switch (meta.status) {
    case 'consumed':
      return { type: 'consumed' };
    case 'expired':
      return { type: 'expired' };
    case 'revoked':
      return { type: 'revoked' };
    case 'locked':
      return { type: 'locked' };
    case 'ready':
      return meta.hasPassword ? { type: 'password', meta } : { type: 'ready', meta };
  }
}

/** 열기 중 실패 → 화면 상태. 서버 코드(error.code)로만 나눈다 */
function stateFromOpenError(e: unknown, meta: Meta): ReceiveState {
  if (e instanceof DecryptError) return { type: 'decrypt-error' };
  if (e instanceof InvalidInputError) {
    // 빈 비밀번호 등 입력 문제: 입력 화면으로 되돌린다
    return meta.hasPassword ? { type: 'password', meta } : { type: 'ready', meta };
  }
  if (e instanceof ApiError) {
    const code = e.body?.error.code;
    switch (code) {
      case 'WRONG_PASSWORD':
        return { type: 'password', meta, attemptsLeft: e.body?.error.attemptsLeft };
      case 'CONSUMED':
        return { type: 'consumed' };
      case 'EXPIRED':
        return { type: 'expired' };
      case 'REVOKED':
        return { type: 'revoked' };
      case 'LOCKED':
        return { type: 'locked' };
      case 'NOT_FOUND':
        return { type: 'not-found' };
    }
  }
  // 응답을 받지 못했거나 알 수 없는 오류: 차감됐을 수 있으므로 자동 재시도하지 않는다
  return { type: 'error' };
}

/**
 * 받기 흐름 (개발 기획서 5-7)
 * 마운트: getShare(열쇠 없이도 조회, 차감 없음) → 열쇠 유효 여부와 상태를 합쳐 결정 (Q22)
 * 열기: (비밀번호면 computeAuthToken) → openShare → decryptPayload
 */
export function useReceive(id: string, linkKey: string | null) {
  // 열쇠가 없어도 상태 조회는 한다 (Q22). 그래서 처음에는 항상 로딩
  const [state, setState] = useState<ReceiveState>({ type: 'loading' });
  // 열기 요청에 필요한 메타. state는 비동기라 open()에서 바로 읽기 위해 ref에 둔다
  const metaRef = useRef<Meta | null>(null);
  // 열쇠가 온전한지 (형식 검사 결과). 값 자체는 저장하지 않고 열 수 있는지만 기억한다
  const keyOkRef = useRef(false);
  // 중복 열기 방지: state 갱신은 비동기라 같은 틱의 두 번째 호출을 막지 못한다. ref로 동기 잠금
  const inFlight = useRef(false);

  useEffect(() => {
    let keyOk = false;
    if (linkKey) {
      try {
        parseLinkKey(linkKey);
        keyOk = true;
      } catch {
        keyOk = false;
      }
    }
    keyOkRef.current = keyOk;

    // StrictMode 이중 실행 시 첫 번째 결과는 무시한다
    let cancelled = false;
    getShare(id)
      .then((meta) => {
        if (cancelled) return;
        metaRef.current = meta;
        // 열쇠가 없거나 잘렸으면 열 수 없다. 종결 상태는 그대로 안내하고,
        // 열람 가능한 상자는 열기 버튼 없이 원본 링크 안내만 보여준다 (열기 차감 방지)
        if (!keyOk && meta.status === 'ready') {
          setState({ type: 'link-error' });
          return;
        }
        setState(stateFromMeta(meta));
      })
      .catch((e) => {
        if (cancelled) return;
        // 조회는 차감이 없어 재시도해도 안전하다. 여기서는 자동 재시도하지 않고 오류만 표시한다
        if (e instanceof ApiError && e.status === 404) setState({ type: 'not-found' });
        else setState({ type: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [id, linkKey]);

  async function open(password?: string) {
    const meta = metaRef.current;
    if (!meta || !linkKey || !keyOkRef.current) return;
    if (inFlight.current) return; // 같은 틱 중복 호출 차단
    inFlight.current = true;
    setState({ type: 'opening' });

    try {
      let authToken: string | undefined;
      if (meta.hasPassword) {
        if (!meta.kdf) throw new InvalidInputError('kdf missing');
        authToken = await computeAuthToken(password ?? '', meta.kdf.salt, meta.kdf.iter);
      }
      const blob = await openShare(id, authToken);
      const result = await decryptPayload(
        blob,
        linkKey,
        meta.hasPassword ? { password: password ?? '', kdf: meta.kdf } : {},
      );
      setState({ type: 'opened', result });
    } catch (e) {
      setState(stateFromOpenError(e, meta));
    } finally {
      inFlight.current = false;
    }
  }

  return { state, open, setState };
}
