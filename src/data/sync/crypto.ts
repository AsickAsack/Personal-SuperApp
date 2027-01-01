/**
 * 내용은 이 기기에서 암호화해 올린다. 서버와 백업에는 암호문만 남는다.
 * - 내용 열쇠: 처음 연결하는 기기가 만드는 무작위 256비트. 기기마다 보관하고, 서버에는 암호로 감싼 것만 둔다.
 * - 동기화 암호: PBKDF2로 늘린 뒤 둘로 나눈다. 하나는 로그인용(authKey), 하나는 내용 열쇠를 감싸는 데 쓴다.
 */
export const ITERATIONS = 600_000;
/** 암호문 맨 앞 바이트. 형식을 바꾸면(예: 압축) 올린다. */
const FORMAT = 1;
type Bytes = Uint8Array<ArrayBuffer>;

const text = new TextEncoder();
export const randomBytes = (length: number): Bytes => crypto.getRandomValues(new Uint8Array(length));
export function toBase64(bytes: Uint8Array): string {
  let out = "";
  // 인자가 너무 많으면 스택이 넘치므로 나눠서 바꾼다.
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
export const fromBase64 = (value: string): Bytes => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

const aesKey = (raw: Bytes) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

/** label은 이 암호문이 놓일 자리. 서버가 다른 행의 암호문과 바꿔치기하면 풀리지 않는다. */
async function seal(key: CryptoKey, data: Bytes, label: string): Promise<Bytes> {
  const iv = randomBytes(12);
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: text.encode(label) }, key, data);
  const out = new Uint8Array(13 + sealed.byteLength);
  out[0] = FORMAT;
  out.set(iv, 1);
  out.set(new Uint8Array(sealed), 13);
  return out;
}
async function open(key: CryptoKey, sealed: Bytes, label: string): Promise<Bytes> {
  if (sealed[0] !== FORMAT) throw new Error("새 버전 앱이 올린 내용입니다. 이 기기의 앱을 업데이트하세요.");
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.slice(1, 13), additionalData: text.encode(label) }, key, sealed.slice(13)));
}

/** 내용 열쇠로 행과 파일을 암호화한다. */
export async function createSealer(secret: string) {
  const key = await aesKey(fromBase64(secret));
  return {
    sealFile: (id: string, bytes: Uint8Array) => seal(key, bytes as Bytes, `file:${id}`),
    openFile: (id: string, sealed: Uint8Array) => open(key, sealed as Bytes, `file:${id}`),
    sealRow: async (name: string, row: object) => toBase64(await seal(key, text.encode(JSON.stringify(row)), name)),
    openRow: async <T>(name: string, sealed: string) => JSON.parse(new TextDecoder().decode(await open(key, fromBase64(sealed), name))) as T,
  };
}
export type Sealer = Awaited<ReturnType<typeof createSealer>>;

async function fromPassword(password: string, salt: string, iterations: number) {
  const input = await crypto.subtle.importKey("raw", text.encode(password.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const master = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromBase64(salt), iterations }, input, 256);
  const hkdf = await crypto.subtle.importKey("raw", master, "HKDF", false, ["deriveBits"]);
  const derive = async (info: string) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: text.encode(info) }, hkdf, 256));
  return { authKey: toBase64(await derive("auth")), wrapKey: await aesKey(await derive("wrap")) };
}

/** 암호를 새로 정할 때 서버에 둘 값 */
export async function lockSecret(password: string, secret: string) {
  const salt = toBase64(randomBytes(16));
  const { authKey, wrapKey } = await fromPassword(password, salt, ITERATIONS);
  return { authKey, salt, iterations: ITERATIONS, wrappedKey: toBase64(await seal(wrapKey, fromBase64(secret), "secret")) };
}
/** 암호로 로그인할 값과, 서버가 준 것을 푸는 함수 */
export async function unlockSecret(password: string, salt: string, iterations: number) {
  const { authKey, wrapKey } = await fromPassword(password, salt, iterations);
  return { authKey, unwrap: async (wrapped: string) => toBase64(await open(wrapKey, fromBase64(wrapped), "secret")) };
}
