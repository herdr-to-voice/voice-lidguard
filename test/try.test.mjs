// scripts/try.mjs: 가짜 앱과 가짜 집에서 돈다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TRY = fileURLToPath(new URL("../scripts/try.mjs", import.meta.url));
const now = () => Math.floor(Date.now() / 1000);

async function rig({ until, unlimited = 0, ignore = false, app = true }, ...args) {
  const home = mkdtempSync(join(tmpdir(), "lid-try-")), req = join(home, "Library/Application Support/lidguard"), dir = join(home, "L.app/Contents/MacOS");
  mkdirSync(req, { recursive: true });
  if (app) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "lidguard"), "#!/bin/sh\necho '집와이파이로 옮김'\n", { mode: 0o755 }); }
  const state = (u) => writeFileSync(join(req, "lidguard_open_state"), `gui_pid=${process.pid}\nopen_running=${u || unlimited ? 1 : 0}\nopen_until=${u}\nopen_unlimited=${unlimited}\nac_only=0\n`);
  writeFileSync(join(home, "open"), "#!/bin/sh\n", { mode: 0o755 });
  const seen = [];
  state(until);
  const loop = setInterval(() => {
    const f = join(req, "lidguard_request_open_until");
    if (existsSync(f)) { const v = Number(readFileSync(f, "utf8")); rmSync(f); seen.push(v); if (!ignore) state(v); }
  }, 20);
  try {
    const p = spawn(process.execPath, [TRY, ...args], { env: { ...process.env, HOME: home, LIDGUARD_APP: join(home, "L.app"), VOICE_LIDGUARD_TEST_BIN: home } });
    let out = "";
    p.stdout.on("data", (b) => (out += b)); p.stderr.on("data", (b) => (out += b));
    const code = await new Promise((r) => p.on("close", r));
    return { out, code, seen, files: readdirSync(req) };
  } finally { clearInterval(loop); rmSync(home, { recursive: true }); }
}

test("읽기: 상태를 말하고 아무 요청도 쓰지 않으며 네트워크 이름을 찍지 않는다", async () => {
  const r = await rig({ until: now() + 1800 });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /앱: 찾음[\s\S]*켜짐 · (30|29)분[\s\S]*와이파이 명령: 답함[\s\S]*결과: 통과/);
  assert.doesNotMatch(r.out, /집와이파이/);
  assert.deepEqual([r.seen, r.files], [[], ["lidguard_open_state"]]);
});
test("읽기: 앱이 없으면 실패로 말한다", async () => assert.match((await rig({ until: 0, app: false })).out, /못 찾음[\s\S]*결과: 실패/));
test("패널: 앱만 열고 아무 요청도 쓰지 않는다", async () => {
  const r = await rig({ until: 0, unlimited: 1 }, "panel");
  assert.match(r.out, /패널을 열었습니다[\s\S]*결과: 통과/);
  assert.deepEqual(r.seen, []);
});
test("늘리기: 1분 늘렸다가 되돌리고, 어느 때도 처음보다 이르지 않다", async () => {
  const until = now() + 1800 + 17, r = await rig({ until }, "extend");
  assert.equal(r.code, 0, r.out);
  assert.equal(r.seen.length, 2);
  assert.ok(r.seen.every((v) => v >= until), r.out);
  assert.ok(r.seen[1] - until <= 60);
});
test("늘리기: 꺼짐, 무한, 5분 미만이면 아무것도 쓰지 않는다", async () => {
  for (const o of [{ until: 0 }, { until: 0, unlimited: 1 }, { until: now() + 200 }]) {
    const r = await rig(o, "extend");
    assert.deepEqual([r.code, r.seen], [1, []], r.out);
  }
});
test("늘리기: 앱이 반영하지 않으면 실패로 말한다", async () => assert.match((await rig({ until: now() + 1800, ignore: true }, "extend")).out, /결과: 실패 \(앱이 늘리기를/));
