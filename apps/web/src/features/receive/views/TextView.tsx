import { useState } from 'react';
import CopyButton from '../../../components/CopyButton';

/** 텍스트 보기: 기본 가림 + 표시 토글 + 복사. "닫으면 다시 볼 수 없어요" 경고 (FE2) */
export default function TextView(props: { content: Uint8Array }) {
  const [visible, setVisible] = useState(false);
  // 평문은 props(React state 소유)에서만 읽는다. 저장소에 쓰지 않는다 (위협 모델 C9)
  const text = new TextDecoder().decode(props.content);

  return (
    <section>
      <p role="note">이 페이지를 닫으면 다시 볼 수 없어요.</p>
      <button type="button" onClick={() => setVisible((v) => !v)}>
        {visible ? '가리기' : '보기'}
      </button>
      {/* 가림 상태에서는 길이를 드러내지 않도록 고정 길이로 가린다. 렌더링은 텍스트 노드로만 */}
      <pre>{visible ? text : '••••••••'}</pre>
      <CopyButton text={text} label="복사" />
    </section>
  );
}
