// 설치한 윈도우 앱을 실제로 켜서 시험한다. build 워크플로가 설치 파일을 만든 뒤 돌린다.
// 실행: node e2e/windows.mjs <스크린샷 폴더> [fresh|seed|upgraded|update]
// fresh: 빈 저장소에서 모든 기능. seed: 예전 버전으로 데이터를 적어 둔다. upgraded: 덮어 설치한 뒤 그 데이터가 그대로인지 본다.
// update: 옛 버전에서 앱 안 업데이트를 누른다. 받을 파일은 update 폴더에 둔다.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright-core";

const [shots, mode = "fresh"] = process.argv.slice(2);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const powershell = (script) => execFileSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" }).trim();
/** 설치된 앱들. 이름이 바뀌어도 실행 파일 이름으로 찾는다. */
const installed = () =>
  powershell(
    "[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object MainBinaryName -eq 'superapp.exe' | ForEach-Object { $_.DisplayName + '|' + $_.InstallLocation }",
  )
    .split(/\r?\n/)
    .map((line) => line.split("|"))
    .map(([name, folder]) => ({ name, folder: folder.replaceAll('"', "") }));
/** 설치가 하나뿐이고, 바탕 화면과 시작 메뉴에 지금 이름의 바로가기만 있는지 본다. 이름을 바꾼 뒤에도 그래야 한다. */
function checkInstall() {
  const { productName } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
  assert.deepEqual(installed().map((app) => app.name), [productName]);
  const links = powershell(
    "[Console]::OutputEncoding = [Text.Encoding]::UTF8; $shell = New-Object -ComObject WScript.Shell; foreach ($place in 'Desktop', 'Programs') { Get-ChildItem ([Environment]::GetFolderPath($place)) -Filter *.lnk | Where-Object { $shell.CreateShortcut($_.FullName).TargetPath -like '*\\superapp.exe' } | ForEach-Object { $place + '|' + $_.BaseName } }",
  );
  assert.deepEqual(links.split(/\r?\n/), [`Desktop|${productName}`, `Programs|${productName}`]);
}
const pid = () => Number(powershell("(Get-Process superapp -ErrorAction SilentlyContinue | Select-Object -First 1).Id"));
const running = () => Number(powershell("@(Get-Process superapp -ErrorAction SilentlyContinue).Count"));
const errors = [];
let browser;
let page;

// 시험 기계에는 그래픽 카드가 없어 지도(WebGL)를 소프트웨어로 그리게 한다.
const start = () =>
  spawn(`${installed()[0].folder}\\superapp.exe`, { detached: true, stdio: "ignore", env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9222 --enable-unsafe-swiftshader" } }).unref();

async function launch() {
  start();
  await connect();
}
/** 켜진 앱에 붙어 첫 화면을 기다린다. */
async function connect() {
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
/** 설정 창의 항목을 연다. name은 이름과 지금 상태("업데이트: 버전 1.0.0") */
async function openSettings(name) {
  await page.getByRole("button", { name: /^설정/ }).click();
  await page.getByRole("navigation", { name: "설정 항목" }).getByRole("button", { name }).click();
}
const shot = async (name) => {
  await sleep(300);
  await page.screenshot({ path: `${shots}/${name}.png` });
};
const title = () => page.getByLabel("제목", { exact: true });
const lines = () => page.locator(".bn-editor .bn-inline-content").allTextContents();

async function search(query) {
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("제목과 본문에서 찾기").fill(query);
}
async function closeSearch() {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
}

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
  async "프로젝트: 하위의 하위 작업이 다시 켜도 남는다"() {
    const row = (title) => page.locator(`[data-item]:has(input[value="${title}"])`);
    for (const [parent, title] of [["견적 받기", "업체 찾기"], ["업체 찾기", "전화하기"]]) {
      await row(parent).hover();
      await button(`${parent}에 하위 작업 추가`).click();
      await page.keyboard.type(title);
      await page.keyboard.press("Enter");
      await row(title).waitFor();
    }
    await shot("3-하위 작업");
    await close();
    await launch();
    await page.getByPlaceholder("작업 검색").fill("전화"); // 찾으면 저절로 펼쳐진다
    await row("전화하기").waitFor();
    assert.equal(await row("전화하기").getAttribute("data-depth"), "2");
    await page.getByPlaceholder("작업 검색").fill("");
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
    // 오늘 시작하는 고정 내역은 바로 한 건 기록된다.
    await go("#/ledger/recurring");
    await button("고정 내역 추가").click();
    await page.fill("#rc-name", "넷플릭스");
    await page.fill("#rc-amount", "17000");
    await page.click("#rc-account");
    await page.getByRole("option", { name: "국민은행" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^(저장|추가)$/ }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await go("#/ledger/summary");
    await page.getByRole("main").getByText("948,000").first().waitFor();
    await shot("4-가계부");
  },
  async "리뷰: 실제 지도를 받아 핀을 찍는다"() {
    await go("#/reviews/food");
    await button("첫 맛집 기록하기").click();
    await page.fill("#food-name", "어느국밥");
    await button("지도에 핀 찍기").click();
    const map = page.getByRole("dialog").getByRole("group", { name: "핀 찍을 지도" });
    // 출처 표시는 지도 정보를 실제로 받아야 나온다.
    await map.getByText("OpenStreetMap").waitFor({ state: "attached", timeout: 30000 });
    await sleep(5000);
    await map.locator("canvas").click({ position: { x: 150, y: 120 } });
    await map.getByRole("button", { name: "어느국밥" }).waitFor();
    await map.scrollIntoViewIfNeeded();
    await shot("11-지도");
    await button("저장").click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.getByRole("main").getByRole("heading", { name: "어느국밥" }).waitFor();
  },
  async "리뷰: 실제 페이지 링크에서 썸네일을 받고, 다시 켜도 남는다"() {
    await go("#/reviews/game");
    await button("첫 게임 기록하기").click();
    await page.fill("#work-title", "어느 게임");
    const link = page.locator("#work-cover-link");
    const take = page.getByRole("dialog").getByRole("button", { name: "가져오기" });
    // 사이트마다 막는 방식이 달라 결과를 적어 두고, 스팀만 꼭 되어야 한다. 마지막 것이 저장된다.
    const results = {};
    for (const [site, url] of [
      ["넷플릭스", "https://www.netflix.com/title/81040344"],
      ["교보문고", "https://product.kyobobook.co.kr/detail/S000000610612"],
      ["구글 플레이", "https://play.google.com/store/apps/details?id=com.supercell.clashofclans"],
      ["스팀", "https://store.steampowered.com/app/620/Portal_2/"],
    ]) {
      await link.fill(url);
      await take.click();
      await page.waitForFunction(() => !document.querySelector("[role=dialog] .animate-spin"), undefined, { timeout: 45000 });
      // 받으면 링크 칸이 비고, 못 받으면 남는다.
      results[site] = (await link.inputValue()) === "";
    }
    console.log("썸네일 링크:", JSON.stringify(results));
    assert.ok(results["스팀"], "스팀 상점 링크에서 받지 못했다");
    await shot("12-썸네일");
    await button("저장").click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    const saved = await page.evaluate(() => location.hash);
    await close();
    await launch();
    await go(saved);
    const cover = page.getByRole("main").locator("article img").first();
    await cover.waitFor();
    assert.ok((await cover.evaluate((e) => e.decode().then(() => e.naturalWidth))) > 100);
    await shot("13-리뷰");
  },
  async "전체 검색이 모든 기능에서 찾는다"() {
    for (const [query, label] of [["회의", "메모"], ["치과", "캘린더"], ["견적", "프로젝트"], ["이마트", "가계부"]]) {
      await search(query);
      await page.locator("[cmdk-group-heading]").getByText(label, { exact: true }).waitFor();
      await closeSearch();
    }
  },
  async "메모 그룹: 비밀번호로 잠그면 가려지고, 다시 켜도 잠겨 있다"() {
    await go("#/notes");
    await page.getByRole("complementary").getByRole("button", { name: "새 그룹" }).click();
    await page.getByLabel("그룹 이름").fill("일기");
    await page.getByRole("dialog").getByRole("button", { name: "노을", exact: true }).click();
    await button("만들기").click();
    // 그룹이 열리기 전에는 메모 첫 화면의 "새 페이지"가 눌려 그룹 밖에 만들어진다.
    await button("비밀번호 걸기").waitFor();
    await page.getByRole("main").getByRole("button", { name: "새 페이지" }).click();
    await title().fill("비밀 이야기");
    await page.getByText("저장됨").waitFor();
    const secret = await page.evaluate(() => location.hash);
    await page.getByRole("complementary").getByRole("button", { name: "일기", exact: true }).click();
    await shot("5-메모 그룹");
    await button("비밀번호 걸기").click();
    await page.getByLabel("새 비밀번호").fill("1234");
    await page.getByLabel("한 번 더").fill("1234");
    await page.getByRole("dialog").getByRole("button", { name: "비밀번호 걸기" }).click();
    await button("지금 잠그기").click();
    const password = () => page.getByLabel("비밀번호", { exact: true });
    await password().waitFor();
    await search("비밀");
    await sleep(500);
    const shown = await page.getByRole("dialog").innerText();
    assert.ok(!shown.includes("이야기"), shown);
    await closeSearch();
    await close();
    await launch();
    await go(secret);
    await password().waitFor();
    assert.ok(!(await page.locator("body").innerText()).includes("비밀 이야기"));
    await shot("6-잠긴 그룹");
    await password().fill("0000");
    await page.keyboard.press("Enter");
    await page.getByText("비밀번호가 맞지 않습니다.").waitFor();
    await password().fill("1234");
    await page.keyboard.press("Enter");
    await title().waitFor();
    assert.equal(await title().inputValue(), "비밀 이야기");
  },
  async "테마: 내 이미지로 만들고, 다시 켜도 남는다"() {
    await openSettings(/^테마/);
    await page.getByLabel("캐릭터 추가 파일").setInputFiles({ name: "내 캐릭터.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("slider", { name: "색" }).fill("200");
    await page.keyboard.press("Escape");
    const companion = () => button("캐릭터 쓰다듬기").locator("img");
    await companion().waitFor();
    await close();
    await launch();
    await companion().waitFor();
    assert.equal(await companion().evaluate((e) => e.decode().then(() => e.naturalWidth)), 1);
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--theme-hue")), "200");
    await shot("7-테마");
  },
  async "덮어 설치해도 예전 버전에서 적은 것이 그대로다"() {
    // 공간이 없던 버전(0.3.0까지)에서 적은 것은 모두 기본 공간인 "개인"에 있어야 한다.
    await button("공간: 개인").waitFor();
    checkInstall();
    await go("#/notes");
    await page.getByRole("complementary").getByRole("button", { name: "회의록", exact: true }).click();
    await page.locator(".bn-editor img[src^='blob:']").waitFor();
    assert.equal(await title().inputValue(), "회의록");
    assert.deepEqual((await lines()).slice(0, 2), ["닭볶음탕 먹고 회의", "둘째 줄"]);
    await shot("8-덮어 설치한 뒤");
    await go("#/calendar/month");
    await page.locator("button[data-event]").filter({ hasText: "치과" }).first().waitFor();
    await go("#/projects");
    await page.getByRole("complementary").getByText("이사", { exact: true }).click();
    await page.locator("[data-item]").first().waitFor();
    assert.equal(await page.locator("[data-item]").getByLabel("작업 이름").first().inputValue(), "견적 받기");
    await go("#/ledger/summary");
    // 고정 내역이 두 번 기록되면 잔액이 달라진다.
    await page.getByRole("main").getByText("948,000").first().waitFor();
    await shot("8-덮어 설치한 뒤 가계부");
    await go("#/ledger/recurring");
    await page.getByRole("main").getByText("넷플릭스").first().waitFor();
    await go("#/ledger/list");
    await page.getByRole("main").getByText("이마트").first().waitFor();
  },
  async "앱 안에서 새 버전으로 업데이트한다"() {
    const { version, notes } = JSON.parse(readFileSync("update/latest.json", "utf8"));
    const server = createServer((req, res) => {
      const body = readFileSync(`update${req.url}`);
      res.writeHead(200, { "content-length": body.length }).end(body);
    }).listen(8787, "127.0.0.1");
    await go("#/notes");
    await page.getByRole("main").getByRole("button", { name: "새 페이지" }).click();
    await title().fill("업데이트 전에 쓴 글");
    await button("설정: 새 버전").waitFor({ timeout: 30000 });
    await openSettings(`업데이트: 새 버전 ${version}`);
    await page.getByText(notes).waitFor();
    await shot("9-업데이트");
    await page.keyboard.press("Escape");
    // 저장되기 전에 업데이트해도 마지막 글자까지 남아야 한다.
    await title().fill("업데이트 직전까지 쓴 글");
    await openSettings(`업데이트: 새 버전 ${version}`);
    const old = pid();
    await button("업데이트하고 다시 켜기").click();
    for (let i = 0, now = old; !now || now === old; i++) {
      assert.ok(i < 120, "새 앱이 켜지지 않는다");
      await sleep(500);
      now = pid();
    }
    await connect();
    await openSettings(`업데이트: 버전 ${version}`);
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await go("#/notes");
    await page.getByRole("complementary").getByRole("button", { name: "업데이트 직전까지 쓴 글", exact: true }).waitFor();
    checkInstall();
    await shot("10-업데이트한 뒤");
    server.closeAllConnections();
    server.close();
  },
  async "동기화: 앱이 인터넷의 https 서버에 닿는다"() {
    await openSettings("동기화: 이 기기에만 저장");
    // 동기화 서버가 아니라는 답이 나오면 인증서 확인과 통신까지 된 것이다.
    await page.getByLabel("서버 주소").fill("https://api.github.com");
    await button("다음").click();
    await page.getByRole("alert").getByText("동기화 서버가 없습니다").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  },
  async "백업: 시스템 창에서 파일로 저장하고, 그때로 되돌린다"() {
    const folder = mkdtempSync(`${process.cwd()}\\backup-`);
    /** 윈도우의 저장·열기 창에 경로를 친다. 처음에 파일 이름 칸이 골라져 있다. */
    const answer = async (path) => {
      await sleep(3000);
      powershell(`(New-Object -ComObject WScript.Shell).SendKeys('${path}{ENTER}')`);
      await sleep(1000);
    };
    const note = async (name) => {
      await go("#/notes");
      await page.getByRole("main").getByRole("button", { name: "새 페이지" }).click();
      await title().fill(name);
      await page.getByText("저장됨").waitFor();
    };
    const inList = (name) => page.getByRole("complementary").getByRole("button", { name, exact: true });
    await note("백업 전 메모");
    await openSettings(/^백업/);
    await page.getByLabel("비밀번호", { exact: true }).fill("1234");
    await page.getByLabel("한 번 더").fill("1234");
    await button("백업 파일 만들기").click();
    await answer(`${folder}\\first`);
    await page.getByText("백업 파일을 만들었습니다.").waitFor({ timeout: 30000 });
    await shot("14-백업");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await note("백업 뒤 메모");
    await openSettings(/^백업/);
    await button("백업 파일 고르기").click();
    await answer(`${folder}\\first.dovle`);
    await page.getByLabel("백업 파일의 비밀번호").fill("1234");
    await button("열기").click();
    await page.getByRole("radio", { name: /백업한 때로 되돌리기/ }).check();
    await page.getByText("지울 것").waitFor();
    await shot("15-되살리기");
    await button("지금 내용을 저장하고 되돌리기").click();
    await answer(`${folder}\\before`);
    await page.getByText("백업을 되살렸습니다.").waitFor({ timeout: 30000 });
    assert.deepEqual(readdirSync(folder).sort(), ["before.dovle", "first.dovle"]);
    await go("#/notes");
    await inList("백업 전 메모").waitFor();
    assert.equal(await inList("백업 뒤 메모").count(), 0);
  },
  async "창을 닫는다"() {
    await close();
  },
  async "콘솔 오류가 없다"() {
    assert.deepEqual([...new Set(errors)], []);
  },
};

const names = Object.keys(steps);
const pick = (...starts) =>
  starts.map((start) => {
    const name = names.find((n) => n.startsWith(start));
    assert.ok(name, `"${start}"로 시작하는 시험이 없다`);
    return name;
  });
const plans = {
  fresh: names.filter((name) => !/^(덮어 설치|앱 안에서 새 버전)/.test(name)),
  seed: pick("앱이 켜지고", "메모: 한글", "캘린더", "프로젝트", "가계부", "창을 닫는다"),
  update: pick("앱이 켜지고", "앱 안에서 새 버전", "콘솔 오류", "창을 닫는다"),
  upgraded: pick("앱이 켜지고", "덮어 설치", "전체 검색", "콘솔 오류", "창을 닫는다"),
};

let failed = 0;
for (const name of plans[mode]) {
  const run = steps[name];
  try {
    await run();
    console.log("ok  ", `[${mode}]`, name);
  } catch (e) {
    failed++;
    const message = e.message.split("\n").slice(0, 14).join("\n");
    console.log("FAIL", `[${mode}]`, name, "\n", message);
    console.log(`::error title=${name}::${message.replaceAll("\n", "%0A")}`);
    await page?.screenshot({ path: `${shots}/실패-${mode}-${failed}.png` }).catch(() => {});
    if (!page) break;
  }
}
if (running()) powershell("Stop-Process -Name superapp -Force");
process.exit(failed ? 1 : 0);
