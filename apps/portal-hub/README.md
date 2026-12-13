# ⚡ Portal Hub (`portal-hub`)

`https://yeardayhour.duckdns.org/`의 메인 관문이자, 모노레포 내 모든 마이크로서비스를 단일 HTTPS 도메인(`80`/`443`)으로 연결하는 Nginx 리버스 프록시 + 대문 포털 서비스입니다.

---

## 🌟 주요 특징

1. **통합 리버스 프록시 관문**: 외부로는 `80`/`443` 포트만 개방하고, `portal_net` Docker 내부 네트워크 별칭(내부 포트 `80`)으로 각 서비스에 서브패스 라우팅.
2. **서브패스 기반 서비스 연결**: 개별 포트 번호 노출 없이 `config.js`의 `path` 설정만으로 대문 카드를 추가·관리 가능.
3. **방명록 API (`portal-api`)**: Express 백엔드를 통해 `/api/guestbook` 방명록 조회/작성/삭제 지원.

---

## 🚀 실행 및 배포

### 1. 통합 개발 게이트웨이 실행 (루트 디렉터리)
```bash
npm run dev
```

### 2. OCI 프로덕션 배포 (모노레포 루트 기준)
루트 `compose.yaml`의 `portal-hub`(Nginx)와 `portal-api`(방명록 백엔드)로 함께 운영됩니다.

```bash
docker compose up -d portal-hub portal-api
docker exec portal-hub nginx -t && docker exec portal-hub nginx -s reload
```

---

## 🛠 주요 라우팅 구성 (`default.conf` / `config.js`)

| 서비스 | 외부 경로 | 내부 별칭 & 포트 | 설명 |
|---|---|---|---|
| **Portal Hub & API** | `/`, `/api/guestbook` | `portal-hub:80`, `portal-api:80` | 메인 포털 UI 및 방명록 API |
| **YouTube Synk** | `/youtubesynk/` | `youtubesynk:80` | 유튜브 동시 시청 워치파티 |
| **LoL 전적 알리미** | `/kakaolol/` | `kakaolol:80` | 롤 일일 전적 카카오톡 자동화 대시보드 |
| **Champdle Game** | `/champdle/` | `champdle-web:80` | 오늘의 롤 챔피언 맞추기 게임 |
| **Strike Game** | `/strike/` | `strike:80` | 3D & 실시간 멀티 주사위 보드게임 |
| **Pokémantle Game** | `/pokemantle/` | `pokemantle-web:80` | 오늘의 포켓몬 맞추기 게임 |
| **One Card Online** | `/onecard/` | `onecard:80` | 실시간 멀티플레이 원카드 게임 |
| **LoLSearch** | `/lolsearch/` | `lolsearch:80` | 리그 오브 레전드 소환사 전적검색 |
| **FastAPI Lab** | `/fastapi/` | `fastapi-lab:80` | 실시간 공유 화이트보드 |
| **Couple App** *(Hidden)* | `/couple/` | `couple:80` | 비공개 커플 가계부 & D-Day (`config.js` 미노출) |
