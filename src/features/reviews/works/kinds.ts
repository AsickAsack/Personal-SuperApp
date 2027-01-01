import type { Status, TextField, WorkKind } from "@/data/reviews";

export interface Kind {
  /** "게임 기록", "첫 게임 기록하기"처럼 쓰는 이름 */
  name: string;
  titleLabel: string;
  /** 지은이처럼 만든 사람을 적는 칸. 없으면 칸을 두지 않는다. */
  creator?: string;
  /** 플랫폼이나 본 곳. 목록에 없는 것은 직접 적는다. */
  source?: { label: string; all: string; options: string[] };
  category: { label: string; all: string; options: string[] };
  statuses: Record<Status, string>;
  /** start가 없으면 끝낸 날 하나만 적는다. */
  dates: { start?: string; end: string };
  texts: { field: TextField; label: string; placeholder?: string; /** 길게 쓰는 칸 */ long?: boolean }[];
  /** 모아 보기에서 그 칸만 이어서 읽을 수 있는 것 */
  collect: TextField[];
  /** 포스터나 표지처럼 세로로 긴 그림 */
  portrait: boolean;
  empty: { title: string; text: string };
}

export const WORK_KINDS: Record<WorkKind, Kind> = {
  game: {
    name: "게임",
    titleLabel: "게임 이름",
    source: { label: "플랫폼", all: "모든 플랫폼", options: ["스팀", "모바일", "닌텐도", "플레이스테이션", "엑스박스"] },
    category: { label: "장르", all: "모든 장르", options: ["액션", "RPG", "어드벤처", "전략", "시뮬레이션", "퍼즐", "로그라이크", "슈팅", "캐주얼", "방치형"] },
    statuses: { doing: "하는 중", done: "끝냄", dropped: "그만둠" },
    dates: { start: "시작한 날", end: "끝낸 날" },
    texts: [
      { field: "body", label: "어떻게 플레이했나", placeholder: "플레이 시간, 고른 직업이나 방식" },
      { field: "good", label: "재밌었던 점" },
      { field: "bad", label: "아쉬웠던 점" },
      { field: "insight", label: "인사이트", placeholder: "왜 재밌었는지, 배울 점" },
    ],
    collect: ["good", "bad", "insight"],
    portrait: false,
    empty: { title: "해 본 게임을 적어 두세요", text: "어떻게 플레이했고 무엇이 재밌었는지 칸을 나눠 적습니다. 나중에 재밌었던 점이나 인사이트만 모아 볼 수 있습니다." },
  },
  watch: {
    name: "영화·드라마",
    titleLabel: "제목",
    source: { label: "본 곳", all: "모든 곳", options: ["넷플릭스", "티빙", "쿠팡플레이", "디즈니+", "웨이브", "왓챠", "유튜브", "극장"] },
    category: { label: "종류", all: "모든 종류", options: ["영화", "드라마", "애니메이션", "예능", "다큐멘터리"] },
    statuses: { doing: "보는 중", done: "다 봄", dropped: "그만 봄" },
    dates: { end: "본 날" },
    texts: [{ field: "body", label: "감상", long: true }],
    collect: [],
    portrait: true,
    empty: { title: "본 것을 적어 두세요", text: "영화, 드라마, 예능을 어디서 봤고 어땠는지 적습니다." },
  },
  book: {
    name: "책",
    titleLabel: "책 제목",
    creator: "지은이",
    category: { label: "분야", all: "모든 분야", options: ["소설", "에세이", "인문", "역사", "과학", "경제·경영", "자기계발", "컴퓨터", "만화"] },
    statuses: { doing: "읽는 중", done: "다 읽음", dropped: "그만 읽음" },
    dates: { start: "읽기 시작한 날", end: "다 읽은 날" },
    texts: [
      { field: "quotes", label: "기억에 남는 문장", placeholder: "한 줄에 하나씩" },
      { field: "body", label: "독후감", long: true },
    ],
    collect: ["quotes"],
    portrait: true,
    empty: { title: "읽은 책을 적어 두세요", text: "기억에 남는 문장과 독후감을 적습니다. 읽는 중에 문장만 먼저 적어 두어도 됩니다." },
  },
};
