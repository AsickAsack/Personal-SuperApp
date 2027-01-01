// 서명 키를 GitHub에 올리지 않고 APK에 서명한다. APK 서명(v2, v3)은 압축 목록 바로 앞에 끼우는 덩어리 하나라서,
// 키가 있는 곳에서 서명해 그 덩어리만 떼어 보내고(extract), 공개하는 곳에서 같은 APK에 끼운다(apply).
// https://source.android.com/docs/security/features/apksigning/v2
// 실행: node scripts/apk-signature.mjs extract <서명 전.apk> <서명한.apk> > 서명
//       node scripts/apk-signature.mjs apply <서명 전.apk> <서명> <만들 파일.apk>
import { readFileSync, writeFileSync } from "node:fs";

/** 압축 목록(central directory)의 위치와, 그 위치가 적힌 곳 */
function directory(apk) {
  const end = apk.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (end < 0) throw new Error("APK가 아니다");
  return { start: apk.readUInt32LE(end + 16), pointer: end + 16 };
}

function apply(unsigned, block) {
  const { start, pointer } = directory(unsigned);
  const signed = Buffer.concat([unsigned.subarray(0, start), block, unsigned.subarray(start)]);
  signed.writeUInt32LE(start + block.length, pointer + block.length);
  return signed;
}

const [command, file, other, out] = process.argv.slice(2);
const unsigned = readFileSync(file);
if (command === "extract") {
  const signed = readFileSync(other);
  const block = signed.subarray(directory(unsigned).start, directory(signed).start);
  if (!apply(unsigned, block).equals(signed)) throw new Error("서명하면서 APK의 다른 부분도 바뀌었다");
  process.stdout.write(block.toString("base64"));
} else if (command === "apply") {
  writeFileSync(out, apply(unsigned, Buffer.from(other, "base64")));
} else throw new Error("extract나 apply를 적는다");
