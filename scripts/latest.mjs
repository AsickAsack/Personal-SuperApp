// 앱이 읽는 업데이트 안내(latest.json)를 만든다. 앱에 든 공개 키로 서명을 먼저 확인해, 설치되지 않을 릴리스를 내지 않는다.
// 실행: node scripts/latest.mjs <릴리스 파일 폴더> <서명 JSON> <받을 주소의 앞부분> > latest.json
// 서명 JSON: {"windows": .sig 내용, "macos": .sig 내용}
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const [folder, json, base] = process.argv.slice(2);
const signatures = JSON.parse(json);
const { version, plugins } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const lines = (base64) => Buffer.from(base64, "base64").toString("utf8").split("\n");
const fail = (why) => {
  console.error(why);
  process.exit(1);
};

const windows = signed("-setup.exe", signatures.windows);
const macos = signed(".app.tar.gz", signatures.macos);
const latest = {
  version,
  notes: releaseNotes(version),
  pub_date: new Date().toISOString(),
  platforms: { "windows-x86_64": windows, "darwin-aarch64": macos, "darwin-x86_64": macos },
  // 안드로이드 앱은 이 주소를 브라우저로 연다(src/app/update/updater.ts). 서명은 APK 안에 있다.
  android: { url: address(find(".apk")) },
};
console.log(JSON.stringify(latest, null, 2));

function find(ending) {
  const names = readdirSync(folder).filter((name) => name.endsWith(ending) && !name.endsWith("-unsigned.apk"));
  if (names.length !== 1) fail(`${ending}로 끝나는 파일이 하나여야 한다: ${names.join(", ") || "없음"}`);
  if (!names[0].includes(`_${version}_`)) fail(`${names[0]}은 ${version}이 아니다`);
  return names[0];
}
function address(name) {
  return `${base}/${name}`;
}

/** 서명이 이 파일과 이 버전의 것인지 본다. minisign 형식: 종류(2) + 키 번호(8) + 키(32) 또는 서명(64) */
function signed(ending, signature) {
  const name = find(ending);
  const key = Buffer.from(lines(plugins.updater.pubkey)[1], "base64");
  const [, body, trusted, global] = lines(signature);
  const sig = Buffer.from(body, "base64");
  const publicKey = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: key.subarray(10).toString("base64url") }, format: "jwk" });
  const comment = trusted.replace("trusted comment: ", "");
  const digest = createHash("blake2b512").update(readFileSync(`${folder}/${name}`)).digest();

  if (!key.subarray(2, 10).equals(sig.subarray(2, 10))) fail("앱에 든 공개 키와 짝이 다른 키로 서명했다");
  if (!verify(null, digest, publicKey, sig.subarray(10))) fail(`서명이 ${name}의 것이 아니다`);
  if (!verify(null, Buffer.concat([sig.subarray(10), Buffer.from(comment)]), publicKey, Buffer.from(global, "base64"))) fail("서명에 적힌 버전이 바뀌었다");
  if (!comment.split("\t").some((part) => part.endsWith(`:${version}`))) fail(`서명에 적힌 버전이 ${version}이 아니다: ${comment}`);
  return { signature, url: address(name) };
}

/** CHANGELOG.md에서 이 버전의 내용 */
function releaseNotes(version) {
  const section = readFileSync("CHANGELOG.md", "utf8").split(/^## /m).find((part) => part.split("\n")[0].trim() === version);
  if (!section) fail(`CHANGELOG.md에 ${version}이 없다`);
  return section.slice(section.indexOf("\n")).trim();
}
