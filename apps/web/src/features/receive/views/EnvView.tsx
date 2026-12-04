import { useMemo, useState } from 'react';
import { envKeyEntries, parseEnv } from '@hashbox/shared';
import CopyButton from '../../../components/CopyButton';
import { downloadBytes } from '../../../lib/download';

/**
 * .env 보기: 키 목록, 키별 복사, 전체 복사, .env 다운로드 (FE2, 개발 기획서 8-2 · #28)
 * - 목록은 파서 결과(key/value)로 만든다. 값은 기본 가림
 * - 다운로드는 복호화한 원문 바이트를 그대로 저장한다 (재조립하지 않음, Q26)
 * - 평문은 React state(props)에만 둔다. 저장소에 쓰지 않는다
 */
export default function EnvView(props: { content: Uint8Array }) {
  const [visible, setVisible] = useState(false);
  const { text, keys, invalidCount } = useMemo(() => {
    const t = new TextDecoder().decode(props.content);
    const entries = parseEnv(t);
    return {
      text: t,
      keys: envKeyEntries(entries),
      invalidCount: entries.filter((e) => e.invalid).length,
    };
  }, [props.content]);

  return (
    <section>
      <p role="note">이 페이지를 닫으면 다시 볼 수 없어요.</p>
      <div>
        <button type="button" onClick={() => setVisible((v) => !v)}>
          {visible ? '값 가리기' : '값 보기'}
        </button>
        <CopyButton text={text} label="전체 복사" />
        <button type="button" onClick={() => downloadBytes(props.content, '.env', 'text/plain')}>
          .env 파일 다운로드
        </button>
      </div>

      {keys.length === 0 ? (
        <p>읽을 수 있는 KEY=VALUE 줄이 없어요.</p>
      ) : (
        <ul>
          {keys.map((entry) => (
            <li key={entry.line}>
              <code>{entry.key}</code> = <code>{visible ? (entry.value ?? '') : '••••••••'}</code>{' '}
              {entry.overridden ? <small>(같은 키가 뒤에 있어 적용되지 않아요)</small> : null}{' '}
              <CopyButton text={entry.value ?? ''} label="복사" />
            </li>
          ))}
        </ul>
      )}

      {invalidCount > 0 ? (
        <p role="note">
          해석할 수 없는 줄 {invalidCount}개는 목록에 없지만, 다운로드 파일에는 그대로 들어 있어요.
        </p>
      ) : null}
    </section>
  );
}
