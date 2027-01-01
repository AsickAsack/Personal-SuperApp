import type { SqlDb } from "./db";

/** 첨부 파일의 내용. 앱은 앱 데이터 폴더, 브라우저는 IndexedDB에 둔다. */
export interface ByteStore {
  write(id: string, bytes: Uint8Array): Promise<void>;
  read(id: string): Promise<Uint8Array | undefined>;
  /** 없는 파일이면 아무 일도 하지 않는다. */
  remove(id: string): Promise<void>;
  /** 이 기기에 있는 파일의 id */
  list(): Promise<string[]>;
}

export interface FilesRepository {
  /** 이미지는 용량을 줄여 저장하고 "superapp-file:<id>" 주소를 돌려준다. 문서에는 이 주소만 남긴다. 30일 넘게 어디에서도 쓰지 않으면 지워진다. */
  add(file: File, options?: AddOptions): Promise<string>;
  /** keep으로 넣은 파일을 더 쓰지 않는다. 30일 뒤에 지워진다. */
  release(url: string): Promise<void>;
  /** 화면에 그릴 수 있는 주소로 바꾼다. 다른 주소는 그대로 둔다. */
  resolve(url: string): Promise<string>;
}

export interface AddOptions {
  /** 용량을 줄이지 않고 받은 그대로 넣는다. */
  original?: boolean;
  /** 주소를 DB가 아닌 곳(이 기기의 설정)에 둘 때 켠다. 쓰는지 알 수 없으므로 release를 부를 때까지 지우지 않는다. */
  keep?: boolean;
}

export const FILE_SCHEME = "superapp-file:";
export const MAX_FILE_SIZE = 50 * 1024 * 1024;

export function createFilesRepository(db: SqlDb, store: ByteStore, now: () => number = Date.now, shrink = async (file: File) => file): FilesRepository {
  // 같은 이미지를 여러 번 읽지 않도록 앱이 켜져 있는 동안 기억한다.
  const urls = new Map<string, Promise<string>>();

  const load = async (id: string) => {
    const [row] = await db.select<{ mime: string }>("SELECT mime FROM files WHERE id = $1 AND deleted = 0", [id]);
    const bytes = row && (await store.read(id));
    if (!bytes) throw new Error("첨부 파일을 찾을 수 없습니다.");
    return URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: row.mime }));
  };

  return {
    async add(picked, { original, keep } = {}) {
      const file = original ? picked : await shrink(picked);
      if (file.size > MAX_FILE_SIZE) throw new Error("파일은 50MB까지 넣을 수 있습니다.");
      const id = crypto.randomUUID();
      const at = now();
      await store.write(id, new Uint8Array(await file.arrayBuffer()));
      await db.execute(
        "INSERT INTO files (id, name, mime, size, created_at, updated_at, unused_since) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [id, file.name.normalize("NFC"), file.type || "application/octet-stream", file.size, at, at, keep ? null : at],
      );
      return FILE_SCHEME + id;
    },
    release: (url) => db.execute("UPDATE files SET unused_since = $1, updated_at = $1 WHERE id = $2 AND deleted = 0", [now(), url.slice(FILE_SCHEME.length)]),
    resolve(url) {
      if (!url.startsWith(FILE_SCHEME)) return Promise.resolve(url);
      const id = url.slice(FILE_SCHEME.length);
      let found = urls.get(id);
      if (!found) {
        found = load(id);
        found.catch(() => urls.delete(id));
        urls.set(id, found);
      }
      return found;
    },
  };
}
