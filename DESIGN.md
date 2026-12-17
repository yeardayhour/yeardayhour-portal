# DESIGN.md — Apple Precision × Nintendo Switch Tactile System

`yeardayhour-portal` 모노레포 내 모든 웹 서비스(`portal-hub` 및 하위 앱)에 일관되게 적용할 디자인 가이드입니다.

---

## 1. 디자인 방향성 (Core Aesthetic)

- **Apple Precision**: 넓은 여백, 1px 헤어라인 보더, 과하지 않은 단일 입체감(Single-Elevation), 깔끔한 타이포그래피 위계, 라이트/다크 모드 완전 대칭.
- **Nintendo Switch Tactile**: 각 앱을 상징하는 스쿼클(Squircle) 컬러 아이콘, 슬림한 조이콘 포인트 레일(블루 `#0095E8` / 코랄 `#FF3B30`), 키보드(`←` `→` `Enter`)와 포커스에 즉각 반응하는 선택 링.
- **60-30-10 컬러 배분**:
  - **60% 캔버스**: 라이트 `#F5F5F7` / 다크 `#0B0D12`
  - **30% 서피스**: 라이트 `#FFFFFF` / 다크 `#141821`
  - **10% 액센트**: Apple Blue (라이트 `#0071E3` / 다크 `#0A84FF`) + Joy-Con 레일 포인트

---

## 2. 컬러 토큰 (CSS Variables)

| 토큰 | Light Mode | Dark Mode | 용도 |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F5F5F7` | `#0B0D12` | 전체 배경 캔버스 |
| `--bg-elevated` | `#FFFFFF` | `#141821` | 카드, 콘솔 프레임, 모달 |
| `--bg-subtle` | `#EBEBF0` | `#1C212E` | 세그먼트 컨트롤 트랙, 스켈레톤 |
| `--bg-input` | `#F9F9FB` | `#10141C` | 입력 필드 배경 |
| `--border-hairline` | `rgba(15, 23, 42, 0.08)` | `rgba(255, 255, 255, 0.08)` | 기본 1px 보더/구분선 |
| `--text-primary` | `#1D1D1F` | `#F5F5F7` | 제목, 본문 핵심 텍스트 |
| `--text-secondary` | `#515154` | `#B4B6BE` | 설명, 부제목 |
| `--text-muted` | `#6E6E73` | `#8B8E98` | 메타데이터, 경로, 날짜 |
| `--accent` | `#0071E3` | `#0A84FF` | 주요 CTA, 활성 선택 링 |
| `--joycon-blue` | `#0095E8` | `#00B4D8` | 좌측 하드웨어 포인트 레일 |
| `--joycon-coral` | `#FF3B30` | `#FF453A` | 우측 하드웨어 포인트 레일 |
| `--danger` | `#D92D20` | `#FF6961` | 삭제, 오류 메시지 |

---

## 3. 타이포그래피 규칙 (2+1 Unified Font Rule)

- **Display / Headings**: `Outfit`, `Pretendard Variable`, `Pretendard`, `Plus Jakarta Sans`, sans-serif
- **Body / UI Controls (Tabs, Buttons, Inputs)**: `Pretendard Variable`, `Pretendard`, `Plus Jakarta Sans`, `-apple-system`, sans-serif (`14px–16px`, `line-height: 1.55`) — `전체` / `게임` / `도구` 탭 및 모든 한글·영문 혼용 텍스트의 굵기/자간/베이스라인을 통일
- **Monospace / Numerals**: `JetBrains Mono` (`tabular-nums` 필수 — 시계, 접속자 수, 글자 수 카운터, 경로 표기)
- **다크 모드 및 모바일 보정**: 다크 테마에서 `letter-spacing: 0.005em` 적용, `<= 640px` 모바일 입력 필드(`input`, `select`, `textarea`)는 iOS 자동 확대 방지를 위해 최소 `16px` 유지
- **금지 폰트**: `Inter`, `Geist`, `Roboto`, `Space Grotesk`, `Instrument Serif` 등 기본 AI 디폴트 폰트 사용 금지

---

## 4. 레이아웃 & 컴포넌트 원칙

1. **상단 헤더 (3-Zone Top Bar)**:
   - `[좌] 단일 브랜드 워드마크` — `[중] 3~4개 단선 내비게이션 링크` — `[우] 1개 주요 액션 버튼`
   - 헤더에 부제목·배지·다중 토글 배치 금지 (테마 스위치, 시계, 접속자 수 등은 히어로 워크스페이스 툴바에 배치).
2. **메타데이터 Zero-Pill 규칙**:
   - 정적 카테고리·태그·시간은 캡슐(pill)로 감싸지 않고 `게임 · Nuxt 3 · FastAPI`처럼 중점(`·`) 구분자로 간결하게 표시.
   - 세그먼트 필터 탭/뷰 전환처럼 실제 클릭 동작이 있는 컨트롤만 버튼/세그먼트 형태로 스타일링.
3. **단일 입체감 & 카드 규칙**:
   - 카드 안에 또 다른 테두리 카드를 중첩하지 않고, 여백과 `1px` 헤어라인 구분선으로 위계를 나눈다.
   - 두꺼운 좌측 컬러 보더(`border-l-4`) 사용 금지 (조이콘 레일은 콘솔 프레임 전체의 좌우 엣지에만 제한적으로 사용).
4. **네이티브 팝업 금지 & 모션 절제**:
   - `window.alert` / `window.prompt` 대신 커스텀 모달 시트(`.modal-sheet`)와 하단 토스트(`.toast-banner`) 사용.
   - 호버/포커스 전환은 `160–200ms`, `cubic-bezier(0.16, 1, 0.3, 1)`로 `transform` / `opacity`만 애니메이션하며 `prefers-reduced-motion`을 준수한다.

---

## 5. 하위 서비스 리디자인 적용 체크리스트

다른 앱(`strike`, `onecard`, `lolsearch`, `youtubesynk`, `champdle`, `pokemantle`, `kakaolol`, `fastapi-lab`, `couple`)을 개편할 때:
- 루트 `DESIGN.md`의 컬러 변수 및 `[data-theme="light" | "dark"]` + `localStorage('portal-theme')` 키를 그대로 공유해 포탈과 앱 간 테마가 자연스럽게 이어지도록 한다.
- 포탈 허브로 돌아가는 상단 헤더 1번째 링크(`← yeardayhour`) 또는 홈 워드마크(`/`)를 유지한다.
- 각 앱의 주요 게임 보드/도구 영역을 Switch 콘솔 프레임(`.switch-console-frame`) 또는 Apple 단일 입체감 카드(`.surface-card`)로 감싸 통일감을 맞춘다.
