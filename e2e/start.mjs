// 시작 화면 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/start.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const shots = process.argv[2];
const URL = "http://localhost:1420/";
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

/** 주소 없이 여는 것이 앱을 켜는 것과 같다. */
async function launch(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(URL);
  await menu(page, "메모").waitFor();
  return page;
}
const open = async () => launch(await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" }));
const menu = (page, name) => page.getByRole("navigation", { name: "주 메뉴" }).getByRole("link", { name });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const option = (page, name) => page.getByRole("group", { name: "시작 화면" }).getByRole("button", { name });
const current = (page) => page.getByRole("navigation", { name: "주 메뉴" }).locator("[aria-current=page]").innerText();
/** 메뉴를 누르고 화면이 바뀔 때까지 기다린다. 바로 끄면 마지막에 보던 화면이 적히기 전일 수 있다. */
async function go(page, name) {
  await menu(page, name).click();
  await menu(page, name).and(page.locator("[aria-current=page]")).waitFor();
}
/** 앱을 끄고 다시 켠다. */
async function restart(page) {
  const context = page.context();
  await page.close();
  return launch(context);
}
async function choose(page, name) {
  await button(page, "설정").click();
  await page.getByRole("navigation", { name: "설정 항목" }).getByRole("button", { name: /^시작 화면/ }).click();
  await option(page, name).click();
  assert.equal(await option(page, name).getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  await option(page, name).waitFor({ state: "hidden" });
}

const checks = {
  async "고르지 않으면 마지막에 보던 화면이 열린다"(page) {
    assert.equal(await current(page), "메모");
    await go(page, "프로젝트");
    page = await restart(page);
    assert.equal(await current(page), "프로젝트");
  },
  async "고른 화면이 열리고, 다시 마지막에 보던 화면으로 되돌릴 수 있다"(page) {
    for (const name of ["가계부", "메모", "캘린더", "프로젝트", "리뷰"]) {
      await choose(page, name);
      await go(page, name === "메모" ? "리뷰" : "메모");
      page = await restart(page);
      assert.equal(await current(page), name);
    }
    await choose(page, "마지막에 보던 화면");
    await go(page, "캘린더");
    page = await restart(page);
    assert.equal(await current(page), "캘린더");
  },
  async "쓰는 중에 새로 고치면 보던 화면이 그대로 있다"(page) {
    await choose(page, "가계부");
    await go(page, "리뷰");
    await page.reload();
    await menu(page, "메모").waitFor();
    assert.equal(await current(page), "리뷰");
  },
  async "마지막에 쓰던 공간에서 열린다"(page) {
    await choose(page, "캘린더");
    const before = await page.evaluate(() => location.hash);
    await page.getByRole("button", { name: /^공간:/ }).click();
    await page.getByRole("menuitem", { name: "새 공간" }).click();
    await page.getByRole("dialog").getByRole("textbox").first().fill("회사1");
    await button(page, "만들기").click();
    await page.waitForFunction((old) => location.hash !== old, before);
    const moved = await page.evaluate(() => location.hash.split("/")[1]);
    page = await restart(page);
    assert.equal(await page.evaluate(() => location.hash), `#/${moved}/calendar`);
  },
};

await runChecks({ browser, checks, open, errors, shots });
