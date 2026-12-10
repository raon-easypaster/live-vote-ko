# 제3자 고지 (Third-Party Notices)

이 저장소는 아래 오픈소스를 바탕으로 만들었습니다. 원본 라이선스 문구는 고치지 않고 그대로 둡니다.

## Surprisal Live Kit

- 원본: https://github.com/habit-ai/surprisal-live-kit
- 가져온 시점: `main` 브랜치 커밋 `ed7174d` (2026-12-10 받음)
- 라이선스: MIT License
- 저작권: Copyright (c) 2026 Surprisal
- 전문: [LICENSE](LICENSE) (원본 그대로)
- 바꾼 내용:
  - 진행자·발표·휴대폰 화면, 견본, 결과 보고서, 오류 안내 문구를 한국어(해요체)로 번역
  - 견본 내용을 교회 예배·모임에 맞게 바꿈
  - 한글 글꼴, 단어 단위 줄바꿈(`word-break: keep-all`), 휴대폰 화면 글씨 약 1.2배 확대
  - 날짜·숫자를 한국식(`ko-KR`)으로 표시
  - 욕설 거르기 목록에 한국어 낱말 추가
  - 서버 지역을 서울(`icn1`)로 변경
  - 공식 투표 모드 추가: 1회용 투표 번호와 인쇄 화면, 무기명 참여, 정확히 N명 고르기, 투표 후보 10명까지 (`supabase/migrations/0002_ballots.sql` 추가)
  - 한국어 설명서(README.ko.md)와 AI 에이전트용 설치 절차(AGENTS.md) 추가
- 원본 README.md 는 영어 그대로 둡니다.

## 실행에 쓰는 라이브러리 (npm)

배포되는 앱 안에 들어가는 라이브러리입니다. 각 라이선스 전문은 `npm install` 뒤 `node_modules/<이름>/LICENSE`에 있습니다.

| 이름 | 라이선스 |
|---|---|
| react, react-dom | MIT |
| qrcode-generator | MIT |

## 개발 도구

`devDependencies`로만 쓰며 배포되는 앱 안에는 들어가지 않습니다.
Vite, Vitest, TypeScript(Apache-2.0), Playwright(Apache-2.0), @vitejs/plugin-react 등. 나머지는 MIT입니다.
