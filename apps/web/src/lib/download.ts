/**
 * 바이트를 파일로 저장한다 (받기 화면 전용, FE2).
 * - Blob URL은 클릭 직후 바로 해제하지 않는다. 일부 브라우저에서 다운로드가 취소되기 때문이다.
 * - 해제는 지연해서 한다. 실기기 확인은 #30에서 한다.
 * - 파일 이름은 경로 문자를 걷어내고 마지막 조각만 쓴다.
 */
export function downloadBytes(
  bytes: Uint8Array,
  filename: string,
  mime = 'application/octet-stream',
): void {
  const safeName = filename.split(/[\\/]/).pop() || 'download';
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
