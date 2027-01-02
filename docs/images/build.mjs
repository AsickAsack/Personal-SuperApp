// shots.mjs가 찍은 스크린샷으로 README 그림을 만든다.
// 실행: CHROME=<크롬 경로> node docs/images/build.mjs <스크린샷 폴더> (ImageMagick의 convert 필요)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const source = process.argv[2];
if (!source) throw new Error("스크린샷 폴더를 적어 주세요.");

/** 찍은 화면의 크기 */
const [W, H] = [1440, 900];

const dataUrl = (type, path) => `data:${type};base64,${readFileSync(path).toString("base64")}`;
const cache = {};
const shotUrl = (name) => (cache[name] ??= dataUrl("image/png", join(source, `${name}.png`)));

/** 스크린샷 창. crop은 화면에서 보여 줄 곳 [왼쪽, 위, 너비, 높이] */
function shot(name, { left, top, width, crop, style = "" }) {
  const [cx, cy, cw, ch] = crop ?? [0, 0, W, H];
  const k = width / cw;
  return `<div class="shot" style="left:${left}px;top:${top}px;width:${width}px;height:${ch * k}px;${style}">
    <img src="${shotUrl(name)}" style="width:${W * k}px;left:${-cx * k}px;top:${-cy * k}px"></div>`;
}

/** 창 하나를 가운데에 놓은 그림 */
const single = (name, back) => ({ size: [1200, 730], back, html: () => shot(name, { left: 90, top: 46, width: 1020 }) });
/** 둘씩 나란히 놓는 작은 그림 */
const half = (name, back, crop) => ({ size: [800, 520], back, html: () => shot(name, { left: 40, top: 40, width: 720, crop }) });

const IMAGES = {
  hero: {
    size: [1200, 690],
    back: "#5a46ff",
    html: () => `
      <h1>메모, 일정, 프로젝트, 가계부.<br>앱 하나로.</h1>
      ${shot("timeline", { left: 30, top: 250, width: 560 })}
      ${shot("ledgerDark", { left: 610, top: 250, width: 560 })}
      ${shot("note", { left: 280, top: 305, width: 640 })}`,
  },
  spaces: {
    size: [1200, 620],
    back: "#e4e0ff",
    html: () => `
      ${shot("spaces", { left: 60, top: 50, width: 860 })}
      ${shot("spaces", { left: 760, top: 210, width: 380, crop: [0, 0, 262, 250] })}`,
  },
  notes: {
    size: [1200, 700],
    back: "#dcebf5",
    html: () => `
      ${shot("note", { left: 50, top: 50, width: 960 })}
      ${shot("slash", { left: 810, top: 345, width: 340, crop: [535, 441, 343, 290] })}`,
  },
  groups: single("groups", "#e9e6f7"),
  calendar: single("month", "#f9e6dc"),
  projects: single("table", "#d9ebf3"),
  board: half("board", "#d9ebf3", [262, 0, 1130, 706]),
  timeline: half("timeline", "#e4e0ff", [262, 0, 1130, 706]),
  ledger: single("ledger", "#dcefe6"),
  cards: half("cards", "#dcefe6", [340, 0, 1100, 687]),
  stats: half("stats", "#f6ecd6", [340, 50, 1060, 662]),
  sync: { size: [1200, 420], back: "#5a46ff", html: () => shot("sync", { left: 200, top: 60, width: 800, crop: [336, 162, 768, 290] }) },
  dark: {
    size: [1200, 730],
    back: "#c9cfd8",
    html: () => `
      ${shot("groups", { left: 90, top: 46, width: 1020 })}
      ${shot("groupsDark", { left: 90, top: 46, width: 1020, style: "box-shadow:none;clip-path:polygon(58% 0,100% 0,100% 100%,42% 100%)" })}`,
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
