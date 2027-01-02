// 움직임 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/motion.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

async function open(name) {
  const context = await browser.newContext({
    viewport: name.startsWith("폰") ? { width: 390, height: 800 } : { width: 1440, height: 900 },
    locale: "ko-KR",
    reducedMotion: name.includes("움직임 줄이기") ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:1420/#/projects");
  await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).waitFor();
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const sidebar = (page) => page.locator("aside[aria-label=사이드바]");
const settle = (page) => page.waitForTimeout(400);
/** run을 한 뒤 selector의 왼쪽 자리와 폭, 투명도를 화면이 그려질 때마다 적는다. */
const record = (page, selector, run) =>
  page.evaluate(
    async ([selector, run]) => {
      new Function(run)();
      const seen = [];
      const until = performance.now() + 400;
      while (performance.now() < until) {
        await new Promise(requestAnimationFrame);
        const el = document.querySelector(selector);
        const box = el?.getBoundingClientRect();
        seen.push(el ? { left: Math.round(box.left), width: Math.round(box.width), opacity: Number(getComputedStyle(el).opacity) } : null);
      }
      return seen;
    },
    [selector, run],
  );
const click = (label) => `[...document.querySelectorAll("button")].find((b) => b.ariaLabel === "${label}" || b.textContent.trim() === "${label}").click()`;
const between = (values, a, b) => values.some((v) => v > Math.min(a, b) && v < Math.max(a, b));

/** 기능을 오가는 동안 그려진 모든 화면에서 맨 윗줄이 또렷하고 그 화면의 단추가 모두 있어야 한다. */
async function steadyHeader(page) {
  await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).click();
  await page.getByLabel("프로젝트 이름").fill("이사");
  await button(page, "만들기").click();
  await button(page, "프로젝트 메뉴").waitFor();
  const project = new URL(page.url()).hash;
  const routes = ["#/calendar", project, "#/ledger", "#/notes", "#/projects"];
  // 처음 열 때는 화면 파일을 읽어야 하므로 한 번씩 열어 둔다.
  for (const hash of routes) {
    await page.evaluate((h) => (location.hash = h), hash);
    await settle(page);
  }
  for (const hash of [...routes, "#/calendar", "#/projects"]) {
    const seen = await page.evaluate(async (h) => {
      const frames = [];
      const old = document.querySelector("main header");
      location.hash = h;
      const until = performance.now() + 400;
      while (performance.now() < until) {
        await new Promise(requestAnimationFrame);
        const header = document.querySelector("main header");
        if (header === old) continue;
        let opacity = header ? 1 : 0;
        for (let el = header; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
        frames.push(`${opacity} ${header?.querySelectorAll("button").length}`);
      }
      return [...new Set(frames)];
    }, hash);
    assert.equal(seen.length, 1, `${hash}: ${seen.join(" / ")}`);
    assert.match(seen[0], /^1 /);
  }
}

const checks = {
  async "사이드바: 미끄러져 닫히고 열리며 본문이 그만큼 넓어진다"(page) {
    const closing = await record(page, "aside[aria-label=사이드바]", click("사이드바 접기"));
    assert.ok(between(closing.map((s) => s.left), 0, -256), "중간 위치를 지나야 한다");
    assert.ok(closing.every((s) => s.width === 256), "닫히는 동안 폭은 그대로여야 한다");
    assert.equal(closing.at(-1).left, -256);
    await sidebar(page).waitFor({ state: "hidden" });
    assert.equal((await page.getByRole("main").boundingBox()).x, 0);
    const opening = await record(page, "aside[aria-label=사이드바]", click("사이드바 열기"));
    assert.ok(between(opening.map((s) => s.left), 0, -256));
    assert.equal(opening.at(-1).left, 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440);
  },
  async "사이드바: 접힌 채 다시 열면 접혀 있고 탭 키로 들어가지 않는다"(page) {
    await button(page, "사이드바 접기").click();
    await settle(page);
    await page.reload();
    await button(page, "사이드바 열기").waitFor();
    assert.equal(await sidebar(page).isVisible(), false);
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => Boolean(document.activeElement.closest("aside[aria-label=사이드바]"))), false);
    }
  },
  async "폰: 서랍이 미끄러져 열리고 바깥을 누르면 닫힌다"(page) {
    const opening = await record(page, "aside[aria-label=사이드바]", click("사이드바 열기"));
    assert.ok(between(opening.map((s) => s.left), 0, -256));
    await page.mouse.click(370, 400);
    await sidebar(page).waitFor({ state: "hidden" });
  },
  async "움직임 줄이기: 켜면 바로 바뀐다"(page) {
    const closing = await record(page, "aside[aria-label=사이드바]", click("사이드바 접기"));
    assert.equal(between(closing.slice(2).map((s) => s.left), 0, -256), false);
  },
  async "창: 닫히는 동안 두 번 눌러도 프로젝트는 하나다"(page) {
    await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).click();
    await page.getByLabel("프로젝트 이름").fill("이사");
    const closing = await record(page, "[role=dialog]", `${click("만들기")}; setTimeout(() => document.querySelector("[role=dialog] form")?.closest("[inert]") || document.querySelector("[role=dialog] form")?.requestSubmit(), 60)`);
    assert.ok(between(closing.filter(Boolean).map((s) => s.opacity), 0, 1), "서서히 사라져야 한다");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    assert.equal(await sidebar(page).getByRole("button", { name: "이사" }).count(), 1);
  },
  async "창: 닫히는 동안 다시 누르면 다시 열려 있고, 바깥을 누르면 닫힌다"(page) {
    const settings = button(page, "설정");
    await settings.click();
    await settle(page);
    await page.keyboard.press("Escape");
    await settings.click();
    await page.waitForTimeout(500);
    assert.equal(await page.getByRole("dialog").count(), 1);
    await page.mouse.click(5, 5);
    await page.getByRole("dialog").waitFor({ state: "detached" });
  },
  async "프로젝트: 상세 패널이 밀려 들어오고 나가며, 탭 표시가 미끄러진다"(page) {
    await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).click();
    await page.getByLabel("프로젝트 이름").fill("이사");
    await button(page, "만들기").click();
    await page.getByPlaceholder("+ 작업 추가").first().fill("짐 싸기");
    await page.keyboard.press("Enter");
    await page.locator("[data-item]").waitFor();
    const opening = await record(page, "aside[aria-label='작업 상세']", click("짐 싸기 열기"));
    assert.ok(between(opening.filter(Boolean).map((s) => s.left), 1440, 1020));
    assert.equal(opening.at(-1).left, 1020);
    const closing = await record(page, "aside[aria-label='작업 상세']", `document.querySelector("aside[aria-label='작업 상세'] button[aria-label=닫기]").click()`);
    assert.ok(between(closing.filter(Boolean).map((s) => s.left), 1440, 1020));
    await page.locator("aside[aria-label='작업 상세']").waitFor({ state: "detached" });
    await page.getByRole("tab", { name: "문서" }).click();
    await settle(page);
    const [thumb, tab] = await page.evaluate(() => ["[role=tablist] > span", "[role=tab][data-state=active]"].map((s) => document.querySelector(s).getBoundingClientRect().left));
    assert.ok(Math.abs(thumb - tab) < 1);
  },
  async "목록: 묶음을 접으면 아래 줄이 미끄러져 올라온다"(page) {
    await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).click();
    await page.getByLabel("프로젝트 이름").fill("이사");
    await button(page, "만들기").click();
    await page.getByPlaceholder("+ 작업 추가").first().fill("짐 싸기");
    await page.keyboard.press("Enter");
    await page.locator("[data-item]").waitFor();
    await settle(page);
    const tops = await page.evaluate(async () => {
      const last = [...document.querySelectorAll("[data-drop]")].filter((e) => e.querySelector("[aria-label='묶음 접기']")).at(-1);
      document.querySelector("[aria-label='묶음 접기']").click();
      const seen = [last.getBoundingClientRect().top];
      const until = performance.now() + 400;
      while (performance.now() < until) {
        await new Promise(requestAnimationFrame);
        seen.push(last.getBoundingClientRect().top);
      }
      return seen;
    });
    assert.ok(tops.at(-1) < tops[0] && between(tops, tops[0], tops.at(-1)));
    assert.equal(await page.locator("[data-glide]").count(), 0);
  },
  async "PC: 기능을 오가도 맨 윗줄과 단추가 깜빡이지 않는다"(page) {
    await steadyHeader(page);
  },
  async "폰: 기능을 오가도 맨 윗줄과 단추가 깜빡이지 않는다"(page) {
    await steadyHeader(page);
  },
  async "캘린더: 저장하면 창이 사라지고 다시 열리지 않는다"(page) {
    await page.goto("http://localhost:1420/#/calendar");
    await button(page, "새 일정").click();
    await page.getByPlaceholder("일정 제목").fill("치과");
    await page.getByLabel("시작 시각").focus();
    await page.keyboard.press("Control+Enter");
    await page.getByPlaceholder("일정 제목").waitFor({ state: "detached" });
    await settle(page);
    assert.equal(await page.getByPlaceholder("일정 제목").count(), 0);
    assert.equal(await page.getByRole("main").locator("button[data-event]").filter({ hasText: "치과" }).count(), 1);
  },
};

await runChecks({ browser, checks, open, errors, shots: process.argv[2] });
