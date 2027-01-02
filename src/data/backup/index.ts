import type { SqlDb } from "../db";
import type { ByteStore } from "../files";
import { Unreachable } from "../sync/api";
import type { Clock } from "../sync/clock";
import type { Sync } from "../sync/engine";
import { readSchema, type Row, type Schema } from "../sync/tables";
import type { BackupReader, BackupWriter } from "./stream";
import { createKey, readPieces, writePieces, type Key, type Piece } from "./format";
import { checkSchema, planRestore, type BackupRows, type Count, type RestoreMode } from "./plan";

export { WrongPassword } from "./format";
export type { Count, RestoreMode } from "./plan";

type BackupRecord =
  /** 맨 처음. settings는 DB 밖에 있는 설정(테마 목록)으로, 화면이 넣고 화면이 읽는다. */
  | { type: "info"; schema: Schema; settings: unknown }
  | { type: "rows"; table: string; rows: Row[] }
  | { type: "rows-end" }
  /** 맨 끝. 이것이 없으면 쓰다 만 파일이다. */
  | { type: "end" };

const PAGE = 200;
export type Progress = (done: number, total: number) => void;

interface Options {
  db: SqlDb;
  /** 이 기기에 있는 첨부 파일 */
  files: ByteStore;
  /** 이 기기에 없으면 서버에서도 찾는다. */
  readFile: ByteStore["read"];
  clock: Clock;
  sync: Pick<Sync, "hold">;
}

/**
 * 동기화하는 표와 첨부 파일을 파일 하나에 담고 되살린다.
 * 서버 연결 정보와 이 기기에만 두는 표(LOCAL_ONLY)는 담지 않는다. 잠긴 메모와 자산도 내용이 담기므로 파일의 비밀번호로 지킨다.
 */
export function createBackups({ db, files, readFile, clock, sync }: Options) {
  /** 담지 못한 파일의 수를 돌려준다. */
  async function save(writer: BackupWriter, key: Key, settings: unknown, onProgress: Progress = () => {}) {
    try {
      const out = await writePieces<BackupRecord>(writer, key, Date.now());
      const schema = await readSchema(db);
      await out.record({ type: "info", schema, settings });
      const attached: string[] = [];
      for (const [table, columns] of Object.entries(schema)) {
        for (let after = "", more = true; more; ) {
          // 지운 것은 담지 않는다. 다만 앱이 처음에 만들어 주는 기본값은 지웠다는 것을 담아야 새 기기에서 다시 나타나지 않는다.
          const rows = await db.select<Row>(
            `SELECT ${columns.join(", ")} FROM ${table} WHERE id > $1 AND (deleted = 0 OR created_at = 0) ORDER BY id LIMIT ${PAGE}`,
            [after],
          );
          if (rows.length) await out.record({ type: "rows", table, rows });
          if (table === "files") attached.push(...rows.filter((r) => !r.deleted).map((r) => r.id as string));
          more = rows.length === PAGE;
          if (more) after = rows[PAGE - 1].id as string;
        }
      }
      await out.record({ type: "rows-end" });
      let missing = 0;
      let reachable = true;
      for (const [i, id] of attached.entries()) {
        onProgress(i, attached.length);
        const bytes = await (reachable ? readFile(id) : files.read(id)).catch((error: unknown) => {
          // 서버가 꺼져 있으면 파일마다 다시 기다리지 않는다.
          if (error instanceof Unreachable) reachable = false;
          console.warn("첨부 파일을 읽지 못했습니다", error);
          return undefined;
        });
        if (bytes) await out.file(id, bytes);
        else missing++;
      }
      await out.record({ type: "end" });
      await writer.finish();
      return { missing };
    } catch (error) {
      await writer.cancel().catch(() => {});
      throw error;
    }
  }

  return {
    create: async (writer: BackupWriter, options: { password?: string; settings?: unknown; onProgress?: Progress }) =>
      save(writer, await createKey(options.password), options.settings, options.onProgress),

    /** 파일을 확인하고 기록까지 읽는다. 아직 아무것도 바꾸지 않는다. */
    async open(reader: BackupReader) {
      const { createdAt, needsPassword, unlock } = await readPieces<BackupRecord>(reader);
      return {
        createdAt,
        needsPassword,
        async read(password?: string) {
          const { key, next } = await unlock(password);
          const { rows, settings } = await readRows(next, await readSchema(db));
          return {
            settings,
            /** 되살리면 무엇이 얼마나 바뀌는지. 표 이름 → 행의 수 */
            preview: async (mode: RestoreMode): Promise<Map<string, Count>> => (await planRestore(db, rows, mode, clock)).counts,
            /** 지금 내용을 이 파일과 같은 비밀번호로 담는다. */
            saveCurrent: (writer: BackupWriter, current: unknown, onProgress?: Progress) => save(writer, key, current, onProgress),
            /** 한 번만 부를 수 있다. 실패하면 지금 내용은 그대로다. 끝나면 화면을 새로 열어야 한다. */
            restore: (mode: RestoreMode, onProgress: Progress = () => {}) =>
              sync.hold(async () => {
                const written: string[] = [];
                try {
                  const stored = new Set(await files.list());
                  const total = rows.get("files")?.filter((r) => !r.deleted).length ?? 0;
                  for (let done = 0; ; done++) {
                    onProgress(done, total);
                    const piece = await next();
                    if ("record" in piece) break;
                    if (stored.has(piece.file)) continue;
                    written.push(piece.file);
                    await files.write(piece.file, piece.bytes);
                  }
                  // 기록은 사진까지 모두 읽은 뒤에 한 번에 바꾼다.
                  await db.batch((await planRestore(db, rows, mode, clock)).statements);
                } catch (error) {
                  for (const id of written) await files.remove(id).catch(() => {});
                  throw error;
                }
              }),
          };
        },
      };
    },
  };
}
export type Backups = ReturnType<typeof createBackups>;
export type OpenedBackup = Awaited<ReturnType<Backups["open"]>>;
export type BackupContent = Awaited<ReturnType<OpenedBackup["read"]>>;

async function readRows(next: () => Promise<Piece<BackupRecord>>, current: Schema) {
  const rows: BackupRows = new Map();
  let settings: unknown;
  for (;;) {
    const piece = await next();
    if (!("record" in piece)) throw new Error("백업 파일의 순서가 맞지 않습니다.");
    const { record } = piece;
    if (record.type === "info") {
      checkSchema(record.schema, current);
      settings = record.settings;
      for (const table of Object.keys(record.schema)) rows.set(table, []);
    } else if (record.type === "rows") rows.get(record.table)!.push(...record.rows);
    else return { rows, settings };
  }
}
