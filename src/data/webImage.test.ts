import { expect, test } from "vitest";
import { fetchWebImage, pageImage } from "./webImage";

const pages: Record<string, () => Response> = {
  "https://a.example/cover.png": () => new Response("그림", { headers: { "content-type": "image/png" } }),
  "https://a.example/game": () => new Response(`<head><meta name="x"><meta content='/cover.png' property='og:image'></head>`, { headers: { "content-type": "text/html; charset=utf-8" } }),
  "https://a.example/none": () => new Response("<p>없음</p>", { headers: { "content-type": "text/html" } }),
};
const send = async (url: string) => pages[url]?.() ?? new Response("", { status: 404 });

test("이미지 링크와 페이지 링크에서 이미지를 받는다", async () => {
  for (const url of ["https://a.example/cover.png", "https://a.example/game"]) {
    const file = await fetchWebImage(url, send);
    expect([file.name, file.type, await file.text()]).toEqual(["cover.png", "image/png", "그림"]);
  }
  await expect(fetchWebImage("https://a.example/none", send)).rejects.toThrow("이미지를 찾지 못했습니다");
  await expect(fetchWebImage("https://a.example/gone", send)).rejects.toThrow("이미지를 받지 못했습니다");
});

test("주소의 &amp;를 풀고, 없으면 twitter:image를 쓴다", () => {
  expect(pageImage(`<meta name="twitter:image" content="https://b.example/i?a=1&amp;b=2">`, "https://a.example")).toBe("https://b.example/i?a=1&b=2");
});
