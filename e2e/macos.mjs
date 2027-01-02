// 만든 맥 앱을 설치해 켜고, 옛 버전이 앱 안에서 새 버전으로 바뀌는지 본다. .github/workflows/build.yml의 macos-test가 돌린다.
// 주의: 이 기계의 앱과 데이터를 지운다. 빌려 쓰는 시험 기계에서만 돌린다.
// 실행: node e2e/macos.mjs <스크린샷 폴더> <새 버전 .dmg> <옛 버전 .app.tar.gz>   (update/에 latest.json과 새 버전 파일)
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";

const [shots, dmg, old] = process.argv.slice(2);
const { version, productName, identifier } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const data = `${homedir()}/Library/Application Support/${identifier}`;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const sh = (command, ...args) => execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 90000 }).trim();
const shot = (name) => sh("screencapture", "-x", `${shots}/${name}.png`);

/** 화면 읽기 기능으로 앱의 단추와 링크(주 메뉴)를 찾는다. */
const jxa = (body) =>
  sh(
    "osascript", "-l", "JavaScript", "-e",
    `const app = Application("System Events").processes.whose({ bundleIdentifier: "${identifier}" })[0];
     function* walk(element) { let children = []; try { children = element.uiElements(); } catch {} for (const child of children) { yield child; yield* walk(child); } }
     const label = (e) => { for (const get of ["name", "description", "value"]) { try { const text = e[get](); if (typeof text === "string" && text.trim() && !["button", "group", "text"].includes(text)) return text.trim(); } catch {} } return ""; };
     const role = (e) => { try { return e.role(); } catch { return ""; } };
     ${body}`,
  );
async function button(name, { press = false, starts = false, timeout = 60000 } = {}) {
  const until = Date.now() + timeout;
  for (;;) {
    let seen;
    try {
      seen = jxa(`const names = []; let found = false;
        for (const e of walk(app)) { if (!["AXButton", "AXLink", "AXCheckBox"].includes(role(e))) continue; const text = label(e); names.push(text); if (${starts ? `text.startsWith(${JSON.stringify(name)})` : `text === ${JSON.stringify(name)}`}) { found = true; ${press ? 'e.actions.byName("AXPress").perform();' : ""} break; } }
        found ? "FOUND" : names.join(" | ");`);
    } catch (e) {
      seen = e.stderr || e.message;
    }
    if (seen === "FOUND") return;
    assert.ok(Date.now() < until, `"${name}" 단추가 없다. 보이는 것: ${seen}`);
    await sleep(1000);
  }
}
const pressStarting = (start) => button(start, { press: true, starts: true });
const press = (name, options) => button(name, { press: true, ...options });
const type = (text) => sh("osascript", "-e", `tell application "System Events" to keystroke "${text}"`);

const key = (code) => sh("osascript", "-e", `tell application "System Events" to key code ${code}`);
/** 저장·열기 창에서 ⇧⌘G로 경로를 친다. */
async function answer(path) {
  sh("osascript", "-e", 'tell application "System Events" to keystroke "g" using {command down, shift down}');
  await sleep(1500);
  type(path);
  await sleep(1500);
  key(36);
  await sleep(1500);
}

const pid = () => {
  try {
    return sh("pgrep", "-x", "superapp");
  } catch {
    return "";
  }
};
const appPath = () => {
  const found = readdirSync("/Applications").filter((name) => existsSync(`/Applications/${name}/Contents/MacOS/superapp`));
  assert.equal(found.length, 1, `설치된 앱: ${found.join(", ")}`);
  return `/Applications/${found[0]}`;
};
const installedVersion = () => sh("plutil", "-extract", "CFBundleShortVersionString", "raw", `${appPath()}/Contents/Info.plist`);
const titles = () => sh("sqlite3", `${data}/superapp.db`, "SELECT title FROM notes WHERE deleted = 0 ORDER BY created_at").split("\n");
const launch = () => sh("open", "-a", appPath());
async function quit() {
  sh("osascript", "-e", `tell application id "${identifier}" to quit`);
  for (let i = 0; pid(); i++) {
    assert.ok(i < 40, "앱이 꺼지지 않는다");
    await sleep(250);
  }
}
/** 제목 칸은 새 페이지를 만들면 바로 입력을 받는다. */
async function write(title) {
  await press("새 페이지");
  await sleep(1500);
  type(title);
}
function reset() {
  for (const name of readdirSync("/Applications")) if (existsSync(`/Applications/${name}/Contents/MacOS/superapp`)) rmSync(`/Applications/${name}`, { recursive: true });
  rmSync(data, { recursive: true, force: true });
}

const steps = {
  async "dmg에서 설치한 앱의 서명이 온전하고, 인텔과 애플 칩을 모두 지원한다"() {
    reset();
    const volume = sh("hdiutil", "attach", "-nobrowse", dmg).split("\t").at(-1).trim();
    sh("cp", "-R", `${volume}/${productName}.app`, "/Applications/");
    sh("hdiutil", "detach", volume);
    sh("codesign", "--verify", "--deep", "--strict", appPath());
    assert.deepEqual(sh("lipo", "-archs", `${appPath()}/Contents/MacOS/superapp`).split(" ").sort(), ["arm64", "x86_64"]);
    assert.equal(installedVersion(), version);
  },
  async "쓰자마자 종료해도 남아 있다"() {
    launch();
    await write("first note");
    await quit();
    assert.deepEqual(titles(), ["first note"]);
    launch();
    await press("first note");
    await sleep(1000);
    shot("1-맥");
    await quit();
  },
  async "리뷰의 지도를 받는다"() {
    launch();
    await press("리뷰");
    await press("첫 맛집 기록하기");
    await sleep(1000);
    await press("지도에 핀 찍기");
    const read = () => jxa('const texts = []; for (const e of walk(app)) { const text = label(e); if (text) texts.push(text); } texts.join(" | ");');
    await sleep(15000);
    // 지도는 창의 맨 아래에 있어 보이게 올린다.
    jxa('for (const e of walk(app)) if (label(e) === "가게가 있는 곳을 누르세요.") { try { e.actions.byName("AXScrollToVisible").perform(); } catch {} break; }');
    await sleep(5000);
    shot("4-지도");
    const texts = read();
    // 출처 표시는 지도 정보를 실제로 받아야 나온다.
    assert.ok(texts.includes("OpenStreetMap"), texts);
    assert.ok(!/지도를 (받지|그릴)/.test(texts), texts);
    // 처음에 그림이 회색으로 남는 일이 있었다. 건드린 뒤의 모습도 남겨 사람이 본다.
    await press("Zoom in", { timeout: 5000 }).catch(() => {});
    await sleep(4000);
    shot("5-지도 확대");
    // 앱은 마지막에 보던 화면을 기억한다. 다음 시험이 메모에서 시작하게 돌려 둔다.
    await press("취소");
    await press("메모");
    await button("새 페이지");
    await quit();
  },
  async "백업을 파일로 저장하고 다시 연다"() {
    launch();
    await press("설정");
    await pressStarting("백업: ");
    await press("백업 파일에 비밀번호 걸기");
    await press("백업 파일 만들기");
    await sleep(3000);
    shot("6-저장 창");
    // 저장 창이 처음 여는 곳 대신 정한 폴더에 저장한다.
    rmSync("/tmp/backup", { recursive: true, force: true });
    mkdirSync("/tmp/backup");
    await answer("/tmp/backup");
    key(36);
    const files = () => readdirSync("/tmp/backup");
    for (let i = 0; !files().some((name) => name.endsWith(".dovle")); i++) {
      if (i === 20) shot("6-저장하지 못함");
      assert.ok(i < 20, `백업 파일이 없다: ${files()}`);
      await sleep(500);
    }
    assert.equal(files().length, 1);
    // 키 입력으로는 한글 이름을 칠 수 없다.
    renameSync(`/tmp/backup/${files()[0]}`, "/tmp/backup/first.dovle");
    await press("백업 파일 고르기");
    await sleep(3000);
    await answer("/tmp/backup/first.dovle");
    key(36);
    await button("취소", { timeout: 20000 });
    shot("7-되살리기");
    await press("취소");
    await press("닫기");
    await quit();
  },
  async "옛 버전이 앱 안에서 새 버전으로 바뀌고, 직전까지 쓴 글이 남는다"() {
    reset();
    sh("tar", "-xzf", old, "-C", "/Applications");
    // 화면을 읽는 동안 이 프로세스가 멈추므로 서버는 따로 띄운다.
    server = spawn("python3", ["-m", "http.server", "8787", "--bind", "127.0.0.1", "--directory", "update"], { stdio: "inherit" });
    await sleep(1500);
    launch();
    await button("설정: 새 버전", { timeout: 40000 }).catch(async (e) => {
      // 왜 못 찾았는지 창에 나온 말을 남긴다.
      await press("설정");
      await press("업데이트: 버전 0.0.1");
      await sleep(18000);
      console.log("확인 창:", jxa('const texts = []; for (const e of walk(app)) if (role(e) === "AXStaticText") texts.push(label(e)); texts.join(" | ");'));
      throw e;
    });
    await write("before update");
    await press("설정: 새 버전");
    await press(`업데이트: 새 버전 ${version}`);
    const before = pid();
    await sleep(1000);
    shot("2-업데이트");
    await press("업데이트하고 다시 켜기");
    for (let i = 0; !pid() || pid() === before; i++) {
      assert.ok(i < 120, "새 앱이 켜지지 않는다");
      await sleep(500);
    }
    await press("설정");
    await button(`업데이트: 버전 ${version}`);
    await press("닫기");
    await sleep(1000);
    await button("before update");
    shot("3-업데이트한 뒤");
    assert.equal(installedVersion(), version);
    sh("codesign", "--verify", "--deep", "--strict", appPath());
    await quit();
  },
};

let server;
let failed = 0;
for (const [name, run] of Object.entries(steps)) {
  try {
    await run();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    const message = `${e.message}\n${e.stderr ?? ""}`.slice(0, 1500);
    console.log("FAIL", name, "\n", message);
    console.log(`::error title=${name}::${message.replaceAll("\n", "%0A")}`);
    try {
      shot(`실패-${failed}`);
      if (pid()) sh("kill", "-9", pid());
    } catch {}
  }
}
server?.kill();
process.exit(failed ? 1 : 0);
