// 가계부 화면 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/ledger.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const shots = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" })).newPage();
page.setDefaultTimeout(5000);
page.setDefaultNavigationTimeout(30000);
await page.clock.setFixedTime(new Date("2026-12-31T12:00:00"));
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

const go = (view) => page.goto(`http://localhost:1420/#/ledger/${view}`);
const button = (name) => page.getByRole("button", { name, exact: true });
const main = page.getByRole("main");
const save = async () => {
  await button("저장").click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
};
const pick = async (id, name) => {
  await page.click(id);
  await page.getByRole("option", { name, exact: true }).click();
};
const shot = async (name) => {
  if (!shots) return;
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${shots}/${name}.png` });
};

await go("summary");
await button("통장 추가").click();
await page.fill("#ac-name", "국민은행");
await page.fill("#ac-open", "100만");
await save();
await button("내역 추가").waitFor();

await go("cards");
await button("카드 추가").click();
await page.fill("#ac-name", "신한카드");
await pick("#ac-pay", "국민은행");
await page.fill("#ac-target", "300000");
await shot("account");
await save();

await go("list");
await button("내역 추가").waitFor();
await page.keyboard.press("Control+j");
await page.fill("#tx-amount", "12000*3");
await page.fill("#tx-payee", "이마트");
await pick("#tx-account", "신한카드");
await button("식비").click();
await button("장보기").click();
await pick("#tx-installments", "3개월");
await page.getByText("1월 14일에 12,000원부터 3번 나눠 청구됩니다.").waitFor();
await shot("transaction");
await button("저장하고 계속").click();
await page.getByText("이마트 36,000원을 기록했습니다.").waitFor();
// 전에 쓴 가게를 고르면 분류까지 채워진다
await page.fill("#tx-amount", "5000");
await page.click("#tx-payee");
await page.keyboard.type("이");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
assert.equal(await button("장보기").getAttribute("aria-pressed"), "true");
await save();

await button("문자 붙여넣기").click();
await page.getByLabel("문자 내용").fill(
  "[Web발신]\n신한카드(1234)승인 김*우 12,000원(일시불)12/30 13:05 스타벅스강남 누적1,234,000원\n[Web발신]\n신한카드(1234)승인 김*우 5,000원(일시불)12/31 13:05 이마트 누적1,234,000원\n\n[국민은행] 12/25 09:00 입금 3,200,000원 급여 잔액 5,000,000원",
);
await page.getByText("이미 있는 내역").waitFor();
await shot("sms");
await button("2건 기록").click();

await main.getByRole("button", { name: /스타벅스강남/ }).click();
await button("삭제").click();
await button("되돌리기").click();
await page.getByRole("searchbox").fill("벅스");
await main.getByRole("button", { name: /스타벅스강남/ }).waitFor();
assert.equal(await main.getByRole("button", { name: /이마트/ }).count(), 0);

await go("recurring");
await button("고정 내역 추가").click();
await page.fill("#rc-name", "월세");
await page.fill("#rc-amount", "50만");
await pick("#rc-account", "국민은행");
await page.fill("#rc-start", "2026-11-30");
await page.getByText("오늘까지의 2건을 바로 기록합니다.").waitFor();
await save();
await main.getByText("1월 30일, 30일 뒤").waitFor();

await go("budget");
await button("전체 예산 고치기").click();
await page.keyboard.type("100만");
await page.keyboard.press("Enter");
await main.getByText("1,000,000원 중 553,000원 썼습니다.").waitFor();

await go("assets");
await main.getByRole("button", { name: /국민은행/ }).click();
await button("잔액 맞추기").click();
await page.fill("#adjust", "2000000");
await save();

// 다시 열어도 남아 있고, 기준일 전 내역은 잔액에 들어가지 않는다
await page.reload();
await main.getByText("2,000,000").waitFor();
await go("assets");
await main.getByRole("button", { name: /국민은행.*2,000,000/ }).waitFor();
await main.getByRole("button", { name: /신한카드.*-41,000/ }).waitFor();

// 창이 좁아도 줄의 내용이 칸을 넘어 옆 칸을 덮지 않는다
const over = [];
for (const width of [1280, 1024, 768, 390]) {
  await page.setViewportSize({ width, height: 820 });
  for (const view of ["summary", "list", "calendar", "stats", "budget", "recurring", "cards", "assets"]) {
    await go(view);
    await main.locator("button").filter({ visible: true }).first().waitFor();
    await page.waitForTimeout(100);
    const found = await main.locator("button").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map((e) => e.textContent.slice(0, 40)));
    over.push(...found.map((text) => `${view} ${width}px: ${text}`));
    if (width === 1024) await shot(`narrow-${view}`);
  }
}
assert.deepEqual(over, []);
await page.setViewportSize({ width: 1440, height: 900 });

// 전체 검색에서 바로 연다
await go("tx/none");
await page.keyboard.press("Control+k");
await page.keyboard.type("벅스");
await page.getByRole("option", { name: /스타벅스강남/ }).click();
await page.getByRole("dialog").getByText("내역 고치기").waitFor();
assert.equal(await page.inputValue("#tx-payee"), "스타벅스강남");

assert.deepEqual(errors, []);
await browser.close();
console.log("가계부 화면 시험 통과");
