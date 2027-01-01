// 설치한 윈도우 앱을 실제로 켜서 시험한다. build 워크플로가 설치 파일을 만든 뒤 돌린다.
// 실행: node e2e/windows.mjs <superapp.exe 경로> <스크린샷 폴더>
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "playwright-core";

const [exe, shots] = process.argv.slice(2);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const powershell = (script) => execFileSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" }).trim();
const running = () => Number(powershell("@(Get-Process superapp -ErrorAction SilentlyContinue).Count"));
const errors = [];
let browser;
let page;

const start = () =>
  spawn(exe, { detached: true, stdio: "ignore", env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9222" } }).unref();

async function launch() {
  start();
  for (let i = 0; ; i++) {
    try {
      browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
      page = browser.contexts()[0].pages()[0];
      if (page) break;
    } catch (e) {
      if (i > 60) throw e;
    }
    await sleep(500);
  }
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.getByRole("navigation", { name: "주 메뉴" }).filter({ visible: true }).waitFor({ timeout: 30000 });
}
/** 창의 닫기 단추를 누른 것과 같다. 강제 종료가 아니다. */
async function close() {
  powershell("(Get-Process superapp).CloseMainWindow() | Out-Null");
  for (let i = 0; running(); i++) {
    assert.ok(i < 20, "창이 닫히지 않는다");
    await sleep(300);
  }
  await browser.close().catch(() => {});
}
/** 진짜 마우스로 끈다. 윈도우의 끌어 놓기까지 거친다. */
async function realDrag(from, to) {
  await page.evaluate(() => {
    window.__at = undefined;
    window.addEventListener("mousemove", (e) => (window.__at = { x: e.screenX - e.clientX, y: e.screenY - e.clientY, scale: devicePixelRatio }), true);
  });
  const user32 = `$m = Add-Type -PassThru -Name M -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, int e);';`;
  const move = (x, y) => `$m::SetCursorPos(${Math.round(x)}, ${Math.round(y)}) | Out-Null; $m::mouse_event(1, 1, 0, 0, 0); Start-Sleep -Milliseconds 60;`;
  const frame = JSON.parse(await page.evaluate(() => JSON.stringify({ x: screenX + innerWidth / 2, y: screenY + innerHeight / 2 })));
  powershell(user32 + move(frame.x, frame.y) + move(frame.x + 5, frame.y + 5));
  const at = await page.evaluate(() => window.__at);
  assert.ok(at, "마우스가 앱에 닿지 않는다");
  const px = (p) => [(p.x + at.x) * at.scale, (p.y + at.y) * at.scale];
  const [a, b] = [px(from), px(to)];
  let script = user32 + move(...a) + "$m::mouse_event(2, 0, 0, 0, 0); Start-Sleep -Milliseconds 150;";
  for (let i = 1; i <= 12; i++) script += move(a[0] + ((b[0] - a[0]) * i) / 12, a[1] + ((b[1] - a[1]) * i) / 12);
  powershell(`${script} Start-Sleep -Milliseconds 200; $m::mouse_event(4, 0, 0, 0, 0);`);
  await sleep(400);
}
async function typeHangul(text) {
  const cdp = await page.context().newCDPSession(page);
  for (const ch of text) {
    const code = ch.charCodeAt(0) - 0xac00;
    const steps = code >= 0 && code < 11172 ? ["ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(code / 588)], String.fromCharCode(0xac00 + code - (code % 28)), ch] : [];
    for (const step of steps) await cdp.send("Input.imeSetComposition", { text: step, selectionStart: step.length, selectionEnd: step.length });
    await cdp.send("Input.insertText", { text: ch });
  }
  await cdp.detach();
}
const go = (hash) => page.evaluate((h) => void (location.hash = h), hash);
const button = (name) => page.getByRole("button", { name, exact: true });
const shot = async (name) => {
  await sleep(300);
  await page.screenshot({ path: `${shots}/${name}.png` });
};
const title = () => page.getByLabel("제목", { exact: true });
const lines = () => page.locator(".bn-editor .bn-inline-content").allTextContents();

const steps = {
  async "앱이 켜지고 저장소가 열린다"() {
    await launch();
    console.log("WebView2", browser.version());
  },
  async "메모: 한글 입력, / 메뉴, 이미지"() {
    await go("#/notes");
    await page.getByRole("main").getByRole("button", { name: "새 페이지" }).click();
    await title().click();
    await typeHangul("회의록");
    await page.keyboard.press("Enter");
    await typeHangul("닭볶음탕 먹고 회의");
    await page.keyboard.press("Enter");
    await typeHangul("둘째 줄");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/");
    await typeHangul("이미지");
    await page.locator(".bn-suggestion-menu").waitFor();
    await sleep(200);
    await page.keyboard.press("Enter");
    await page.locator(".bn-panel input[type=file]").setInputFiles({ name: "점.png", mimeType: "image/png", buffer: PNG });
    const image = page.locator(".bn-editor img[src^='blob:']");
    await image.waitFor();
    assert.equal(await image.evaluate((e) => e.decode().then(() => e.naturalWidth)), 1);
    assert.equal(await title().inputValue(), "회의록");
    assert.deepEqual((await lines()).slice(0, 2), ["닭볶음탕 먹고 회의", "둘째 줄"]);
  },
  async "메모: 진짜 마우스로 블록을 끌어 옮긴다"() {
    const first = page.locator(".bn-editor [data-content-type=paragraph]").first();
    await first.hover();
    const handle = await page.locator(".bn-side-menu [draggable=true]").boundingBox();
    const second = await page.locator(".bn-editor [data-content-type=paragraph]").nth(1).boundingBox();
    await realDrag({ x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }, { x: second.x + 60, y: second.y + second.height - 3 });
    await shot("1-메모");
    assert.deepEqual((await lines()).slice(0, 2), ["둘째 줄", "닭볶음탕 먹고 회의"]);
  },
  async "쓰자마자 창을 닫아도 남아 있고, 다시 켜면 이미지도 보인다"() {
    await page.locator(".bn-editor [data-content-type=paragraph]").first().click();
    await page.keyboard.press("End");
    await typeHangul(" 끝까지");
    await close();
    await launch();
    await page.locator(".bn-editor img[src^='blob:']").waitFor();
    assert.equal((await lines())[0], "둘째 줄 끝까지");
  },
  async "두 번 실행해도 창은 하나다"() {
    start();
    await sleep(2500);
    assert.equal(running(), 1);
  },
  async "캘린더: 일정을 만든다"() {
    await go("#/calendar/month");
    await button("새 일정").click();
    await page.getByPlaceholder("일정 제목").fill("치과");
    await button("저장").click();
    await page.locator("button[data-event]").filter({ hasText: "치과" }).first().waitFor();
    await shot("2-캘린더");
  },
  async "프로젝트: 작업을 만든다"() {
    await go("#/projects");
    await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).click();
    await page.getByLabel("프로젝트 이름").fill("이사");
    await button("만들기").click();
    await page.getByPlaceholder("+ 작업 추가").first().fill("견적 받기");
    await page.keyboard.press("Enter");
    await page.locator("[data-item]").first().waitFor();
    await shot("3-프로젝트");
  },
  async "가계부: 계좌와 지출을 적는다"() {
    await go("#/ledger/summary");
    await button("통장 추가").click();
    await page.fill("#ac-name", "국민은행");
    await page.fill("#ac-open", "100만");
    await button("저장").click();
    await button("내역 추가").first().click();
    await page.fill("#tx-amount", "3만5000");
    await page.fill("#tx-payee", "이마트");
    await page.click("#tx-account");
    await page.getByRole("option", { name: "국민은행" }).click();
    await button("저장").click();
    await page.getByRole("main").getByText("965,000").first().waitFor();
    await shot("4-가계부");
  },
  async "전체 검색이 모든 기능에서 찾는다"() {
    for (const [query, label] of [["회의", "메모"], ["치과", "캘린더"], ["견적", "프로젝트"], ["이마트", "가계부"]]) {
      await page.keyboard.press("Control+k");
      await page.getByPlaceholder("제목과 본문에서 찾기").fill(query);
      await page.locator("[cmdk-group-heading]").getByText(label, { exact: true }).waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
    }
  },
  async "콘솔 오류가 없다"() {
    assert.deepEqual([...new Set(errors)], []);
  },
};

let failed = 0;
for (const [name, run] of Object.entries(steps)) {
  try {
    await run();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    const message = e.message.split("\n").slice(0, 14).join("\n");
    console.log("FAIL", name, "\n", message);
    console.log(`::error title=${name}::${message.replaceAll("\n", "%0A")}`);
    await page?.screenshot({ path: `${shots}/실패-${failed}.png` }).catch(() => {});
    if (!page) break;
  }
}
powershell("Stop-Process -Name superapp -Force -ErrorAction SilentlyContinue");
process.exit(failed ? 1 : 0);
