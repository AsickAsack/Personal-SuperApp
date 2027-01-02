// 동기화 화면 시험. 서버를 직접 띄운다. 실행: dotnet build server -c Release, pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/sync.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const shots = process.argv[2];
const PASSWORD = "아주 긴 동기화 암호";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

async function open() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: shots ? 2 : 1, locale: "ko-KR" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  // 서버를 끄거나 암호를 틀리는 시험이 있어 네트워크 오류는 세지 않는다.
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));
  await page.goto("http://localhost:1420/#/notes");
  return page;
}

let nextPort = 18080;
async function startServer({ dir = mkdtempSync(join(tmpdir(), "sync-e2e-")), port = nextPort++ } = {}) {
  const child = spawn("dotnet", ["server/bin/Release/net10.0/SyncServer.dll"], { env: { ...process.env, DATA_DIR: dir, PORT: String(port), CORS_ORIGINS: "http://localhost:1420" } });
  process.once("exit", () => child.kill());
  let log = "";
  child.stdout.on("data", (text) => (log += text));
  for (let i = 0; !log.includes("켜졌습니다"); i++) {
    assert.ok(i < 300, `서버가 뜨지 않았다: ${log}`);
    await new Promise((done) => setTimeout(done, 50));
  }
  await new Promise((done) => setTimeout(done, 50));
  return { dir, port, address: `localhost:${port}`, code: /설정 코드: (\w+)/.exec(log)?.[1], stop: () => new Promise((done) => (child.once("exit", done), child.kill())) };
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const title = (page) => page.getByRole("textbox", { name: "제목", exact: true });
const editor = (page) => page.locator(".bn-editor");

/** 설정 창을 열고 항목을 고른다. name은 이름과 지금 상태 */
async function openSettings(page, name) {
  await page.getByRole("button", { name: /^설정/ }).click();
  await page.getByRole("navigation", { name: "설정 항목" }).getByRole("button", { name }).click();
}
/** 설정 창에 동기화 상태가 이렇게 나올 때까지 기다린 뒤 닫는다. */
async function status(page, text, options) {
  await openSettings(page, /^동기화/);
  await page.getByRole("navigation", { name: "설정 항목" }).getByText(text, { exact: true }).waitFor(options);
  await closeDialog(page);
}

async function connect(page, server, { code, password = PASSWORD, name }) {
  await openSettings(page, "동기화: 이 기기에만 저장");
  await page.getByLabel("서버 주소").fill(server.address);
  await button(page, "다음").click();
  if (code) await page.getByLabel("처음 설정 코드").fill(code);
  await page.getByLabel("동기화 암호", { exact: false }).first().fill(password);
  if (code) await page.getByLabel("동기화 암호 확인").fill(password);
  await page.getByLabel("이 기기의 이름").fill(name);
  if (code) await shot(page, "2-처음-설정");
  await button(page, "연결").click();
}
/** 연결이 끝나면 같은 창이 연결된 모습으로 바뀐다. */
async function connected(page) {
  await page.getByText("모두 맞춰져 있습니다.").waitFor();
  await closeDialog(page);
  await status(page, "동기화됨");
}
async function closeDialog(page) {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
}
async function write(page, name, text) {
  await button(page, "새 페이지").first().click();
  await title(page).fill(name);
  await editor(page).click();
  await page.keyboard.type(text);
  await page.getByRole("status").getByText("저장됨").waitFor();
}

const checks = {
  async "로컬에서 쓰던 메모가 서버를 거쳐 다른 기기에 나오고, 열어 둔 메모도 바로 바뀐다"(a) {
    const server = await startServer();
    const b = await open();
    await write(a, "주간 회의", "first line");
    await openSettings(a, "동기화: 이 기기에만 저장");
    await shot(a, "1-서버-연결");
    await closeDialog(a);
    await connect(a, server, { code: server.code, name: "데스크톱" });
    await connected(a);

    await connect(b, server, { password: "틀린 암호입니다", name: "노트북" });
    await b.getByRole("alert").getByText("맞지 않습니다").waitFor();
    await b.getByLabel("동기화 암호").fill(PASSWORD);
    await button(b, "연결").click();
    await connected(b);
    await b.getByText("주간 회의").first().click();
    await editor(b).getByText("first line").waitFor();

    // 양쪽에 같은 메모가 열려 있다.
    await editor(a).click();
    await a.keyboard.press("End");
    await a.keyboard.type(" from desktop");
    await editor(b).getByText("first line from desktop").waitFor();
    await editor(b).click();
    await b.keyboard.press("End");
    await b.keyboard.type(" and laptop");
    await editor(a).getByText("first line from desktop and laptop").waitFor();

    await openSettings(a, "동기화: 동기화됨");
    await a.getByText("노트북").waitFor();
    await shot(a, "3-연결된-뒤");

    // 연결이 끊긴 기기는 창을 열지 않아도 "설정"에서 알 수 있다.
    await button(a, "빼기").click();
    await editor(b).click();
    await b.keyboard.type("!"); // 고친 것을 올리다가 끊긴 것을 안다.
    await button(b, "설정: 다시 연결 필요").waitFor();
    await shot(b, "4-알림");
    await button(b, "설정: 다시 연결 필요").click();
    await b.getByText("서버에서 이 기기의 연결이 끊겼습니다.").waitFor();
    await b.context().close();
    await server.stop();
  },

  async "서버가 꺼져 있어도 쓰고, 다시 켜지면 저절로 올린다"(a) {
    let server = await startServer();
    await connect(a, server, { code: server.code, name: "데스크톱" });
    await connected(a);
    await server.stop();
    await write(a, "서버 없이 쓴 메모", "offline");
    await status(a, "오프라인");
    await a.reload();
    await a.getByText("서버 없이 쓴 메모").first().waitFor();
    server = await startServer(server);
    await status(a, "동기화됨", { timeout: 20000 });
    const b = await open();
    await connect(b, server, { name: "노트북" });
    await connected(b);
    await b.getByText("서버 없이 쓴 메모").first().waitFor();
    await b.context().close();

    // 연결을 끊어도 내용은 남는다.
    await openSettings(a, "동기화: 동기화됨");
    await button(a, "연결 끊기").click();
    await button(a, "연결 끊기").click();
    await closeDialog(a);
    await status(a, "이 기기에만 저장");
    await a.getByText("서버 없이 쓴 메모").first().waitFor();
    await server.stop();
  },

  async "화면을 다시 켜거나 네트워크가 돌아오면 기다리지 않고 바로 맞춘다"(page) {
    const server = await startServer();
    await connect(page, server, { code: server.code, name: "폰" });
    await connected(page);
    await page.waitForTimeout(1500);
    for (const wake of [() => document.dispatchEvent(new Event("visibilitychange")), () => window.dispatchEvent(new Event("online"))]) {
      const asked = page.waitForRequest(/changes\?since=.*wait=0/, { timeout: 2000 });
      await page.evaluate(wake);
      await asked;
      await page.waitForTimeout(500);
    }
    await server.stop();
  },

  async "인터넷의 http 주소와 동기화 서버가 아닌 주소를 거른다"(page) {
    await openSettings(page, "동기화: 이 기기에만 저장");
    for (const [address, message] of [["http://sync.example.com", "https 주소여야"], ["localhost:1420", "동기화 서버가 없습니다"], ["localhost:9", "닿지 못했습니다"]]) {
      await page.getByLabel("서버 주소").fill(address);
      await button(page, "다음").click();
      await page.getByRole("alert").getByText(message).waitFor();
    }
  },
};

await runChecks({ browser, checks, open, errors, shots });
