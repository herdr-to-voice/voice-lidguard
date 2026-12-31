// lidguard 앱을 찾고 패널을 연다. 켜는 것은 앱에서 사람이 직접 한다(지문이나 암호가 필요한 단계를 돌아가지 않는다).
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { runFile } from "./wifi.mjs";

// 시험용: 가짜 open 이 든 폴더. 실제로 쓸 때는 비어 있다.
const FAKE = process.env.VOICE_LIDGUARD_TEST_BIN;
export function needMac(platform = process.platform) {
  if (!FAKE && platform !== "darwin") throw new Error("맥에서만 쓸 수 있습니다");
}

const INSIDE = "/Contents/MacOS/lidguard";
const NAMES = ["잠자기방지.app", "lidguard.app"];

export function findApp(path, { home = homedir(), exists = existsSync } = {}) {
  const given = typeof path === "string" && path.trim() ? path.trim().replace(/^~(?=\/)/, home).replace(/\/+$/, "") : "";
  const apps = given ? [given.endsWith(INSIDE) ? given.slice(0, -INSIDE.length) : given] : ["/Applications", join(home, "Applications")].flatMap((d) => NAMES.map((n) => join(d, n)));
  const app = apps.find((a) => a.endsWith(".app") && exists(a + INSIDE));
  return app ? { app, bin: app + INSIDE } : null;
}

export const NO_APP = "이 맥에서 lidguard 앱을 찾지 못했습니다. 앱을 설치하거나 설정 lidguard.path 에 위치를 적어야 합니다.";

export async function openPanel(found, { run = runFile } = {}) {
  if (!found) return NO_APP;
  const r = await run(FAKE ? join(FAKE, "open") : "/usr/bin/open", [found.app], 5000);
  return r.code === 0
    ? "맥 화면 오른쪽 위에 lidguard 패널을 열었습니다. 시간을 고르고 시작을 누르면 켜집니다. 뚜껑을 닫아도 켜 두기는 지문이나 암호를 물을 수 있습니다. (아직 켜진 것이 아니다. 켰다고 말하지 말고, 켰는지는 sleep_status 로 확인할 것.)"
    : "lidguard 패널을 열지 못했습니다. 맥에서 앱을 직접 여세요.";
}
