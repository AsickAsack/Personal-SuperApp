/** 백업 파일을 담을 곳. 사진이 많으면 메모리에 다 올릴 수 없으므로 조금씩 읽고 쓴다. */
export interface BackupWriter {
  write(bytes: Uint8Array): Promise<void>;
  finish(): Promise<void>;
  /** 쓰다 만 것을 버린다. */
  cancel(): Promise<void>;
}
export interface BackupReader {
  /** 이어서 length만큼 읽는다. 짧으면 파일의 끝이다. */
  read(length: number): Promise<Uint8Array>;
  close(): Promise<void>;
}
/** 파일을 고르지 않고 닫으면 undefined */
export interface BackupFiles {
  create(name: string): Promise<BackupWriter | undefined>;
  open(): Promise<BackupReader | undefined>;
}

export function readBlob(blob: Blob): BackupReader {
  let at = 0;
  return {
    read: async (length) => new Uint8Array(await blob.slice(at, (at += length)).arrayBuffer()),
    close: async () => {},
  };
}

export function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
