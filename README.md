# Lost Cities · 탐험의 시작

React 19, TypeScript, Vite/Vinext와 Cloudflare Worker + D1으로 구현한 비공식 2인 카드게임입니다.

## 조작

- 손패 카드를 더블 클릭하면 같은 색 탐험대에 바로 놓습니다. 오름차순과 투자 규칙을 만족할 때만 가능합니다.
- 한 번 클릭해 선택한 뒤 탐험대를 클릭해서 놓을 수도 있습니다.
- 버리기는 카드 선택 후 같은 색 버림 더미를 클릭합니다.
- 되돌리기는 AI전에서는 즉시, 온라인에서는 상대 동의 후 적용됩니다.

## 실행

Node 22.13 이상을 사용합니다.

```sh
npm ci
npm run db:generate # 스키마를 수정했을 때만 실행
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_burly_landau.sql
npm run dev -- --hostname 0.0.0.0
```

로컬 DB 마이그레이션은 처음 한 번만 적용합니다. 같은 네트워크에서는 개발 서버가 출력하는 Network 주소로 각 기기에서 접속할 수 있습니다. 인터넷 대전은 배포 URL을 사용합니다. 로컬 2인 모드는 없습니다.

## 모드

- AI: Easy / Normal / Hard. 서버 호출 없이 브라우저에서 진행하며 Web Worker에서 계산하고 행동마다 최소 650ms 지연을 둡니다. AI는 자기 손패와 공개 상태만 참조합니다.
- 온라인: 방 만들기 → 6자리 코드 공유 → 참가 → 방장 시작. 1초 간격으로 서버 상태를 동기화하며 서버가 모든 행동을 최종 검증합니다.
- 정확한 60장 구성, 투자·오름차순·버림 더미·덱 소진 규칙, 3라운드, 누적 승패, 재대전이 구현되어 있습니다.

## 구조

- `src/game/engine.ts`: 순수 규칙, 점수, 덱, 턴, 라운드, 플레이어별 공개 상태.
- `src/game/ai.ts`: 난이도별 계획과 시나리오 탐색. 자세한 전략과 학습은 AI_STRATEGY.md 참고. 상대 손패 및 미래 덱에 접근하지 않습니다.
- `src/components/`: 카드와 게임 테이블.
- `src/App.tsx`: 화면 전환, 온라인 연결, AI 실행.
- `server/rooms.ts`: 방 생명주기, 인증, D1 저장, 원자적 버전 검사.
- `app/api/room/route.ts`: 동일 출처 API. 캐시 방지, 입력 크기 제한.
- `db/schema.ts`, `drizzle/`: D1 스키마와 마이그레이션.

## 온라인 보안 및 복구

서버가 무작위 256비트 세션 토큰과 플레이어 ID를 만듭니다. DB에는 토큰 SHA-256 해시만 저장합니다. 브라우저에는 방 코드와 토큰만 저장하며 토큰은 해당 좌석의 권한입니다. 다른 플레이어 ID를 지정해 권한을 변경할 수 없습니다.

매 응답은 `viewFor`로 자신의 손패만 포함하고 상대 손패는 빈 배열과 장수만 포함합니다. 덱은 남은 장수만 전달합니다. 각 행동에 게임 ID와 revision을 요구하며 D1 조건부 UPDATE로 중복·동시 요청을 한 번만 반영합니다. 점수는 서버 규칙으로만 산출합니다.

15초 동안 응답이 없는 상대는 연결 끊김으로 표시하며 진행을 일시 중지합니다. 새로고침과 네트워크 복구 시 저장된 토큰으로 재접속합니다. 방은 마지막 게임 행동 후 24시간 유지됩니다. 명시적으로 나가면 양쪽 모두 해당 방을 종료합니다. 재대전은 새 게임 ID와 덱을 생성합니다.

## 검증

```sh
npm test
npm run typecheck
npm run build
```

단위·통합 테스트는 덱/점수/턴/라운드와 난이도별 20게임(총 180라운드), 정보 비공개, 위조·중복·동시 요청, 재접속, 재대전을 검사합니다.

`tests/browser.cjs`는 Playwright와 Edge가 설치된 환경에서 로컬 서버를 대상으로 실제 UI를 조작합니다. AI와 두 브라우저 온라인 대전을 각각 3라운드까지 플레이하고 모바일·보안 응답·새로고침을 확인합니다. 실행: `node tests/browser.cjs`. Playwright는 테스트 환경에 별도 설치합니다.

온라인 상태는 서버의 D1에 영속 저장됩니다. AI 게임은 탭 내 로컬 상태이며 새로고침하면 종료됩니다. 서버 동기화와 복구 방식은 [MULTIPLAYER.md](MULTIPLAYER.md)에 설명되어 있습니다.
