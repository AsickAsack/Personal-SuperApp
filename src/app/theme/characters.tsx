import type { ReactNode } from "react";

/**
 * 테마 캐릭터 그림. 모두 이 앱을 위해 새로 만든 캐릭터다.
 * 120x120 칸에 그리고, 눈은 <Eyes>를 써서 함께 깜빡이게 한다.
 */
const INK = "#4a3a3c";

function Eyes({ y, gap = 11, x = 60, r = 2.9 }: { y: number; gap?: number; x?: number; r?: number }) {
  return (
    <g className="character-eyes" fill={INK}>
      <circle cx={x - gap} cy={y} r={r} />
      <circle cx={x + gap} cy={y} r={r} />
    </g>
  );
}
const Cheeks = ({ y, gap = 19, x = 60, color = "#f59a94" }: { y: number; gap?: number; x?: number; color?: string }) => (
  <g fill={color} opacity={0.65}>
    <ellipse cx={x - gap} cy={y} rx={4.5} ry={2.8} />
    <ellipse cx={x + gap} cy={y} rx={4.5} ry={2.8} />
  </g>
);
const Line = ({ d }: { d: string }) => <path d={d} fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />;
const Body = ({ children }: { children: ReactNode }) => (
  <g stroke={INK} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round">
    {children}
  </g>
);

/** 도치: 복숭아를 안고 다니는 고슴도치 */
export const Dochi = () => (
  <>
    <Body>
      <path fill="#a9746e" d="M60 14l8 9 11-5 4 12 12-1v12l11 4-5 11 9 8-9 8 5 11-11 4v10H25V87l-11-4 5-11-9-8 9-8-5-11 11-4V29l12 1 4-12 11 5z" />
      <ellipse cx={44} cy={107} rx={9} ry={5} fill="#e9b9a0" />
      <ellipse cx={76} cy={107} rx={9} ry={5} fill="#e9b9a0" />
      <path fill="#fff0e2" d="M60 38c20 0 33 14 33 34s-13 34-33 34-33-14-33-34 13-34 33-34z" />
      <path fill="#ffb7a8" d="M60 80c-4-5-17-4-17 8 0 10 10 15 17 15s17-5 17-15c0-12-13-13-17-8z" />
      <path fill="#9ccb8a" d="M60 80c1-7 8-10 14-8-1 6-7 10-14 8z" />
    </Body>
    <Line d="M60 80c-2 5-2 9 0 13" />
    <Body>
      <ellipse cx={42} cy={90} rx={5} ry={4} fill="#e9b9a0" />
      <ellipse cx={78} cy={90} rx={5} ry={4} fill="#e9b9a0" />
    </Body>
    <Eyes y={61} gap={14} />
    <Cheeks y={69} gap={22} />
    <ellipse cx={60} cy={65} rx={4} ry={3} fill={INK} />
    <Line d="M56 71q4 3 8 0" />
  </>
);

/** 구움이: 버터를 모자처럼 얹은 식빵 */
export const Guumi = () => (
  <>
    <Body>
      <path fill="none" d="M46 98v10M74 98v10M24 72l-9 8M96 72l9-9" />
      <path fill="#d9964f" d="M30 30h60c17 0 21 20 8 27v36c0 5-3 8-8 8H30c-5 0-8-3-8-8V57C9 50 13 30 30 30z" />
      <path fill="#ffe9bf" stroke="none" d="M33 36h54c11 0 13 12 4 17v37c0 3-1 5-4 5H33c-3 0-4-2-4-5V53c-9-5-7-17 4-17z" />
      <path fill="#ffd95e" d="M41 22l34-6c3 0 5 2 5 4l2 15c0 4-5 4-6 1-1 7-9 7-9 0-2 5-9 4-9-1l-13 2c-3 0-4-1-4-4l-2-7c0-2 0-4 2-4z" />
    </Body>
    <path d="M47 27l16-3" stroke="#fff6cf" strokeWidth={3.5} strokeLinecap="round" />
    <Eyes y={65} gap={13} />
    <Cheeks y={73} gap={22} color="#f0975d" />
    <Line d="M54 71q3 4 6 0q3 4 6 0" />
  </>
);

/** 토리: 나뭇잎을 깃발처럼 든 도토리 */
export const Tori = () => (
  <>
    <Body>
      <path fill="none" d="M48 101v8M72 101v8M29 74l-9 9M91 72l11-13" />
      <path fill="#8fbf74" d="M102 59c-9-9-7-23 5-32 10 11 8 26-5 32z" />
      <path fill="#e2ad72" d="M28 50h64c2 28-10 47-32 54-22-7-34-26-32-54z" />
      <path fill="#8a6246" d="M20 52c-2-18 16-31 40-31s42 13 40 31c0 4-3 6-7 6H27c-4 0-7-2-7-6z" />
      <path fill="#8a6246" d="M57 21c0-5-2-8-5-11l7-3c4 4 5 9 5 14z" />
    </Body>
    <path d="M34 42l6 6 6-6 7 6 7-6 7 6 7-6 6 6 6-6M44 31l6 5 10-6 10 6 6-5" fill="none" stroke="#b58a67" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    <Line d="M102 58l5-20" />
    <Eyes y={71} />
    <Cheeks y={78} color="#e0805a" />
    <Line d="M56 77q4 5 8 0" />
  </>
);

/** 두둥: 머리에서 작은 무지개 물줄기를 뿜는 고래 */
export const Dudung = () => (
  <>
    <Body>
      <path fill="none" stroke="#6fb7e8" strokeWidth={4} d="M52 34c0-10-4-15-12-15M52 34c0-10 4-15 12-15" />
      <path fill="#5f9fd6" d="M92 70c8-2 11-9 10-18-6 0-9 2-11 6-3-4-7-5-12-4 1 9 5 15 13 16z" />
      <path fill="#7fbcea" d="M14 74c0-24 16-38 38-38 20 0 29 15 35 27 3 5 8 6 12 5-1 22-17 37-43 37-27 0-42-12-42-31z" />
      <path fill="#f2faff" d="M15 80c12 7 50 9 68 4-6 13-16 21-31 21-23 0-35-10-37-25z" />
      <path fill="#5f9fd6" d="M62 84c8 1 13 7 12 15-9 1-15-5-15-13z" />
    </Body>
    <path d="M28 89c1 4 3 7 6 10M41 91c0 4 1 8 3 11" fill="none" stroke="#b9d9ee" strokeWidth={2.2} strokeLinecap="round" />
    <Eyes y={67} x={38} gap={12} />
    <Cheeks y={74} x={38} gap={19} color="#f7a3b0" />
    <Line d="M34 73q4 4 8 0" />
  </>
);

/** 포오: 잠옷 모자를 쓴 졸린 꼬마 유령 */
export const Poo = () => (
  <>
    <Body>
      <path fill="#f4efff" d="M24 66c0-22 14-36 36-36s36 14 36 36v34c0 8-8 9-12 3-4 7-12 7-16 0-3 6-13 6-16 0-4 7-12 7-16 0-4 6-12 5-12-3z" />
      <path fill="#a98be0" d="M29 47c3-22 20-35 42-32 14 2 24 12 28 27-8-3-13-3-17-1l5 10c-17-9-39-10-58-4z" />
      <path fill="#fff" d="M25 50c17-9 43-9 64 2 5 3 2 10-4 8-18-8-38-8-56-2-6 2-9-5-4-8z" />
      <path fill="#ffdf7a" d="M101 37l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" />
    </Body>
    <g fill="#cbb5f2">
      <circle cx={50} cy={33} r={3} />
      <circle cx={67} cy={27} r={3} />
      <circle cx={80} cy={35} r={2.5} />
    </g>
    <Line d="M42 72q4 4 8 0M68 72q4 4 8 0" />
    <Cheeks y={80} gap={21} color="#eaa0d0" />
    <ellipse cx={59} cy={82} rx={3} ry={3.8} fill={INK} />
  </>
);

/** 말랑: 산호 같은 아가미를 가진 민트색 도롱뇽 */
export const Mallang = () => (
  <>
    <Body>
      <path fill="none" stroke="#f08fa3" strokeWidth={6} d="M27 48L10 36M24 59L6 58M27 70L11 80M93 48l17-12M96 59l18-1M93 70l16 10" />
      <path fill="#8ddcc8" d="M82 92c11 4 19 1 24-7 3 14-9 25-27 20z" />
      <path fill="#a5e8d6" d="M40 76h40c8 10 8 31-4 31H44c-12 0-12-21-4-31z" />
      <path fill="#a5e8d6" d="M60 28c25 0 38 12 38 30S83 86 60 86 22 76 22 58s13-30 38-30z" />
      <ellipse cx={42} cy={106} rx={8} ry={4.5} fill="#8ddcc8" />
      <ellipse cx={78} cy={106} rx={8} ry={4.5} fill="#8ddcc8" />
    </Body>
    <ellipse cx={60} cy={96} rx={12} ry={8} fill="#e2faf3" />
    <g fill="#74c9b4">
      <circle cx={51} cy={38} r={2.5} />
      <circle cx={60} cy={35} r={2} />
      <circle cx={69} cy={38} r={2.5} />
    </g>
    <Eyes y={57} gap={21} />
    <Cheeks y={66} gap={27} />
    <Line d="M48 63q12 10 24 0" />
  </>
);
