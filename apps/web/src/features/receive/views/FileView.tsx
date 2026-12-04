import type { PlainHeader } from '@hashbox/shared';
import { downloadBytes } from '../../../lib/download';

/**
 * 파일: 원래 이름·크기 + 다운로드 (FE2, #28)
 * - 이름과 MIME은 암호문 안의 평문 헤더에서 온다. 서버는 모른다 (C2)
 * - 다운로드는 Blob URL을 쓰고 지연 해제한다 (lib/download.ts)
 * - 크기는 바이트 그대로 표시한다. 사람이 읽기 좋은 단위는 lib/format.ts 병합 후 (TODO, Q23)
 */
export default function FileView(props: { header: PlainHeader; content: Uint8Array }) {
  const { header, content } = props;
  const name = header.name ?? '받은 파일';
  const size = header.size ?? content.length;

  return (
    <section>
      <p role="note">이 페이지를 닫으면 다시 볼 수 없어요.</p>
      <dl>
        <dt>파일 이름</dt>
        <dd>{name}</dd>
        <dt>크기</dt>
        <dd>{size} 바이트</dd>
      </dl>
      <button
        type="button"
        onClick={() => downloadBytes(content, name, header.mime ?? 'application/octet-stream')}
      >
        다운로드
      </button>
    </section>
  );
}
