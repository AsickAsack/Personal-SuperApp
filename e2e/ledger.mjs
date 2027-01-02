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
  await page.locator("[data-slot=dialog-content]").waitFor({ state: "detached" });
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

// 저장을 빠르게 두 번 눌러도 한 건이고, 바깥을 눌러도 쓰던 것이 남는다
await page.getByRole("searchbox").fill("");
await button("내역 추가").click();
await page.fill("#tx-amount", "7000");
await page.fill("#tx-payee", "두번");
await page.mouse.click(5, 450);
await page.waitForTimeout(300);
assert.equal(await page.inputValue("#tx-payee"), "두번");
await page.keyboard.press("Escape");
await page.locator("[data-slot=dialog-content]").waitFor({ state: "detached" });
await button("이어 쓰기").click();
assert.equal(await page.inputValue("#tx-amount"), "7,000");
assert.equal(await page.inputValue("#tx-payee"), "두번");
await button("저장").dblclick();
await page.locator("[data-slot=dialog-content]").waitFor({ state: "detached" });
assert.equal(await main.getByRole("button", { name: /두번/ }).count(), 1);
await main.getByRole("button", { name: /두번/ }).click();
await button("삭제").click();
await main.getByRole("button", { name: /두번/ }).waitFor({ state: "detached" });

await go("recurring");
await button("고정 내역 추가").click();
await page.fill("#rc-name", "월세");
await page.fill("#rc-amount", "50만");
await pick("#rc-account", "국민은행");
await page.click("#rc-start");
await page.getByRole("button", { name: "이전 달" }).last().click();
await page.getByRole("button", { name: /11월 30일/ }).click();
await page.getByText("오늘까지의 2건을 바로 기록합니다.").waitFor();
await save();
await main.getByText("1월 30일, 30일 뒤").waitFor();
await main.getByText("월세").first().click();
await button("삭제").click();
await main.getByText("1월 30일, 30일 뒤").waitFor({ state: "detached" });
// 앞에서 지운 내역의 알림이 아직 남아 있을 수 있다.
await page.locator("[data-sonner-toast]").filter({ hasText: "고정 내역을 삭제했습니다." }).getByRole("button", { name: "되돌리기" }).click();
await main.getByText("1월 30일, 30일 뒤").waitFor();

// 펼친 폴드에서 사이드바를 열어도 달력의 금액이 잘리지 않는다
await page.setViewportSize({ width: 707, height: 775 });
await go("calendar");
await button("다음 달").first().click();
await main.getByText("50만").first().waitFor();
assert.deepEqual(await main.locator("span.truncate").evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent)), []);
await button("이전 달").first().click();
await page.setViewportSize({ width: 1440, height: 900 });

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
await main.getByRole("button", { name: /신한카드.*낼 돈.*41,000/ }).waitFor();

// 날짜는 단추와 화살표 키로 하루씩 옮긴다
await go("list");
await button("내역 추가").click();
const date = page.locator("#tx-date");
await button("어제").click();
await button("하루 뒤로").click();
assert.equal(await button("오늘").getAttribute("aria-pressed"), "true");
await date.focus();
await page.keyboard.press("ArrowLeft");
assert.match(await date.innerText(), /12월 30일/);
await page.keyboard.press("Escape");
await page.locator("[data-slot=dialog-content]").waitFor({ state: "detached" });

// 쓰던 할부는 남은 것만 적고, 이번 달 지출은 그대로다
await go("installments");
await button("쓰던 할부 등록").click();
await page.fill("#ci-name", "노트북");
await pick("#ci-card", "신한카드");
await pick("#ci-total", "12개월");
await pick("#ci-left", "5번");
await page.getByLabel("매달 내는 금액").last().fill("10만");
await page.getByText("12개월 중 7번 냈습니다. 2027년 1월 14일부터 매달 100,000원씩 5번 더 내면 끝납니다.").waitFor();
await shot("carried");
await save();
await main.getByText("12개월 중 7번 냄, 신한카드").waitFor();
await go("summary");
await main.getByText("2026년 12월에 쓴 돈").waitFor();
await main.getByText("553,000", { exact: false }).first().waitFor();

// 금액이 바뀌는 고정 내역은 예상 금액으로 적고 실제 금액을 묻는다
await go("recurring");
await button("고정 내역 추가").click();
await page.fill("#rc-name", "도시가스");
await page.fill("#rc-amount", "50000");
await pick("#rc-account", "국민은행");
await page.getByLabel("금액이 매번 달라요").click();
assert.equal(await page.getByLabel("계속 반복").isChecked(), true);
await page.getByLabel("계속 반복").click();
await page.getByText(/까지 12번 기록합니다/).waitFor();
await save();
await go("summary");
await page.getByLabel("도시가스 실제 금액").fill("47300");
await button("도시가스 금액 확인").click();
await main.getByText("실제 금액을 넣어 주세요").waitFor({ state: "detached" });
await main.getByText("600,300", { exact: false }).first().waitFor();

// 자산 비밀번호를 걸면 앱을 다시 열 때 잔액을 가린다
// 걸기 전에는 요약과 자산 화면 모두 가릴 수 있다고 알린다
await go("assets");
await button("비밀번호 걸기").waitFor();
await button("가리기").waitFor();
await go("summary");
await button("가리기").click();
await page.fill("#lock-password", "1234");
await page.fill("#lock-again", "1234");
await page.getByRole("dialog").getByRole("button", { name: "비밀번호 걸기" }).click();
await button("적어 두었어요").click();
assert.equal(await button("가리기").count(), 0);
await main.getByText("가진 돈", { exact: true }).waitFor();
await page.reload();
await main.getByPlaceholder("비밀번호").waitFor();
const sidebar = page.getByRole("complementary");
const hidden = async () => {
  await sidebar.getByRole("button", { name: /국민은행/ }).getByLabel("금액 가림").waitFor();
  for (const text of ["1,952,700", "가진 돈", "195.3만"]) assert.equal(await page.getByText(text).count(), 0, text);
};
await hidden(); // 요약의 순자산과 사이드바
await sidebar.getByRole("button", { name: /국민은행/ }).click(); // 계좌 화면
await main.getByPlaceholder("비밀번호").waitFor();
await hidden();
assert.equal(await page.getByText("1,952,700").count(), 0);
await go("assets");
await main.getByPlaceholder("비밀번호").fill("틀림");
await button("열기").click();
await main.getByText("비밀번호가 맞지 않습니다", { exact: false }).waitFor();
await main.getByPlaceholder("비밀번호").fill("1234");
await button("열기").click();
await main.getByRole("button", { name: /국민은행.*1,952,700/ }).waitFor();
// 다른 화면에 다녀와도 열려 있다
await page.goto("http://localhost:1420/#/notes");
await go("assets");
await main.getByRole("button", { name: /국민은행.*1,952,700/ }).waitFor();

// 창이 좁아도 줄의 내용이 칸을 넘어 옆 칸을 덮지 않는다
const over = [];
for (const width of [1280, 1024, 768, 390]) {
  await page.setViewportSize({ width, height: 820 });
  for (const view of ["summary", "list", "calendar", "stats", "budget", "recurring", "cards", "installments", "assets"]) {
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
