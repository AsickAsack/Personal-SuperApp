// README 그림에 쓸 화면을 예시 데이터로 찍는다. 화면이 크게 바뀌면 다시 실행하고, 이어서 build.mjs로 그림을 만든다.
// 실행: pnpm dev 를 켠 뒤 CHROME=<크롬 경로> node docs/images/shots.mjs <스크린샷 폴더>
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const out = process.argv[2];
if (!out) throw new Error("스크린샷 폴더를 적어 주세요.");
mkdirSync(out, { recursive: true });
const APP = "http://localhost:1420/";
/** 그림 속의 오늘. 아래 예시 데이터의 날짜가 모두 이 날에 맞춰져 있다. */
const NOW = new Date("2027-01-21T10:20:00+09:00");

const browser = await chromium.launch({ executablePath: process.env.CHROME });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2,
  locale: "ko-KR", timezoneId: "Asia/Seoul", reducedMotion: "reduce", colorScheme: "light",
});
await context.clock.setFixedTime(NOW);
const page = await context.newPage();
page.setDefaultTimeout(8000);
page.on("pageerror", (e) => { throw e; });

// 앱을 띄우지 않은 빈 화면에서 저장소만 열어 채운다. 둘이 같이 열려 있으면 서로 덮어쓴다.
await page.route("**/seed", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
await page.goto(`${APP}seed`);
const ids = await page.evaluate(seed);

async function shoot(name, path, prepare) {
  await page.goto("about:blank");
  await page.goto(APP + "#/" + path);
  await page.getByRole("button", { name: /^공간: / }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  // 처음 여는 화면은 늦게 나온다. 머리글 아래에 내용이 나오고 글자가 더 바뀌지 않을 때까지 기다린다.
  await page.waitForFunction(() => {
    const text = document.querySelector("main")?.innerText ?? "";
    const same = text.length > 60 && text === window.lastText;
    window.lastText = text;
    return same;
  }, null, { polling: 700 });
  await prepare?.();
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, `${name}.png`) });
}
const personal = `@${ids.personal}`;
const work = `@${ids.work}`;
const launch = `${work}/projects/${ids.launch}`;

await shoot("groups", `${personal}/notes`);
await shoot("note", `${personal}/notes/${ids.trip}`);
await shoot("slash", `${personal}/notes/${ids.recipe}`, async () => {
  await page.locator(".bn-editor").click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("/");
});
await shoot("month", `${personal}/calendar/month`);
await shoot("table", `${launch}/table/${ids.task}`, () => page.getByRole("button", { name: "하위 작업 펼치기" }).nth(2).click());
await shoot("board", `${launch}/board`);
await shoot("timeline", `${launch}/timeline`);
await shoot("spaces", `${work}/projects`, () => page.getByRole("button", { name: /^공간: / }).click());
await shoot("sync", `${work}/projects`, () => page.getByRole("button", { name: "설정", exact: true }).click());
await shoot("ledger", `${personal}/ledger`);
await shoot("cards", `${personal}/ledger/cards`);
await shoot("stats", `${personal}/ledger/stats`);
await page.evaluate(() => localStorage.setItem("theme", "dark"));
await shoot("groupsDark", `${personal}/notes`);
await shoot("ledgerDark", `${personal}/ledger`);
await browser.close();

/** 브라우저 안에서 돈다. 개인정보와 실제 상호를 넣지 않는다. */
async function seed() {
  const { openStorage } = await import("/src/data/index.ts");
  const { DEFAULT_SPACE } = await import("/src/data/spaces.ts");
  const { fromWall } = await import("/src/lib/dates.ts");
  const storage = await openStorage();
  const workId = await storage.spaces.create("회사", "purple");
  await storage.spaces.create("사이드 프로젝트", "orange");
  const me = storage.openSpace(DEFAULT_SPACE);
  const work = storage.openSpace(workId);

  // ── 메모
  const blocks = (...list) => JSON.stringify(list);
  const h = (text) => ({ type: "heading", props: { level: 2 }, content: text });
  const p = (text) => ({ type: "paragraph", content: text });
  const li = (text) => ({ type: "bulletListItem", content: text });
  const todo = (text, checked = false) => ({ type: "checkListItem", props: { checked }, content: text });
  const callout = (icon, color, text) => ({ type: "callout", props: { icon, color }, content: text });
  const table = (rows) => ({ type: "table", content: { type: "tableContent", headerRows: 1, rows: rows.map((cells) => ({ cells })) } });
  const group = (title, cover) => me.notes.create({ kind: "group", title, cover: `design:${cover}` });
  const note = (parent, icon, title, ...content) =>
    me.notes.create({ parentId: parent?.id ?? null, icon, title, content: blocks(...(content.length ? content : [p("")])) });

  const canvas = Object.assign(document.createElement("canvas"), { width: 1280, height: 420 });
  const g = canvas.getContext("2d");
  const hill = (color, points) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 420);
    for (const [x1, y1, x2, y2] of points) g.quadraticCurveTo(x1, y1, x2, y2);
    g.lineTo(1280, 420);
    g.fill();
  };
  g.fillStyle = "#bfe0ef";
  g.fillRect(0, 0, 1280, 420);
  g.fillStyle = "#fff3c9";
  g.beginPath();
  g.arc(980, 120, 52, 0, 7);
  g.fill();
  hill("#7fb0a4", [[0, 300, 0, 300], [330, 40, 700, 320], [900, 210, 1280, 330]]);
  hill("#4f8f88", [[0, 380, 0, 380], [420, 270, 820, 370], [1060, 310, 1280, 350]]);
  const bytes = await new Promise((done) => canvas.toBlob(done, "image/png"));
  const photo = await storage.files.add(new File([bytes], "풍경.png", { type: "image/png" }));

  const travel = await group("여행", "dawn");
  const home = await group("집", "check");
  const recipes = await group("레시피", "lined");
  const books = await group("독서", "stripes");
  const diary = await group("일기", "night");
  const packing = await note(travel, "🎒", "준비물", todo("충전기"), todo("우산"));
  const trip = await note(
    travel, "🧳", "제주 3박 4일",
    callout("✈️", "blue", "2월 12일 금요일 09:40 출발. 신분증을 꼭 챙긴다."),
    h("할 일"),
    todo("렌터카 예약", true), todo("숙소 체크인 시간 확인", true), todo("비 오는 날 갈 곳 정하기"),
    { type: "page", props: { pageId: packing.id, title: "준비물" } },
    h("예산"),
    table([["항목", "금액", "메모"], ["숙소", "360,000원", "3박, 조식 포함"], ["렌터카", "150,000원", "보험 포함"], ["식비", "200,000원", "하루 5만 원"]]),
    h("가 볼 곳"),
    li("동쪽 해안 도로"), li("오름 하나, 천천히"),
    { type: "image", props: { url: photo, caption: "이런 풍경을 기대하며", previewWidth: 640 } },
  );
  await note(home, "🪴", "화분 물 주는 날");
  await note(home, "🔧", "고칠 것 목록");
  const recipe = await note(recipes, "🍲", "된장찌개", h("재료"), li("두부 반 모, 애호박, 양파"), li("된장 두 숟가락"), h("순서"), p("멸치 육수를 10분 끓인다."), p(""));
  await note(recipes, "🍝", "토마토 파스타");
  await note(books, "📚", "올해 읽을 책");
  await note(diary, "", "새해 첫날");
  await note(null, "💡", "아이디어 모음");
  await me.notes.setFavorite(trip.id, true);
  await me.notes.setFavorite(recipe.id, true);
  await me.notes.setPassword(diary.id, "demo-only", "");
  localStorage.setItem("notes-expanded", JSON.stringify([travel.id, home.id, recipes.id]));

  // ── 캘린더
  await me.events.calendars();
  for (const calendar of [{ name: "운동", color: "orange" }, { name: "가족", color: "purple" }]) await me.events.saveCalendar(calendar);
  const calendars = Object.fromEntries((await me.events.calendars()).map((c) => [c.name, c.id]));
  const common = (calendar, title, recurrence) => ({ calendarId: calendars[calendar] ?? Object.values(calendars)[0], title, location: "", memo: "", recurrence: recurrence ?? null, reminders: [] });
  const timed = (calendar, day, from, to, title, recurrence) =>
    me.events.create({ ...common(calendar, title, recurrence), allDay: false, startAt: fromWall(day, from * 60), endAt: fromWall(day, to * 60), tz: "Asia/Seoul" });
  const allDay = (calendar, from, to, title, recurrence) => me.events.create({ ...common(calendar, title, recurrence), allDay: true, startDate: from, endDate: to });
  await timed("운동", "2027-01-04", 7, 8, "수영", { freq: "weekly", interval: 1, byDay: [1, 3] });
  await timed("운동", "2027-01-02", 8, 9.5, "러닝 모임", { freq: "weekly", interval: 2 });
  await timed("개인", "2027-01-05", 19, 20, "영어 회화", { freq: "weekly", interval: 1 });
  await timed("약속", "2027-01-08", 19, 21, "동창 신년회");
  await timed("개인", "2027-01-12", 10.5, 11, "치과 검진");
  await timed("약속", "2027-01-15", 18.5, 20.5, "저녁 약속");
  await timed("약속", "2027-01-21", 12, 13, "점심 약속");
  await timed("가족", "2027-01-23", 11, 14, "할머니 댁");
  await timed("개인", "2027-01-28", 20, 22, "공연 보기");
  await allDay("가족", "2027-01-16", "2027-01-18", "가족 여행");
  await allDay("개인", "2027-01-25", "2027-01-25", "보험 갱신", { freq: "yearly", interval: 1 });
  await allDay("기념일", "2027-01-20", "2027-01-20", "결혼기념일", { freq: "yearly", interval: 1 });
  await allDay("개인", "2027-01-30", "2027-01-31", "집 대청소");

  // ── 프로젝트
  const launch = await work.projects.create("앱 2.0 출시", "blue");
  const fill = async (projectId, groups, columns = []) => {
    const { projects } = work;
    const made = await projects.get(projectId);
    const status = Object.fromEntries(made.statuses.map((s) => [s.name, s.id]));
    for (const group of made.groups) await projects.removePart("group", group.id);
    const key = (i) => `a${i}`;
    for (const [i, c] of columns.entries()) await projects.add(projectId, "column", c.id, { ...c, sortKey: key(i) });
    const items = {};
    for (const [i, [name, color, rows]] of groups.entries()) {
      const groupId = crypto.randomUUID();
      await projects.add(projectId, "group", groupId, { name, color, sortKey: key(i) });
      for (const [j, [title, state, priority, startDate, dueDate, values = {}, children = []]] of rows.entries()) {
        const id = (items[title] = crypto.randomUUID());
        const base = { groupId, description: "", priority: 0, startDate: null, dueDate: null };
        await projects.add(projectId, "item", id, { ...base, parentId: null, title, statusId: status[state], priority, startDate, dueDate, sortKey: key(j) });
        for (const [column, value] of Object.entries(values)) await projects.setValue(projectId, id, column, value);
        const addChildren = async (parentId, list) => {
          for (const [k, [child, done, below = []]] of list.entries()) {
            const childId = crypto.randomUUID();
            await projects.add(projectId, "item", childId, { ...base, parentId, title: child, statusId: status[done ? "완료" : "할 일"], sortKey: key(k) });
            await addChildren(childId, below);
          }
        };
        await addChildren(id, children);
      }
    }
    return items;
  };
  const day = (d) => `2027-01-${String(d).padStart(2, "0")}`;
  const team = crypto.randomUUID();
  const cost = crypto.randomUUID();
  const [design, build, market] = ["design", "build", "market"];
  const columns = [
    { id: team, type: "select", name: "담당 팀", options: [{ id: design, name: "디자인", color: "pink" }, { id: build, name: "개발", color: "blue" }, { id: market, name: "마케팅", color: "orange" }] },
    { id: cost, type: "number", name: "비용", options: [] },
  ];
  const items = await fill(launch, [
    ["준비", "blue", [
      ["사용자 인터뷰 정리", "완료", 2, day(11), day(14), { [team]: design }],
      ["새 온보딩 화면 시안", "완료", 3, day(13), day(18), { [team]: design, [cost]: "400000" }],
      ["결제 모듈 교체", "진행 중", 4, day(18), day(26), { [team]: build, [cost]: "1200000" }, [["시험 결제 확인", true], ["환불 흐름 점검", false, [["부분 환불", true], ["환불 안내 문구", false]]], ["영수증 메일 문구", false]]],
    ]],
    ["출시", "purple", [
      ["스토어 소개 글과 이미지", "진행 중", 3, day(20), day(27), { [team]: market, [cost]: "300000" }],
      ["심사 제출", "할 일", 4, day(28), day(28), { [team]: build }],
      ["출시 공지 메일", "할 일", 2, day(29), day(30), { [team]: market }],
      ["도움말 영상 촬영", "막힘", 2, day(22), day(25), { [team]: market, [cost]: "500000" }],
    ]],
    ["출시 뒤", "green", [["첫 주 오류 살피기", "할 일", 3, day(30), "2027-02-05", { [team]: build }], ["사용 후기 모으기", "할 일", 1, null, null, { [team]: design }]]],
  ], columns);
  const task = items["결제 모듈 교체"];
  await work.projects.patch("item", task, { description: "새 결제사로 옮긴다. 기존 정기 결제는 끊기지 않아야 한다." });
  await work.projects.addUpdate(launch, task, "시험 결제는 모두 통과했습니다. 환불은 내일 확인합니다.");
  const memo = async (icon, title) => (await work.notes.create({ icon, title, content: blocks(p(title)) })).id;
  await work.projects.linkNote(launch, task, await memo("💳", "결제사 비교"));
  await work.projects.linkNote(launch, null, await memo("🗒️", "출시 회의록"));
  await fill(await work.projects.create("홈페이지 개편", "teal"), [["할 일", "teal", [["첫 화면 문구", "완료", 2, day(12), day(15)], ["모바일 메뉴", "완료", 2, day(14), day(19)], ["접근성 점검", "진행 중", 3, day(20), day(29)]]]]);
  await fill(await work.projects.create("상반기 채용", "orange"), [["할 일", "orange", [["공고 올리기", "완료", 3, day(11), day(13)], ["서류 검토", "진행 중", 3, day(18), day(22)], ["1차 면접", "할 일", 3, day(27), "2027-02-03"], ["처우 협의", "할 일", 2, null, null]]]]);

  // ── 가계부
  const { ledger } = storage;
  const id = () => crypto.randomUUID();
  const category = Object.fromEntries((await ledger.load()).categories.map((c) => [c.name, c.id]));
  const account = async (sort, name, kind, openingBalance, more = {}) => {
    const row = { id: id(), name, kind, openingBalance, openedOn: "2026-01-01", memo: "", sort, archived: false, inTotal: true, payAccountId: null, closingDay: null, payDay: null, autoPay: false, creditLimit: null, monthlyTarget: null, ...more };
    await ledger.save("accounts", row);
    return row.id;
  };
  const main = await account(0, "생활비 통장", "bank", 4200000);
  const savings = await account(1, "비상금 통장", "savings", 6000000);
  const invest = await account(2, "투자 계좌", "invest", 8500000);
  const card = await account(3, "생활카드", "credit", 0, { payAccountId: main, closingDay: 31, payDay: 14, autoPay: true, creditLimit: 5000000, monthlyTarget: 500000 });
  const point = await account(4, "포인트카드", "credit", 0, { payAccountId: main, closingDay: 31, payDay: 25, autoPay: true, creditLimit: 3000000, monthlyTarget: 300000 });
  await account(5, "전세자금대출", "loan", -12000000);
  const tx = (type, date, amount, name, payee, accountId, more = {}) =>
    ledger.save("transactions", { id: id(), type, date, amount, accountId, toAccountId: null, categoryId: category[name] ?? null, payee, memo: "", tags: [], installments: 1, installmentsPaid: null, excluded: false, recurringId: null, statement: null, confirmed: false, createdAt: Date.now(), ...more });
  const rule = (type, startDate, amount, name, payee, accountId, toAccountId = null, variesFrom = null) =>
    ledger.save("recurring", { id: id(), type, amount, accountId, toAccountId, categoryId: category[name] ?? null, payee, memo: "", freq: "month", every: 1, startDate, endDate: null, postedThrough: null, active: true, variesFrom });
  await rule("income", "2026-01-25", 3200000, "급여", "월급", main);
  await rule("expense", "2026-01-05", 13500, "구독", "영상 구독", point);
  await rule("expense", "2026-01-18", 46000, "통신", "휴대폰 요금", card);
  await rule("expense", "2026-01-20", 50000, "주거·관리비", "도시가스", main, null, "2027-01-01");
  await rule("expense", "2026-01-10", 62000, "보험", "실손보험", main);
  await rule("expense", "2026-01-28", 138000, "주거·관리비", "관리비", main);
  await rule("transfer", "2026-01-26", 500000, "", "비상금 저축", main, savings);
  await rule("transfer", "2026-01-27", 400000, "", "투자", main, invest);
  const budget = (name, amount) => ledger.save("budgets", { id: id(), categoryId: category[name] ?? null, startMonth: "2026-01", amount });
  for (const [name, amount] of [["", 1400000], ["식비", 500000], ["카페·간식", 60000], ["교통", 90000], ["쇼핑", 200000]]) await budget(name, amount);
  // 달마다 조금씩 다르게, 그러나 실행할 때마다 같게
  const usual = [
    [2, 64200, "장보기", "동네마트", card], [3, 4500, "카페·간식", "골목카페", point], [4, 38000, "주유·주차", "주유소", card], [6, 12800, "외식", "국숫집", card],
    [7, 31900, "생활용품", "생활용품점", point], [8, 42000, "외식", "동창 모임", card], [9, 71500, "장보기", "동네마트", card], [11, 5200, "카페·간식", "골목카페", point],
    [12, 18000, "건강·의료", "치과", card], [13, 26900, "배달", "치킨집", point], [14, 14000, "문화·여가", "영화관", point], [15, 58000, "외식", "저녁 약속", card],
    [16, 89000, "쇼핑", "온라인 서점", card], [17, 47300, "장보기", "시장", card], [19, 9800, "택시", "택시", point], [20, 6100, "카페·간식", "빵집", point], [21, 11500, "외식", "분식집", card],
    [22, 52400, "장보기", "동네마트", card], [24, 33000, "외식", "고깃집", card], [26, 45000, "문화·여가", "공연", point], [29, 23800, "배달", "피자집", point],
  ];
  for (let m = 0; m <= 12; m++) {
    const month = m < 12 ? `2026-${String(m + 1).padStart(2, "0")}` : "2027-01";
    const scale = m === 12 ? 1 : [0.9, 1.05, 0.95, 1.1, 1.3, 1, 1.15, 1.35, 1.05, 0.95, 1.1, 1.25][m];
    for (const [d, amount, ...rest] of usual) {
      if (m === 12 && d > 21) break;
      await tx("expense", `${month}-${String(d).padStart(2, "0")}`, Math.round((amount * scale) / 100) * 100, ...rest);
    }
  }
  await tx("expense", "2026-08-10", 620000, "여행", "여름휴가 숙소", card, { tags: ["휴가"] });
  await tx("expense", "2026-11-27", 540000, "쇼핑", "겨울 외투", card, { installments: 3 });
  await tx("expense", "2027-01-01", 720000, "쇼핑", "노트북", card, { installments: 6, installmentsPaid: 6, excluded: true });
  await tx("income", "2027-01-19", 45000, "부수입", "중고 거래", main);
  await storage.settled();
  return { personal: DEFAULT_SPACE, work: workId, trip: trip.id, recipe: recipe.id, launch, task };
}
