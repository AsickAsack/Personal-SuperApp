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
/** 색이 다른 그림 파일. 화면 안에서 그려 진짜 PNG로 만든다. */
async function picture(page, name, color, width = 1600, height = 900) {
  const base64 = await page.evaluate(([color, width, height]) => {
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const g = canvas.getContext("2d");
    g.fillStyle = color;
    g.fillRect(0, 0, width, height);
    return canvas.toDataURL("image/png").split(",")[1];
  }, [color, width, height]);
  return { name, mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}
/** 붙여 넣기(paste)나 끌어다 놓기(dragover, drop)를 흉내 낸다. 처리했으면 true */
const give = (target, type, file, text) =>
  target.evaluate((el, [type, name, base64, text]) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name, { type: "image/png" }));
    if (text) data.setData("text/plain", text);
    const init = { bubbles: true, cancelable: true };
    return !el.dispatchEvent(type === "paste" ? new ClipboardEvent(type, { ...init, clipboardData: data }) : new DragEvent(type, { ...init, dataTransfer: data }));
  }, [type, file.name, file.buffer.toString("base64"), text]);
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
  async "캘린더: 쓰던 일정은 바깥을 눌러도 남고, 지운 일정은 되돌린다"(page) {
    await addEvent(page, "치과");
    await cell(page, "2027-01-20").click({ position: { x: 60, y: 60 } });
    await page.waitForTimeout(300);
    assert.equal(await page.getByPlaceholder("일정 제목").inputValue(), "치과");
    await page.keyboard.press("Escape");
    await page.getByPlaceholder("일정 제목").waitFor({ state: "detached" });
    await button(page, "이어 쓰기").click();
    assert.equal(await page.getByPlaceholder("일정 제목").inputValue(), "치과");
    await button(page, "저장").click();
    await events(page, "치과").click();
    // 바꾸지 않았으면 바깥을 눌러 닫는다.
    await page.mouse.click(5, 500);
    await page.getByPlaceholder("일정 제목").waitFor({ state: "detached" });
    await events(page, "치과").click();
    await button(page, "삭제").click();
    await events(page, "치과").waitFor({ state: "detached" });
    await button(page, "되돌리기").click();
    await events(page, "치과").waitFor();
  },
  async "캘린더: 반복 일정을 고치다 범위를 고르지 않으면 쓰던 창으로 돌아온다"(page) {
    await addEvent(page, "수영", "매일");
    await button(page, "저장").click();
    await events(page, "수영").nth(1).click();
    await page.getByPlaceholder("일정 제목").fill("아침 수영");
    await button(page, "저장").click();
    await page.getByText("어디까지 적용할까요?").waitFor();
    await page.keyboard.press("Escape");
    await page.getByText("어디까지 적용할까요?").waitFor({ state: "detached" });
    assert.equal(await page.getByPlaceholder("일정 제목").inputValue(), "아침 수영");
  },
  async "캘린더: 전체 검색에서 반복 일정은 다음 회차로 간다"(page) {
    await addEvent(page, "수영", "매일");
    await button(page, "저장").click();
    await events(page, "수영").first().waitFor();
    await page.clock.setFixedTime(new Date("2027-01-09T10:00:00"));
    await page.keyboard.press("Control+KeyK");
    await page.getByRole("combobox").fill("수영");
    // 검색어가 없을 때 나오던 앞으로의 일정이 검색 결과로 바뀌기를 기다린다.
    await page.waitForFunction(() => document.querySelectorAll("[role=option]").length === 1);
    await page.getByRole("option", { name: /수영/ }).click();
    await page.waitForURL(/day\/2027-01-09/);
  },
  async "프로젝트: 지운 열을 되돌린다"(page) {
    await page.goto("http://localhost:1420/#/projects");
    await newProject(page);
    await button(page, "열 추가").click();
    await page.getByRole("menuitem").first().click();
    await page.getByRole("button", { name: /열 메뉴/ }).last().waitFor();
    const headers = await page.getByRole("button", { name: /열 메뉴/ }).count();
    await page.getByRole("button", { name: /열 메뉴/ }).last().click();
    await page.getByRole("menuitem", { name: "열 삭제" }).click();
    await page.getByRole("menuitem", { name: "적은 값도 함께 삭제" }).click();
    await page.getByText(/열을 지웠습니다/).waitFor();
    assert.equal(await page.getByRole("button", { name: /열 메뉴/ }).count(), headers - 1);
    await button(page, "되돌리기").click();
    await page.waitForFunction((n) => [...document.querySelectorAll("button")].filter((b) => /열 메뉴/.test(b.ariaLabel ?? "")).length === n, headers);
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
    await panel.getByLabel("설명", { exact: true }).fill("세 곳에 전화");
    await panel.getByLabel("닫기").click();
    await page.waitForTimeout(150);
    await page.reload();
    await page.locator("[data-item]").first().hover();
    await button(page, "견적 비교 열기").click();
    assert.equal(await panel.getByLabel("설명", { exact: true }).inputValue(), "세 곳에 전화");
  },
  async "프로젝트: 설명과 기록에 사진을 넣고 크게 본다"(page) {
    await newProject(page);
    await page.locator("[data-item]").first().hover();
    await button(page, "견적 받기 열기").click();
    const panel = page.getByRole("complementary", { name: "작업 상세" });
    const thumbs = panel.getByRole("button", { name: /^사진 \d 크게 보기$/ });
    const count = (n) => page.waitForFunction((n) => document.querySelectorAll("aside[aria-label='작업 상세'] button[aria-label$='크게 보기'] img").length === n, n);
    const [red, green, blue] = [await picture(page, "빨강.png", "#e11"), await picture(page, "초록.png", "#1a1"), await picture(page, "파랑.png", "#11e")];

    assert.ok(await give(panel.getByLabel("설명", { exact: true }), "paste", red));
    await count(1);
    assert.ok(!(await give(panel.getByLabel("설명", { exact: true }), "paste", red, "표에서 복사한 글")), "글이 함께 있으면 글로 붙는다");
    assert.ok(await give(panel.getByText("연결한 메모"), "drop", green));
    await count(2);
    await panel.getByLabel("설명에 사진 넣기 파일").setInputFiles([blue, { name: "문서.png", mimeType: "image/png", buffer: Buffer.from("그림이 아니다") }]);
    await page.getByText(/^문서.png: 보여 줄 수 없는/).waitFor();
    await count(3);

    const note = panel.getByLabel("기록 남기기");
    assert.ok(await give(note, "drop", red));
    await panel.getByRole("list", { name: "넣을 사진" }).getByRole("listitem").waitFor();
    await button(page, "빨강.png 빼기").click();
    assert.ok(await button(page, "기록 저장").isDisabled());
    await give(note, "paste", green);
    await panel.getByRole("list", { name: "넣을 사진" }).getByRole("listitem").waitFor();
    await button(page, "기록 저장").click();
    await count(4);
    await page.waitForTimeout(300);
    await page.reload();
    await count(4);

    await thumbs.first().click();
    const viewer = page.getByRole("dialog", { name: "사진 크게 보기" });
    await viewer.getByText("1 / 3").waitFor();
    await page.keyboard.press("ArrowLeft");
    await viewer.getByText("3 / 3").waitFor();
    const big = viewer.getByAltText("크게 본 사진");
    const fitted = (await big.boundingBox()).width;
    await big.click();
    await page.waitForTimeout(300);
    assert.ok(fitted < 1440 && (await big.boundingBox()).width === 1600, "누르면 원래 크기");
    await button(page, "사진 지우기").click();
    await viewer.getByText("2 / 2").waitFor();
    await page.keyboard.press("Escape");
    await viewer.waitFor({ state: "detached" });
    await panel.waitFor();
    await count(3);
    await button(page, "되돌리기").click();
    await count(4);
    assert.ok(await give(page.locator("[data-item]").first(), "dragover", red), "받지 않는 곳에 놓아도 앱이 그 파일을 열지 않는다");
  },
  async "사진: 큰 것은 줄여 넣고, 원본은 그대로 둔다"(page) {
    await newProject(page);
    await page.locator("[data-item]").first().hover();
    await button(page, "견적 받기 열기").click();
    const files = await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 4000, height: 3000 });
      const g = canvas.getContext("2d");
      const blob = (type, q) => new Promise((done) => canvas.toBlob(done, type, q));
      const text = async (b) => btoa(Array.from(new Uint8Array(await b.arrayBuffer()), (c) => String.fromCharCode(c)).join(""));
      for (let i = 0; i < 6000; i++) {
        g.fillStyle = `hsl(${(i * 47) % 360} 60% 50%)`;
        g.fillRect((i * 733) % 4000, (i * 397) % 3000, 90, 60);
      }
      const jpeg = await text(await blob("image/jpeg", 0.98));
      // 투명한 바탕에 글자를 가득 쓴 화면 캡처
      Object.assign(canvas, { width: 1920, height: 1080 });
      for (let i = 0; i < 90; i++) {
        g.fillStyle = `hsl(${i * 31} 70% 35%)`;
        g.fillText(`${i}번째 줄 회의에서 정한 내용 ${Math.sin(i)}`.repeat(6), 20, 12 * i + 20);
      }
      return { jpeg, png: await text(await blob("image/png")) };
    });
    const png = Buffer.from(files.png, "base64");
    const input = page.getByLabel("설명에 사진 넣기 파일");
    const big = { name: "사진.jpg", mimeType: "image/jpeg", buffer: Buffer.from(files.jpeg, "base64") };
    const shots = page.locator("aside[aria-label='작업 상세'] button[aria-label$='크게 보기'] img");
    const add = async (file, count) => {
      await input.setInputFiles([file]);
      await page.waitForFunction((n) => document.querySelectorAll("aside[aria-label='작업 상세'] button[aria-label$='크게 보기'] img").length === n, count, { timeout: 15000 });
    };
    const last = () =>
      shots.last().evaluate(async (img) => {
        await img.decode();
        const blob = await (await fetch(img.src)).blob();
        const canvas = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight });
        const g = canvas.getContext("2d");
        g.drawImage(img, 0, 0);
        const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
        // 흰 바탕에 놓았을 때의 색이 앞에 본 사진과 가장 많이 다른 정도
        const shown = data.map((v, i) => (i % 4 === 3 ? v : 255 + ((v - 255) * data[i - (i % 4) + 3]) / 255));
        const change = window.seen?.length === shown.length ? shown.reduce((max, v, i) => Math.max(max, Math.abs(v - window.seen[i])), 0) : -1;
        window.seen = shown;
        return { type: blob.type, size: blob.size, width: img.naturalWidth, height: img.naturalHeight, corner: data[3], change };
      });
    assert.ok(big.buffer.length > 1e6 && png.length > 3e5, `${big.buffer.length} ${png.length}`);

    await add(big, 1);
    const photo = await last();
    assert.deepEqual([photo.type, photo.width, photo.height], ["image/webp", 2560, 1920]);
    assert.ok(photo.size < big.buffer.length / 2);

    await page.evaluate(() => (HTMLInputElement.prototype.click = () => {})); // 파일 고르는 창은 띄우지 않는다
    await button(page, "설명에 사진 넣기").click();
    await page.getByRole("menuitem", { name: "원본 그대로 넣기" }).click();
    await add(big, 2);
    assert.deepEqual([(await last()).type, (await last()).size], ["image/jpeg", big.buffer.length]);

    await button(page, "설명에 사진 넣기").click();
    await page.getByRole("menuitem", { name: "원본 그대로 넣기" }).click();
    const capture = { name: "캡처.png", mimeType: "image/png", buffer: png };
    await add(capture, 3);
    const before = await last();
    await add(capture, 4);
    const after = await last();
    console.log("    사진", big.buffer.length, "→", photo.size, " 캡처", png.length, "→", after.size);
    assert.equal(after.type, "image/webp");
    assert.ok(after.size < before.size);
    assert.deepEqual([after.width, after.height, after.corner], [before.width, before.height, 0], "화면 캡처는 크기와 투명한 바탕이 그대로다");
    assert.ok(after.change >= 0 && after.change <= 3, `화면 캡처의 색은 눈에 띄게 달라지지 않는다 (${after.change})`);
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
  async "프로젝트: 하위의 하위 작업을 넣고 모든 보기에서 본다"(page) {
    await newProject(page);
    const row = (title) => page.locator(`[data-item]:has(input[value="${title}"])`);
    const depth = (title) => row(title).getAttribute("data-depth");
    for (const [parent, title] of [["견적 받기", "이삿짐 센터"], ["이삿짐 센터", "전화하기"], ["전화하기", "번호 찾기"]]) {
      await row(parent).hover();
      await button(page, `${parent}에 하위 작업 추가`).click();
      await page.keyboard.type(title);
      await page.keyboard.press("Enter");
      await row(title).waitFor();
    }
    assert.deepEqual(await names(page), ["견적 받기", "이삿짐 센터", "전화하기", "번호 찾기", "짐 싸기"]);
    assert.deepEqual(await Promise.all(["견적 받기", "이삿짐 센터", "전화하기", "번호 찾기"].map(depth)), ["0", "1", "2", "3"]);
    await page.waitForTimeout(200);
    await page.reload();
    await row("견적 받기").waitFor();
    assert.deepEqual(await names(page), ["견적 받기", "짐 싸기"]);

    // 찾으면 깊이 있는 작업까지 저절로 펼쳐지고, 상세에서 위로 올라간다.
    await page.getByPlaceholder("작업 검색").fill("번호");
    await row("번호 찾기").hover();
    await button(page, "번호 찾기 열기").click();
    const panel = page.getByRole("complementary", { name: "작업 상세" });
    await panel.getByLabel("하위 작업 추가").fill("114에 묻기");
    await page.keyboard.press("Enter");
    await page.getByPlaceholder("작업 검색").fill("");
    await panel.getByRole("navigation", { name: "상위 작업" }).getByRole("button", { name: "견적 받기" }).click();
    await panel.locator("[data-sub]").nth(3).waitFor();
    await panel.locator("[data-sub]").nth(0).hover();
    await button(panel, "이삿짐 센터에 하위 작업 추가").click();
    await page.keyboard.type("방문 견적");
    await page.keyboard.press("Enter");
    assert.deepEqual(await panel.getByLabel("하위 작업 이름").evaluateAll((all) => all.map((e) => e.value)), ["이삿짐 센터", "전화하기", "번호 찾기", "114에 묻기", "방문 견적"]);
    if (shots) await page.screenshot({ path: `${shots}/하위의 하위.png` });

    // 묶음을 옮기면 모두 따라가고, 중간 작업을 지우면 그 아래만 사라졌다가 되돌아온다.
    await panel.getByLabel("묶음", { exact: true }).click();
    await page.getByRole("option", { name: "다음" }).click();
    await page.waitForTimeout(200);
    assert.deepEqual(await names(page), ["짐 싸기", "견적 받기", "이삿짐 센터", "전화하기", "번호 찾기", "방문 견적"]);
    await panel.locator("[data-sub]").nth(1).hover();
    await panel.locator("[data-sub]").nth(1).getByRole("button", { name: "열기" }).click();
    await button(panel, "작업 메뉴").click();
    await page.getByRole("menuitem", { name: "작업 삭제" }).click();
    await page.getByText("하위 작업 2개와 함께 지웠습니다.").waitFor();
    assert.deepEqual(await names(page), ["짐 싸기", "견적 받기", "이삿짐 센터", "방문 견적"]);
    await button(page, "되돌리기").click();
    await row("번호 찾기").waitFor();
    await panel.getByLabel("닫기").click();

    await page.getByRole("tab", { name: "보드" }).click();
    await page.getByRole("button", { name: "하위 작업 0/1" }).click();
    assert.deepEqual(await page.locator("li [data-depth]").evaluateAll((all) => all.map((e) => e.dataset.depth)), ["1", "2", "3", "4", "2"]);
    await page.getByRole("main").getByRole("button", { name: /^번호 찾기/ }).click();
    await panel.getByLabel("기간").first().waitFor();
    await page.getByRole("tab", { name: "타임라인" }).click();
    await page.getByText("막대를 끌어 옮기고").waitFor();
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
