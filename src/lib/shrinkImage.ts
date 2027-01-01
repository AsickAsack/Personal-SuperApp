/** 이보다 작은 이미지는 그대로 둔다. */
const SMALL = 300 * 1024;
/** 사진의 최대 화소 수. 2560x1920으로, 화면을 가득 채워 보기에 넉넉하다. */
const PHOTO_PIXELS = 2560 * 1920;
/** 화면 캡처는 글자가 흐려지지 않게 줄이지 않는다. 4K 화면 두 개나 긴 스크롤 캡처까지는 그대로다. */
const SCREEN_PIXELS = 16_000_000;
/** 무손실로 줄인 화면 캡처가 이보다 크면 눈에 띄지 않을 만큼만 압축한다. */
const LARGE = 1.5 * 1024 * 1024;

/**
 * 넣을 이미지의 용량을 줄인다. 화면 캡처(PNG, BMP)는 크기를 그대로 두고 무손실로, 사진(JPEG, WebP)은 크기와 화질을 조금 낮춘다.
 * 움직이는 이미지와 벡터, 모르는 형식, 줄여도 별로 작아지지 않는 것은 받은 그대로 돌려준다.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (file.size < SMALL || !/^image\/(png|bmp|jpeg|webp)$/.test(file.type)) return file;
  try {
    if (isAnimated(new Uint8Array(await file.arrayBuffer()))) return file;
    const bitmap = await createImageBitmap(file);
    try {
      const screen = /png|bmp/.test(file.type);
      const scale = Math.min(1, Math.sqrt((screen ? SCREEN_PIXELS : PHOTO_PIXELS) / (bitmap.width * bitmap.height)));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const g = canvas.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const encode = (type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

      let small = await encode("image/webp", screen ? 1 : 0.85);
      if (small?.type !== "image/webp") {
        // 맥의 웹뷰는 WebP로 저장하지 못한다. JPEG에는 투명이 없으므로 사진에만 쓰고, 화면 캡처는 받은 그대로 둔다.
        small = file.type === "image/jpeg" ? await encode("image/jpeg", 0.85) : null;
      } else if (screen && small.size > LARGE) {
        small = await encode("image/webp", 0.92);
      }
      if (!small || small.size > file.size * 0.9) return file;
      const name = file.name.replace(/\.[^.]*$/, "") + (small.type === "image/webp" ? ".webp" : ".jpg");
      return new File([small], name, { type: small.type });
    } finally {
      bitmap.close();
    }
  } catch (error) {
    // 읽지 못하는 이미지를 막는 일은 넣는 화면이 한다.
    console.warn("이미지를 줄이지 못해 그대로 넣습니다", error);
    return file;
  }
}

/** 움직이는 PNG(acTL)나 WebP(VP8X의 움직임 표시)인지. 그림 데이터가 나오기 전의 머리 부분만 본다. */
export function isAnimated(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (text(0) === "RIFF" && text(8) === "WEBP") return text(12) === "VP8X" && (bytes[20] & 2) !== 0;
  if (text(1).startsWith("PNG")) {
    for (let at = 8; at + 8 <= bytes.length; at += 12 + view.getUint32(at)) {
      const chunk = text(at + 4);
      if (chunk === "acTL") return true;
      if (chunk === "IDAT") return false;
    }
  }
  return false;
}
