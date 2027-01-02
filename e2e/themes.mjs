// 테마 화면 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/themes.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const shots = process.argv[2];
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

async function open() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:1420/#/calendar");
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
/** 설정 창을 열고 항목을 고른다. name은 이름과 지금 상태 */
async function openSettings(page, name) {
  await page.getByRole("button", { name: /^설정/ }).click();
  await page.getByRole("navigation", { name: "설정 항목" }).getByRole("button", { name }).click();
}
const openDialog = (page) => openSettings(page, /^테마/);
const current = (page) => page.evaluate(() => "character" in document.documentElement.dataset);
const companion = (page) => button(page, "캐릭터 쓰다듬기");

const add = (page, name) => page.getByLabel("캐릭터 추가 파일").setInputFiles({ name: `${name}.png`, mimeType: "image/png", buffer: PNG });

/** 글자와 배경의 명암비(WCAG) 가운데 4.5보다 낮은 것 */
const weakPairs = (page) =>
  page.evaluate(() => {
    const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    const style = getComputedStyle(document.documentElement);
    const luminance = (name) => {
      ctx.fillStyle = style.getPropertyValue(name);
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    return [
      ["--foreground", "--background"], ["--muted-foreground", "--background"], ["--muted-foreground", "--muted"], ["--muted-foreground", "--sidebar"],
      ["--primary-foreground", "--primary"], ["--primary", "--background"], ["--sidebar-foreground", "--sidebar"], ["--sidebar-accent-foreground", "--sidebar-accent"],
    ].flatMap(([text, back]) => {
      const [hi, lo] = [luminance(text), luminance(back)].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      return ratio < 4.5 ? [`${document.documentElement.className} ${text} / ${back} ${ratio.toFixed(2)}`] : [];
    });
  });

const checks = {
  async "넣은 이미지의 테마가 모든 기능에 적용되고 다시 열어도 남는다"(page) {
    await openDialog(page);
    await add(page, "하나");
    await page.getByRole("slider", { name: "색" }).fill("200");
    await button(page, "별").click();
    await page.keyboard.press("Escape");
    for (const label of ["메모", "캘린더", "프로젝트", "가계부"]) {
      await page.getByRole("navigation", { name: "주 메뉴" }).getByRole("link", { name: label }).click();
      await companion(page).locator("img").waitFor();
      assert.equal(await current(page), true);
    }
    await companion(page).click();
    await page.reload();
    await companion(page).locator("img").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--theme-hue")), "200");
  },
  async "여러 개를 만들어 바꾸고, 쓰던 것을 지우면 기본 테마가 된다"(page) {
    await openDialog(page);
    await add(page, "하나");
    await button(page, "하나").waitFor();
    await add(page, "둘");
    await button(page, "둘").waitFor();
    await page.getByLabel("테마 이름").fill("셋");
    await button(page, "하나").click();
    await button(page, "지우기").click();
    assert.equal(await current(page), false);
    assert.equal(await companion(page).count(), 0);
    await button(page, "셋").click();
    assert.equal(await current(page), true);
    assert.equal(await button(page, "하나").count(), 0);
  },
  async "없어진 테마가 골라져 있으면 기본 테마로 뜬다"(page) {
    await page.evaluate(() => localStorage.setItem("character-theme", "dochi"));
    await page.reload();
    await button(page, "설정").waitFor();
    assert.equal(await current(page), false);
  },
  async "이미지가 아닌 파일은 받지 않는다"(page) {
    await openDialog(page);
    await page.getByLabel("캐릭터 추가 파일").setInputFiles({ name: "글.txt", mimeType: "text/plain", buffer: Buffer.from("글") });
    await page.getByText("이미지 파일만 넣을 수 있습니다.").waitFor();
    assert.equal(await current(page), false);
  },
  async "어떤 색을 골라도 글자가 읽히는 명암비를 지킨다"(page) {
    await openDialog(page);
    await add(page, "하나");
    const weak = [];
    for (const brightness of ["라이트", "다크"]) {
      await button(page, brightness).click();
      for (let hue = 0; hue < 360; hue += 15) {
        await page.getByRole("slider", { name: "색" }).fill(String(hue));
        weak.push(...(await weakPairs(page)).map((w) => `${hue}: ${w}`));
      }
    }
    assert.deepEqual(weak, []);
  },
};

await runChecks({ browser, checks, open, errors, shots });
