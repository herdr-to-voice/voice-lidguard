# voice-lidguard

잠자기 방지 앱 [lidguard](https://github.com/truth0530/lidguard)를 말로 다루게 하는 [herdr-voice-mcp](https://github.com/truth0530/herdr-voice-mcp)(아래 "본체") 연결 모듈입니다.

일은 모두 lidguard 앱이 합니다. 이 모듈은 앱이 바깥에 열어 둔 방법으로 상태를 읽고 요청만 전합니다. **앱은 이 모듈이나 herdr 없이도 혼자 쓸 수 있습니다.** 음성이 필요 없으면 앱만 설치하세요.

- `sleep_status`: 켜진 모드, 남은 시간, 끝나는 시각
- `sleep_extend`: 켜져 있는 시간을 늘리거나 줄이기(최대 6시간)
- `sleep_stop`: 해제하기
- `sleep_panel`: 꺼져 있을 때 맥 화면에 앱 패널 열기
- `wifi`: 와이파이 목록 보기와 바꾸기. **기본은 꺼져 있습니다.**

**말만으로 새로 켤 수는 없습니다.** 앱에 그런 요청을 받는 길이 없습니다. "켜 줘"라고 하면 패널을 열고, 맥 앞에 있는 사람이 시작을 누릅니다.

## 필요한 것

- 맥
- lidguard 앱 1.6.0 이상. 패널은 1.8.0 이상, `wifi` 는 1.9.5 이상이 필요합니다.
- 본체 0.16.0 이상

## 연결하기

1. 받습니다.

   ```bash
   git clone https://github.com/herdr-to-voice/voice-lidguard.git ~/voice-lidguard
   ```

2. 본체 설정 `~/.config/herdr-voice-mcp/config.json` 에 더합니다. 다른 항목은 그대로 둡니다.

   ```json
   "extensions": ["~/voice-lidguard"]
   ```

3. 서버를 다시 켭니다.

   ```bash
   launchctl kickstart -k gui/$(id -u)/com.local.herdr-voice-mcp
   ```

4. Claude 의 커넥터에서 도구 목록을 새로고침합니다.

도구가 보이지 않으면 서버 시작 로그의 `추가 모듈` 줄에 까닭이 있습니다. 끄려면 `extensions` 에서 이 폴더를 지우고 다시 켭니다. 새 판은 `git -C ~/voice-lidguard pull` 뒤에 다시 켜면 됩니다.

## 본체에 들어 있는 같은 기능

본체에도 같은 기능이 꺼진 채 들어 있습니다(`"lidguard": { "enabled": true }` 로 켬). 둘 중 하나만 쓰면 됩니다.

- 처음 쓰는 사람: 이 모듈만 꽂고 본체 쪽은 꺼진 그대로 둡니다.
- 이미 본체 쪽을 켜서 쓰는 사람: 바꾸지 않아도 됩니다. 함께 꽂으면 본체 것을 쓰고, 본체에 없는 것만 더합니다.

## 설정 (선택)

```json
"extensionOptions": { "lidguard": { "wifi": true, "path": "/Applications/잠자기방지.app" } }
```

| 설정 | 기본 | 뜻 |
|---|---|---|
| `wifi` | `false` | 와이파이 목록과 바꾸기. 목록을 부르면 주변 네트워크 이름이 음성 비서에게 전달됩니다 |
| `extend`, `stop`, `panel` | `true` | `false` 로 두면 그 도구를 뺍니다 |
| `path` | 자동 | 앱 위치. 비우면 응용 프로그램 폴더에서 찾습니다 |

## 하지 않는 일

- 관리자 권한을 쓰지 않고, 앱의 지문·암호 확인을 돌아가지 않습니다.
- 와이파이 암호를 묻거나 받지 않습니다.
- 인터넷에 직접 연결하지 않습니다.

## 어디까지 확인했나 (2026-12-31)

- **실제 맥에서 확인:** 앱 찾기, 켜진 모드와 남은 시간 읽기, 앱의 와이파이 명령이 답하는지 보기.
- **실제 맥에서 아직 확인하지 않음:** 시간 바꾸기(`sleep_extend`), 해제하기(`sleep_stop`), 앱 패널 열기(`sleep_panel`), 와이파이 바꾸기(`wifi`), 서버에 꽂아 말로 부르기. 가짜 앱으로 하는 시험만 통과했습니다.

## 꽂기 전에 써 보기

음성 서버를 건드리지 않고 이 맥의 앱과 통하는지 봅니다.

```bash
node scripts/try.mjs          # 읽기만
node scripts/try.mjs panel    # 앱 패널 열기
node scripts/try.mjs extend   # 시간을 정해 켜 둔 때만: 1분 늘렸다가 되돌리기
```

## 시험

`npm test` 는 `core.lock.json` 에 적힌 본체를 받아 시험합니다. 가짜 앱으로 돌고 실제 잠자기 설정과 와이파이는 건드리지 않습니다.
