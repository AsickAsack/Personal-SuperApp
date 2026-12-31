// 크롬의 조합 입력(CDP)으로 한글 입력을 흉내 낸다. 실제 폰 키보드 시험을 대신하지는 못한다.
// ANDROID=1이면 adb로 연결된 기기의 디버그 앱 웹뷰에서 돌리고, 앱을 강제 종료했다 켜서 저장도 확인한다.
// 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/hangul.mjs [스크린샷 폴더]
import { _android as android, chromium } from "playwright-core";
import assert from "node:assert/strict";

const shots = process.argv[2];
const PKG = "com.junwoo314.superapp";
const device = process.env.ANDROID ? (await android.devices())[0] : undefined;
const browser = device ? undefined : await chromium.launch({ executablePath: process.env.CHROME });
let failed = 0;
let passed = 0;

const compose = (ch) => {
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code >= 11172) return [ch];
  const lead = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(code / 588)];
  const open = String.fromCharCode(0xac00 + code - (code % 28));
  return code % 28 ? [lead, open, ch] : [lead, ch];
};

async function launchApp() {
  await device.shell(`am force-stop ${PKG}`);
  await device.shell(`am start -W -n ${PKG}/.MainActivity`);
  const view = await device.webView({ pkg: PKG }, { timeout: 60000 });
  const page = await view.page();
  await page.getByRole("navigation", { name: "주 메뉴" }).filter({ visible: true }).waitFor({ timeout: 60000 });
  return page;
}

async function session(options) {
  const context = device ? undefined : await browser.newContext({ locale: "ko-KR", ...options });
  const page = device ? await launchApp() : await context.newPage();
  page.setDefaultTimeout(device ? 20000 : 4000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  if (!device) await page.goto("http://localhost:1420");
  const cdp = await page.context().newCDPSession(page);
  const ime = {
    /** range: 조합 중 글자를 선택 상태로 보고하는 키보드 */
    async update(text, range = false) {
      await cdp.send("Input.imeSetComposition", { text, selectionStart: range ? 0 : text.length, selectionEnd: text.length });
    },
    commit: (text) => cdp.send("Input.insertText", { text }),
    async type(text, range) {
      for (const ch of text) {
        for (const step of compose(ch)) if (step !== " ") await ime.update(step, range);
        await ime.commit(ch);
      }
    },
  };
  const newNote = async () => {
    await page.evaluate(() => (location.hash = "#/notes"));
    await page.getByRole("main").getByRole("button", { name: "새 페이지" }).click();
    await page.getByLabel("제목", { exact: true }).waitFor();
    await page.locator(".bn-editor").click();
  };
  const blocks = () => page.locator(".bn-editor .bn-inline-content").allTextContents();
  return { page, ime, newNote, blocks, errors };
}

async function check(name, fn) {
  try {
    await fn();
    console.log("ok  ", name);
    passed++;
  } catch (e) {
    failed++;
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${name}::${e.message.replaceAll("\n", "%0A").slice(0, 800)}`);
    console.log("FAIL", name, "\n    ", e.message.split("\n").slice(0, 12).join("\n     "));
  }
}

const targets = [
  ["데스크톱", { viewport: { width: 1100, height: 760 } }],
  ["폰", { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
];
for (const [label, options] of device ? [["안드로이드", { isMobile: true }]] : targets) {
  const s = await session(options);
  const { ime, newNote, blocks } = s;
  let page = s.page;

  await check(`${label}: 빠른 연속 입력`, async () => {
    await newNote();
    await ime.type("안녕하세요 닭볶음탕 회의");
    assert.equal((await blocks())[0], "안녕하세요 닭볶음탕 회의");
  });
  await check(`${label}: 조합 중 줄바꿈`, async () => {
    await newNote();
    await ime.type("첫");
    await ime.update("줄");
    await ime.commit("줄");
    await page.keyboard.press("Enter");
    await ime.type("둘째");
    assert.deepEqual((await blocks()).slice(0, 2), ["첫줄", "둘째"]);
  });
  await check(`${label}: 조합 중 자모 단위 삭제`, async () => {
    await newNote();
    await ime.type("가");
    for (const step of ["ㄴ", "나", "난", "나", "ㄴ", ""]) await ime.update(step);
    await ime.type("다");
    assert.equal((await blocks())[0], "가다");
  });
  await check(`${label}: 문장 중간 수정`, async () => {
    await newNote();
    await ime.type("오늘회의");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await ime.type("오전 ");
    assert.equal((await blocks())[0], "오늘오전 회의");
  });
  // RANGE=1: 조합 글자를 선택 상태로 보고하는 키보드. BlockNote 0.59에서 / 메뉴가 닫히는 알려진 문제(#3377)라 기본은 끈다.
  for (const range of process.env.RANGE ? [false, true] : [false]) {
    await check(`${label}: / 메뉴와 표 안 한글 입력${range ? " (RANGE)" : ""}`, async () => {
      await newNote();
      await page.keyboard.type("/");
      const menu = page.locator(".bn-suggestion-menu");
      await menu.waitFor({ timeout: 2000 });
      await ime.update("ㅍ", range);
      await ime.update("표", range);
      await page.waitForTimeout(150);
      assert.ok(await menu.isVisible(), "조합 중에 메뉴가 닫혔다");
      await ime.commit("표");
      await page.waitForTimeout(150);
      assert.match(await menu.innerText(), /표/);
      if (shots && !range) await page.screenshot({ path: `${shots}/${label}-메뉴.png` });
      await page.keyboard.press("Enter");
      await page.locator(".bn-editor table").waitFor({ timeout: 2000 });
      await ime.type("항목");
      await page.keyboard.press("Tab");
      await ime.type("금액");
      const cells = await page.locator(".bn-editor td, .bn-editor th").allInnerTexts();
      assert.deepEqual(cells.slice(0, 2).map((c) => c.trim()), ["항목", "금액"]);
      if (shots && !range) await page.screenshot({ path: `${shots}/${label}-표.png` });
    });
  }
  await check(`${label}: 바로 다시 열어도 남아 있다`, async () => {
    await newNote();
    await page.getByLabel("제목", { exact: true }).click();
    await ime.type("장보기 목록");
    await page.keyboard.press("Enter");
    await ime.type("우유와 달걀");
    await page.getByText("저장됨").waitFor();
    if (device) page = await launchApp();
    else await page.reload();
    // 마지막으로 보던 페이지가 그대로 열린다.
    await page.locator(".bn-editor").waitFor();
    assert.equal(await page.getByLabel("제목", { exact: true }).inputValue(), "장보기 목록");
    assert.equal(await page.locator(".bn-editor .bn-inline-content").first().textContent(), "우유와 달걀");
    if (shots) {
      await page.emulateMedia({ colorScheme: "dark" });
      await page.screenshot({ path: `${shots}/${label}-편집-다크.png` });
      await page.emulateMedia({ colorScheme: "light" });
    }
    if (shots && options.isMobile) {
      await page.evaluate(() => (location.hash = "#/notes"));
      await page.getByText("최근에 고친 페이지").waitFor();
      await page.screenshot({ path: `${shots}/${label}-목록.png` });
    }
  });
  await check(`${label}: 콘솔 오류 없음`, async () => assert.deepEqual(s.errors, []));
}
await browser?.close();
await device?.close();
if (process.env.GITHUB_ACTIONS) console.log(`::notice title=한글 입력 시험::통과 ${passed}, 실패 ${failed}`);
process.exit(failed ? 1 : 0);
