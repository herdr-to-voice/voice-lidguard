#!/usr/bin/env node
// 실제 맥의 lidguard 앱으로 이 모듈을 써 본다. 음성 서버는 켜지도 건드리지도 않는다.
//   node scripts/try.mjs           읽기만: 앱을 찾고, 상태를 읽고, 앱의 와이파이 명령이 답하는지 본다. 아무것도 바꾸지 않는다
//   node scripts/try.mjs panel     앱 패널만 연다. 켜거나 끄지 않는다
//   node scripts/try.mjs extend    켜져 있을 때만: 남은 시간을 1분 늘렸다가 원래대로 되돌린다. 끄거나 원래보다 줄이지 않는다
import module from "../index.mjs";
import { findApp } from "../lib/app.mjs";
import { extendSleep, MAX_MINUTES, readStatus } from "../lib/sleep.mjs";
import { runFile } from "../lib/wifi.mjs";

const mode = process.argv[2] || "read";
const end = (ok, why) => { console.log(`결과: ${ok ? "통과" : "실패"}${why ? ` (${why})` : ""}`); process.exit(ok ? 0 : 1); };
if (!["read", "panel", "extend"].includes(mode)) end(false, "쓰는 법: try.mjs [panel|extend]");

// 본체 대신 도구를 받아 둔다. z 는 입력 칸을 적을 때만 쓰이므로 아무 말이나 받아 주는 것으로 대신한다.
const z = new Proxy(() => {}, { get: () => z, apply: () => z });
const tools = new Map();
try {
  module.register({ z, options: { path: process.env.LIDGUARD_APP, wifi: true }, text: (t) => t, server: { registerTool: (name, _, run) => tools.set(name, run) } });
} catch (e) { end(false, e.message); }

const app = findApp(process.env.LIDGUARD_APP);
if (mode === "read") {
  console.log(`모듈 도구: ${[...tools.keys()].join(", ")}`);
  console.log(`앱: ${app ? "찾음" : "못 찾음"}`);
  console.log(await tools.get("sleep_status")({}));
  if (!app) end(false, "앱을 찾지 못함");
  const st = readStatus();
  if (st.version === "unknown") end(false, "앱의 상태 폴더가 없음");
  // 네트워크 이름이 나올 수 있어 내용은 찍지 않는다
  const net = await runFile(app.bin, ["--net", "result"], 5000);
  const answered = net.code === 0 && !/^usage:/m.test(net.out);
  console.log(`와이파이 명령: ${answered ? "답함" : "답하지 않음(앱이 옛 판이거나 꺼져 있음)"}`);
  end(true, "읽기만 했고 바꾼 것 없음");
}

if (mode === "panel") {
  const was = JSON.stringify(readStatus(), (k, v) => (k === "nowSec" ? undefined : v));
  const said = await tools.get("sleep_panel")({});
  console.log(said);
  const same = JSON.stringify(readStatus(), (k, v) => (k === "nowSec" ? undefined : v)) === was;
  end(/패널을 열었습니다/.test(said) && same, same ? "켜짐 상태는 그대로. 화면에 패널이 떴는지는 눈으로 확인" : "켜짐 상태가 달라짐");
}

const limited = (st) => [st.closed, st.open].filter((m) => m && !m.unlimited && m.until);
const before = readStatus(), [one, two] = limited(before);
if (!one) end(false, "시간을 정해 켜 둔 잠자기 방지가 없어 하지 않음");
if (two) end(false, "두 모드가 함께 켜져 있어 되돌리기 어려워 하지 않음");
const left = (one.until - before.nowSec) / 60, back = Math.ceil(left);
if (left < 5 || back + 1 > MAX_MINUTES) end(false, "남은 시간이 5분보다 짧거나 6시간에 가까워 하지 않음");
const more = await extendSleep(back + 1);
console.log(`늘리기: ${more.text}`);
const [mid] = limited(readStatus());
const grew = !!mid && mid.until > one.until;
// 되돌리기: 원래 끝나는 시각보다 이르지 않게 분을 올려 맞춘다
const undo = grew ? await extendSleep(Math.ceil((one.until - Date.now() / 1000) / 60)) : null;
if (undo) console.log(`되돌리기: ${undo.text}`);
const [after] = limited(readStatus());
if (!grew) end(false, "앱이 늘리기를 반영하지 않음");
const late = after ? after.until - one.until : NaN;
end(late >= 0 && late <= 60, Number.isFinite(late) ? `끝나는 시각이 처음보다 ${late}초 늦음` : "되돌린 뒤 상태를 읽지 못함");
