// 카드 알림으로 가계부를 적는 화면 시험. 안드로이드 대신 가짜 알림함을 끼운다. 알림의 모양만 실제이고 값은 모두 지어낸 것이다.
// 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/alerts.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const FOLDED = { width: 369, height: 850 };
const UNFOLDED = { width: 707, height: 775 };
const shots = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const NOW = Date.parse("2027-01-05T12:30:00+09:00");

const alert = (id, app, appName, text, minutesAgo) => ({ id, app, appName, title: appName, text, postedAt: NOW - minutesAgo * 60_000 });
const kb = (id, text, ago) => alert(id, "com.kbcard.cxh.appcard", "KB Pay", text, ago);
const hyundai = (id, text, ago) => alert(id, "com.hyundaicard.appcard", "현대카드", text, ago);

/** 폰의 알림함. 화면을 새로 열어도 남도록 localStorage에 둔다. */
function fake() {
  const read = (key, fallback) => JSON.parse(localStorage.getItem(`fake-${key}`) ?? JSON.stringify(fallback));
  const write = (key, value) => localStorage.setItem(`fake-${key}`, JSON.stringify(value));
  let onAdded = () => {};
  window.__push = (...alerts) => {
    write("alerts", [...read("alerts", []), ...alerts]);
    onAdded();
  };
  window.__cardAlerts = {
    status: async () => read("status", { granted: false, packages: [], hidden: null }),
    dismissHidden: async () => write("status", { ...read("status", {}), hidden: null }),
    choose: async (packages) => write("status", { ...read("status", { granted: false }), packages }),
    apps: async () => [
      { id: "com.kakao.talk", name: "카카오톡" },
      { id: "com.hyundaicard.appcard", name: "현대카드" },
      { id: "com.kbcard.cxh.appcard", name: "KB Pay" },
    ],
    list: async () => read("alerts", []),
    ack: async (ids) => write("alerts", read("alerts", []).filter((a) => !ids.includes(a.id))),
    watch: async (listener) => void (onAdded = listener),
    openSettings: async () => {
      write("status", { ...read("status", { packages: [] }), granted: true });
      document.dispatchEvent(new Event("visibilitychange"));
    },
    openAppInfo: async () => {},
  };
}

async function open(name) {
  const phone = !name.startsWith("PC");
  const context = await browser.newContext({
    viewport: name.startsWith("펼침") ? UNFOLDED : phone ? FOLDED : { width: 1280, height: 800 },
    hasTouch: phone, isMobile: phone, deviceScaleFactor: shots ? 2 : 1, locale: "ko-KR", timezoneId: "Asia/Seoul", reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.clock.setFixedTime(new Date(NOW));
  if (phone) await page.addInitScript(fake);
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const main = (page) => page.getByRole("main");
const go = async (page, view) => {
  await page.goto(`http://localhost:1420/#/ledger/${view}`);
  await main(page).getByRole("heading", { includeHidden: true }).first().waitFor({ state: "attached" });
};
const row = (page, text) => main(page).getByRole("listitem").filter({ hasText: text });
const shot = async (page, name) => {
  if (!shots) return;
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${shots}/${name}.png` });
};
async function addAccount(page, kind, name) {
  await go(page, kind === "통장" ? "summary" : "cards");
  await button(page, kind === "통장" ? "통장 추가" : "카드 추가").first().click();
  await page.fill("#ac-name", name);
  await button(page, "저장").click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
}
async function ready(page) {
  await addAccount(page, "통장", "국민은행");
  await addAccount(page, "카드", "현대카드");
  await go(page, "review");
}
async function setUp(page) {
  await main(page).getByRole("checkbox", { name: "KB Pay" }).click();
  await main(page).getByRole("checkbox", { name: "현대카드" }).click();
  await button(page, "설정 열기").click();
  await main(page).getByText("확인할 결제가 없습니다.").waitFor();
}
const push = (page, ...alerts) => page.evaluate((list) => window.__push(...list), alerts);
const EMART = hyundai("h1", "홍길동 님, 현대 이마트 승인 47,000원 일시불, 01/05 12:10 어느몰수지점\n누적1,230,000원", 20);
const SOCAR = kb("k1", "KB국민체크(1111) 홍*동님 01/05 12:20 31,900원 쏘카 사용", 10);
const MORE = [
  hyundai("h2", "홍길동 님, 현대 이마트 승인 300,000원 3개월, 01/05 12:25 어느가전\n누적1,530,000원", 5),
  hyundai("h3", "홍길동 님, 현대 이마트 승인 8,000원 일시불, 01/05 12:26 어느편의점\n누적1,538,000원", 4),
  hyundai("h4", "홍길동 님, 현대 이마트 승인취소 8,000원 일시불, 01/05 12:27 어느편의점\n누적1,530,000원", 3),
  hyundai("h5", "홍길동 님, 현대 이마트 해외승인 USD 12.00", 2),
  hyundai("h6", "1월 결제예정금액은 523,000원입니다.", 1),
];

async function flow(page, size) {
  await ready(page);
  await main(page).getByRole("checkbox", { name: "KB Pay" }).waitFor();
  await shot(page, `${size}-1-처음 설정`);
  await setUp(page);
  await push(page, EMART, SOCAR, ...MORE);
  await main(page).getByText("쏘카").waitFor();
  assert.equal(await main(page).getByText("결제 알림", { exact: true }).locator("xpath=..").innerText().then((t) => t.replace(/\s+/g, " ")), "결제 알림 3건");
  assert.equal(await page.evaluate(() => localStorage.getItem("fake-alerts")), "[]", "저장소로 옮긴 것은 임시 보관함에서 지운다");
  await shot(page, `${size}-2-확인할 내역`);

  await go(page, "summary");
  await shot(page, `${size}-0-요약`);
  await button(page, "카드 결제 3건을 확인해 주세요").click();

  // 카드를 알면 바로 저장하고, 모르면 골라야 저장된다
  const emart = row(page, "어느몰수지점");
  await emart.getByRole("button", { name: "분류 고르기" }).click();
  await shot(page, `${size}-3-분류 고르기`);
  await emart.getByRole("button", { name: "식비" }).click();
  await emart.getByRole("button", { name: "저장", exact: true }).click();
  await page.getByText("어느몰수지점 47,000원을 기록했습니다.").waitFor();
  const socar = row(page, "쏘카");
  assert.ok(await socar.getByRole("button", { name: "저장", exact: true }).isDisabled());
  await socar.getByRole("combobox").click();
  await page.getByRole("option", { name: "국민은행" }).click();
  await socar.getByRole("button", { name: "저장", exact: true }).click();
  await page.getByText("쏘카 31,900원을 기록했습니다.").waitFor();

  // 같은 가게와 카드는 다음부터 채워져 있다
  await push(page, kb("k2", "KB국민체크(1111) 홍*동님 01/05 12:29 9,900원 쏘카 사용", 1), hyundai("h7", "홍길동 님, 현대 이마트 승인 12,000원 일시불, 01/05 12:29 어느몰수지점\n누적1,542,000원", 1));
  await row(page, "9,900").getByRole("combobox").filter({ hasText: "국민은행" }).waitFor();
  await row(page, "12,000").getByRole("button", { name: "식비" }).waitFor();

  // 자세히 고쳐서 저장해도 확인한 것이 된다
  await row(page, "어느가전").getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: "자세히 고치기" }).click();
  await page.getByRole("dialog").getByRole("combobox").filter({ hasText: "3개월" }).waitFor();
  await button(page, "저장").click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await row(page, "어느가전").waitFor({ state: "detached" });

  await main(page).getByText("읽지 못한 알림").waitFor();
  await page.mouse.move(0, 0); // 가리키고 있으면 알림 줄이 사라지지 않는다
  await page.locator("[data-sonner-toast]").first().waitFor({ state: "detached", timeout: 15000 }); // 펼친 화면에서는 단추를 가린다
  await button(page, "3건 보기").click();
  await main(page).getByText("결제가 아닌 안내").waitFor();
  await shot(page, `${size}-4-걸러 낸 알림`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  await page.reload();
  await row(page, "9,900").waitFor();
  await go(page, "list");
  for (const name of [/어느몰수지점.*47,000/, /쏘카.*31,900/, /어느가전.*300,000/]) await main(page).getByRole("button", { name }).waitFor();
}

const checks = {
  "접음: 알림을 읽어 확인하고 저장한다": (page) => flow(page, "접음"),
  "펼침: 알림을 읽어 확인하고 저장한다": (page) => flow(page, "펼침"),
  async "접음: 안드로이드가 내용을 가리면 알리고, 닫으면 사라진다"(page) {
    await ready(page);
    await setUp(page);
    await page.evaluate(() => {
      const status = JSON.parse(localStorage.getItem("fake-status"));
      localStorage.setItem("fake-status", JSON.stringify({ ...status, hidden: { appName: "KB Pay", at: Date.now() } }));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await main(page).getByText("안드로이드가 KB Pay 알림의 내용을 가렸습니다").waitFor();
    await button(page, "가리지 않게 하기").click();
    await button(page, "명령 복사").waitFor();
    await shot(page, "접음-5-가려진 알림");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await button(page, "닫기").click();
    await main(page).getByText("내용을 가렸습니다").waitFor({ state: "detached" });
    await page.reload();
    await main(page).getByText("확인할 결제가 없습니다.").waitFor();
    assert.equal(await main(page).getByText("내용을 가렸습니다").count(), 0);
  },
  async "접음: 저장을 되돌리고, 넘기고, 이미 적은 내역과 잇는다"(page) {
    await ready(page);
    await setUp(page);
    await push(page, EMART);
    await row(page, "어느몰수지점").getByRole("button", { name: "저장", exact: true }).click();
    await main(page).getByText("확인할 결제가 없습니다.").waitFor();
    await button(page, "되돌리기").click();
    await row(page, "어느몰수지점").getByRole("button", { name: "더 보기" }).click();
    await page.getByRole("menuitem", { name: "적지 않고 넘기기" }).click();
    await main(page).getByText("확인할 결제가 없습니다.").waitFor();
    await go(page, "list");
    await main(page).getByText("이 달에는 아직 내역이 없습니다.").waitFor();

    // 손으로 먼저 적은 것
    await button(page, "내역 추가").click();
    await button(page, "+1만").click();
    await button(page, "+5천").click();
    assert.equal(await page.inputValue("#tx-amount"), "15,000");
    await page.fill("#tx-payee", "빵집");
    await page.click("#tx-account");
    await page.getByRole("option", { name: "현대카드" }).click();
    await shot(page, "접음-5-빠른 입력");
    await button(page, "저장").click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await go(page, "review");
    await push(page, hyundai("h9", "홍길동 님, 현대 이마트 승인 15,000원 일시불, 01/05 12:29 어느빵집\n누적1,542,000원", 1));
    await button(page, "이미 적었음").click();
    await main(page).getByText("확인할 결제가 없습니다.").waitFor();

    // 자주 적는 것을 누르면 카드까지 채워진다
    await go(page, "list");
    await button(page, "내역 추가").click();
    await page.getByRole("group", { name: "자주 적는 내역" }).getByRole("button", { name: /빵집/ }).click();
    assert.equal(await page.inputValue("#tx-payee"), "빵집");
    await shot(page, "접음-6-자주 적는 내역");
  },
  async "PC: 폰에서 읽는다고 알려 준다"(page) {
    await ready(page);
    await main(page).getByText("안드로이드 폰의 Dovle에서 읽습니다").waitFor();
    await shot(page, "PC-확인할 내역");
  },
};
await runChecks({ browser, checks, open, errors, shots });
