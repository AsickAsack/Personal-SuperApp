// 공간(개인, 회사) 화면 시험. 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node e2e/spaces.mjs [스크린샷 폴더]
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { runChecks } from "./run.mjs";

const shots = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];

async function open() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "ko-KR" });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.setDefaultNavigationTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("http://localhost:1420/#/notes");
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const feature = (page, name) => page.getByRole("navigation", { name: "주 메뉴" }).getByRole("link", { name }).first().click();
const tree = (page, text) => page.getByRole("region", { name: "페이지", exact: true }).getByRole("listitem").filter({ hasText: text });
const at = (page, name) => button(page, `공간: ${name}`).waitFor();
const spaceMenu = (page) => page.getByRole("button", { name: /^공간: / }).click();
async function go(page, name) {
  await spaceMenu(page);
  await page.getByRole("menuitem", { name }).click();
  await at(page, name);
}
async function createSpace(page, name) {
  await spaceMenu(page);
  await page.getByRole("menuitem", { name: "새 공간" }).click();
  await page.getByLabel("공간 이름").fill(name);
  await button(page, "만들기").click();
  await at(page, name);
}
async function note(page, name) {
  await page.getByRole("complementary").getByRole("button", { name: "새 페이지" }).click();
  await page.waitForFunction(() => document.querySelector("textarea[aria-label=제목]")?.value === "");
  await page.getByLabel("제목", { exact: true }).fill(name);
  await tree(page, name).waitFor();
}
async function search(page, query) {
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("제목과 본문에서 찾기").fill(query);
  await page.waitForTimeout(300);
  const found = await page.getByRole("dialog").innerText();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
  return found;
}

const checks = {
  async "메모와 검색이 나뉘고, 공간마다 보던 곳으로 돌아간다"(page) {
    await note(page, "가족 여행");
    await createSpace(page, "회사1");
    await page.getByText("가족 여행").waitFor({ state: "detached" });
    await note(page, "회사 여행 경비");
    assert.ok(!(await search(page, "여행")).includes("가족"));
    // 저장을 기다리지 않고 바꿔도 쓰던 글이 남는다
    await page.locator(".bn-editor").click();
    await page.keyboard.type("영수증 모으기");
    await page.keyboard.press("Control+1");
    await at(page, "개인");
    assert.equal(await page.getByLabel("제목", { exact: true }).inputValue(), "가족 여행");
    assert.ok(!(await search(page, "여행")).includes("경비"));
    await page.goBack();
    await at(page, "회사1");
    await page.locator(".bn-editor").getByText("영수증 모으기").waitFor();
    await page.reload();
    await at(page, "회사1");
    await page.locator(".bn-editor").getByText("영수증 모으기").waitFor();
  },
  async "캘린더와 프로젝트가 나뉘고, 가계부는 하나다"(page) {
    await feature(page, "프로젝트");
    await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).click();
    await page.getByLabel("프로젝트 이름").fill("이사");
    await button(page, "만들기").click();
    await page.getByPlaceholder("+ 작업 추가").first().waitFor();
    await createSpace(page, "회사1");
    await page.getByText("아직 프로젝트가 없습니다.").waitFor();
    await feature(page, "캘린더");
    await page.getByRole("checkbox", { name: "일정" }).waitFor();
    assert.equal(await page.getByRole("checkbox", { name: "기념일" }).count(), 0);
    await button(page, "새 일정").click();
    await page.getByPlaceholder("일정 제목").fill("주간 회의");
    await button(page, "저장").click();
    const event = page.getByRole("main").locator("button[data-event]").filter({ hasText: "주간 회의" });
    await event.first().waitFor();
    await feature(page, "가계부");
    await button(page, "통장 추가").click();
    await page.fill("#ac-name", "월급통장");
    await button(page, "저장").click();
    await page.getByRole("complementary").getByText("월급통장").waitFor();
    await go(page, "개인");
    await page.getByRole("complementary").getByText("월급통장").waitFor();
    await feature(page, "캘린더");
    await page.getByRole("checkbox", { name: "기념일" }).waitFor();
    assert.equal(await event.count(), 0);
  },
  async "메모, 프로젝트, 캘린더를 다른 공간으로 옮긴다"(page) {
    await note(page, "기획서");
    await createSpace(page, "회사1");
    await go(page, "개인");
    const move = async () => {
      await page.getByRole("dialog").getByRole("button", { name: "회사1" }).click();
      await page.getByText("회사1 공간으로 옮겼습니다.").last().waitFor();
    };
    await tree(page, "기획서").click({ button: "right" });
    await page.getByRole("menuitem", { name: "다른 공간으로 옮기기" }).click();
    await move();
    await tree(page, "기획서").waitFor({ state: "detached" });
    await feature(page, "프로젝트");
    await page.getByRole("main").getByRole("button", { name: "새 프로젝트" }).click();
    await page.getByLabel("프로젝트 이름").fill("출시");
    await button(page, "만들기").click();
    await button(page, "프로젝트 메뉴").click();
    await page.getByRole("menuitem", { name: "다른 공간으로 옮기기" }).click();
    await move();
    await page.getByText("아직 프로젝트가 없습니다.").waitFor();
    await feature(page, "캘린더");
    await page.getByRole("checkbox", { name: "약속" }).hover();
    await button(page, "약속 설정").click();
    await button(page, "다른 공간으로 옮기기").click();
    await move();
    await page.getByRole("checkbox", { name: "약속" }).waitFor({ state: "detached" });
    await go(page, "회사1");
    await page.getByRole("checkbox", { name: "약속" }).waitFor();
    await feature(page, "프로젝트");
    await page.getByRole("complementary").getByRole("button", { name: /출시/ }).waitFor();
    await feature(page, "메모");
    await tree(page, "기획서").waitFor();
  },
  async "보고 있지 않은 공간의 일정도 알린다"(page) {
    await page.clock.setFixedTime(new Date("2027-01-05T10:00:00"));
    await page.reload();
    await createSpace(page, "회사1");
    await feature(page, "캘린더");
    await button(page, "새 일정").click(); // 11시 일정, 기본 알림
    await page.getByPlaceholder("일정 제목").fill("주간 회의");
    await button(page, "저장").click();
    await page.getByRole("main").locator("button[data-event]").first().waitFor();
    await go(page, "개인");
    await page.clock.setFixedTime(new Date("2027-01-05T10:55:00"));
    await page.reload();
    await page.getByText(/^회사1 · .*11:00/).waitFor();
  },
  async "이름을 바꾸고, 지우고, 되살린다"(page) {
    await spaceMenu(page);
    await page.getByRole("menuitem", { name: "이 공간 설정" }).click();
    assert.equal(await button(page, "공간 지우기").count(), 0); // 기본 공간
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
    await createSpace(page, "회사1");
    await note(page, "인수인계");
    await spaceMenu(page);
    await page.getByRole("menuitem", { name: "이 공간 설정" }).click();
    await page.getByLabel("공간 이름").fill("새 회사");
    await button(page, "저장").click();
    await at(page, "새 회사");
    await spaceMenu(page);
    await page.getByRole("menuitem", { name: "이 공간 설정" }).click();
    await button(page, "공간 지우기").click();
    await button(page, "지우기").click();
    await at(page, "개인");
    await page.goBack(); // 지운 공간의 주소로는 갈 수 없다
    await at(page, "개인");
    await spaceMenu(page);
    await page.getByRole("menuitem", { name: "지운 공간 되살리기" }).click();
    await page.getByRole("menuitem", { name: "새 회사" }).click();
    await at(page, "새 회사");
    await tree(page, "인수인계").waitFor();
  },
};

await runChecks({ browser, checks, errors, shots, open });
