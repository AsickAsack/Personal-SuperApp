// 메모 화면 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/notes.mjs [스크린샷 폴더]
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
  await page.goto("http://localhost:1420");
  return page;
}
const title = (page) => page.getByLabel("제목", { exact: true });
const tree = (page, text) => page.getByRole("region", { name: "페이지", exact: true }).getByRole("listitem").filter({ hasText: text }).first();
const saved = async (page) => {
  await page.waitForTimeout(450);
  await page.getByText("저장됨").waitFor();
};
async function create(page, name) {
  await page.getByRole("complementary").getByRole("button", { name: "새 페이지" }).click();
  await page.waitForFunction(() => document.querySelector("textarea[aria-label=제목]")?.value === "");
  await title(page).fill(name);
  await saved(page);
}
async function slash(page, query) {
  await page.keyboard.type(`/${query}`);
  await page.locator(".bn-suggestion-menu").waitFor();
  await page.waitForTimeout(150);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(120);
}
async function blockMenu(page, block, item) {
  await block.hover();
  await page.locator(".bn-side-menu button").last().click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
  await page.waitForTimeout(150);
}
async function createGroup(page, name, cover) {
  await page.getByRole("complementary").getByRole("button", { name: "새 그룹" }).click();
  await page.getByLabel("그룹 이름").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: cover, exact: true }).click();
  await page.getByRole("button", { name: "만들기", exact: true }).click();
  await page.getByLabel("이름", { exact: true }).waitFor();
}
const types = (page) => page.locator(".bn-editor .bn-block-content").evaluateAll((all) => all.map((e) => e.dataset.contentType));

const checks = {
  async "트리: 끌어서 하위로 넣기와 순서 바꾸기, 다시 열어도 유지"(page) {
    for (const name of ["가", "나", "다"]) await create(page, name);
    await tree(page, "다").dragTo(tree(page, "가"));
    await tree(page, "가").getByLabel("접기").waitFor();
    await tree(page, "나").dragTo(tree(page, "가"), { targetPosition: { x: 80, y: 3 } });
    const order = () => page.getByRole("region", { name: "페이지", exact: true }).getByRole("listitem").allInnerTexts();
    await page.waitForTimeout(200);
    assert.deepEqual((await order()).map((t) => t.trim()), ["나", "가", "다"]);
    await page.reload();
    await tree(page, "다").waitFor();
    assert.deepEqual((await order()).map((t) => t.trim()), ["나", "가", "다"]);
  },
  async "휴지통: 넣기, 되돌리기, 되살리기, 완전히 지우기"(page) {
    await create(page, "버릴 것");
    const trash = async () => {
      await tree(page, "버릴 것").click({ button: "right" });
      await page.getByRole("menuitem", { name: "휴지통으로" }).click();
      await tree(page, "버릴 것").waitFor({ state: "detached" });
    };
    await trash();
    await page.getByText("최근에 고친 페이지").waitFor();
    await page.getByRole("button", { name: "되돌리기" }).click();
    await tree(page, "버릴 것").waitFor();
    await trash();
    await page.getByRole("button", { name: /^휴지통/ }).click();
    await page.getByLabel("버릴 것 되살리기").click();
    await page.keyboard.press("Escape");
    await tree(page, "버릴 것").waitFor();
    await trash();
    await page.getByRole("button", { name: /^휴지통/ }).click();
    await page.getByLabel("버릴 것 완전히 지우기").click();
    await page.getByRole("button", { name: "완전히 지우기", exact: true }).click();
    await page.getByText("휴지통이 비어 있습니다.").waitFor();
  },
  async "블록: 하위 페이지, 페이지 링크, 언급한 페이지"(page) {
    await create(page, "상위");
    await page.keyboard.press("Enter");
    await slash(page, "하위");
    await page.waitForFunction(() => document.querySelector("textarea[aria-label=제목]")?.value === "");
    await page.keyboard.type("하위 문서");
    await page.keyboard.press("Enter");
    await page.keyboard.type("@상위");
    await page.locator(".bn-suggestion-menu").getByText("상위", { exact: true }).waitFor();
    await page.keyboard.press("Enter");
    await saved(page);
    await page.getByRole("navigation", { name: "경로" }).getByText("상위", { exact: true }).click();
    await page.locator(".bn-editor [data-content-type=page]").getByText("하위 문서").waitFor();
    await page.getByRole("region", { name: "이 페이지를 언급한 페이지" }).getByText("하위 문서").waitFor();
    await page.locator(".bn-editor [data-content-type=page] button").click();
    await page.locator(".bn-editor [data-inline-content-type=pageLink]").getByText("상위").waitFor();
  },
  async "블록: 복제, 하위 페이지로 바꾸기, 끌어서 옮기기"(page) {
    await create(page, "블록");
    await page.keyboard.press("Enter");
    await slash(page, "제목1");
    await page.keyboard.type("머리글");
    await page.keyboard.press("Enter");
    await slash(page, "콜아웃");
    await page.keyboard.type("강조");
    await page.waitForTimeout(300);
    const callouts = page.locator(".bn-editor [data-content-type=callout]");
    await blockMenu(page, callouts.first(), "복제");
    assert.equal(await callouts.count(), 2);
    await blockMenu(page, callouts.last(), "하위 페이지로 바꾸기");
    const child = page.locator(".bn-editor [data-content-type=page]");
    await child.getByText("강조").waitFor();
    await page.locator(".bn-editor [data-content-type=heading]").hover();
    await page.waitForTimeout(150);
    const handle = await page.locator(".bn-side-menu [draggable=true]").boundingBox();
    const target = await child.boundingBox();
    await page.mouse.move(handle.x + 8, handle.y + 8);
    await page.mouse.down();
    await page.mouse.move(handle.x + 40, handle.y + 30, { steps: 3 });
    await page.mouse.move(target.x + 100, target.y + target.height - 3, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const order = await types(page);
    assert.ok(order.indexOf("heading") > order.indexOf("page"), order.join());
    await page.keyboard.press("Control+z");
    await page.waitForTimeout(150);
    assert.equal((await types(page))[0], "heading");
  },
  async "이미지: 올리고 다시 열어도 보인다"(page) {
    await create(page, "사진");
    await page.keyboard.press("Enter");
    await slash(page, "이미지");
    await page.locator(".bn-panel input[type=file]").setInputFiles({ name: "점.png", mimeType: "image/png", buffer: PNG });
    const image = page.locator(".bn-editor img[src^='blob:']");
    await image.waitFor();
    await saved(page);
    await page.reload();
    await image.waitFor();
    assert.equal(await image.evaluate((e) => e.naturalWidth), 1);
  },
  async "이미지: 원본 그대로 넣는다"(page) {
    await create(page, "원본");
    await page.keyboard.press("Enter");
    const choosing = page.waitForEvent("filechooser");
    await slash(page, "원본 이미지");
    await (await choosing).setFiles({ name: "점.png", mimeType: "image/png", buffer: PNG });
    await page.locator(".bn-editor img[src^='blob:']").waitFor();
  },
  async "이전 버전: 보고 되돌린다"(page) {
    await create(page, "버전");
    await page.keyboard.press("Enter");
    await page.keyboard.type("처음 내용");
    await saved(page);
    await page.reload();
    await page.locator(".bn-editor").getByText("처음 내용").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" 고침");
    await saved(page);
    await page.getByLabel("페이지 메뉴").click();
    await page.getByRole("menuitem", { name: "이전 버전" }).click();
    await page.getByRole("dialog").getByText("처음 내용", { exact: true }).waitFor();
    if (shots) await page.screenshot({ path: `${shots}/이전 버전.png` });
    await page.getByRole("button", { name: "이 버전으로 되돌리기" }).click();
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await page.locator(".bn-editor").getByText("처음 내용", { exact: true }).waitFor();
    assert.ok(!(await page.locator(".bn-editor").innerText()).includes("고침"));
  },
  async "검색: 두 글자 한글로 본문을 찾아 연다"(page) {
    await create(page, "주간 정리");
    await page.keyboard.press("Enter");
    await page.keyboard.type("다음 주 회의에서 정하기");
    await saved(page);
    await create(page, "장보기");
    await page.keyboard.press("Control+k");
    await page.getByPlaceholder("제목과 본문에서 찾기").fill("회의");
    await page.locator("mark", { hasText: "회의" }).waitFor();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("textarea[aria-label=제목]")?.value === "주간 정리");
  },
  async "그룹: 표지를 정하고 폴더와 페이지를 담는다"(page) {
    await create(page, "낱장");
    await createGroup(page, "일기", "노을");
    await page.getByRole("button", { name: "새 폴더" }).click();
    await page.waitForFunction(() => document.querySelector("input[aria-label=이름]")?.value === "");
    await page.getByLabel("이름", { exact: true }).fill("2027년");
    await tree(page, "2027년").waitFor();
    await tree(page, "낱장").dragTo(tree(page, "2027년"));
    await page.getByRole("list", { name: "페이지 목록" }).getByText("낱장").waitFor();
    // 폴더는 페이지 안에 넣을 수 없어 그 옆에 놓인다
    await create(page, "새 낱장");
    await tree(page, "2027년").dragTo(tree(page, "새 낱장"));
    await page.waitForTimeout(200);
    assert.equal(await tree(page, "새 낱장").getByLabel("접기").count(), 0);
    await tree(page, "2027년").dragTo(tree(page, "일기"));
    await page.reload();
    await tree(page, "새 낱장").waitFor();
    await tree(page, "일기").getByRole("button", { name: "일기", exact: true }).click();
    await page.getByRole("region", { name: "폴더" }).getByText("2027년").waitFor();
    await page.getByLabel("표지 바꾸기").click();
    await page.getByRole("button", { name: "물방울" }).click();
    if (shots) await page.screenshot({ path: `${shots}/그룹.png` });
  },
  async "비밀번호: 잠그면 목록과 검색, 링크에서 사라지고, 풀면 돌아온다"(page) {
    await createGroup(page, "일기", "밤하늘");
    await page.getByRole("main").getByRole("button", { name: "새 페이지" }).click();
    await title(page).fill("비밀 이야기");
    await saved(page);
    const secret = page.url();
    await create(page, "바깥");
    await page.keyboard.press("Enter");
    await page.keyboard.type("@비밀");
    await page.locator(".bn-suggestion-menu").getByText("비밀 이야기", { exact: true }).waitFor();
    await page.keyboard.press("Enter");
    await saved(page);
    const outside = page.url();

    await tree(page, "일기").getByRole("button", { name: "일기", exact: true }).click();
    await page.getByRole("button", { name: "비밀번호 걸기" }).click();
    await page.getByLabel("새 비밀번호").fill("1234");
    await page.getByLabel("한 번 더").fill("1234");
    await page.getByLabel("힌트 (선택)").fill("늘 쓰는 것");
    await page.getByRole("dialog").getByRole("button", { name: "비밀번호 걸기" }).click();
    const code = await page.getByLabel("복구 코드", { exact: true }).innerText();
    await page.getByRole("button", { name: "적어 두었어요" }).click();

    // 보고 있던 메모도 잠그는 즉시 가려진다
    await page.goto(secret);
    await title(page).waitFor();
    await tree(page, "일기").hover();
    await page.getByLabel("일기 잠그기").click();
    await page.getByText("힌트: 늘 쓰는 것").waitFor();
    assert.ok(!(await page.locator("body").innerText()).includes("비밀 이야기"));
    if (shots) await page.screenshot({ path: `${shots}/잠긴 그룹.png` });

    await page.goto(outside);
    await page.locator(".bn-editor").getByText("잠긴 메모").waitFor();
    assert.ok(!(await page.locator("body").innerText()).includes("비밀 이야기"));
    for (const query of ["", "비밀"]) {
      await page.keyboard.press("Control+k");
      await page.getByPlaceholder("제목과 본문에서 찾기").fill(query);
      await page.waitForTimeout(300);
      assert.ok(!(await page.getByRole("dialog").innerText()).includes("이야기"));
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
    }

    await page.reload(); // 다시 켜도 잠겨 있다
    await page.goto(secret);
    const password = page.getByLabel("비밀번호", { exact: true });
    await password.fill("0000");
    await page.keyboard.press("Enter");
    await page.getByText("비밀번호가 맞지 않습니다.").waitFor();
    await password.fill("1234");
    await page.keyboard.press("Enter");
    await title(page).waitFor();
    assert.equal(await title(page).inputValue(), "비밀 이야기");
    await tree(page, "일기").hover();
    await page.getByLabel("일기 잠그기").click();
    await password.fill(code);
    await page.keyboard.press("Enter");
    await title(page).waitFor();
  },
  async "빠르게 옮겨 다녀도 쓴 글이 남는다"(page) {
    await create(page, "첫째");
    await create(page, "둘째");
    await tree(page, "첫째").click();
    await page.waitForFunction(() => document.querySelector("textarea[aria-label=제목]")?.value === "첫째");
    await page.locator(".bn-editor").click();
    await page.keyboard.type("바로 이동");
    await tree(page, "둘째").click();
    await tree(page, "첫째").click();
    await page.locator(".bn-editor").getByText("바로 이동").waitFor();
  },
};

await runChecks({ browser, checks, errors, shots, open });
