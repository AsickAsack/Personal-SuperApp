import { useCallback, useEffect, useState } from "react";
import { useRepos } from "./context";

/**
 * 첨부 파일 주소("superapp-file:<id>")를 화면에 그릴 주소로 바꾼다.
 * 다른 기기에서 넣은 파일을 아직 받지 못했으면 failed가 되고, 서버와 다시 맞으면 저절로 다시 읽는다.
 */
export function useFileUrl(file: string | undefined) {
  const { files, sync } = useRepos();
  const [state, setState] = useState<{ file: string; url?: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!file) return;
    let live = true;
    files.resolve(file).then((url) => live && setState({ file, url }), () => live && setState({ file }));
    return () => void (live = false);
  }, [file, files, attempt]);

  const current = state?.file === file ? state : undefined;
  const failed = !!current && !current.url;
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    if (failed) return sync.subscribe(() => sync.status().phase === "synced" && retry());
  }, [failed, sync, retry]);
  return { url: current?.url, failed, retry };
}
