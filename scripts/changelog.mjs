// CHANGELOG.md를 읽는다. 릴리스 페이지에는 마크다운 그대로, 앱의 업데이트 창에는 기호 없는 글로 보낸다.
// 실행: node scripts/changelog.mjs <버전>   (그 버전의 마크다운)
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** 버전마다 [제목, 마크다운] */
export const sections = () =>
  readFileSync("CHANGELOG.md", "utf8")
    .split(/^## /m)
    .slice(1)
    .map((part) => [part.split("\n")[0].trim(), part.slice(part.indexOf("\n")).trim()]);

export function releaseNotes(version) {
  const found = sections().find(([title]) => title === version);
  if (!found) throw new Error(`CHANGELOG.md에 ${version}이 없다`);
  return found[1];
}

/** 0.7.0까지의 앱은 받은 글을 그대로 보여 준다. 거기서도 읽기 좋게 기호를 뺀다. 새 앱은 src/app/update/notes.ts가 다시 나눈다. */
export const plainNotes = (markdown) => markdown.replace(/^### /gm, "").replace(/^- /gm, "• ");

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) console.log(releaseNotes(process.argv[2]));
