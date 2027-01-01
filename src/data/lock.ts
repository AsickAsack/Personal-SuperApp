/**
 * 그룹 비밀번호. 앱 안에서 내용을 가리는 잠금이며 저장된 내용을 암호화하지는 않는다.
 * 비밀번호와 복구 코드는 원문 대신 PBKDF2 해시만 남긴다.
 */
const ITERATIONS = 600_000;
/** 0과 O, 1과 I처럼 헷갈리는 글자를 뺐다. 32자라 한 바이트를 고르게 나눌 수 있다. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

interface Digest {
  salt: string;
  hash: string;
}
interface StoredLock {
  iterations: number;
  hint: string;
  password: Digest;
  recovery: Digest;
}

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const decode = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function derive(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  return encode(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256)));
}
async function digest(secret: string): Promise<Digest> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: encode(salt), hash: await derive(secret, salt, ITERATIONS) };
}
const matches = async (secret: string, { salt, hash }: Digest, iterations: number) => (await derive(secret, decode(salt), iterations)) === hash;

const normalizePassword = (text: string) => text.normalize("NFC");
const normalizeCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** 저장할 값과, 한 번만 보여 줄 복구 코드를 만든다. */
export async function createLock(password: string, hint: string): Promise<{ stored: string; recoveryCode: string }> {
  const letters = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ALPHABET[b % ALPHABET.length]).join("");
  const lock: StoredLock = {
    iterations: ITERATIONS,
    hint: hint.trim().normalize("NFC"),
    password: await digest(normalizePassword(password)),
    recovery: await digest(letters),
  };
  return { stored: JSON.stringify(lock), recoveryCode: letters.match(/.{4}/g)!.join("-") };
}

/** 비밀번호나 복구 코드가 맞는지 */
export async function opensLock(stored: string, secret: string): Promise<boolean> {
  const { password, recovery, iterations } = JSON.parse(stored) as StoredLock;
  return (await matches(normalizePassword(secret), password, iterations)) || matches(normalizeCode(secret), recovery, iterations);
}

export const lockHint = (stored: string) => (JSON.parse(stored) as StoredLock).hint;
