/** 배포 가이드(docs/self-hosting.md, docs/aws-lightsail.md)가 서버, 구성 파일, 화면과 어긋나면 실패한다. 실패하면 가이드를 함께 고친다. */
import { expect, test } from "vitest";
import guide from "../../../docs/self-hosting.md?raw";
import aws from "../../../docs/aws-lightsail.md?raw";
import example from "../../../server/.env.example?raw";
import apiServer from "../../../server/Api.cs?raw";
import backup from "../../../server/Backup.cs?raw";
import compose from "../../../server/compose.yaml?raw";
import update from "../../../server/update.sh?raw";
import release from "../../../.github/workflows/server-release.yml?raw";
import settings from "../../../server/Settings.cs?raw";
import panel from "../../app/sync/SyncPanel.tsx?raw";
import phases from "../../app/sync/phases.ts?raw";
import sections from "../../app/settings/sections.tsx?raw";
import menu from "../../app/settings/Settings.tsx?raw";
import backupPanel from "../../app/backup/BackupPanel.tsx?raw";
import apiApp from "./api.ts?raw";
import notesEditor from "../../features/notes/Editor.tsx?raw";
import projectImages from "../../components/images.tsx?raw";
import project from "../../../server/SyncServer.csproj?raw";
import { KEEP_UNUSED } from "../fileCleanup";

const all = (text: string, pattern: RegExp) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))];

test("서버와 구성 파일의 모든 설정을 가이드에 적었다", () => {
  const names = [...all(settings, /Get\("(\w+)"/g), ...all(compose, /(?<!\$)\$\{(\w+)/g), ...all(example, /^#?([A-Z_]+)=/gm).filter((n) => !n.startsWith("RCLONE_"))];
  expect(names.length).toBeGreaterThan(5);
  for (const name of names) expect(guide, name).toContain(`${name}`);
  for (const [, name, value] of settings.matchAll(/Get\("(\w+)", "([^"]+)"\)/g)) expect(guide, `${name}의 기본값`).toMatch(new RegExp(`${name}\`[^\\n]*${value}`));
});

test("가이드의 구성과 서비스가 실제로 있다", () => {
  const profiles = all(compose, /profiles: \[(\w+)\]/g);
  for (const name of all(guide + aws, /--profile (\w+)/g)) expect(profiles).toContain(name);
  for (const name of all(guide + aws, /docker compose (?:run --rm|logs|stop) ([\w-]+)/g)) expect(compose).toContain(`\n  ${name}:\n`);
  expect(guide).toContain(`최근 ${/Keep = (\d+)/.exec(backup)![1]}개`);
  const [, perAddress, total] = /LoginsPerAddress = (\d+), LoginsInTotal = (\d+)/.exec(apiServer)!;
  expect(guide).toContain(`한 곳에서 1분에 ${perAddress}번, 서버 전체에서 1분에 ${total}번`);
});

test("저절로 업데이트하기 안내가 스크립트와 같다", () => {
  for (const name of all(guide + aws, /server\/update\.sh (\w+)/g)) expect(update).toContain(`\n  ${name}) `);
  expect(guide).toContain(`journalctl -u ${/^unit=(.+)$/m.exec(update)![1]}\``);
  expect(guide).toContain(`${/OnUnitInactiveSec=(\d+)min/.exec(update)![1]}분마다`);
  expect(guide).toContain(`최근 ${/KeepUpdates = (\d+)/.exec(backup)![1]}개`);
  // 서버가 받는 이미지와 올리는 이미지가 같아야 한다.
  expect(update).toContain(`:-${/IMAGE: (\S+)/.exec(release)![1]}}`);
});

test("가이드에서 말하는 화면 글자가 앱에 있다", () => {
  const screen = panel + phases + apiApp;
  for (const text of ["이 기기에만 저장", "서버 주소", "처음 설정 코드", "동기화 암호", "암호 바꾸기", "연결 끊기", "빼기", "서버에 닿지 못했습니다", "이 주소에는 동기화 서버가 없습니다", "코드나 암호가 맞지 않습니다", "잠시 뒤에 다시 시도해 주세요"]) {
    expect(guide).toContain(text);
    expect(screen).toContain(text);
  }
});

test("가이드에서 말하는 설정 창의 자리가 앱에 있다", () => {
  for (const text of [guide, aws]) expect(text).toContain("**설정 > 동기화**");
  expect(menu).toContain("<SettingsIcon /> 설정");
  expect(sections).toContain('label: "동기화"');
});

test("백업 안내가 앱과 같다", () => {
  for (const text of ["없어진 것만 채우기", "백업한 때로 되돌리기"]) {
    expect(guide).toContain(text);
    expect(backupPanel).toContain(text);
  }
});

test("사진 안내가 앱과 같다", () => {
  expect(guide).toContain("원본 이미지");
  expect(notesEditor).toContain("원본 이미지");
  expect(guide).toContain("원본 그대로 넣기");
  expect(projectImages).toContain("원본 그대로 넣기");
  for (const text of [guide, aws]) expect(text).toContain(`${KEEP_UNUSED / 86_400_000}일쯤 뒤에`);
  // 파일 지우기가 들어간 서버 버전. 그 뒤로 버전이 올라도 안내는 그대로다.
  expect(guide).toContain("서버 1.2.0부터");
  expect(/<Version>(\d+\.\d+)/.exec(project)![1] >= "1.2").toBe(true);
});

test("AWS 안내에서 말하는 화면 글자가 앱에 있다", () => {
  for (const text of ["이 기기에만 저장", "서버 주소", "처음 설정 코드", "동기화 암호", "모두 맞춰져 있습니다", "연결 끊기"]) {
    expect(aws).toContain(text);
    expect(panel + phases).toContain(text);
  }
});

test("앱과 서버의 약속 번호가 같다", () => {
  expect(/PROTOCOL = (\d+)/.exec(apiApp)![1]).toBe(/Protocol = (\d+)/.exec(apiServer)![1]);
});
