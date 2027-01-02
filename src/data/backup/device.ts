import { isTauri } from "../db";
import { concat, readBlob, type BackupFiles } from "./stream";

/** 앱과 한 번에 주고받는 크기. 안드로이드에서는 바이트가 숫자 배열로 바뀌어 몇 배로 커진다. */
const CHUNK = 1024 * 1024;

export const backupFiles: BackupFiles = isTauri()
  ? {
      async create(name) {
        const { invoke } = await import("@tauri-apps/api/core");
        if (!(await invoke<boolean>("backup_create", { name }))) return undefined;
        return {
          async write(bytes) {
            for (let at = 0; at < bytes.length; at += CHUNK) await invoke("backup_write", bytes.slice(at, at + CHUNK));
          },
          finish: () => invoke("backup_finish"),
          cancel: () => invoke("backup_cancel"),
        };
      },
      async open() {
        const { invoke } = await import("@tauri-apps/api/core");
        if (!(await invoke<boolean>("backup_open"))) return undefined;
        return {
          async read(length) {
            const parts: Uint8Array[] = [];
            for (let left = length; left > 0; ) {
              const part = new Uint8Array(await invoke<ArrayBuffer>("backup_read", { length: Math.min(left, CHUNK) }));
              if (!part.length) break;
              parts.push(part);
              left -= part.length;
            }
            return concat(parts);
          },
          close: () => invoke("backup_close"),
        };
      },
    }
  : {
      async create(name) {
        const parts: Uint8Array<ArrayBuffer>[] = [];
        return {
          write: async (bytes) => void parts.push(bytes.slice()),
          async finish() {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob(parts));
            link.download = name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
          },
          cancel: async () => void parts.splice(0),
        };
      },
      open: () =>
        new Promise((resolve) => {
          const input = Object.assign(document.createElement("input"), { type: "file" });
          input.addEventListener("cancel", () => resolve(undefined));
          input.addEventListener("change", () => resolve(input.files?.[0] && readBlob(input.files[0])));
          input.click();
        }),
    };
