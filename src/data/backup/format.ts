import { createSealer, lockSecret, randomBytes, toBase64, unlockSecret } from "../sync/crypto";
import { concat, type BackupReader, type BackupWriter } from "./stream";

/**
 * 백업 파일의 모양: "DOVLE-BACKUP" + 형식 번호(1바이트) + 머리글 길이(4바이트) + 머리글(JSON) + 조각들.
 * 조각은 길이(4바이트)와 암호문이다. 암호문에는 몇 번째인지가 묶여 있어 섞이거나 깨진 것을 알아챈다.
 * 비밀번호를 걸지 않으면 열쇠를 머리글에 그대로 적는다. 가리지는 못하지만 깨진 것은 똑같이 알아챈다.
 */
const MAGIC = new TextEncoder().encode("DOVLE-BACKUP");
/** 이전 앱이 읽지 못하게 모양을 바꾸면 올린다. 표나 열이 늘어난 것은 여기와 상관없다. */
const FORMAT = 1;
const JSON_PIECE = 1;
const FILE_PIECE = 2;

interface Header {
  createdAt: number;
  /** 비밀번호를 걸지 않은 파일의 열쇠 */
  secret?: string;
  /** 비밀번호로 감싼 열쇠 */
  lock?: { salt: string; iterations: number; wrappedKey: string };
}
/** 조각 하나. 기록은 JSON, 첨부 파일은 내용 그대로 담는다. */
export type Piece<T> = { record: T } | { file: string; bytes: Uint8Array };

export class WrongPassword extends Error {}
const broken = () => new Error("백업 파일이 깨졌거나 끝까지 저장되지 않았습니다. 지금 내용은 바뀌지 않았습니다.");

const uint32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
};

/** 열쇠를 돌려주면 같은 비밀번호로 여는 다른 파일을 또 만들 수 있다. */
export type Key = Pick<Header, "secret" | "lock"> & { raw: string };
export async function createKey(password: string | undefined): Promise<Key> {
  const raw = toBase64(randomBytes(32));
  if (password === undefined) return { raw, secret: raw };
  const { salt, iterations, wrappedKey } = await lockSecret(password, raw);
  return { raw, lock: { salt, iterations, wrappedKey } };
}

export async function writePieces<T>(writer: BackupWriter, { raw, ...key }: Key, createdAt: number) {
  const sealer = await createSealer(raw);
  const header = new TextEncoder().encode(JSON.stringify({ createdAt, ...key } satisfies Header));
  await writer.write(concat([MAGIC, new Uint8Array([FORMAT]), uint32(header.length), header]));
  let index = 0;
  const write = async (...parts: Uint8Array[]) => {
    const sealed = await sealer.sealFile(`backup:${index++}`, concat(parts));
    await writer.write(concat([uint32(sealed.length), sealed]));
  };
  return {
    record: (record: T) => write(new Uint8Array([JSON_PIECE]), new TextEncoder().encode(JSON.stringify(record))),
    file(id: string, bytes: Uint8Array) {
      const name = new TextEncoder().encode(id);
      return write(new Uint8Array([FILE_PIECE, name.length]), name, bytes);
    },
  };
}

/** 머리글만 읽는다. unlock으로 연 뒤에 조각을 차례로 읽는다. */
export async function readPieces<T>(reader: BackupReader) {
  const exactly = async (length: number) => {
    const bytes = await reader.read(length);
    if (bytes.length !== length) throw broken();
    return bytes;
  };
  const length = async () => {
    const bytes = await exactly(4);
    return new DataView(bytes.buffer, bytes.byteOffset).getUint32(0);
  };
  const magic = await reader.read(MAGIC.length);
  if (magic.length !== MAGIC.length || magic.some((b, i) => b !== MAGIC[i])) throw new Error("이 앱의 백업 파일이 아닙니다.");
  if ((await exactly(1))[0] > FORMAT) throw new Error("새 버전 앱에서 만든 백업입니다. 앱을 업데이트한 뒤 다시 시도하세요.");
  const head = await exactly(await length());
  let header: Header;
  try {
    header = JSON.parse(new TextDecoder().decode(head)) as Header;
  } catch {
    throw broken();
  }

  return {
    createdAt: header.createdAt,
    needsPassword: !!header.lock,
    async unlock(password = "") {
      const { secret, lock } = header;
      let raw = secret;
      if (lock) {
        const { unwrap } = await unlockSecret(password, lock.salt, lock.iterations);
        raw = await unwrap(lock.wrappedKey).catch(() => {
          throw new WrongPassword("비밀번호가 맞지 않습니다.");
        });
      }
      if (!raw) throw broken();
      const sealer = await createSealer(raw);
      let index = 0;
      return {
        key: { raw, secret, lock } satisfies Key,
        async next(): Promise<Piece<T>> {
          const sealed = await exactly(await length());
          const bytes = await sealer.openFile(`backup:${index++}`, sealed).catch(() => {
            throw broken();
          });
          if (bytes[0] === JSON_PIECE) return { record: JSON.parse(new TextDecoder().decode(bytes.subarray(1))) as T };
          const end = 2 + bytes[1];
          return { file: new TextDecoder().decode(bytes.subarray(2, end)), bytes: bytes.slice(end) };
        },
      };
    },
  };
}
