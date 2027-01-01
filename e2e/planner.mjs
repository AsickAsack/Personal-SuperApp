// 캘린더와 프로젝트 화면 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/planner.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const shots = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

async function open(hash) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(30000);
  await page.clock.setFixedTime(new Date("2027-01-05T10:00:00"));
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`http://localhost:1420/${hash}`);
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const events = (page, title) => page.getByRole("main").locator("button[data-event]").filter({ hasText: title });
const cell = (page, day) => page.locator(`[data-day="${day}"]`);
const daysOf = (page, title) =>
  events(page, title).evaluateAll((all) => all.map((e) => e.dataset.event.split(":")[1]).sort());
async function addEvent(page, title, repeat) {
  await button(page, "새 일정").click();
  await page.getByPlaceholder("일정 제목").fill(title);
  if (repeat) {
    await page.getByRole("combobox", { name: "반복" }).click();
    await page.getByRole("option", { name: repeat }).click();
  }
}
async function drag(page, from, to) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  await page.mouse.move(a.x + Math.min(20, a.width / 2), a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + 20, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
}
async function newProject(page) {
  await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).click();
  await page.getByLabel("프로젝트 이름").fill("이사");
  await button(page, "만들기").click();
  for (const name of ["견적 받기", "짐 싸기"]) {
    await page.getByPlaceholder("+ 작업 추가").first().fill(name);
    await page.keyboard.press("Enter");
  }
  await page.waitForFunction(() => document.querySelectorAll("[data-item]").length === 2);
}
const names = (page) => page.locator("[data-item]").getByLabel("작업 이름").evaluateAll((all) => all.map((e) => e.value));

const checks = {
  async "캘린더: 화면이 뜨자마자 새 일정을 눌러도 열린다"(page) {
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        const add = [...document.querySelectorAll("main button")].find((b) => b.textContent.trim() === "새 일정");
        if (!add) return;
        observer.disconnect();
        add.click();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.reload();
    await page.getByPlaceholder("일정 제목").fill("치과");
    await button(page, "저장").click();
    await events(page, "치과").first().waitFor();
  },
  async "캘린더: 단축키로 저장해도 일정은 하나다"(page) {
    await addEvent(page, "치과");
    await page.keyboard.press("Control+Enter");
    await events(page, "치과").first().waitFor();
    await page.reload();
    await events(page, "치과").first().waitFor();
    assert.equal(await events(page, "치과").count(), 1);
    await drag(page, events(page, "치과"), cell(page, "2027-01-13"));
    await page.waitForTimeout(200);
    assert.deepEqual(await daysOf(page, "치과"), ["2027-01-13"]);
  },
  async "캘린더: 반복 일정에서 하루를 지우고 이후를 고친다"(page) {
    await addEvent(page, "운동", /^매주/);
    await button(page, "저장").click();
    await page.waitForTimeout(200);
    assert.deepEqual(await daysOf(page, "운동"), ["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26", "2027-02-02"]);
    await events(page, "운동").nth(2).click();
    await button(page, "삭제").click();
    await button(page, "이 일정만").click();
    await page.waitForTimeout(150);
    await events(page, "운동").nth(1).click();
    await page.getByPlaceholder("일정 제목").fill("수영");
    await button(page, "저장").click();
    await button(page, "이 일정과 이후 일정").click();
    await events(page, "수영").first().waitFor();
    assert.deepEqual(await daysOf(page, "운동"), ["2027-01-05"]);
    assert.deepEqual(await daysOf(page, "수영"), ["2027-01-12", "2027-01-26", "2027-02-02"]);
    if (shots) await page.screenshot({ path: `${shots}/캘린더.png` });
  },
  async "캘린더: 주 보기에서 끌어 만든다"(page) {
    await page.goto("http://localhost:1420/#/calendar/week/2027-01-05");
    const box = await page.getByRole("main").locator(".grid.relative > .relative.border-l").nth(3).boundingBox();
    await page.mouse.move(box.x + 30, 400);
    await page.mouse.down();
    await page.mouse.move(box.x + 30, 496, { steps: 5 });
    await page.mouse.up();
    await page.getByPlaceholder("일정 제목").fill("집중");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    assert.equal(await events(page, "집중").count(), 1);
  },
  async "프로젝트: 표와 상세 패널이 같은 값을 보여 준다"(page) {
    await newProject(page);
    await page.locator("[data-item]").first().hover();
    await button(page, "견적 받기 열기").click();
    const panel = page.getByRole("complementary", { name: "작업 상세" });
    await page.locator("[data-item]").first().getByLabel("작업 이름").fill("견적 비교");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    assert.equal(await panel.getByLabel("작업 이름", { exact: true }).inputValue(), "견적 비교");
    await panel.getByLabel("설명").fill("세 곳에 전화");
    await panel.getByLabel("닫기").click();
    await page.waitForTimeout(150);
    await page.reload();
    await page.locator("[data-item]").first().hover();
    await button(page, "견적 비교 열기").click();
    assert.equal(await panel.getByLabel("설명").inputValue(), "세 곳에 전화");
  },
  async "프로젝트: 이름을 비우면 원래 이름으로 돌아간다"(page) {
    await newProject(page);
    for (const label of ["묶음 이름", "프로젝트 이름"]) {
      const input = page.getByLabel(label).first();
      const before = await input.inputValue();
      await input.fill("");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(100);
      assert.equal(await input.inputValue(), before);
    }
  },
  async "프로젝트: 보드에서 상태를 바꾸고 표에서 순서를 바꾼다"(page) {
    await newProject(page);
    await page.locator("[data-item]").last().hover();
    await drag(page, page.locator("[data-item]").last().locator("span[aria-hidden]").first(), page.getByLabel("묶음 이름").first());
    await page.waitForTimeout(200);
    assert.deepEqual(await names(page), ["짐 싸기", "견적 받기"]);
    await page.getByRole("tab", { name: "보드" }).click();
    await drag(page, page.locator("[data-card]").filter({ hasText: "견적" }), page.getByRole("region", { name: "완료" }));
    await page.getByRole("region", { name: "완료" }).getByText("견적 받기").waitFor();
    await page.getByText("50% 완료").waitFor();
    await page.getByRole("tab", { name: "타임라인" }).click();
    await page.getByText("막대를 끌어 옮기고").waitFor();
    if (shots) await page.screenshot({ path: `${shots}/타임라인.png` });
  },
  async "프로젝트: 메모를 연결하고, 완전히 지우면 목록에서 빠진다"(page) {
    await newProject(page);
    await page.getByRole("tab", { name: "문서" }).click();
    await page.getByRole("button", { name: "문서 추가" }).last().click();
    await page.keyboard.type("이사 계획");
    await page.getByRole("option", { name: /새 페이지 만들기/ }).click();
    const docs = page.getByRole("main").getByRole("button", { name: "이사 계획", exact: true });
    await docs.waitFor();
    await page.locator(".bn-editor").click();
    await page.keyboard.type("트럭 예약");
    await page.waitForTimeout(600);
    const project = page.url();
    await page.goto("http://localhost:1420/#/notes");
    const row = page.getByRole("region", { name: "페이지", exact: true }).getByRole("listitem").filter({ hasText: "이사 계획" });
    await row.click({ button: "right" });
    await page.getByRole("menuitem", { name: "휴지통으로" }).click();
    await page.getByRole("button", { name: /^휴지통/ }).click();
    await page.getByLabel("이사 계획 완전히 지우기").click();
    await button(page, "완전히 지우기").click();
    await page.getByText("휴지통이 비어 있습니다.").waitFor();
    await page.keyboard.press("Escape");
    await page.goto(project);
    await page.getByText("기획서, 회의록, 참고 자료를").waitFor();
  },
  async "프로젝트: 연결한 메모에서 프로젝트와 작업으로 돌아온다"(page) {
    await newProject(page);
    await page.getByRole("tab", { name: "문서" }).click();
    await page.getByRole("button", { name: "문서 추가" }).last().click();
    await page.keyboard.type("회의록");
    await page.getByRole("option", { name: /새 페이지 만들기/ }).click();
    await page.getByRole("main").getByRole("button", { name: "회의록", exact: true }).waitFor();
    await page.getByRole("tab", { name: "표" }).click();
    await page.locator("[data-item]").first().hover();
    await button(page, "견적 받기 열기").click();
    await button(page, "메모 연결").click();
    await page.getByRole("option", { name: "회의록" }).click();
    await page.getByRole("complementary", { name: "작업 상세" }).getByText("회의록").waitFor();
    await page.goto("http://localhost:1420/#/notes");
    await page.getByRole("region", { name: "페이지", exact: true }).getByText("회의록").click();
    const linked = page.getByRole("region", { name: "연결된 프로젝트" });
    await linked.getByRole("button", { name: "이사", exact: true }).waitFor();
    if (shots) await page.screenshot({ path: `${shots}/연결된 프로젝트.png` });
    await linked.getByRole("button", { name: "견적 받기 이사" }).click();
    await page.getByRole("complementary", { name: "작업 상세" }).getByText("회의록").waitFor();
  },
  async "프로젝트: 잠긴 그룹에 넣은 메모는 문서 목록에서 가린다"(page) {
    await newProject(page);
    await page.getByRole("tab", { name: "문서" }).click();
    await page.getByRole("button", { name: "문서 추가" }).last().click();
    await page.keyboard.type("비밀 견적");
    await page.getByRole("option", { name: /새 페이지 만들기/ }).click();
    const linked = page.getByRole("main").getByRole("button", { name: "비밀 견적", exact: true });
    await linked.waitFor();
    const docs = page.url();
    await page.goto("http://localhost:1420/#/notes");
    await page.getByRole("main").getByRole("button", { name: "새 그룹" }).click();
    await page.getByLabel("그룹 이름").fill("일기");
    await button(page, "만들기").click();
    await button(page, "비밀번호 걸기").waitFor();
    const pages = page.getByRole("region", { name: "페이지", exact: true }).getByRole("listitem");
    await pages.filter({ hasText: "비밀 견적" }).dragTo(pages.filter({ hasText: "일기" }));
    await button(page, "비밀번호 걸기").click();
    await page.getByLabel("새 비밀번호").fill("1234");
    await page.getByLabel("한 번 더").fill("1234");
    await page.getByRole("dialog").getByRole("button", { name: "비밀번호 걸기" }).click();
    await button(page, "지금 잠그기").click();
    await page.getByLabel("비밀번호", { exact: true }).waitFor();
    await page.goto(docs);
    await page.getByText("프로젝트 문서").waitFor();
    await linked.waitFor({ state: "detached" });
    assert.ok(!(await page.locator("body").innerText()).includes("비밀 견적"));
  },
  async "가계부: 예산을 고치다 Esc를 누르면 저장하지 않는다"(page) {
    await page.goto("http://localhost:1420/#/ledger/budget");
    await button(page, "통장 추가").click();
    await page.fill("#ac-name", "통장");
    await button(page, "저장").click();
    await button(page, "전체 예산 고치기").click();
    await page.keyboard.type("50만");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await page.getByText("정하지 않음").waitFor();
  },
};

await runChecks({ browser, checks, errors, shots, open: (name) => open(name.startsWith("캘린더") ? "#/calendar/month/2027-01-05" : "#/projects") });
