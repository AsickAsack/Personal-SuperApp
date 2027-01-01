// 리뷰 화면 시험(게임, 영화·드라마, 책). 맛집은 food.mjs. 작품은 모두 지어낸 것이다.
// 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/reviews.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const SIZES = { PC: { width: 1280, height: 800 }, 접음: { width: 369, height: 850 }, 펼침: { width: 707, height: 775 } };
const shots = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR42mP4z8CAB+GTG8HSALfKY52fTcuYAAAAAElFTkSuQmCC", "base64");

async function open(name) {
  const size = name.slice(0, 2);
  const phone = size !== "PC";
  const context = await browser.newContext({ viewport: SIZES[size], hasTouch: phone, isMobile: phone, locale: "ko-KR", timezoneId: "Asia/Seoul", reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.clock.setFixedTime(new Date("2027-01-05T12:30:00+09:00"));
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const main = (page) => page.getByRole("main");
const dialog = (page) => page.getByRole("dialog");
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const go = async (page, path) => {
  await page.goto(`http://localhost:1420/#/reviews/${path}`);
  await main(page).getByRole("button").first().waitFor();
};
const save = async (page) => {
  await button(page, "저장").click();
  await dialog(page).waitFor({ state: "detached" });
};
const choose = (page, group, name) => dialog(page).getByRole("group", { name: group }).getByRole("button", { name, exact: true }).click();
/** 사이드바나 폰 아래 줄에서 종류를 바꾼다. */
const section = (page, size, name) => (size === "PC" ? page.getByLabel("사이드바", { exact: true }) : page.getByRole("navigation", { name: "리뷰 보기" })).getByRole("button", { name, exact: true }).click();

async function flow(page, size) {
  await go(page, "game");
  await button(page, "첫 게임 기록하기").click();
  await button(page, "저장").click();
  await dialog(page).getByText("게임 이름을 적어 주세요.").waitFor();
  await page.fill("#work-title", "어느 던전");
  await choose(page, "플랫폼", "스팀");
  await choose(page, "장르", "직접 적기");
  await dialog(page).getByRole("textbox", { name: "장르 직접 적기" }).fill("덱 빌딩");
  await page.getByRole("slider", { name: "별점" }).focus();
  for (let i = 0; i < 9; i++) await page.keyboard.press("ArrowRight");
  await page.fill("#work-body", "40시간, 도적으로 시작");
  await page.fill("#work-good", "카드가 맞물릴 때 짜릿하다.");
  await page.fill("#work-insight", "작은 선택이 쌓여 큰 차이가 난다.");
  await page.getByLabel("사진 넣기 파일").setInputFiles({ name: "1.png", mimeType: "image/png", buffer: PNG });
  await dialog(page).getByRole("list", { name: "넣을 사진" }).getByRole("listitem").waitFor();
  assert.ok(await fits(page));
  await save(page);
  await main(page).getByRole("heading", { name: "어느 던전" }).waitFor();
  for (const text of ["스팀", "덱 빌딩", "끝냄", "40시간, 도적으로 시작"]) await main(page).getByText(text, { exact: true }).waitFor();
  await main(page).getByRole("img", { name: "별점 4.5" }).waitFor();
  assert.equal(await main(page).getByRole("region", { name: "아쉬웠던 점" }).count(), 0, "적지 않은 칸은 보이지 않는다");
  await main(page).getByRole("button", { name: "사진 1 크게 보기" }).waitFor();
  await page.reload();
  await main(page).getByRole("heading", { name: "어느 던전" }).waitFor();

  // 직접 적은 장르는 다음부터 단추로 나온다
  await main(page).locator("header").getByRole("button", { name: "게임", exact: true }).click();
  await main(page).getByRole("button", { name: "게임 기록", exact: true }).click();
  await page.fill("#work-title", "어느 퍼즐");
  await choose(page, "장르", "덱 빌딩");
  await dialog(page).getByRole("tab", { name: "하는 중" }).click();
  assert.equal(await page.locator("#work-end").count(), 0);
  await save(page);
  await main(page).getByText("하는 중").waitFor();
  await main(page).locator("header").getByRole("button", { name: "게임", exact: true }).click();
  await main(page).getByRole("tab", { name: "모아 보기" }).click();
  await main(page).getByText("카드가 맞물릴 때 짜릿하다.").waitFor();
  await button(page, "인사이트").click();
  await main(page).getByText("작은 선택이 쌓여 큰 차이가 난다.").waitFor();
  assert.ok(await fits(page));

  // 책
  await section(page, size, "책");
  await button(page, "첫 책 기록하기").click();
  await page.fill("#work-title", "어느 여름의 책");
  await page.fill("#work-creator", "어느 작가");
  await page.fill("#work-quotes", "첫 문장이다.\n둘째 문장이다.");
  await page.fill("#work-body", "독후감 첫 문단이다.\n\n".repeat(30));
  assert.ok(await fits(page));
  await save(page);
  assert.equal(await main(page).getByRole("region", { name: "기억에 남는 문장" }).getByRole("listitem").count(), 2);
  assert.ok(await fits(page));

  // 영화·드라마
  await main(page).locator("header").getByRole("button", { name: "책", exact: true }).click();
  await section(page, size, "영화·드라마");
  await button(page, "첫 영화·드라마 기록하기").click();
  await page.fill("#work-title", "어느 드라마 시즌 2");
  await choose(page, "본 곳", "넷플릭스");
  await choose(page, "종류", "드라마");
  await page.fill("#work-body", "마지막 회가 좋았다.");
  await save(page);
  await main(page).getByText("마지막 회가 좋았다.").waitFor();

  // 다른 곳에 갔다 와도 보던 종류가 열린다
  await page.goto("http://localhost:1420/#/notes");
  await page.goto("http://localhost:1420/#/reviews");
  await main(page).getByRole("listitem").getByRole("button", { name: /어느 드라마 시즌 2/ }).waitFor();
  assert.ok(await fits(page));
}

const checks = {
  "PC: 게임, 책, 영화·드라마를 적고 모아 본다": (page) => flow(page, "PC"),
  "접음: 게임, 책, 영화·드라마를 적고 모아 본다": (page) => flow(page, "접음"),
  "펼침: 게임, 책, 영화·드라마를 적고 모아 본다": (page) => flow(page, "펼침"),
  async "PC: 저장하지 않고 닫으면 이어 쓸 수 있고, 앱이 꺼져도 쓰던 글이 남는다"(page) {
    await go(page, "book");
    await button(page, "첫 책 기록하기").click();
    await page.fill("#work-title", "쓰던 책");
    await page.fill("#work-body", "길게 쓰던 글");
    await page.keyboard.press("Escape");
    await dialog(page).waitFor({ state: "detached" });
    await button(page, "이어 쓰기").click();
    assert.equal(await page.inputValue("#work-body"), "길게 쓰던 글");
    await page.fill("#work-body", "더 길게 쓰던 글");
    await page.reload();
    await button(page, "첫 책 기록하기").click();
    await dialog(page).getByText("저장하지 못하고 꺼진 글을 불러왔습니다.").waitFor();
    assert.deepEqual([await page.inputValue("#work-title"), await page.inputValue("#work-body")], ["쓰던 책", "더 길게 쓰던 글"]);
    await save(page);
    await button(page, "고치기").click();
    await dialog(page).getByRole("heading", { name: "책 기록 고치기" }).waitFor();
    assert.equal(await dialog(page).getByRole("status").count(), 0);
    await button(page, "취소").click();
    await dialog(page).waitFor({ state: "detached" });
    assert.equal(await button(page, "이어 쓰기").count(), 0, "바뀐 것이 없으면 묻지 않는다");
  },
  async "PC: 썸네일을 링크로 받거나 올리고, 자리에 맞춘다"(page) {
    const cors = { "access-control-allow-origin": "*" };
    await page.route("https://store.example/**", (route) =>
      route.request().url().endsWith("/game")
        ? route.fulfill({ contentType: "text/html", headers: cors, body: '<meta property="og:image" content="/art.png">' })
        : route.fulfill({ contentType: "image/png", headers: cors, body: PNG }),
    );
    await go(page, "game");
    await button(page, "첫 게임 기록하기").click();
    await page.fill("#work-title", "어느 던전");
    await page.fill("#work-cover-link", "https://store.example/game");
    await button(page, "가져오기").click();
    const whole = button(page, "전체 보이기");
    await whole.waitFor();
    assert.equal(await whole.getAttribute("aria-pressed"), "true", "넓은 자리에 정사각형 그림이면 전체가 보인다");
    await page.getByRole("slider", { name: "썸네일 크기" }).fill("2");
    assert.equal(await whole.getAttribute("aria-pressed"), "false");
    await save(page);
    const image = main(page).locator("article img").first();
    await image.waitFor();
    assert.match(await image.getAttribute("style"), /scale\(2\)/);

    await go(page, "book");
    await button(page, "첫 책 기록하기").click();
    await page.fill("#work-title", "어느 책");
    await page.getByLabel("썸네일 올리기 파일").setInputFiles({ name: "1.png", mimeType: "image/png", buffer: PNG });
    const frame = dialog(page).getByRole("group", { name: "썸네일 위치" });
    const box = await frame.boundingBox();
    await page.mouse.move(box.x + 60, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 360, box.y + 60, { steps: 4 });
    await page.mouse.up();
    assert.match(await frame.locator("img").getAttribute("style"), /object-position: 0% 50%/, "오른쪽으로 끌면 그림의 왼쪽 끝이 보인다");
    await save(page);
    await page.reload();
    await main(page).locator("article img[style*='object-position: 0% 50%']").waitFor();

    // 링크를 적고 "가져오기" 없이 저장해도 들어간다
    await button(page, "고치기").click();
    await button(page, "지우기").click();
    await page.fill("#work-cover-link", "https://store.example/art.png");
    await save(page);
    await main(page).locator("article img[style*='object-position: 50% 50%']").waitFor();
  },
  async "PC: 지웠다 되돌리고, 전체 검색에서 찾아 연다"(page) {
    await go(page, "book");
    await button(page, "첫 책 기록하기").click();
    await page.fill("#work-title", "어느 여름의 책");
    await page.fill("#work-quotes", "바다는 늘 거기 있었다.");
    await save(page);
    await button(page, "기록 더 보기").click();
    await page.getByRole("menuitem", { name: "지우기" }).click();
    await button(page, "첫 책 기록하기").waitFor();
    await button(page, "되돌리기").click();
    await main(page).getByRole("listitem").waitFor();
    await page.goto("http://localhost:1420/#/notes");
    await page.keyboard.press("Control+k");
    await page.keyboard.insertText("바다는");
    await page.getByRole("option", { name: /어느 여름의 책/ }).click();
    await main(page).getByRole("heading", { name: "어느 여름의 책" }).waitFor();
  },
};
await runChecks({ browser, checks, open, errors, shots });
