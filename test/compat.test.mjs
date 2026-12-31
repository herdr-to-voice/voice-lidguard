// 본체와의 호환 시험. 고정한(또는 올리려는) 본체를 실제로 띄우고 가짜 lidguard 앱으로 도구를 부른다.
// 본체 위치는 HV_CORE_DIR (scripts/core.mjs 가 넣어 준다).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CORE = process.env.HV_CORE_DIR;
const MODULE = fileURLToPath(new URL("..", import.meta.url));
const TOKEN = "t".repeat(40);
const RO = "r".repeat(40);

async function withCore({ extensions = [], options, core = {}, onMac = true, withApp = true }, fn) {
  assert.ok(CORE, "HV_CORE_DIR 가 없습니다. node scripts/core.mjs check 로 실행하세요");
  const d = mkdtempSync(join(tmpdir(), "hv-mod-"));
  const home = join(d, "home");
  mkdirSync(home, { recursive: true });
  const bin = join(d, "bin");
  mkdirSync(bin);
  writeFileSync(join(d, "mac.json"), "[]");
  writeFileSync(join(d, "calls.jsonl"), "");
  const fake = (name, body) => writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  fake("open", `echo "$1" > '${d}/opened'`);
  // 가짜 앱: --net 명령만 답한다
  const app = join(home, "Applications", "잠자기방지.app");
  if (withApp) {
    mkdirSync(join(app, "Contents/MacOS"), { recursive: true });
    writeFileSync(join(app, "Contents/MacOS/lidguard"), `#!/bin/sh\ncase "$2" in result) echo '아직 전환 기록이 없습니다';; list) echo '1. A · 강함 · 저장됨';; connect) echo "옮깁니다: $3";; *) exit 2;; esac\n`, { mode: 0o755 });
  }
  // 앱이 켜져 있는 척: 뚜껑이 열렸을 때만 켜 두기, 30분 남음
  const req = join(home, "Library/Application Support/lidguard");
  mkdirSync(req, { recursive: true });
  const state = (until) => writeFileSync(join(req, "lidguard_open_state"), `gui_pid=${process.pid}\nopen_running=${until ? 1 : 0}\nopen_until=${until}\nopen_unlimited=0\nac_only=0\n`);
  state(Math.floor(Date.now() / 1000) + 30 * 60 + 5);
  const appLoop = setInterval(() => {
    const ext = join(req, "lidguard_request_open_until"), stop = join(req, "lidguard_stop");
    if (existsSync(ext)) { state(readFileSync(ext, "utf8").trim()); rmSync(ext); }
    if (existsSync(stop)) { state(0); rmSync(stop); }
  }, 50);
  const port = 21000 + Math.floor(Math.random() * 900);
  writeFileSync(join(d, "config.json"), JSON.stringify({ token: TOKEN, roToken: RO, port, allowPrompt: false, herdrPath: join(CORE, "test/fake-herdr.mjs"), extensions, extensionOptions: { lidguard: options }, ...core }));
  const proc = spawn(process.execPath, [join(CORE, "server.mjs")], { env: { ...process.env, HOME: home, HERDR_VOICE_CONFIG: join(d, "config.json"), FAKE_DIR: d, VOICE_LIDGUARD_TEST_BIN: onMac ? bin : "" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  proc.stdout.on("data", (b) => (log += b));
  proc.stderr.on("data", (b) => (log += b));
  let id = 0;
  const post = async (path, method, params = {}) => {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: "POST", signal: AbortSignal.timeout(10000), headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-11-25" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) });
    const raw = await r.text();
    return JSON.parse(r.headers.get("content-type")?.includes("json") ? raw : raw.split("\n").find((l) => l.startsWith("data: ")).slice(6));
  };
  const tools = async (path) => (await post(path, "tools/list")).result.tools;
  const call = async (name, args = {}) => (await post(`/mcp/${TOKEN}`, "tools/call", { name, arguments: args })).result.content[0].text;
  try {
    await new Promise((res, rej) => {
      proc.stdout.on("data", () => log.includes("listening") && res());
      proc.on("exit", (c) => rej(new Error(`본체가 뜨지 않음(${c}): ${log}`)));
    });
    await fn({ tools, call, getLog: () => log, opened: () => existsSync(join(d, "opened")) && readFileSync(join(d, "opened"), "utf8").trim() });
  } finally { clearInterval(appLoop); proc.kill(); rmSync(d, { recursive: true }); }
}
const names = async (tools, path = `/mcp/${TOKEN}`) => (await tools(path)).map((t) => t.name).sort();
const MINE = ["sleep_extend", "sleep_panel", "sleep_status", "sleep_stop"];
let base;
await withCore({}, async ({ tools }) => { base = await names(tools); });

test("본체를 고치지 않고 붙는다: 기본 네 개, 와이파이는 켠 사람만", async () => {
  assert.ok(![...MINE, "wifi"].some((n) => base.includes(n)), "본체 기본값에 이미 있음");
  await withCore({ extensions: [MODULE] }, async ({ tools, getLog }) => {
    assert.deepEqual(await names(tools), [...base, ...MINE].sort());
    assert.ok(!(await names(tools, `/ro/${RO}`)).some((n) => MINE.includes(n)));
    assert.doesNotMatch(getLog(), /추가 모듈을 건너뜀|등록 실패/);
  });
  await withCore({ extensions: [MODULE], options: { wifi: true, stop: false, extend: false, panel: false } }, async ({ tools }) =>
    assert.deepEqual(await names(tools), [...base, "sleep_status", "wifi"].sort()));
});

test("본체에서 같은 기능을 켜 두었으면 겹치지 않고 없는 것만 더한다", async () => {
  const core = { lidguard: { enabled: true, path: "/none" }, allowSleepExtend: true, allowSleepStop: true, allowWifi: true };
  let own;
  await withCore({ core }, async ({ tools }) => { own = await names(tools); });
  assert.ok(["sleep_status", "sleep_extend", "sleep_stop", "wifi"].every((n) => own.includes(n)));
  await withCore({ core, extensions: [MODULE], options: { wifi: true } }, async ({ tools, call, getLog }) => {
    assert.deepEqual(await names(tools), [...own, "sleep_panel"].sort());
    assert.match(await call("sleep_status"), /켜 두기: 켜짐/);
    assert.doesNotMatch(getLog(), /추가 모듈을 건너뜀|등록 실패/);
  });
});

test("상태, 늘리기, 해제, 패널, 와이파이가 본체를 거쳐 끝까지 간다", async () => {
  await withCore({ extensions: [MODULE], options: { wifi: true } }, async ({ call, opened }) => {
    assert.match(await call("sleep_status"), /열렸을 때만 켜 두기: 켜짐 · 30분 남음/);
    assert.match(await call("sleep_extend", { minutes: 60 }), /뚜껑 열림 모드 (1시간|59분) 남음/);
    assert.match(await call("sleep_stop"), /해제했습니다/);
    assert.match(await call("sleep_status"), /지금 잠자기 방지는 꺼져/);
    assert.match(await call("sleep_extend", { minutes: 60 }), /꺼져 있어/);
    assert.equal(opened(), false);
    assert.match(await call("sleep_panel"), /패널을 열었습니다/);
    assert.match(opened(), /잠자기방지\.app$/);
    assert.match(await call("wifi", { action: "list" }), /1\. A/);
    assert.match(await call("wifi", { action: "connect", target: "1" }), /옮깁니다: 1/);
  });
});

test("앱이 없으면 그렇다고 말한다", async () => {
  await withCore({ extensions: [MODULE], options: { wifi: true }, withApp: false }, async ({ call }) => {
    if (existsSync("/Applications/잠자기방지.app")) return; // 실제로 깔린 맥
    assert.match(await call("sleep_panel"), /찾지 못했습니다/);
    assert.match(await call("wifi", { action: "list" }), /찾지 못했습니다/);
  });
});

test("맥이 아니면 까닭을 남기고 건너뛴다", { skip: process.platform === "darwin" }, async () => {
  await withCore({ extensions: [MODULE], onMac: false }, async ({ tools, getLog }) => {
    assert.deepEqual(await names(tools), base);
    assert.match(getLog(), /건너뜀.*맥에서만/);
  });
});
