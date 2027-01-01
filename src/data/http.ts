import { isTauri } from "./db";

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
/** 앱에서는 웹뷰 대신 앱이 직접 요청하므로 다른 사이트의 CORS에 막히지 않는다. */
export const httpFetch: Fetch = async (input, init) => (isTauri() ? (await import("@tauri-apps/plugin-http")).fetch : fetch)(input, init);
