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
const openDialog = (page) => button(page, "테마").click();
const current = (page) => page.evaluate(() => document.documentElement.dataset.character ?? null);
const companion = (page) => button(page, "캐릭터 쓰다듬기");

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
      return ratio < 4.5 ? [`${document.documentElement.dataset.character} ${document.documentElement.className} ${text} / ${back} ${ratio.toFixed(2)}`] : [];
    });
  });

const checks = {
  async "고른 테마가 모든 기능에 적용되고 다시 열어도 남는다"(page) {
    await openDialog(page);
    await button(page, "도치").click();
    await page.keyboard.press("Escape");
    for (const label of ["메모", "캘린더", "프로젝트", "가계부"]) {
      await page.getByRole("navigation", { name: "주 메뉴" }).getByRole("link", { name: label }).click();
      await companion(page).waitFor();
      assert.equal(await current(page), "dochi");
    }
    await companion(page).click();
    await page.reload();
    await companion(page).waitFor();
    assert.equal(await current(page), "dochi");
    await openDialog(page);
    await button(page, "기본").click();
    assert.equal(await current(page), null);
    assert.equal(await companion(page).count(), 0);
  },
  async "내 캐릭터: 이미지와 색을 고르면 다시 열어도 남는다"(page) {
    await openDialog(page);
    await page.getByLabel("내 캐릭터 이미지").setInputFiles({ name: "나.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("slider", { name: "색" }).fill("200");
    assert.equal(await current(page), "custom");
    await page.reload();
    await companion(page).locator("img").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--theme-hue")), "200");
  },
  async "내 캐릭터: 이미지가 아닌 파일은 받지 않는다"(page) {
    await openDialog(page);
    await page.getByLabel("내 캐릭터 이미지").setInputFiles({ name: "글.txt", mimeType: "text/plain", buffer: Buffer.from("글") });
    await page.getByText("이미지 파일만 넣을 수 있습니다.").waitFor();
    assert.equal(await current(page), null);
  },
  async "모든 테마에서 글자가 읽히는 명암비를 지킨다"(page) {
    await openDialog(page);
    const weak = [];
    for (const brightness of ["라이트", "다크"]) {
      await button(page, brightness).click();
      for (const name of ["도치", "구움이", "토리", "두둥", "포오", "말랑"]) {
        await button(page, name).click();
        weak.push(...(await weakPairs(page)));
      }
      // 내 캐릭터는 어떤 색이든 고를 수 있다
      for (let hue = 0; hue < 360; hue += 30) {
        await page.evaluate((h) => document.documentElement.style.setProperty("--theme-hue", h), String(hue));
        weak.push(...(await weakPairs(page)).map((w) => `${hue}: ${w}`));
      }
    }
    assert.deepEqual(weak, []);
  },
};

await runChecks({ browser, checks, open, errors, shots });
