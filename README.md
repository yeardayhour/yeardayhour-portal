# 🌐 yeardayhour-portal

`https://yeardayhour.duckdns.org/`에서 운영 중인 개인 마이크로 웹 서비스 포털의 통합 모노레포입니다.

## 구조

- `apps/portal-hub`: Nginx HTTPS 리버스 프록시(`80`/`443`) + 메인 포털 UI + 방명록 API
- `apps/couple`: 비공개 커플 절약 가계부 & 데이트 캘린더 (`/couple/`)
- `apps/fastapi-lab`: 실시간 공유 화이트보드 (`/fastapi/`)
- `apps/strike`: 3D 주사위 보드게임 (`/strike/`)
- `apps/onecard`: 실시간 멀티플레이 원카드 (`/onecard/`)
- `apps/lolsearch`: 리그 오브 레전드 전적검색 (`/lolsearch/`)
- `apps/kakaolol`: 롤 일일 전적 카카오톡 자동화 대시보드 (`/kakaolol/`)
- `apps/youtubesynk`: 유튜브 동시 시청 워치파티 (`/youtubesynk/`)
- `apps/champdle`: 롤 챔피언 맞추기 게임 (`/champdle/`)
- `apps/pokemantle`: 포켓몬 맞추기 게임 (`/pokemantle/`)

## 빠른 시작

1. `.env.example`을 참고해 필요한 서비스의 `.env` 파일을 생성합니다.
2. 전체 아키텍처, 내부 네트워크(`portal_net`), 배포 방법은 [AGENTS.md](AGENTS.md)를 참고하세요.
