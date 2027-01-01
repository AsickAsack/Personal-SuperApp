// 앱이 읽는 업데이트 안내(latest.json)를 만든다. 앱에 든 공개 키로 서명을 먼저 확인해, 설치되지 않을 릴리스를 내지 않는다.
// 실행: node scripts/latest.mjs <설치 파일> <서명(.sig 내용)> <받을 주소> > latest.json
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";

const [installer, signature, url] = process.argv.slice(2);
const { version, plugins } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const lines = (base64) => Buffer.from(base64, "base64").toString("utf8").split("\n");
const fail = (why) => {
  console.error(why);
  process.exit(1);
};

// minisign 형식: 종류(2) + 키 번호(8) + 키(32) 또는 서명(64)
const key = Buffer.from(lines(plugins.updater.pubkey)[1], "base64");
const [, signed, trusted, global] = lines(signature);
const sig = Buffer.from(signed, "base64");
const publicKey = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: key.subarray(10).toString("base64url") }, format: "jwk" });
const comment = trusted.replace("trusted comment: ", "");

if (!key.subarray(2, 10).equals(sig.subarray(2, 10))) fail("앱에 든 공개 키와 짝이 다른 키로 서명했다");
if (!verify(null, createHash("blake2b512").update(readFileSync(installer)).digest(), publicKey, sig.subarray(10))) fail("서명이 이 설치 파일의 것이 아니다");
if (!verify(null, Buffer.concat([sig.subarray(10), Buffer.from(comment)]), publicKey, Buffer.from(global, "base64"))) fail("서명에 적힌 버전이 바뀌었다");
if (!comment.split("\t").some((part) => part.endsWith(`:${version}`))) fail(`서명에 적힌 버전이 ${version}이 아니다: ${comment}`);

console.log(JSON.stringify({ version, notes: releaseNotes(version), pub_date: new Date().toISOString(), platforms: { "windows-x86_64": { signature, url } } }, null, 2));

/** CHANGELOG.md에서 이 버전의 내용 */
function releaseNotes(version) {
  const section = readFileSync("CHANGELOG.md", "utf8").split(/^## /m).find((part) => part.split("\n")[0].trim() === version);
  if (!section) fail(`CHANGELOG.md에 ${version}이 없다`);
  return section.slice(section.indexOf("\n")).trim();
}
