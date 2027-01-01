import { httpFetch, type Fetch } from "./http";

const META = /<meta\s[^>]*>/gi;
const attribute = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((v) => v !== undefined);

/** 웹 페이지가 공유용으로 적어 둔 대표 이미지(og:image)의 주소 */
export function pageImage(html: string, base: string) {
  const metas = html.match(META) ?? [];
  for (const name of ["og:image", "twitter:image"])
    for (const tag of metas) {
      const content = attribute(tag, "content");
      if (content && [attribute(tag, "property"), attribute(tag, "name")].includes(name)) return new URL(content.replaceAll("&amp;", "&"), base).href;
    }
  return undefined;
}

/**
 * 링크의 이미지를 받아 온다. 페이지 링크(스팀 상점 등)면 그 페이지의 대표 이미지를 받는다.
 * 링크가 아니라 파일로 저장하므로 인터넷이 없거나 원래 이미지가 사라져도 보이고, 다른 기기로도 동기화된다.
 */
export async function fetchWebImage(link: string, send: Fetch = httpFetch): Promise<File> {
  const get = async (url: string) => {
    const response = await send(url, { signal: AbortSignal.timeout(20_000) }).catch(() => undefined);
    if (!response?.ok) throw new Error("이미지를 받지 못했습니다. 링크를 확인하거나 이미지를 저장해서 올려 주세요.");
    return { response, type: response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "" };
  };
  let url = link;
  let { response, type } = await get(url);
  if (type === "text/html") {
    const image = pageImage(await response.text(), response.url || url);
    if (image && /^https?:/.test(image)) ({ response, type } = await get((url = image)));
    if (!image || type === "text/html") throw new Error("이 링크에서 이미지를 찾지 못했습니다. 이미지 주소를 넣거나 이미지를 저장해서 올려 주세요.");
  }
  const name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "image");
  return new File([await response.arrayBuffer()], name, { type: type.startsWith("image/") ? type : "image/jpeg" });
}
