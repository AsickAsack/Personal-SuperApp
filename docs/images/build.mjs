// README 그림을 스크린샷으로 다시 만든다. 앱 이름이나 화면이 바뀌면 스크린샷을 새로 찍고 실행한다.
// 실행: CHROME=<크롬 경로> node docs/images/build.mjs <스크린샷 폴더> (ImageMagick의 convert 필요)
// 스크린샷 폴더에는 아래 SHOTS의 파일이 있어야 한다. 저장소가 공개이니 예시 데이터로만 찍는다.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const source = process.argv[2];
if (!source) throw new Error("스크린샷 폴더를 적어 주세요.");

/** 이름: [파일, 찍은 화면의 너비, 높이] */
const SHOTS = {
  note: ["superapp/screenshots/memo/01-페이지-라이트.png", 1440, 900],
  slash: ["superapp/screenshots/memo/04-블록-메뉴.png", 1440, 900],
  groups: ["superapp/screenshots/memo/08-그룹-표지.png", 1440, 900],
  groupsDark: ["superapp/screenshots/memo/13-그룹-표지-다크.png", 1440, 900],
  month: ["superapp/screenshots/calendar-projects/1-캘린더-월.png", 1360, 860],
  table: ["superapp/screenshots/calendar-projects/4-프로젝트-표와-상세.png", 1360, 860],
  board: ["superapp/screenshots/calendar-projects/5-프로젝트-보드.png", 1360, 860],
  timeline: ["superapp/screenshots/calendar-projects/6-프로젝트-타임라인.png", 1360, 860],
  ledger: ["ledger/screenshots/01-요약.png", 1440, 900],
  ledgerDark: ["ledger/screenshots/10-요약-다크.png", 1440, 900],
  stats: ["ledger/screenshots/04-통계.png", 1440, 900],
  cards: ["ledger/screenshots/06-카드.png", 1440, 900],
};

const dataUrl = (type, path) => `data:${type};base64,${readFileSync(path).toString("base64")}`;
const cache = {};
const shotUrl = (name) => (cache[name] ??= dataUrl("image/png", join(source, SHOTS[name][0])));

/** 스크린샷 창. crop은 화면에서 보여 줄 곳 [왼쪽, 위, 너비, 높이] */
function shot(name, { left, top, width, crop, style = "" }) {
  const [, w, h] = SHOTS[name];
  const [cx, cy, cw, ch] = crop ?? [0, 0, w, h];
  const k = width / cw;
  return `<div class="shot" style="left:${left}px;top:${top}px;width:${width}px;height:${ch * k}px;${style}">
    <img src="${shotUrl(name)}" style="width:${w * k}px;left:${-cx * k}px;top:${-cy * k}px"></div>`;
}

const IMAGES = {
  hero: {
    size: [1200, 680],
    back: "linear-gradient(135deg,#053f43,#0a6b6c 55%,#2b9c93)",
    html: () => `
      <h1>메모, 일정, 프로젝트, 가계부.<br>앱 하나로.</h1>
      ${shot("timeline", { left: 30, top: 250, width: 560 })}
      ${shot("ledgerDark", { left: 610, top: 250, width: 560 })}
      ${shot("note", { left: 290, top: 300, width: 620 })}`,
  },
  notes: {
    size: [1200, 700],
    back: "linear-gradient(135deg,#dcecf7,#cfe9e4)",
    html: () => `
      ${shot("note", { left: 50, top: 50, width: 960 })}
      ${shot("slash", { left: 820, top: 300, width: 330, crop: [530, 532, 341, 334] })}`,
  },
  groups: {
    size: [1200, 560],
    back: "linear-gradient(135deg,#e6e1f5,#d8e8f8)",
    html: () => shot("groups", { left: 90, top: 50, width: 1020, crop: [0, 0, 1440, 720] }),
  },
  calendar: {
    size: [1200, 730],
    back: "linear-gradient(135deg,#fbe9dc,#f8dfe7)",
    html: () => shot("month", { left: 90, top: 45, width: 1020 }),
  },
  projects: {
    size: [1200, 730],
    back: "linear-gradient(135deg,#d9efe9,#d6e4f5)",
    html: () => shot("table", { left: 90, top: 45, width: 1020 }),
  },
  board: {
    size: [800, 520],
    back: "linear-gradient(135deg,#d9efe9,#d6e4f5)",
    html: () => shot("board", { left: 40, top: 40, width: 720, crop: [254, 0, 1106, 676] }),
  },
  timeline: {
    size: [800, 520],
    back: "linear-gradient(135deg,#d6e4f5,#e3def4)",
    html: () => shot("timeline", { left: 40, top: 40, width: 720, crop: [254, 0, 1106, 676] }),
  },
  ledger: {
    size: [1200, 730],
    back: "linear-gradient(135deg,#d5eeea,#e6f0d9)",
    html: () => shot("ledger", { left: 90, top: 47, width: 1020 }),
  },
  cards: {
    size: [800, 520],
    back: "linear-gradient(135deg,#e6f0d9,#d5eeea)",
    html: () => shot("cards", { left: 40, top: 40, width: 720, crop: [350, 0, 1090, 667] }),
  },
  stats: {
    size: [800, 520],
    back: "linear-gradient(135deg,#f8ead8,#e6f0d9)",
    html: () => shot("stats", { left: 40, top: 40, width: 720, crop: [350, 60, 1090, 667] }),
  },
  dark: {
    size: [1200, 730],
    back: "linear-gradient(135deg,#dfe7ec,#8fa3b0 50%,#1b2a33)",
    html: () => `
      ${shot("groups", { left: 90, top: 47, width: 1020 })}
      ${shot("groupsDark", { left: 90, top: 47, width: 1020, style: "box-shadow:none;clip-path:polygon(58% 0,100% 0,100% 100%,42% 100%)" })}`,
  },
};

const font = dataUrl("font/woff2", createRequire(import.meta.url).resolve("pretendard/dist/web/variable/woff2/PretendardVariable.woff2"));
const pageHtml = ({ size, back, html }) => `<!doctype html><style>
  @font-face { font-family: P; src: url(${font}); font-weight: 45 920 }
  body { margin: 0 }
  main { position: relative; width: ${size[0]}px; height: ${size[1]}px; overflow: hidden; border-radius: 20px; background: ${back} }
  .shot { position: absolute; overflow: hidden; border-radius: 10px; box-shadow: 0 0 0 1px #0002, 0 18px 44px #06222b40 }
  .shot img { position: absolute }
  h1 { position: absolute; top: 44px; width: 100%; margin: 0; text-align: center; color: #fff; font: 800 50px/1.3 P; letter-spacing: -.02em }
</style><main>${html()}</main>`;

const out = dirname(fileURLToPath(import.meta.url));
const tmp = mkdtempSync(join(tmpdir(), "readme-"));
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const page = await browser.newPage({ deviceScaleFactor: 2 });
for (const [name, image] of Object.entries(IMAGES)) {
  await page.setContent(pageHtml(image));
  await page.evaluate(() => document.fonts.ready);
  const png = join(tmp, `${name}.png`);
  await page.locator("main").screenshot({ path: png, omitBackground: true });
  execFileSync("convert", [png, "-quality", "86", join(out, `${name}.webp`)]);
}
await browser.close();
rmSync(tmp, { recursive: true });
