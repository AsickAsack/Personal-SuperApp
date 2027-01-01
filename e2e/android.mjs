// 에뮬레이터에서 출시용 APK를 켜 보고, 옛 버전이 새 버전을 알리는지와 덮어 설치해도 데이터가 남는지 본다.
// 출시용 앱은 웹뷰 원격 디버깅이 꺼져 있어 화면 읽기 기능(uiautomator)으로 본다. .github/workflows/build.yml의 android-test가 돌린다.
// 실행: node e2e/android.mjs <스크린샷 폴더> <옛 버전.apk> <새 버전.apk>
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";

const [shots, old, next] = process.argv.slice(2);
const { version, identifier } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const adb = (...args) => execFileSync("adb", args, { maxBuffer: 1 << 26, timeout: 120000 });
const shell = (command) => adb("shell", command).toString().trim();
const shot = (name) => writeFileSync(`${shots}/${name}.png`, adb("exec-out", "screencap", "-p"));

/** 지금 화면에 있는 것들의 글자와 가운데 좌표 */
function screen() {
  shell("rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml");
  const xml = shell("cat /sdcard/ui.xml");
  const unescape = (text) => text.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
  return [...xml.matchAll(/<node [^>]*>/g)].flatMap(([node]) => {
    const get = (name) => unescape(node.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? "");
    const [left, top, right, bottom] = (get("bounds").match(/-?\d+/g) ?? []).map(Number);
    if (!(right > left && bottom > top)) return [];
    return [{ text: (get("text") || get("content-desc")).trim(), clickable: get("clickable") === "true", x: (left + right) >> 1, y: (top + bottom) >> 1 }];
  });
}
async function see(text, timeout = 90000) {
  const until = Date.now() + timeout;
  for (;;) {
    let nodes = [];
    try {
      nodes = screen();
    } catch {
      // 화면이 움직이는 동안에는 읽지 못한다.
    }
    const same = nodes.filter((node) => node.text === text);
    if (same.length) return same.find((node) => node.clickable) ?? same[0];
    assert.ok(Date.now() < until, `"${text}"가 화면에 없다. 보이는 것: ${nodes.map((n) => n.text).filter(Boolean).join(" | ")}`);
    await sleep(1000);
  }
}
async function tap(text) {
  await see(text);
  await sleep(500); // 밀려 들어오는 중이면 멈춘 뒤의 자리를 누른다.
  const { x, y } = await see(text);
  shell(`input tap ${x} ${y}`);
  await sleep(800);
}
const launch = () => shell(`am start -W -n ${identifier}/.MainActivity`);

const steps = {
  async "옛 버전을 켜서 메모를 쓴다"() {
    adb("install", "-r", old);
    launch();
    await tap("새 페이지");
    await sleep(1500);
    shell("input text kept");
    await sleep(3000);
    shell("am force-stop " + identifier);
    launch();
    await see("kept");
    shot("1-옛 버전");
  },
  async "새 버전을 알리고, 누르면 APK 주소를 브라우저로 연다"() {
    await tap("사이드바 열기");
    await tap(`새 버전 ${version}`);
    await see("새 버전 받기");
    shot("2-새 버전 알림");
    shell("logcat -c");
    await tap("새 버전 받기");
    await sleep(2000);
    const log = shell("logcat -d | grep -i 'act=android.intent.action.VIEW' || true");
    assert.match(log, /10\.0\.2\.2/, `브라우저를 열지 않았다: ${log}`);
  },
  async "새 버전을 덮어 설치해도 메모가 남는다"() {
    adb("install", "-r", next);
    assert.match(shell(`dumpsys package ${identifier} | grep versionName`), new RegExp(`versionName=${version.replaceAll(".", "\\.")}$`, "m"));
    launch();
    await see("kept", 180000);
    await tap("사이드바 열기");
    await see(`버전 ${version}`);
    shot("3-새 버전");
  },
};

const server = createServer((_, res) => {
  const latest = { version, notes: "시험용 안내", platforms: {}, android: { url: "http://10.0.2.2:8787/app.apk" } };
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(latest));
}).listen(8787);
let failed = 0;
for (const [name, run] of Object.entries(steps)) {
  try {
    await run();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    const message = e.message.slice(0, 1500);
    console.log("FAIL", name, "\n", message);
    console.log(`::error title=${name}::${message.replaceAll("\n", "%0A")}`);
    try {
      shot(`실패-${failed}`);
      console.log(shell("logcat -d | grep -iE 'AndroidRuntime|RustStd|Tauri|chromium' | tail -30"));
    } catch {}
  }
}
server.close();
process.exit(failed ? 1 : 0);
