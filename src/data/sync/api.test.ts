import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createApi, Unreachable } from "./api";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** 답하지 않는 서버. 끊으면 실패한다. */
const silent = (_: string, init?: RequestInit) => new Promise<Response>((_, reject) => init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason)));

test("죽은 연결은 오래 붙잡지 않는다", async () => {
  const api = createApi("http://server", "t", silent);
  for (const [wait, seconds] of [[0, 30], [50, 80]]) {
    let result: unknown;
    void api.pull("0", wait).catch((e) => (result = e));
    await vi.advanceTimersByTimeAsync(seconds * 1000 - 100);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(result).toBeInstanceOf(Unreachable);
  }
});

test("답이 오기 시작했으면 큰 내용을 끝까지 받는다", async () => {
  const body = new ReadableStream<Uint8Array>({
    start: (out) => void setTimeout(() => (out.enqueue(new TextEncoder().encode('{"records":[],"cursor":"7","more":false}')), out.close()), 120_000),
  });
  const page = createApi("http://server", "t", async () => new Response(body)).pull("0");
  await vi.advanceTimersByTimeAsync(120_000);
  expect((await page).cursor).toBe("7");
});
