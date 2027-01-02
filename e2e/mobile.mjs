// 폰과 폴드 화면 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/mobile.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

/** 갤럭시 Z 폴드6을 접고 편 크기(화소 수를 밀도 420dpi로 나눈 뒤 상태 표시줄을 뺀 값) */
const FOLDED = { width: 369, height: 850 };
const UNFOLDED = { width: 707, height: 775 };
const SIZES = [{ width: 323, height: 720 }, FOLDED, { width: 412, height: 860 }, UNFOLDED, { width: 823, height: 660 }, { width: 850, height: 330 }];

const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

async function open(name) {
  const context = await browser.newContext({ viewport: name.startsWith("펼침") ? UNFOLDED : FOLDED, hasTouch: true, isMobile: true, locale: "ko-KR", timezoneId: "Asia/Seoul", reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await visit(page, "notes");
  return page;
}
async function visit(page, path) {
  await page.goto(`http://localhost:1420/#/${path}`);
  await page.getByRole("main").getByRole("button").first().waitFor();
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const main = (page) => page.getByRole("main");
const tabs = (page) => page.getByRole("navigation", { name: "주 메뉴" }).last();
const settle = (page) => page.waitForTimeout(600);
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** 손가락 하나로 누르고, hold만큼 기다렸다가, 점들을 지나 뗀다. */
async function finger(page, [from, ...points], hold = 0) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, at) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  await send("touchStart", from);
  await page.waitForTimeout(hold);
  let last = from;
  for (const to of points) {
    for (let i = 1; i <= 8; i++) await send("touchMove", [0, 1].map((k) => last[k] + ((to[k] - last[k]) * i) / 8));
    last = to;
  }
  await page.waitForTimeout(50);
  await send("touchEnd");
  await settle(page);
}
const center = async (locator) => {
  const b = await locator.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};

async function longNote(page) {
  await main(page).getByRole("button", { name: "새 페이지" }).first().tap();
  await page.getByPlaceholder("제목 없음").fill("긴 글");
  await page.locator(".bn-editor").tap();
  for (let i = 1; i <= 30; i++) {
    await page.keyboard.insertText(`${i}번째 문단입니다. 접은 화면에서는 여러 줄이 되고 펼친 화면에서는 줄 수가 줄어서 같은 스크롤 위치가 다른 곳이 됩니다.`);
    await page.keyboard.press("Enter");
  }
}
async function project(page) {
  await visit(page, "projects");
  await main(page).getByRole("button", { name: "새 프로젝트" }).tap();
  await page.getByLabel("프로젝트 이름").fill("이사");
  await button(page, "만들기").tap();
  await page.getByPlaceholder("+ 작업 추가").first().fill("짐 싸기");
  await page.keyboard.press("Enter");
  await main(page).getByText("짐 싸기").waitFor();
}

const checks = {
  async "모든 크기: 어느 화면도 옆으로 넘치지 않는다"(page) {
    await project(page);
    const views = ["table", "board", "timeline", "docs"].map((v) => page.url().split("#/")[1].replace(/\/(table|board|timeline|docs).*$/, "") + `/${v}`);
    for (const path of ["notes", "calendar/month", "calendar/week", "calendar/agenda", "projects", ...views, "reviews/food", "reviews/game", "reviews/watch", "reviews/book", "ledger", ...["list", "review", "calendar", "stats", "budget", "cards", "installments", "assets", "recurring", "categories"].map((v) => `ledger/${v}`)]) {
      await visit(page, path);
      for (const size of SIZES) {
        await page.setViewportSize(size);
        assert.ok(await fits(page), `${path} ${size.width}`);
      }
    }
  },
  async "접음: 아래 탭으로 옮겨 다니고, 글을 쓰는 동안 탭 대신 도구 줄이 나온다"(page) {
    await tabs(page).getByRole("link", { name: "캘린더" }).tap();
    await button(page, "새 일정").waitFor();
    await tabs(page).getByRole("link", { name: "메모" }).tap();
    await main(page).getByRole("button", { name: "새 페이지" }).first().tap();
    await page.locator(".bn-editor").tap();
    await page.keyboard.insertText("우유");
    await page.setViewportSize({ width: FOLDED.width, height: 520 });
    const tools = page.getByRole("toolbar", { name: "편집 도구" });
    await tools.waitFor();
    assert.equal(await button(page, "검색").count(), 0, "키보드가 올라오면 아래 탭은 없다");
    await tools.getByRole("button", { name: "할 일" }).tap();
    await page.locator(".bn-editor [data-content-type=checkListItem]").filter({ hasText: "우유" }).waitFor();
    await page.keyboard.press("Enter");
    await tools.getByRole("button", { name: "블록 넣기" }).tap();
    const menu = await page.locator(".bn-suggestion-menu").boundingBox();
    assert.ok(menu.y >= 0 && menu.y + menu.height <= 520, "메뉴가 키보드 위에 다 보인다");
    await page.keyboard.press("Escape");
    await page.setViewportSize(FOLDED);
    await page.locator(".bn-editor").blur();
    await button(page, "검색").waitFor();
  },
  async "펼침: 메모는 목록과 나란히, 캘린더는 좁은 막대와 함께 보인다"(page) {
    const sidebar = page.locator("aside[aria-label=사이드바]");
    assert.ok(await sidebar.isVisible());
    await sidebar.getByRole("link", { name: "캘린더" }).tap();
    await button(page, "새 일정").waitFor();
    await sidebar.waitFor({ state: "hidden" });
    await button(page, "사이드바 열기").tap();
    await sidebar.waitFor();
    await page.reload();
    await sidebar.waitFor();
  },
  async "펼침: 키보드가 올라오면 사이드바에는 메모 목록만 남고, 누르면 바로 그 메모로 간다"(page) {
    const sidebar = page.locator("aside[aria-label=사이드바]");
    for (const title of ["장보기", "회의"]) {
      await sidebar.getByRole("button", { name: "새 페이지" }).first().tap();
      await page.waitForFunction(() => document.querySelector("textarea[aria-label=제목]")?.value === "");
      await page.getByPlaceholder("제목 없음").fill(title);
      await sidebar.getByText(title, { exact: true }).first().waitFor();
    }
    await page.locator(".bn-editor").tap();
    await page.setViewportSize({ width: UNFOLDED.width, height: 440 });
    await button(page, "설정").waitFor({ state: "hidden" });
    assert.equal(await sidebar.getByRole("link").count(), 0);
    assert.equal(await sidebar.getByRole("button", { name: "휴지통" }).count(), 0);
    await sidebar.getByText("장보기", { exact: true }).first().tap();
    assert.equal(await button(page, "설정").isVisible(), false, "키보드가 내려가기 전에는 자리가 바뀌지 않는다");
    await page.waitForFunction(() => document.querySelector("textarea[aria-label=제목]")?.value === "장보기");
    await page.setViewportSize(UNFOLDED);
    await button(page, "설정").waitFor();
  },
  async "접음 설정: 목록에서 고르고, 뒤로 가면 목록으로, 한 번 더 가면 닫힌다"(page) {
    await button(page, "사이드바 열기").tap();
    await button(page, "설정").tap();
    const list = page.getByRole("navigation", { name: "설정 항목" });
    for (const name of ["동기화", "테마", "시작 화면"]) {
      await list.getByRole("button", { name: new RegExp(`^${name}`) }).tap();
      await page.getByRole("dialog").getByRole("region", { name, exact: true }).waitFor();
      assert.equal(await list.isVisible(), false);
      assert.ok(await fits(page));
      await page.keyboard.press("Escape"); // 안드로이드의 뒤로 가기가 보내는 키
      await list.waitFor();
    }
    await list.getByRole("button", { name: /^테마/ }).tap();
    await page.getByRole("dialog").getByRole("button", { name: "설정", exact: true }).tap();
    await list.waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  },
  async "펼침 설정: 목록과 내용이 나란히 보이고, 접었다 펴도 쓰던 것이 남는다"(page) {
    if (!(await button(page, "설정").isVisible())) await button(page, "사이드바 열기").tap();
    await button(page, "설정").tap();
    const list = page.getByRole("navigation", { name: "설정 항목" });
    await list.waitFor();
    await page.getByLabel("서버 주소").waitFor();
    await list.getByRole("button", { name: /^동기화/ }).tap();
    await page.getByLabel("서버 주소").fill("https://sync.example.com");
    await page.setViewportSize(FOLDED);
    await list.waitFor({ state: "hidden" });
    await page.setViewportSize(UNFOLDED);
    await list.waitFor();
    assert.equal(await page.getByLabel("서버 주소").inputValue(), "https://sync.example.com");
  },
  async "가계부 메뉴: 접으면 아래 줄과 전체 창, 펼치면 사이드바에서 고른다"(page) {
    await visit(page, "ledger");
    const bar = page.getByRole("navigation", { name: "가계부 보기" });
    const box = await bar.boundingBox();
    assert.ok(box.y > FOLDED.height - 120, "아래에 있다");
    await bar.getByRole("button", { name: "내역", exact: true }).tap();
    await page.waitForURL(/ledger\/list/);
    await button(page, "가계부 전체 메뉴").tap();
    const sheet = page.locator("[data-slot=popover-content]");
    assert.equal(await sheet.getByRole("button").count(), 11);
    await sheet.getByRole("button", { name: "예산" }).tap();
    await page.waitForURL(/ledger\/budget/);
    await sheet.waitFor({ state: "detached" });
    assert.equal(await button(page, "가계부 전체 메뉴").textContent().then((t) => t.trim()), "예산");
    await page.setViewportSize(UNFOLDED);
    await bar.waitFor({ state: "detached" });
    await page.locator("aside[aria-label=사이드바]").getByRole("button", { name: "자산", exact: true }).tap();
    await page.waitForURL(/ledger\/assets/);
    await button(page, "사이드바 접기").tap();
    await bar.getByRole("button", { name: "분류" }).tap();
    await page.waitForURL(/ledger\/categories/);
  },
  async "접었다 펴기: 메모에서 보던 문단과 쓰던 글이 그대로다"(page) {
    await longNote(page);
    await page.locator(".bn-editor").blur();
    const scroller = page.locator(".bn-editor").locator("xpath=ancestor::*[contains(@class,'overflow-y-auto')][1]");
    const top = () =>
      scroller.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return [...el.querySelectorAll(".bn-inline-content")].findIndex((p) => p.getBoundingClientRect().bottom > r.top + 4) + 1;
      });
    await scroller.evaluate((el) => (el.scrollTop = el.querySelectorAll(".bn-inline-content")[14].getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop));
    await settle(page);
    const before = await top();
    for (const size of [UNFOLDED, { width: 823, height: 660 }, FOLDED]) {
      await page.setViewportSize(size);
      await page.waitForTimeout(800);
      assert.equal(await top(), before, `${size.width}에서도 같은 문단이 맨 위다`);
    }
    await page.locator(".bn-inline-content").nth(before).tap();
    await page.keyboard.insertText("이어서");
    await page.setViewportSize(UNFOLDED);
    await settle(page);
    await page.keyboard.insertText("쓴다");
    await main(page).getByText("이어서쓴다").waitFor();
  },
  async "접었다 펴기: 입력하던 내역과 일정 창이 그대로다"(page) {
    await visit(page, "ledger");
    await button(page, "현금 추가").tap();
    await page.getByLabel("이름").fill("지갑");
    await button(page, "저장").tap();
    await button(page, "내역 추가").tap();
    await page.getByLabel("내용").fill("점심");
    await page.setViewportSize(UNFOLDED);
    await settle(page);
    assert.equal(await page.getByLabel("내용").inputValue(), "점심");
    await page.keyboard.press("Escape");
    await page.setViewportSize(FOLDED);
    await visit(page, "calendar");
    await button(page, "새 일정").tap();
    await page.getByPlaceholder("일정 제목").fill("치과");
    for (const size of [UNFOLDED, FOLDED]) {
      await page.setViewportSize(size);
      await settle(page);
      assert.equal(await page.getByPlaceholder("일정 제목").inputValue(), "치과");
      const form = await page.locator("[data-slot=popover-content]").boundingBox();
      assert.ok(form.x >= 0 && form.y >= 0 && form.x + form.width <= size.width && form.y + form.height <= size.height, "창이 화면 안에 있다");
    }
  },
  async "접음: 일정은 길게 눌러 옮기고, 그냥 밀면 다음 달로 넘어간다"(page) {
    await visit(page, "calendar/month/2027-03-10");
    await button(page, "새 일정").tap();
    await page.getByPlaceholder("일정 제목").fill("치과");
    await button(page, "저장").tap();
    await page.getByPlaceholder("일정 제목").waitFor({ state: "detached" });
    const chip = main(page).locator("button[data-event]").filter({ hasText: "치과" });
    const cell = (day) => page.locator(`[data-day="${day}"]`);
    const from = await center(chip);
    const day = await page.evaluate(([x, y]) => document.elementsFromPoint(x, y).find((e) => e.closest("[data-day]")).closest("[data-day]").dataset.day, from);
    const target = `${day.slice(0, 8)}${String(Number(day.slice(8)) > 15 ? Number(day.slice(8)) - 7 : Number(day.slice(8)) + 7).padStart(2, "0")}`;
    await finger(page, [from, await center(cell(target))], 500);
    const [x, y] = await center(chip);
    const box = await cell(target).boundingBox();
    assert.ok(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height, `${day}에서 ${target}로 옮겨진다`);
    const title = await main(page).getByText(/^20\d\d년 \d+월$/).first().textContent();
    await finger(page, [[300, 600], [80, 605]]);
    assert.notEqual(await main(page).getByText(/^20\d\d년 \d+월$/).first().textContent(), title);
  },
  async "접음: 보드 카드를 길게 눌러 옮기고, 밀면 칸이 넘어간다"(page) {
    await project(page);
    await page.getByRole("tab", { name: "보드" }).tap();
    const card = main(page).getByText("짐 싸기");
    await card.waitFor();
    await settle(page);
    const board = card.locator("xpath=ancestor::*[contains(@class,'overflow-x-auto')][1]");
    const from = await center(card);
    await finger(page, [from, [from[0] - 220, from[1]]]);
    assert.ok((await board.evaluate((el) => el.scrollLeft)) > 50, "그냥 밀면 옆 칸이 보인다");
    await board.evaluate((el) => (el.scrollLeft = 0));
    await settle(page);
    const start = await center(card);
    await finger(page, [start, [FOLDED.width - 12, start[1]], [FOLDED.width - 14, start[1] + 6]], 500);
    await page.getByRole("tab", { name: "표" }).tap();
    await main(page).getByText("진행 중").waitFor();
  },
  async "접음: 작업을 누르면 상세가 화면을 채우고, 닫으면 표로 돌아온다"(page) {
    await project(page);
    await main(page).getByText("짐 싸기").tap();
    const panel = page.locator("aside[aria-label='작업 상세']");
    await panel.waitFor();
    await settle(page);
    assert.equal((await panel.boundingBox()).width, FOLDED.width);
    const shot = await page.screenshot();
    await panel.getByLabel("설명에 사진 넣기 파일").setInputFiles([1, 2].map((n) => ({ name: `${n}.png`, mimeType: "image/png", buffer: shot })));
    await button(page, "사진 2 크게 보기").tap();
    const viewer = page.getByRole("dialog", { name: "사진 크게 보기" });
    await viewer.getByText("2 / 2").waitFor();
    await settle(page);
    await finger(page, [[100, 400], [300, 405]]);
    await viewer.getByText("1 / 2").waitFor();
    const image = viewer.getByAltText("크게 본 사진");
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await settle(page);
      const b = await image.boundingBox();
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= size.width && b.y + b.height <= size.height, `${size.width}에서 사진이 다 보인다`);
      assert.ok(await fits(page));
    }
    await page.setViewportSize(FOLDED);
    await viewer.getByRole("button", { name: "닫기" }).tap();
    await viewer.waitFor({ state: "detached" });
    await panel.locator("[data-back]").tap();
    await panel.waitFor({ state: "detached" });
  },
  async "접음: 작업 상세에서 하위의 하위를 넣으면 표에서 펼쳐 볼 수 있다"(page) {
    await project(page);
    await main(page).getByText("짐 싸기").tap();
    const panel = page.locator("aside[aria-label='작업 상세']");
    await panel.getByLabel("하위 작업 추가").fill("상자 사기");
    await page.keyboard.press("Enter");
    await button(panel, "상자 사기에 하위 작업 추가").tap();
    await page.keyboard.insertText("크기 재기");
    await page.keyboard.press("Enter");
    await panel.locator("[data-sub]").nth(1).waitFor();
    await panel.locator("[data-back]").tap();
    await panel.waitFor({ state: "detached" });
    for (const at of [0, 0]) await main(page).getByRole("button", { name: "하위 작업 펼치기" }).nth(at).tap();
    await main(page).locator("[data-depth='2']").getByText("크기 재기").waitFor();
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await settle(page);
      assert.ok(await fits(page), `${size.width}에서 넘친다`);
    }
  },
};

await runChecks({ browser, checks, open, errors, shots: process.argv[2] });
