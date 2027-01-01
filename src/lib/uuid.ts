/** 같은 재료면 어느 기기에서나 같은 UUID. 두 기기가 같은 연결을 만들어도 한 행으로 합쳐진다. */
export async function uuidFrom(...keys: string[]): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(keys.join("\n"))));
  hash[6] = (hash[6] & 0x0f) | 0x80; // 버전 8: 직접 정의한 방식
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
