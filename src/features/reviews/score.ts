/** 반 개 단위의 별점을 화면에 보이는 숫자로 */
export const score = (rating: number) => (rating / 2).toFixed(1);
