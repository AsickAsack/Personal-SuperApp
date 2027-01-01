import { expect, test } from "vitest";
import { isAnimated, shrinkImage } from "./shrinkImage";

const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const chunk = (name: string, size: number) => [0, 0, 0, size, ...text(name), ...Array<number>(size + 4).fill(0)];
const png = (...chunks: number[][]) => new Uint8Array([137, ...text("PNG"), 13, 10, 26, 10, ...chunks.flat()]);
const webp = (kind: string, flags: number) => new Uint8Array([...text("RIFF"), 0, 0, 0, 0, ...text("WEBP"), ...text(kind), 10, 0, 0, 0, flags, 0, 0, 0]);

test("움직이는 PNG와 WebP를 알아본다", () => {
  expect(isAnimated(png(chunk("IHDR", 13), chunk("acTL", 8), chunk("IDAT", 20)))).toBe(true);
  expect(isAnimated(png(chunk("IHDR", 13), chunk("IDAT", 20), chunk("IEND", 0)))).toBe(false);
  expect(isAnimated(webp("VP8X", 0b10010))).toBe(true);
  expect(isAnimated(webp("VP8X", 0b10000))).toBe(false); // 투명만 있다
  expect(isAnimated(webp("VP8L", 2))).toBe(false);
  expect(isAnimated(new Uint8Array(text("BM")))).toBe(false);
});

test("GIF, SVG, 움직이는 이미지, 작은 것, 읽지 못하는 것은 받은 그대로 둔다", async () => {
  const big = new Uint8Array(400 * 1024);
  const animated = new Uint8Array(400 * 1024);
  animated.set(webp("VP8X", 2));
  for (const file of [
    new File([big], "a.gif", { type: "image/gif" }),
    new File([big], "a.svg", { type: "image/svg+xml" }),
    new File([animated], "a.webp", { type: "image/webp" }),
    new File([new Uint8Array(10)], "a.png", { type: "image/png" }),
    new File([big], "a.png", { type: "image/png" }),
  ]) {
    expect(await shrinkImage(file)).toBe(file);
  }
});
