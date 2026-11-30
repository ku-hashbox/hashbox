import { useState, type FormEvent } from 'react';
import Notice from '../../../components/Notice';

/**
 * 비밀번호 입력 (FE2, #29).
 * - 비밀번호는 입력 칸의 로컬 state에만 둔다. 저장하지 않는다.
 * - 계산(PBKDF2)과 요청 중 화면은 useReceive의 'opening' 상태가 "여는 중이에요"로 보여준다.
 * - 틀린 시도는 서버에서 차감되지 않지만, 5번 틀리면 잠긴다 (attemptsLeft로 안내).
 */
export default function PasswordPrompt(props: {
  attemptsLeft?: number;
  onSubmit: (password: string) => void;
}) {
  const [password, setPassword] = useState('');
  const [emptyError, setEmptyError] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (password.length === 0) {
      setEmptyError(true);
      return;
    }
    setEmptyError(false);
    props.onSubmit(password);
  }

  const attempts = props.attemptsLeft;

  return (
    <section>
      <h1>비밀번호가 필요해요</h1>
      <p>링크와 다른 방법으로 전달받은 비밀번호를 입력하세요.</p>

      {attempts !== undefined ? (
        <Notice tone={attempts <= 1 ? 'danger' : 'warning'}>
          비밀번호가 맞지 않아요. 남은 시도 {attempts}회
          {attempts <= 1 ? ' (한 번 더 틀리면 삭제돼요)' : ''}
        </Notice>
      ) : null}

      <form onSubmit={submit}>
        <label>
          비밀번호{' '}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        {emptyError ? <Notice tone="warning">비밀번호를 입력해 주세요.</Notice> : null}
        <button type="submit">열기</button>
      </form>
    </section>
  );
}
