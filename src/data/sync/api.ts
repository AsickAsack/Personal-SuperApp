import { httpFetch, type Fetch } from "../http";

/** server/Api.cs의 Protocol과 같아야 한다. */
const PROTOCOL = 1;

export interface ServerInfo {
  protocol: number;
  version: string;
  /** 처음 설정을 마쳤는지 */
  ready: boolean;
  salt: string | null;
  iterations: number | null;
  /** 서버 시각 */
  now: number;
}
export interface SyncDevice {
  id: string;
  name: string;
  createdAt: number;
  lastSeenAt: number;
  /** 지금 이 기기인지 */
  current: boolean;
}
export interface PasswordLock {
  authKey: string;
  salt: string;
  iterations: number;
  wrappedKey: string;
}
export interface SealedRow {
  key: string;
  data: string;
}
export interface ChangePage {
  records: SealedRow[];
  cursor: string;
  more: boolean;
}

/** 서버가 답한 실패 */
export class ServerError extends Error {
  constructor(readonly status: number) {
    super(MESSAGES[status] ?? `서버가 요청을 처리하지 못했습니다 (${status}).`);
  }
}
/** 서버에 닿지 못했다. */
export class Unreachable extends Error {
  constructor(cause: unknown) {
    super("서버에 닿지 못했습니다. 주소와 네트워크를 확인해 주세요.", { cause });
  }
}
const MESSAGES: Record<number, string> = {
  401: "이 기기의 연결이 끊겼습니다. 다시 연결해 주세요.",
  403: "코드나 암호가 맞지 않습니다.",
  413: "서버가 받을 수 있는 크기를 넘었습니다.",
  429: "잠시 뒤에 다시 시도해 주세요.",
};

/** 집이나 사설망 안의 주소. 이때만 HTTP를 허용한다. */
const isPrivate = (host: string) =>
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|\[)/.test(host) || /\.(local|lan|internal|home\.arpa)$/.test(host) || !host.includes(".");

/** 사용자가 적은 주소를 다듬는다. 주소만 적으면 사설망은 http, 나머지는 https로 본다. */
export function serverUrl(input: string): string {
  const typed = input.trim().replace(/\/+$/, "");
  let url: URL;
  try {
    const bare = new URL(/^https?:\/\//i.test(typed) ? typed : `http://${typed}`);
    url = /^https?:\/\//i.test(typed) ? bare : new URL(`${isPrivate(bare.hostname) ? "http" : "https"}://${typed}`);
  } catch {
    throw new Error("서버 주소를 확인해 주세요.");
  }
  if (url.protocol === "http:" && !isPrivate(url.hostname)) throw new Error("인터넷에 있는 서버는 https 주소여야 합니다.");
  return url.origin + url.pathname.replace(/\/+$/, "");
}

interface Options {
  body?: object | Uint8Array;
  signal?: AbortSignal;
  /** 답이 오기 시작할 때까지. 네트워크가 바뀌어 죽은 연결을 오래 붙잡지 않게 한다. */
  timeout?: number;
  /** 답이 오기 시작한 뒤 내용을 다 받을 때까지 */
  bodyTimeout?: number;
}

export function createApi(server: string, token?: string, send: Fetch = httpFetch) {
  const request = async (method: string, path: string, { body, signal, timeout = 30_000, bodyTimeout = timeout }: Options = {}) => {
    const stop = new AbortController();
    const late = () => stop.abort(new Error("서버가 제때 답하지 않았습니다."));
    let timer = setTimeout(late, timeout);
    const abort = () => stop.abort(signal?.reason);
    if (signal?.aborted) abort();
    signal?.addEventListener("abort", abort);
    try {
      const raw = body instanceof Uint8Array;
      const response = await send(`${server}/api/${path}`, {
        method,
        signal: stop.signal,
        headers: {
          ...(token && { authorization: `Bearer ${token}` }),
          ...(body && { "content-type": raw ? "application/octet-stream" : "application/json" }),
        },
        body: raw ? (body as Uint8Array<ArrayBuffer>) : body && JSON.stringify(body),
      });
      if (!response.ok) throw new ServerError(response.status);
      clearTimeout(timer);
      timer = setTimeout(late, bodyTimeout);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      throw error instanceof ServerError || signal?.aborted ? error : new Unreachable(error);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  };
  const json = async <T>(...args: Parameters<typeof request>) => JSON.parse(new TextDecoder().decode(await request(...args))) as T;
  const LONG = 5 * 60_000;

  return {
    async info(): Promise<ServerInfo> {
      let info: ServerInfo & { kind?: string };
      try {
        info = await json("GET", "info", { timeout: 10_000 });
      } catch (error) {
        throw error instanceof Unreachable ? error : new Error("이 주소에는 동기화 서버가 없습니다.", { cause: error });
      }
      if (info.kind !== "sync-server") throw new Error("이 주소에는 동기화 서버가 없습니다.");
      if (info.protocol > PROTOCOL) throw new Error("서버가 더 새 버전입니다. 이 기기의 앱을 업데이트해 주세요.");
      if (info.protocol < PROTOCOL) throw new Error("서버가 예전 버전입니다. 서버를 업데이트해 주세요.");
      return info;
    },
    setup: (body: PasswordLock & { setupCode: string; deviceName: string }) => json<{ deviceId: string; token: string }>("POST", "setup", { body }),
    login: (body: { authKey: string; deviceName: string }) => json<{ deviceId: string; token: string; wrappedKey: string }>("POST", "login", { body }),
    /** wait초까지 새 변경을 기다린다. */
    pull: (since: string, wait = 0, signal?: AbortSignal) =>
      json<ChangePage>("GET", `changes?since=${encodeURIComponent(since)}&wait=${wait}`, { signal, timeout: (wait + 30) * 1000, bodyTimeout: LONG }),
    push: (since: string, records: SealedRow[]) => json<{ cursor: string }>("POST", "changes", { body: { since, records }, timeout: LONG }),
    hasFile: (id: string) =>
      request("HEAD", `files/${id}`).then(
        () => true,
        (error) => {
          if (error instanceof ServerError && error.status === 404) return false;
          throw error;
        },
      ),
    putFile: (id: string, body: Uint8Array) => request("PUT", `files/${id}`, { body, timeout: LONG }),
    getFile: (id: string) => request("GET", `files/${id}`, { bodyTimeout: LONG }),
    /** 서버의 끝이 since와 같을 때만 지운다. 그 사이 다른 기기가 그 파일을 쓰기 시작했을 수 있다. */
    deleteFile: (id: string, since: string) => request("DELETE", `files/${id}?since=${encodeURIComponent(since)}`),
    devices: () => json<SyncDevice[]>("GET", "devices"),
    removeDevice: (id: string) => request("DELETE", `devices/${id}`),
    setPassword: (body: PasswordLock) => request("PUT", "password", { body }),
  };
}
export type Api = ReturnType<typeof createApi>;
