import { useState } from 'react';

/**
 * 복사 버튼: 성공 시 "복사됨", 실패 시 안내.
 * 인앱 브라우저처럼 clipboard API가 없거나 막힌 환경에서 예외가 밖으로 새지 않게 한다 (#30에서 실기기 확인)
 */
export default function CopyButton(props: { text: string; label?: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(props.text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    setTimeout(() => setStatus('idle'), 1500);
  }

  if (status === 'copied') return <button type="button">복사됨</button>;
  if (status === 'failed') {
    return (
      <button type="button" onClick={copy}>
        복사하지 못했어요. 직접 선택해서 복사해 주세요
      </button>
    );
  }
  return (
    <button type="button" onClick={copy}>
      {props.label ?? '복사'}
    </button>
  );
}
