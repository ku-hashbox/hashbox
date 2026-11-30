import type { ShareMetaResponse } from '@hashbox/shared';

const KIND_LABEL = { text: '텍스트', env: '.env', file: '파일' } as const;

/** 열기 전: 종류·횟수·비밀번호 여부 + "열기" 버튼. 여기까지는 차감 없음 (FE2) */
export default function OpenPrompt(props: { meta: ShareMetaResponse; onOpen: () => void }) {
  const { meta } = props;
  return (
    <section>
      <h1>비밀 메시지가 도착했어요</h1>
      <dl>
        <dt>종류</dt>
        <dd>{KIND_LABEL[meta.kind]}</dd>
        <dt>남은 횟수</dt>
        <dd>{meta.viewsLeft}회</dd>
        <dt>비밀번호</dt>
        <dd>{meta.hasPassword ? '필요함' : '없음'}</dd>
        {/* TODO: 크기·남은 시간 표시는 lib/format.ts(FE1) 병합 후 추가 (Q23) */}
      </dl>
      <p>열면 서버에서 삭제돼요.</p>
      <button type="button" onClick={props.onOpen}>
        열기
      </button>
    </section>
  );
}
