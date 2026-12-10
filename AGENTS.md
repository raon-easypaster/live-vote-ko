# AGENTS.md — AI 에이전트를 위한 설치 절차

이 파일은 사람을 도와 이 앱을 **그 교회의 Supabase 계정과 Vercel 계정**에 설치하는 AI 에이전트
(Claude Code, Codex, Gemini CLI 등)를 위한 안내입니다. 사람이 읽는 안내는 [README.ko.md](README.ko.md)에 있습니다.

## 먼저 알아 둘 것

- 사용자는 대개 **목회자나 교회 봉사자**이고, 명령어에 익숙하지 않습니다.
  - 설명은 쉬운 한국어 존댓말로 합니다.
  - 전문 용어는 처음 나올 때 한 줄로 풀어 줍니다. 예: "Supabase는 투표 응답이 저장되는 데이터베이스입니다."
  - 한 번에 한 단계씩, 지금 무엇을 하는지 먼저 말하고 실행합니다.
- 앱 구조:
  - React + Vite 화면(`index.html` = 교인 휴대폰, `host.html` = 진행자)과 Vercel 함수 하나(`api/live.ts`)로 되어 있습니다.
  - 서버 규칙은 모두 `api/_lib/live.ts`에 있습니다. 데이터는 Supabase Postgres 표 7개에 저장됩니다.
  - 웹소켓 없이 휴대폰과 발표 화면이 1초 안팎으로 함수에 물어보는(polling) 방식입니다.
- 한 번 배포하면 **한 교회**가 씁니다. 모임(세션)은 몇 번이든 새로 열 수 있습니다.
- 비용:
  - Supabase Free, Vercel Hobby 요금제 안에서 끝납니다. 유료 요금제로 바꾸거나 결제 수단을 등록하는 일은 하지 않습니다.
  - 사용자가 원하면 그것은 사용자가 직접 하게 합니다.

## 지킬 것

1. **비밀 값을 대화창에 출력하지 않습니다.** 비밀 값은 세 가지입니다.
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase 비밀 키. 데이터베이스를 마음대로 읽고 쓸 수 있습니다.
   - `LIVE_ADMIN_KEY`: 관리자 키. 진행자가 모임을 시작할 때 씁니다.
   - 진행 화면 링크(주소에 `h=`가 붙은 것): 그 모임을 마음대로 진행할 수 있습니다.

   비밀 값은 저장소 **바깥** 파일에 두고 권한을 `600`으로 합니다. 사용자에게는 파일 위치만 알려 줍니다.
   `cat`, `echo`로 화면에 찍지 말고, 파일에서 바로 명령으로 넘깁니다.
2. 사용자에게 비밀 키를 **대화창에 붙여 넣어 달라고 하지 않습니다.** 대신 비밀 값 파일을 열어 주고, 거기에 붙여 넣어 달라고 합니다.
3. 비밀 키는 `VITE_`로 시작하는 변수에 절대 넣지 않습니다. `VITE_` 값은 브라우저로 그대로 나갑니다.
4. 사용자가 해야 할 일은 사용자에게 맡깁니다. 다음 일은 대신하지 말고, 해 달라고 부탁한 뒤 기다립니다.
   - Supabase·Vercel 가입과 로그인, 브라우저의 허용 클릭
   - 약관 동의
   - Supabase 프로젝트 만들기와 SQL Editor에서 **Run** 누르기
5. 시험할 때 교인 실명을 쓰지 않습니다. `시험1`, `시험2` 같은 가상 이름을 씁니다.
6. git 커밋·푸시와 GitHub 포크는 사용자가 원할 때만 합니다. 이 저장소에 교회별 비밀 값이 올라가지 않게 합니다.
   `.env`, `.vercel/`은 `.gitignore`에 들어 있는지 확인합니다.

## 설치 절차

### 0. 사용자에게 물어볼 것 (시작할 때 한 번에)

| 항목 | 예 | 쓰는 곳 |
|---|---|---|
| 화면에 나올 이름 | `OO교회` | `VITE_BRAND_NAME` |
| 앱 주소 이름 후보 2~3개 | `oo-church-vote`, `oochurch-live` | 6단계 Vercel 프로젝트 이름 → `https://<이름>.vercel.app` |
| 교회 홈페이지 주소 (선택) | `https://oochurch.org` | `VITE_BRAND_URL` |

주소 이름은 영어 소문자, 숫자, `-`만 쓸 수 있습니다. 이미 누가 쓰는 이름이면 Vercel이 뒤에 글자를 붙입니다.

### 1. Node.js 확인

```bash
node -v
```

- 20.19 이상이면 됩니다. 낮으면 설치를 도와줍니다(맥: `brew install node@22`, 그다음 `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`).
- 기존 Node를 지우지는 않습니다.

### 2. 저장소 받기와 로컬 점검

```bash
git clone https://github.com/raon-easypaster/live-vote-ko.git
cd live-vote-ko
npm install
npm test
npm run build
```

`npm test`가 모두 통과하고 `npm run build`가 오류 없이 끝나면 다음 단계로 갑니다.

### 3. 비밀 값 파일 만들기

저장소 **바깥**(예: 바탕화면)에 파일을 만들고, 관리자 키는 에이전트가 만들어 넣습니다.

```bash
F="$HOME/Desktop/<교회>-실시간투표-비밀값.env"
umask 077
printf 'SUPABASE_URL=\nSUPABASE_SERVICE_ROLE_KEY=\nLIVE_ADMIN_KEY=%s\n' "$(openssl rand -hex 24)" > "$F"
chmod 600 "$F"
open -e "$F"    # 맥. 윈도우는 notepad
```

사용자에게 "이 파일은 비밀 값을 적어 두는 곳입니다. 다음 단계에서 Supabase 값을 여기에 붙여 넣어 주세요"라고 알립니다.

### 4. Supabase 프로젝트와 표 만들기 (사용자가 함)

사용자에게 다음을 한 단계씩 부탁합니다.

1. https://supabase.com/dashboard 에 로그인하고 **New project**를 누릅니다.
   - Name: 아무 이름 (예: `live-vote`)
   - Region: **Northeast Asia (Seoul)**. `vercel.json`의 함수 지역이 서울(`icn1`)이라서 가까워야 빠릅니다.
   - Database password: **Generate**를 누르고 비밀번호 관리자 등에 보관합니다. 이 앱 설치에는 쓰지 않습니다.
2. 프로젝트가 다 만들어지면(1~2분) 왼쪽 **SQL Editor**를 엽니다.
3. 에이전트가 `supabase/migrations/0001_live.sql` 파일을 열어 줍니다(`open -e supabase/migrations/0001_live.sql`).
   내용을 **모두** 복사해 SQL Editor에 붙여 넣고 **Run**을 누릅니다. `Success. No rows returned`가 나오면 됩니다.
   두 번 실행해도 괜찮습니다.
   이어서 `supabase/migrations/0002_ballots.sql`(공식 투표 모드용 표)도 같은 방법으로 실행합니다.
   `pbcopy < supabase/migrations/0002_ballots.sql`로 클립보드에 넣어 주면 사용자가 붙여 넣기만 하면 됩니다.
4. **Project Settings → Data API**(또는 **API**)에서 **Project URL**을 복사해 비밀 값 파일의 `SUPABASE_URL=` 뒤에 붙여 넣습니다.
5. **Project Settings → API Keys**에서 비밀 키를 복사해 `SUPABASE_SERVICE_ROLE_KEY=` 뒤에 붙여 넣습니다.
   - 새 화면의 **Secret key**(`sb_secret_…`)도 되고, **Legacy API Keys** 탭의 `service_role` 키(`eyJ…`)도 됩니다.
   - `anon`이나 **Publishable key**(`sb_publishable_…`)는 **안 됩니다**. 표에 정책이 없어서 비밀 키만 읽고 쓸 수 있습니다.
6. 파일을 저장해 달라고 합니다.

값이 맞는지 화면에 찍지 않고 확인합니다.

```bash
set -a; . "$F"; set +a
curl -s -o /dev/null -w '%{http_code}\n' "$SUPABASE_URL/rest/v1/live_sessions?select=code&limit=1" -H "apikey: $SUPABASE_SERVICE_ROLE_KEY"
```

- `200`이면 됩니다.
- `401`이면 키가 틀렸습니다(anon·publishable 키를 넣었는지 확인).
- `404`면 3번의 SQL을 아직 실행하지 않은 것입니다.
- 공식 투표 모드 표도 확인합니다: 같은 명령에서 `live_sessions`를 `live_ballots`로 바꿔 `200`이 나와야 합니다.

### 5. Vercel 로그인

1. 먼저 사용자에게 알립니다. "곧 브라우저가 열립니다. 로그인한 뒤 허용 단추를 바로 눌러 주세요."
2. 로그인을 실행하고 확인합니다.

   ```bash
   npx vercel login
   npx vercel whoami
   ```

- 허용을 늦게 누르면 시간이 초과됩니다. 다시 실행하고 사용자에게 바로 눌러 달라고 합니다.

### 6. Vercel 프로젝트 연결과 환경 변수

```bash
npx vercel project add <주소 이름>
npx vercel link --yes --project <주소 이름>
```

이름이 이미 있다는 오류가 나오면 사용자에게 다음 후보 이름을 받아 다시 합니다.

환경 변수를 넣습니다. 비밀 값은 파일에서 바로 넘기고 화면에 찍지 않습니다.

```bash
set -a; . "$F"; set +a
for k in SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY LIVE_ADMIN_KEY; do
  printf '%s' "${!k}" | npx vercel env add "$k" production
done
printf '%s' '<화면에 나올 이름>' | npx vercel env add VITE_BRAND_NAME production
# 선택: printf '%s' 'https://oochurch.org' | npx vercel env add VITE_BRAND_URL production
npx vercel env ls production    # 이름만 보이고 값은 가려져 있으면 됩니다
```

zsh에서는 `${!k}` 대신 `${(P)k}`를 씁니다.

### 7. 배포

```bash
npx vercel deploy --prod --yes
```

성공하면 마지막에 `https://<주소 이름>.vercel.app`이 찍힙니다.

### 8. 앱이 열리는지 확인

```bash
U=https://<주소 이름>.vercel.app
curl -s -o /dev/null -w '%{http_code}\n' "$U/live"
curl -s "$U/api/live?op=state&code=ZZZZ"
```

- 첫 줄이 `200`이면 화면이 열립니다.
- 둘째 줄이 `{"error":"not_found"}`이면 서버와 데이터베이스가 잘 연결된 것입니다(없는 코드를 물어봤기 때문).
  - `not_configured`: 6단계 환경 변수가 빠졌습니다. 넣은 뒤 7단계를 다시 합니다.
  - `unavailable`: 표가 없거나 키가 틀렸습니다. 4단계를 다시 봅니다.

### 9. 실제로 한 번 진행해 보기

1. 사용자에게 `$U/live/host`를 열고 **공유 보관함 연결**을 눌러 관리자 키를 넣어 달라고 합니다.
   관리자 키는 비밀 값 파일의 `LIVE_ADMIN_KEY=` 뒤에 있습니다. 위치만 알려 줍니다.
2. 견본 **주일 예배 나눔**으로 **시작하기**를 누르게 합니다.
3. 사용자 휴대폰으로 QR 코드를 찍고, 이름에 `시험1`을 넣어 참여하게 합니다.
4. → 키로 투표 슬라이드로 넘기고, 휴대폰에서 고른 뒤, **결과 공개**를 눌러 막대가 나오는지 봅니다.
5. **마치기**를 누릅니다.

### 10. 사용자에게 마무리 안내

다음을 짧게 알려 줍니다.

- 진행자 주소: `https://<주소 이름>.vercel.app/live/host`
- 교인 참여 주소: `https://<주소 이름>.vercel.app/live` (QR 코드가 이 주소입니다)
- 비밀 값 파일 위치. 관리자 키는 진행하는 분에게만 알려 주라는 것
- 발표 창을 다른 창으로 덮지 말라는 것(가려진 탭은 갱신이 멈춤)
- **Supabase 무료 프로젝트는 일주일 동안 쓰지 않으면 잠든다는 것.** 모임 전날 Supabase 화면에서 잠들어 있으면 **Restore**를 누르라는 것

## 나중에 고칠 때

- 이름·로고를 바꾸려면 `npx vercel env rm VITE_BRAND_NAME production` 뒤 다시 `env add`, 그리고 `npx vercel deploy --prod --yes`.
  `VITE_` 값은 빌드할 때 들어가서 다시 배포해야 바뀝니다.
- 견본은 `src/lib/deck.ts`의 `TEMPLATES`, 욕설 거르기 목록은 같은 파일의 `FLAGGED`에 있습니다.
- 공식 투표 모드(한국어판에서 추가): 서버는 `api/_lib/live.ts`의 `claimBallot`·`op=ballots`, 인쇄 화면은 `src/screens/Ballots.tsx`, 표는 `0002_ballots.sql`.
  무기명을 지키려고 투표 번호 표에는 누가·언제 썼는지를 저장하지 않습니다. 이 원칙을 깨는 변경(예: 번호에 participant_id 나 시간 기록)은 하지 않습니다.
- 원본이나 이 저장소가 업데이트되면 받아 와서 다시 배포합니다. `supabase/migrations/`에 새 파일이 생겼으면 그것을 SQL Editor에서 먼저 실행합니다.
- 로컬 시험은 계정 없이 됩니다: `npm run dev` 후 Network 주소 + `/live/host`. 이때는 메모리에만 저장되고 누구나 시작할 수 있습니다.
- 점검: `npm test`, `npm run smoke`(처음엔 `npx playwright install chromium`), `npm run build`.
