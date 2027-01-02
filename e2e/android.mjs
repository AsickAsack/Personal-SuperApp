// 에뮬레이터에서 출시용 APK를 켜 보고, 옛 버전이 새 버전을 알리는지와 덮어 설치해도 데이터가 남는지 본다.
// 출시용 앱은 웹뷰 원격 디버깅이 꺼져 있어 화면 읽기 기능(uiautomator)으로 본다. .github/workflows/build.yml의 android-test가 돌린다.
// 실행: node e2e/android.mjs <스크린샷 폴더> <옛 버전.apk> <새 버전.apk>
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";

const [shots, old, next] = process.argv.slice(2);
const { version, identifier } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const adb = (...args) => execFileSync("adb", args, { maxBuffer: 1 << 26, timeout: 120000 });
const shell = (command) => adb("shell", command).toString().trim();
const shot = (name) => writeFileSync(`${shots}/${name}.png`, adb("exec-out", "screencap", "-p"));

/** 지금 화면에 있는 것들의 글자와 가운데 좌표 */
function screen() {
  shell("rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml");
  const xml = shell("cat /sdcard/ui.xml");
  const unescape = (text) => text.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
  return [...xml.matchAll(/<node [^>]*>/g)].flatMap(([node]) => {
    const get = (name) => unescape(node.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? "");
    const [left, top, right, bottom] = (get("bounds").match(/-?\d+/g) ?? []).map(Number);
    if (!(right > left && bottom > top)) return [];
    return [{ text: (get("text") || get("content-desc")).trim(), clickable: get("clickable") === "true", x: (left + right) >> 1, y: (top + bottom) >> 1 }];
  });
}
async function see(text, timeout = 90000) {
  const until = Date.now() + timeout;
  for (;;) {
    let nodes = [];
    try {
      nodes = screen();
    } catch {
      // 화면이 움직이는 동안에는 읽지 못한다.
    }
    const same = nodes.filter((node) => (text instanceof RegExp ? text.test(node.text) : node.text === text));
    if (same.length) return same.find((node) => node.clickable) ?? same[0];
    assert.ok(Date.now() < until, `"${text}"가 화면에 없다. 보이는 것: ${nodes.map((n) => n.text).filter(Boolean).join(" | ")}`);
    await sleep(1000);
  }
}
async function tap(text) {
  await see(text);
  await sleep(500); // 밀려 들어오는 중이면 멈춘 뒤의 자리를 누른다.
  const { x, y } = await see(text);
  shell(`input tap ${x} ${y}`);
  await sleep(800);
}
/** 우리 앱이 맨 앞에 있는지 */
const focused = () => shell("dumpsys window | grep mCurrentFocus").includes(identifier);
const launch = () => shell(`am start -W -n ${identifier}/.MainActivity`);

const steps = {
  async "옛 버전을 켜서 메모를 쓴다"() {
    adb("install", "-r", old);
    launch();
    await tap("새 페이지");
    await sleep(1500);
    shell("input text kept");
    await sleep(3000);
    shell("am force-stop " + identifier);
    launch();
    await see("kept");
    shot("1-옛 버전");
  },
  async "새 버전을 알리고, 누르면 APK 주소를 브라우저로 연다"() {
    await tap("사이드바 열기");
    await tap("설정: 새 버전");
    await tap(`업데이트: 새 버전 ${version}`);
    await see("새 버전 받기");
    shot("2-새 버전 알림");
    shell("logcat -c");
    await tap("새 버전 받기");
    await sleep(2000);
    const log = shell("logcat -d | grep -i 'act=android.intent.action.VIEW' || true");
    assert.match(log, /10\.0\.2\.2/, `브라우저를 열지 않았다: ${log}`);
  },
  async "새 버전을 덮어 설치해도 메모가 남는다"() {
    adb("install", "-r", next);
    assert.match(shell(`dumpsys package ${identifier} | grep versionName`), new RegExp(`versionName=${version.replaceAll(".", "\\.")}$`, "m"));
    launch();
    await see("kept", 180000);
    await tap("사이드바 열기");
    await tap("설정");
    await see(`업데이트: 버전 ${version}`);
    shot("3-새 버전");
    shell("input keyevent BACK");
    await see("사이드바 접기");
  },
  async "뒤로 가기는 열린 서랍부터 닫고, 첫 화면에서는 앱을 나간다"() {
    shell("input keyevent BACK");
    await see("사이드바 열기");
    assert.ok(focused(), "서랍만 닫혀야 한다");
    for (let i = 0; focused(); i++) {
      assert.ok(i < 5, "앱을 나가지 않는다");
      shell("input keyevent BACK");
      await sleep(1500);
    }
  },
  async "폴드처럼 펼쳤다 접어도 다시 시작하지 않는다"() {
    launch();
    await see("kept");
    const pid = shell(`pidof ${identifier}`);
    const logs = () => shell("logcat -d | grep -cE 'wm_on_create_called.*MainActivity|Displayed.*MainActivity' || true");
    const before = logs();
    shell("wm size 1856x2160 && wm density 360"); // 폴드6을 펼친 크기
    await see("kept");
    await sleep(1500);
    shot("4-펼친 화면");
    shell("wm size reset && wm density reset");
    await see("kept");
    assert.equal(shell(`pidof ${identifier}`), pid);
    assert.equal(logs(), before, "화면이 새로 만들어졌다");
  },
  async "앱이 꺼져 있을 때 온 결제 알림이 확인할 내역에 모인다"() {
    // 가계부는 계좌가 하나 있어야 열린다.
    await tap("가계부");
    await tap("현금 추가");
    await sleep(1000);
    shell("input text cash");
    shell("input keyevent BACK"); // 키보드를 내린다
    await sleep(1000);
    await tap("저장");
    await sleep(1500);
    await tap("가계부 전체 메뉴");
    await tap("확인할 내역");
    await see("결제 알림을 보내는 앱 고르기");
    shot("5-카드 알림 설정");
    const card = `${shots}/fake-card.apk`;
    execFileSync("e2e/fake-card/build.sh", [card], { stdio: "inherit" });
    adb("install", "-r", card);
    rmSync(card);
    shell("pm grant com.kbcard.cxh.appcard android.permission.POST_NOTIFICATIONS");
    const pay = (text) => {
      shell(`am start -W -n com.kbcard.cxh.appcard/dovle.fakecard.Main --es text '${text}'`);
      return sleep(3000);
    };
    shell(`cmd notification allow_listener ${identifier}/.CardAlertListener`);
    // 앱 목록과 허용 여부는 설정에 다녀올 때처럼 앱으로 돌아오면 다시 읽는다.
    shell("input keyevent HOME");
    shell(`am force-stop ${identifier}`);
    launch();
    await tap("가계부");
    await tap("가계부 전체 메뉴");
    await tap("확인할 내역");
    await tap("KB Pay");
    await see("확인할 결제가 없습니다. 카드를 쓰면 여기에 나타납니다.");
    shell("input keyevent HOME");
    await sleep(3000);
    shell(`am kill ${identifier}`);
    await sleep(3000);
    // 이 에뮬레이터의 안드로이드는 결제 알림을 인증번호로 보고 내용을 가린다. 그때는 알려 준다.
    await pay("KB국민체크(1111) 홍*동님 01/05 12:10 2,000원 가린가게 사용");
    launch();
    await see("안드로이드가 KB Pay 알림의 내용을 가렸습니다");
    shot("6-가려진 알림");
    await tap("닫기");
    // 안내한 대로 허용하고 알림 읽기를 껐다 켠다.
    shell(`cmd appops set ${identifier} RECEIVE_SENSITIVE_NOTIFICATIONS allow`);
    shell(`cmd notification disallow_listener ${identifier}/.CardAlertListener`);
    shell(`cmd notification allow_listener ${identifier}/.CardAlertListener`);
    shell("input keyevent HOME");
    await sleep(3000);
    shell(`am kill ${identifier}`);
    await sleep(3000);
    await pay("KB국민체크(1111) 홍*동님 01/05 12:20 4,500원 어느카페 사용");
    await pay("새로운 소식을 확인해 보세요");
    launch();
    await see("어느카페");
    await see("4,500");
    shot("7-확인할 내역");
    // 켜져 있는 동안 온 것도 바로 보인다.
    await pay("KB국민체크(1111) 홍*동님 01/05 12:30 31,900원 어느책방 사용");
    launch();
    await see("어느책방");
  },
  async "지도 앱에서 공유하면 맛집 기록이 채워져 열린다"() {
    const share = (name) => shell(`am start -W -a android.intent.action.SEND -t text/plain -n ${identifier}/.MainActivity --es android.intent.extra.TEXT '[네이버 지도]\n${name}\n서울 마포구 어느길 1\nhttps://naver.me/${name.length}'`);
    shell(`am force-stop ${identifier}`);
    share("꺼진식당");
    await see("맛집 기록하기");
    await see("꺼진식당");
    shot("8-공유받은 맛집");
    await tap("닫기"); // "취소"는 길어진 창의 아래에 있어 화면 밖이다.
    share("켜진식당본점");
    await see("켜진식당본점");
    // 주소는 창의 맨 아래에 있다.
    for (let i = 0; i < 3; i++) shell("input swipe 500 1400 500 500 400");
    await see("서울 마포구 어느길 1");
    shot("9-공유받은 주소");
    await tap("지도에 핀 찍기");
    await sleep(10000);
    shell("input swipe 500 1400 500 500 400");
    await see("가게가 있는 곳을 누르세요.");
    shot("10-지도");
    const texts = screen().map((node) => node.text).join(" | ");
    assert.ok(!texts.includes("지도를 받지 못했습니다"), texts);
  },
  async "백업을 시스템 파일 창으로 저장하고 다시 연다"() {
    shell(`am force-stop ${identifier}`);
    launch();
    await tap("사이드바 열기");
    await tap(/^설정/);
    await tap(/^백업: /);
    await tap("백업 파일에 비밀번호 걸기");
    shot("11-백업");
    await tap("백업 파일 만들기");
    // 여기부터는 안드로이드의 파일 창이다. 시험 기계는 영어로 나온다.
    await see(/^(save|저장)$/i);
    shot("12-저장 창");
    await tap(/^(save|저장)$/i);
    await see("백업 파일을 만들었습니다.", 30000);
    await tap("백업 파일 고르기");
    await sleep(3000);
    shot("13-열기 창");
    await tap(/^Dovle 백업 .*\.dovle$/);
    await see("없어진 것만 채우기");
    await see("바뀌는 것이 없습니다. 모두 이 기기에 있습니다.");
    shot("14-되살리기");
  },
};

const server = createServer((_, res) => {
  const latest = { version, notes: "시험용 안내", platforms: {}, android: { url: "http://10.0.2.2:8787/app.apk" } };
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(latest));
}).listen(8787);
// 느린 에뮬레이터에서는 홈 화면 앱의 "응답 없음" 창이 우리 앱을 가린다.
shell("settings put global hide_error_dialogs 1");
shell("am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS");
let failed = 0;
for (const [name, run] of Object.entries(steps)) {
  try {
    await run();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    const message = e.message.slice(0, 1500);
    console.log("FAIL", name, "\n", message);
    console.log(`::error title=${name}::${message.replaceAll("\n", "%0A")}`);
    try {
      shot(`실패-${failed}`);
      console.log(shell("logcat -d | grep -iE 'AndroidRuntime|RustStd|Tauri|chromium' | tail -30"));
    } catch {}
  }
}
server.close();
process.exit(failed ? 1 : 0);
