/**
 * 수정 시각을 매긴다. 기기 시계가 틀려도 충돌에서 늘 이기거나 지지 않도록 서버 시각에 맞추고,
 * 이미 본 변경보다 뒤의 시각을 준다. 그래야 다른 기기의 내용을 보고 고친 것이 더 늦은 것이 된다.
 */
export function createClock(read: () => number = Date.now) {
  let offset = 0;
  let last = 0;
  return {
    now: () => (last = Math.max(read() + offset, last + 1)),
    /** 다른 기기에서 온 수정 시각이나, 지난번에 기억해 둔 시각 */
    saw: (at: number) => void (last = Math.max(last, at)),
    /** 몇 초 차이는 네트워크 지연과 구분되지 않으므로 그대로 둔다. */
    match: (serverNow: number) => void (offset = Math.abs(serverNow - read()) > 5000 ? serverNow - read() : 0),
    last: () => last,
  };
}
export type Clock = ReturnType<typeof createClock>;
