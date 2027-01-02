// 백업과 되살리기 화면 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/backup.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const shots = process.argv[2];
const URL = "http://localhost:1420/";
const dir = mkdtempSync(join(tmpdir(), "backup-"));
process.on("exit", () => rmSync(dir, { recursive: true }));
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const SIZES = { PC: { viewport: { width: 1440, height: 900 } }, 접음: { viewport: { width: 369, height: 850 }, hasTouch: true, isMobile: true }, 펼침: { viewport: { width: 707, height: 775 }, hasTouch: true, isMobile: true } };

async function open(name) {
  const size = Object.keys(SIZES).find((s) => name.startsWith(s)) ?? "PC";
  const context = await browser.newContext({ ...SIZES[size], locale: "ko-KR", deviceScaleFactor: shots ? 2 : 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(URL);
  await page.getByRole("navigation", { name: "주 메뉴" }).filter({ visible: true }).first().waitFor();
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
const shot = (page, name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
async function openBackup(page) {
  if (!(await button(page, "설정").count())) await button(page, "사이드바 열기").click();
  await button(page, "설정").click();
  await page.getByRole("navigation", { name: "설정 항목" }).getByRole("button", { name: /^백업/ }).click();
  await button(page, "백업 파일 만들기").waitFor();
}
/** 단추를 눌러 내려받은 파일의 경로 */
async function download(page, press) {
  const [file] = await Promise.all([page.waitForEvent("download"), press()]);
  const path = join(dir, `${crypto.randomUUID()}-${file.suggestedFilename()}`);
  await file.saveAs(path);
  return path;
}
async function choose(page, path) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button(page, "백업 파일 고르기").click()]);
  await chooser.setFiles(path);
}
async function backup(page, password) {
  await openBackup(page);
  if (password) {
    await page.getByLabel("비밀번호", { exact: true }).fill(password);
    await page.getByLabel("한 번 더").fill(password);
  } else await page.getByRole("switch", { name: "백업 파일에 비밀번호 걸기" }).click();
  const path = await download(page, () => button(page, "백업 파일 만들기").click());
  await page.getByText("백업 파일을 만들었습니다.").waitFor();
  await page.getByText("끝날 때까지 앱을 켜 두세요.").waitFor({ state: "hidden" });
  return path;
}
/** 메모를 만들고 제목을 적는다. */
async function note(page, title) {
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+KeyN");
  const input = page.getByRole("textbox", { name: "제목" });
  // 앞에서 만든 메모가 아직 열려 있을 수 있다.
  await page.waitForFunction(() => document.activeElement?.matches("textarea, input") && !document.activeElement.value);
  await input.fill(title);
  await inList(page, title).first().waitFor({ state: "attached" });
}
/** 폰에서는 사이드바가 접혀 있어 보이지 않는다. */
const inList = (page, title) => page.getByRole("complementary", { name: "사이드바", includeHidden: true }).getByText(title, { exact: true });

const restoreOnNew = (size) => async (page) => {
  await note(page, "백업할 메모");
  const path = await backup(page, "비밀 1234");
  await shot(page, `${size}-1-백업`);
  const next = await open(size);
  await openBackup(next);
  await choose(next, path);
  await next.getByLabel("백업 파일의 비밀번호").fill("틀린 것");
  await button(next, "열기").click();
  await next.getByText("비밀번호가 맞지 않습니다.").waitFor();
  await next.getByLabel("백업 파일의 비밀번호").fill("비밀 1234");
  await button(next, "열기").click();
  await next.getByText("메모 1").waitFor();
  await button(next, "채우기").scrollIntoViewIfNeeded();
  await shot(next, `${size}-2-되살리기`);
  assert.ok(await next.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "옆으로 넘친다");
  await button(next, "채우기").click();
  await next.getByText("백업을 되살렸습니다.").waitFor();
  await inList(next, "백업할 메모").first().waitFor({ state: "attached" });
  await next.context().close();
};

const checks = {
  "PC: 새 기기에서 비밀번호로 열어 되살린다": restoreOnNew("PC"),
  "접음: 새 기기에서 비밀번호로 열어 되살린다": restoreOnNew("접음"),
  "펼침: 새 기기에서 비밀번호로 열어 되살린다": restoreOnNew("펼침"),
  async "백업한 때로 되돌리고, 먼저 저장한 파일로 다시 돌아온다"(page) {
    await note(page, "처음 메모");
    const path = await backup(page);
    await note(page, "나중 메모");
    await openBackup(page);
    await choose(page, path);
    await page.getByText("바뀌는 것이 없습니다.").waitFor();
    assert.ok(await button(page, "채우기").isDisabled());
    await page.getByRole("radio", { name: /백업한 때로 되돌리기/ }).check();
    await page.getByText("지울 것").waitFor();
    await shot(page, "PC-3-되돌리기");
    const before = await download(page, () => button(page, "지금 내용을 저장하고 되돌리기").click());
    await page.getByText("백업을 되살렸습니다.").waitFor();
    await inList(page, "처음 메모").first().waitFor();
    assert.equal(await inList(page, "나중 메모").count(), 0);

    await openBackup(page);
    await choose(page, before);
    await button(page, "채우기").click();
    await page.getByText("백업을 되살렸습니다.").waitFor();
    await inList(page, "나중 메모").first().waitFor();
  },
  async "비밀번호가 다르거나 백업이 아닌 파일이면 알린다"(page) {
    await openBackup(page);
    await page.getByLabel("비밀번호", { exact: true }).fill("1234");
    await page.getByLabel("한 번 더").fill("1235");
    await button(page, "백업 파일 만들기").click();
    await page.getByText("두 비밀번호가 서로 다릅니다.").waitFor();
    const other = join(dir, "other.txt");
    writeFileSync(other, "백업이 아닌 파일입니다.");
    await choose(page, other);
    await page.getByText("이 앱의 백업 파일이 아닙니다.").waitFor();
  },
};

await runChecks({ browser, checks, open, errors, shots });
