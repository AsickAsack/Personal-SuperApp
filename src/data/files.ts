import type { SqlDb } from "./db";

/** 첨부 파일의 내용. 앱은 앱 데이터 폴더, 브라우저는 IndexedDB에 둔다. */
export interface ByteStore {
  write(id: string, bytes: Uint8Array): Promise<void>;
  read(id: string): Promise<Uint8Array | undefined>;
  /** 이 기기에 있는 파일의 id */
  list(): Promise<string[]>;
}

export interface FilesRepository {
  /** 저장하고 "superapp-file:<id>" 주소를 돌려준다. 문서에는 이 주소만 남긴다. */
  add(file: File): Promise<string>;
  /** 화면에 그릴 수 있는 주소로 바꾼다. 다른 주소는 그대로 둔다. */
  resolve(url: string): Promise<string>;
}

const SCHEME = "superapp-file:";
export const MAX_FILE_SIZE = 50 * 1024 * 1024;

export function createFilesRepository(db: SqlDb, store: ByteStore, now: () => number = Date.now): FilesRepository {
  // 같은 이미지를 여러 번 읽지 않도록 앱이 켜져 있는 동안 기억한다.
  const urls = new Map<string, Promise<string>>();

  const load = async (id: string) => {
    const [row] = await db.select<{ mime: string }>("SELECT mime FROM files WHERE id = $1 AND deleted = 0", [id]);
    const bytes = row && (await store.read(id));
    if (!bytes) throw new Error("첨부 파일을 찾을 수 없습니다.");
    return URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: row.mime }));
  };

  return {
    async add(file) {
      if (file.size > MAX_FILE_SIZE) throw new Error("파일은 50MB까지 넣을 수 있습니다.");
      const id = crypto.randomUUID();
      const at = now();
      await store.write(id, new Uint8Array(await file.arrayBuffer()));
      await db.execute(
        "INSERT INTO files (id, name, mime, size, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)",
        [id, file.name.normalize("NFC"), file.type || "application/octet-stream", file.size, at, at],
      );
      return SCHEME + id;
    },
    resolve(url) {
      if (!url.startsWith(SCHEME)) return Promise.resolve(url);
      const id = url.slice(SCHEME.length);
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
