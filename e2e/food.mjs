// 맛집 화면 시험. 지도는 가짜 바탕을 주어 인터넷 없이 돈다. 가게와 주소는 모두 지어낸 것이다.
// 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/food.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const SIZES = { PC: { width: 1280, height: 800 }, 접음: { width: 369, height: 850 }, 펼침: { width: 707, height: 775 } };
const shots = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ["--enable-unsafe-swiftshader"] });
const errors = [];
const { csp } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).app.security;
const SHARED = "[네이버 지도]\n어느국밥 본점\n서울 마포구 어느길 1 1층\nhttps://naver.me/abc123";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR42mP4z8CAB+GTG8HSALfKY52fTcuYAAAAAElFTkSuQmCC", "base64");

/** 안드로이드의 공유 대신 */
function fake() {
  let onAdded = () => {};
  let text = null;
  window.__share = (next) => {
    text = next;
    onAdded();
  };
  window.__sharedText = {
    take: async () => {
      const taken = text;
      text = null;
      return taken;
    },
    watch: async (listener) => void (onAdded = listener),
  };
}

async function open(name) {
  const size = name.slice(0, 2);
  const phone = size !== "PC";
  const context = await browser.newContext({
    viewport: SIZES[size], hasTouch: phone, isMobile: phone, deviceScaleFactor: shots ? 2 : 1, locale: "ko-KR", timezoneId: "Asia/Seoul", reducedMotion: "reduce",
    geolocation: { latitude: 37.551, longitude: 126.921 }, permissions: ["geolocation"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !name.includes("인터넷") && errors.push(m.text()));
  await page.clock.setFixedTime(new Date("2027-01-05T12:30:00+09:00"));
  await page.route("https://tiles.openfreemap.org/**", (route) =>
    name.includes("인터넷")
      ? route.abort()
      : route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": "#dfe8e0" } }] }, headers: { "access-control-allow-origin": "*" } }),
  );
  if (phone) await page.addInitScript(fake);
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const main = (page) => page.getByRole("main");
const dialog = (page) => page.getByRole("dialog");
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const go = async (page, path = "") => {
  await page.goto(`http://localhost:1420/#/food${path}`);
  await main(page).getByRole("button").first().waitFor();
};
const shot = async (page, name) => {
  if (!shots) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/${name}.png` });
};
const save = async (page) => {
  await button(page, "저장").click();
  await dialog(page).waitFor({ state: "detached" });
};
async function rate(page, half) {
  const b = await page.getByRole("slider", { name: "별점" }).boundingBox();
  await page.mouse.click(b.x + (b.width * (half - 0.5)) / 10, b.y + b.height / 2);
}
async function add(page, { name, kind, half, way, menu }) {
  await main(page).getByRole("button", { name: /맛집 기록/ }).first().click();
  await page.fill("#food-name", name);
  if (kind) await dialog(page).getByRole("group", { name: "종류" }).getByRole("button", { name: kind, exact: true }).click();
  if (way) await dialog(page).getByRole("tab", { name: way }).click();
  if (half) await rate(page, half);
  if (menu) await page.fill("#food-menu", menu);
}
const pinMap = (page) => dialog(page).getByRole("group", { name: "핀 찍을 지도" });
async function ready(map) {
  await map.locator("canvas").waitFor();
  await map.page().waitForTimeout(500);
}

async function flow(page, size) {
  await go(page);
  await button(page, "첫 맛집 기록하기").waitFor();
  await add(page, { name: "어느국밥", kind: "한식", half: 9, menu: "순대국밥" });
  await page.fill("#food-amount", "9000");
  await dialog(page).getByRole("button", { name: "또 갈래요", exact: true }).click();
  await page.fill("#food-comment", "국물이 진하다.\n깍두기가 맛있다.");
  await page.getByLabel("음식 사진 넣기 파일").setInputFiles([1, 2].map((n) => ({ name: `${n}.png`, mimeType: "image/png", buffer: PNG })));
  await dialog(page).getByRole("list", { name: "넣을 사진" }).getByRole("listitem").nth(1).waitFor();
  await page.fill("#food-address", "서울특별시 마포구 어느길 1");
  await page.fill("#food-link", "naver.me/abc");
  await button(page, "저장").click();
  await dialog(page).getByText("링크는 https://로 시작해야 합니다.").waitFor();
  await page.fill("#food-link", "https://naver.me/abc123");
  await button(page, "지도에 핀 찍기").click();
  const map = pinMap(page);
  await ready(map);
  await map.locator("canvas").click({ position: { x: 150, y: 150 } });
  await map.getByRole("button", { name: "어느국밥" }).waitFor();
  await dialog(page).getByText("핀을 끌거나 다른 곳을 눌러 옮깁니다.").waitFor();
  assert.ok(await fits(page));
  await shot(page, `${size}-폼`);
  await save(page);

  // 저장하면 그 가게가 열린다
  await main(page).getByRole("heading", { name: "어느국밥" }).waitFor();
  const records = main(page).getByRole("region", { name: "먹은 기록" });
  for (const text of ["순대국밥", "9,000원", "또 갈래요", "깍두기가 맛있다."]) await records.getByText(text).waitFor();
  await records.getByRole("img", { name: "별점 4.5" }).waitFor();
  await records.getByRole("button", { name: "사진 2 크게 보기" }).click();
  await button(page, "닫기").click();
  await button(page, "네이버 지도에서 보기").waitFor();
  await ready(main(page).getByRole("group", { name: "어느국밥 지도" }));

  // 같은 가게에 또 적으면 평균이 바뀐다
  await main(page).getByRole("button", { name: "먹은 기록" }).click();
  await dialog(page).getByRole("tab", { name: "배달" }).click();
  await rate(page, 6);
  await button(page, "안 시킬래요").click();
  await save(page);
  await main(page).getByText("2번 먹음").waitFor();
  await main(page).getByRole("img", { name: "별점 3.8" }).waitFor();
  await shot(page, `${size}-가게`);
  await page.reload();
  await main(page).getByText("2번 먹음").waitFor();

  await go(page);
  await add(page, { name: "어느피자", kind: "피자", half: 7, way: "배달" });
  await save(page);
  await main(page).getByRole("heading", { name: "어느피자" }).waitFor();
  await go(page);
  const places = main(page).getByRole("listitem").getByRole("button");
  await places.nth(1).waitFor();
  await shot(page, `${size}-목록`);
  await page.getByRole("searchbox", { name: "맛집 검색" }).fill("깍두기");
  await places.filter({ hasText: "어느피자" }).waitFor({ state: "detached" });
  assert.equal(await places.count(), 1);
  await main(page).getByRole("button", { name: "초기화" }).click();
  await button(page, "또 갈 곳").click();
  await main(page).getByText("조건에 맞는 가게가 없습니다.").waitFor();
  await main(page).getByRole("button", { name: "초기화" }).click();

  // 지도에서 핀을 누르면 가게가 나온다
  await (size === "PC" ? page.getByLabel("사이드바", { exact: true }) : page.getByRole("navigation", { name: "맛집 보기" })).getByRole("button", { name: "지도" }).click();
  const all = main(page).getByRole("group", { name: "맛집 지도" });
  await ready(all);
  await main(page).getByText("위치를 넣지 않은 1곳은 목록에 있습니다.").waitFor();
  await all.getByRole("button", { name: "어느국밥" }).click();
  await shot(page, `${size}-지도`);
  assert.ok(await fits(page));
  await main(page).getByRole("button", { name: /어느국밥.*2번 먹음/ }).click();
  await main(page).getByRole("heading", { name: "어느국밥" }).waitFor();
}

const checks = {
  "PC: 적고, 고르고, 지도에서 연다": (page) => flow(page, "PC"),
  "접음: 적고, 고르고, 지도에서 연다": (page) => flow(page, "접음"),
  "펼침: 적고, 고르고, 지도에서 연다": (page) => flow(page, "펼침"),
  async "PC: 이미 있는 가게 이름을 적으면 거기에 기록을 더한다. 기록과 가게를 지웠다 되돌린다"(page) {
    await go(page);
    await add(page, { name: "어느카페", half: 8 });
    await save(page);
    await go(page);
    await add(page, { name: "카페", half: 4, menu: "케이크" });
    await dialog(page).getByRole("button", { name: /어느카페.*이 가게에 기록 추가/ }).click();
    await page.locator("#food-name").waitFor({ state: "detached" });
    assert.equal(await page.inputValue("#food-menu"), "케이크", "적던 기록은 남는다");
    await save(page);
    await main(page).getByText("2번 먹음").waitFor();
    await main(page).getByRole("button", { name: /기록 더 보기/ }).first().click();
    await page.getByRole("menuitem", { name: "지우기" }).click();
    await main(page).getByText("1번 먹음").waitFor();
    await button(page, "되돌리기").click();
    await main(page).getByText("2번 먹음").waitFor();
    await button(page, "가게 더 보기").click();
    await page.getByRole("menuitem", { name: "가게 지우기" }).click();
    await main(page).getByText("먹은 곳을 적어 두세요").waitFor();
    await button(page, "되돌리기").last().click();
    await main(page).getByRole("listitem").waitFor();
  },
  async "PC: 지도에서 복사한 글을 붙여 넣으면 이름과 주소를 나눠 넣는다"(page) {
    await go(page);
    await add(page, { name: "" });
    await page.locator("#food-link").evaluate((el, text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    }, SHARED);
    assert.deepEqual([await page.inputValue("#food-name"), await page.inputValue("#food-address"), await page.inputValue("#food-link")], ["어느국밥 본점", "서울 마포구 어느길 1 1층", "https://naver.me/abc123"]);
  },
  async "접음: 지도 앱에서 공유하면 채워진 폼이 열리고, 쓰던 폼이면 빈칸만 채운다"(page) {
    await page.goto("http://localhost:1420/#/notes");
    await main(page).getByRole("button").first().waitFor();
    await page.evaluate((text) => window.__share(text), SHARED);
    await page.waitForURL(/#\/@[^/]+\/food/);
    await dialog(page).waitFor();
    assert.deepEqual([await page.inputValue("#food-name"), await page.inputValue("#food-address"), await page.inputValue("#food-link")], ["어느국밥 본점", "서울 마포구 어느길 1 1층", "https://naver.me/abc123"]);
    await save(page);

    // 같은 링크면 그 가게에 기록을 더한다
    await page.evaluate((text) => window.__share(text), SHARED);
    await dialog(page).getByRole("heading", { name: "어느국밥 본점, 먹은 기록" }).waitFor();
    await button(page, "취소").click();
    await dialog(page).waitFor({ state: "detached" });

    await go(page);
    await add(page, { name: "내가 부르는 이름", menu: "라멘" });
    await page.evaluate(() => window.__share("어느라멘\nhttps://maps.app.goo.gl/xyz"));
    await page.waitForFunction(() => document.querySelector("#food-link").value.endsWith("xyz"));
    assert.deepEqual([await page.inputValue("#food-name"), await page.inputValue("#food-menu")], ["내가 부르는 이름", "라멘"]);
  },
  async "접음: 현재 위치를 누르면 거기에 핀을 찍는다"(page) {
    await go(page);
    await add(page, { name: "어느분식" });
    await button(page, "지도에 핀 찍기").click();
    await ready(pinMap(page));
    await button(page, "현재 위치").click();
    await pinMap(page).getByRole("button", { name: "어느분식" }).waitFor();
  },
  async "PC: 인터넷이 없으면 지도 대신 알리고, 기록은 그대로 저장된다"(page) {
    await go(page);
    await add(page, { name: "어느술집" });
    await button(page, "지도에 핀 찍기").click();
    await dialog(page).getByText("지도를 받지 못했습니다. 인터넷 연결을 확인해 주세요.").waitFor();
    await save(page);
    await main(page).getByRole("heading", { name: "어느술집" }).waitFor();
  },
};
// 앱과 같은 보안 정책에서도 지도가 그려지는지. 개발 서버는 정책에 걸리는 코드를 끼우므로 빌드한 화면(pnpm preview)에서만 본다.
if (!(await (await fetch("http://localhost:1420/")).text()).includes("/@vite/client")) {
  // 브라우저에서 쓰는 SQLite(wasm)는 앱에는 없으므로 그것만 더 허용한다.
  const policy = `${csp}; script-src 'self' 'wasm-unsafe-eval'`;
  checks["PC: 앱의 보안 정책에서도 지도가 그려진다"] = async (page) => {
    await page.route("http://localhost:1420/**", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": policy } });
    });
    await go(page, "/map");
    await add(page, { name: "어느빵집" });
    await button(page, "지도에 핀 찍기").click();
    await ready(pinMap(page));
    await pinMap(page).locator("canvas").click({ position: { x: 100, y: 100 } });
    await pinMap(page).getByRole("button", { name: "어느빵집" }).waitFor();
    assert.equal(await dialog(page).getByText("지도를 받지 못했습니다").count(), 0);
  };
}
await runChecks({ browser, checks, open, errors, shots });
