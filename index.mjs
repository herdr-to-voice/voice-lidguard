// herdr-voice-mcp 추가 모듈: 잠자기 방지 앱 lidguard 를 말로 다룬다. 본체의 extensions 연결 지점(규격 1)으로만 붙는다.
// 앱과는 앱이 바깥에 열어 둔 방법(요청 파일, lidguard --net)으로만 주고받는다. 관리자 권한을 쓰지 않는다.
import { findApp, needMac, NO_APP, openPanel } from "./lib/app.mjs";
import { extendSleep, formatStatus, MAX_MINUTES, readStatus, stopSleep } from "./lib/sleep.mjs";
import { wifi } from "./lib/wifi.mjs";

export default {
  api: 1,
  name: "lidguard",
  // 이 자리를 모르는 본체(0.16)는 그냥 지나친다.
  tools: { sleep_status: {}, sleep_extend: { noRetry: true }, sleep_stop: { noRetry: true }, sleep_panel: { noRetry: true }, wifi: { deadlineMs: 45_000, noRetry: true } },
  register({ server, z, text, options }) {
    needMac();
    // 본체에서 같은 기능을 켜 두었으면 본체 도구를 쓰고, 없는 것만 더한다.
    const add = (name, ...rest) => {
      try { server.registerTool(name, ...rest); } catch (e) { if (!/already registered/i.test(String(e?.message))) throw e; }
    };
    add(
      "sleep_status",
      { description: "이 맥의 잠자기 방지(lidguard) 상태를 알려 준다: 켜진 모드(뚜껑을 닫아도 켜 두기 / 뚜껑이 열렸을 때만), 남은 시간, 끝나는 시각, 전원 연결 시만 조건. '잠자기 방지 몇 분 남았어?'에 사용. 읽기 전용.", inputSchema: {} },
      async () => text(formatStatus(readStatus()))
    );
    if (options?.extend !== false) add(
      "sleep_extend",
      { description: `켜져 있는 잠자기 방지의 남은 시간을 minutes분으로 다시 맞춘다(늘리기·줄이기, 1~${MAX_MINUTES}분, 6시간 상한). 두 모드가 다 켜져 있으면 둘 다 맞춘다. 무한 모드는 바꾸지 않는다. 사용자가 명확히 말했을 때만, 맞출 시간을 한 번 복창해 확인받은 뒤 호출할 것. 꺼진 상태에서 새로 켜는 것은 sleep_panel.`, inputSchema: { minutes: z.number().int().min(1).max(MAX_MINUTES) } },
      async ({ minutes }) => text((await extendSleep(minutes)).text)
    );
    if (options?.stop !== false) add(
      "sleep_stop",
      { description: "잠자기 방지를 해제해 평소처럼 잠자기로 돌아가게 한다. 뚜껑이 닫혀 있으면 곧 잠들고, 그러면 이 연결도 끊긴다. 사용자가 명확히 해제하라고 했을 때만, 한 번 확인받은 뒤 호출할 것.", inputSchema: {} },
      async () => text((await stopSleep()).text)
    );
    if (options?.panel !== false) add(
      "sleep_panel",
      { description: "꺼져 있는 잠자기 방지를 켜고 싶다고 할 때 맥 화면에 lidguard 패널을 연다. '잠자기 방지 켜 줘'에 사용. 말로 바로 켜지는 못하고, 맥 앞에 있는 사용자가 시작을 눌러야 한다. 부르기 전에 맥 앞에 있는지 물을 것.", inputSchema: {} },
      async () => text(await openPanel(findApp(options?.path)))
    );
    if (options?.wifi === true) add(
      "wifi",
      { description: "이 맥의 Wi-Fi를 다룬다(에이전트를 거치지 말고 이 도구를 쓸 것). action=list: 주변 와이파이를 번호로 보여 줌('와이파이 뭐가 보여?'). action=connect: target 에 목록의 번호, 네트워크 이름, 또는 'hotspot'('핫스팟 붙어', '두 번째 거 연결해'). action=result: 마지막 전환 결과('됐어?'). connect 는 통화가 잠깐 끊길 수 있고, 30초 안에 인터넷이 안 되면 맥이 직전 와이파이나 핫스팟으로 스스로 돌아온다. 사용자가 명확히 말했을 때만 연결하고, 암호는 절대 묻지도 받지도 말 것.", inputSchema: {
        action: z.enum(["list", "connect", "result"]),
        target: z.string().max(64).optional(),
      } },
      async ({ action, target }) => {
        const found = findApp(options?.path);
        return text(found ? await wifi(action, target, { bin: found.bin }) : NO_APP);
      }
    );
  },
};
