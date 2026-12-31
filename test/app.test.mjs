import { test } from "node:test";
import assert from "node:assert/strict";
import { findApp, needMac, openPanel } from "../lib/app.mjs";

const at = (...ok) => ({ home: "/h", exists: (p) => ok.includes(p) });
const BIN = "/Contents/MacOS/lidguard";

test("앱 찾기: 기본 위치, 홈 위치, 적은 위치(앱이나 실행 파일)", () => {
  assert.equal(findApp(undefined, at("/Applications/잠자기방지.app" + BIN)).app, "/Applications/잠자기방지.app");
  assert.equal(findApp("", at("/h/Applications/잠자기방지.app" + BIN)).bin, "/h/Applications/잠자기방지.app" + BIN);
  assert.equal(findApp("~/x/L.app/", at("/h/x/L.app" + BIN)).app, "/h/x/L.app");
  assert.equal(findApp("/x/L.app" + BIN, at("/x/L.app" + BIN)).app, "/x/L.app");
  assert.equal(findApp(undefined, at()), null);
  assert.equal(findApp("/bin/sh", { home: "/h", exists: () => true }), null);
});
test("패널: 앱만 열고, 켰다고 말하지 않는다", async () => {
  const calls = [];
  const run = async (bin, args) => { calls.push([bin, ...args]); return { code: 0, out: "" }; };
  assert.match(await openPanel({ app: "/A/L.app" }, { run }), /시작을 누르면 켜집니다.*아직 켜진 것이 아니다/s);
  assert.deepEqual(calls, [["/usr/bin/open", "/A/L.app"]]);
  assert.match(await openPanel(null, { run }), /찾지 못했습니다/);
  assert.match(await openPanel({ app: "/A/L.app" }, { run: async () => ({ code: 1, out: "" }) }), /열지 못했습니다/);
  assert.equal(calls.length, 1);
});
test("맥이 아니면 켜지지 않는다", () => assert.throws(() => needMac("linux"), /맥에서만/));
