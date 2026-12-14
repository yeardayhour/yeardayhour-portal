# AGENTS.md — `yeardayhour-portal` Monorepo Guide

이 문서는 Google AI Studio 및 코딩 에이전트가 `yeardayhour-portal` 리포지토리의 구조, 네트워크 아키텍처, 배포 규칙을 즉시 이해하고 안전하게 작업하기 위한 기준 문서입니다.

> **보안 원칙**: 실제 API 키(`RIOT_API_KEY`, `KAKAO_REST_API_KEY` 등), `.env`, SSH 키, `kakao_tokens.json`, SQLite DB(`couple.db`) 등 민감/런타임 데이터는 절대 이 파일이나 Git에 커밋하지 마세요.

---

## 1. 전체 아키텍처 요약

- **공개 도메인**: `https://yeardayhour.duckdns.org/` (Let's Encrypt SSL, 80 → 443 리다이렉트)
- **호스팅**: Oracle Cloud Infrastructure (OCI ARM64 Ubuntu 24.04, 11 GiB RAM + 2 GiB Swap)
- **핵심 원칙**:
  - 외부로 열리는 웹 포트는 오직 `portal-hub` Nginx의 **`80`, `443`**뿐입니다. (별도 `mc_server` TCP `25565`만 Minecraft 전용으로 독립 운영)
  - 모든 웹 앱 컨테이너는 Docker 외부 브리지 네트워크 **`portal_net`** 안에서 **짧은 서비스 별칭(DNS alias)** 으로만 통신합니다.
  - [apps/portal-hub/default.conf](apps/portal-hub/default.conf) 상단의 `upstream svc_*` 블록이 내부 서비스 주소록 역할을 하며, 외부 URL에는 포트 번호나 컨테이너 이름이 노출되지 않습니다.

---

## 2. 디렉터리 및 서비스 매핑

| 폴더 (`apps/*`) | 외부 URL 경로 | `portal_net` 별칭 & 내부 포트 | 기술 스택 | 비고 |
| :--- | :--- | :--- | :--- | :--- |
| `apps/portal-hub` | `/` | `portal-hub:80/443` | Nginx Alpine | 리버스 프록시 + 포털 대문 |
| `apps/portal-hub/backend` | `/api/guestbook` | `portal-api:80` | Node / Express | 방명록 JSON 영속화 |
| `apps/couple` | `/couple/` *(Hidden)* | `couple:80` | Python FastAPI + SQLite | `config.js` 카드 미노출 |
| `apps/fastapi-lab` | `/fastapi/` | `fastapi-lab:80` | Python FastAPI + WebSocket | 실시간 화이트보드 |
| `apps/strike` | `/strike/` | `strike:80` | Vue 3 + Node | 주사위 보드게임 |
| `apps/onecard` | `/onecard/`<br>`/onecard/socket.io/` | `onecard:80` | Vue 3 + Express + Socket.IO | 정적/WS 통합 단일 컨테이너 |
| `apps/lolsearch` | `/lolsearch/`<br>`/lolsearch/api/` | `lolsearch:80` | Static + Express | 정적/API 통합 단일 컨테이너 (Riot API 키 필요) |
| `apps/kakaolol` | `/kakaolol/` | `kakaolol:80` | FastAPI + APScheduler | Riot/Kakao 키 및 토큰 필요 |
| `apps/youtubesynk` | `/youtubesynk/`<br>`/youtubesynk/ws` | `youtubesynk:80` | Python FastAPI + WS | 유튜브 동시 시청 |
| `apps/champdle` | `/champdle/`<br>`/champdle/api/`<br>`/champdle/sprites/` | `champdle-web:80`<br>`champdle-api:80`<br>`champdle-img:80` | Nuxt 3 + FastAPI + Nginx | 대용량 `images/`는 OCI 외부 마운트 |
| `apps/pokemantle` | `/pokemantle/`<br>`/pokemantle/api/`<br>`/pokemantle/sprites/` | `pokemantle-web:80`<br>`pokemantle-api:80`<br>`pokemantle-img:80` | Nuxt 3 + FastAPI + Nginx | 대용량 `images/`(3.1GB)는 OCI 외부 마운트 |
| `apps/talkrelay` | `/talkrelay/` | `talkrelay:3000` | Node 22 + SQLite | `vite.config.ts` `base: './'` 및 상대 경로 `fetch('api/...')` 필수 |

---

## 3. 새 서비스 추가 규약 (필수 준수)

1. `apps/<service-name>/`에 소문자로 생성합니다.
2. `compose.yaml`에 서비스 추가 시 **호스트 `ports:`는 열지 않고**, `networks.portal_net.aliases`에 짧은 별칭을 지정합니다.
3. `apps/portal-hub/default.conf` 상단 `upstream` 블록에 `upstream svc_<name> { server <alias>:<port>; }`를 추가하고, `location /<path>/`에서 `proxy_pass http://svc_<name>/;`로 연결합니다.
4. 포털 대문 카드 노출이 필요하면 `apps/portal-hub/config.js`의 `services` 배열에 추가합니다. (비공개 앱은 생략)
5. 서브패스로 배포되는 Vue/Nuxt 앱은 `base` / `NUXT_APP_BASE_URL`이 `/<app>/`와 일치해야 합니다.

---

## 4. OCI 배포 및 운영 명령어

OCI 서버는 **Docker Compose v2**(`docker compose`, v2.40.3)를 사용합니다. 구형 `docker-compose`(1.29.2)는 Docker 29+에서 `KeyError: 'ContainerConfig'` 버그가 있으므로 사용하지 마세요.

```bash
# 특정 서비스만 재빌드 및 재기동 (예: couple)
docker compose build couple && docker compose up -d couple

# portal-hub Nginx 설정 문법 검증 및 무중단 리로드
docker exec portal-hub nginx -t && docker exec portal-hub nginx -s reload

# 헬스체크
for p in "/" "/api/guestbook" "/fastapi/" "/strike/" "/onecard/" "/pokemantle/" "/champdle/" "/lolsearch/" "/kakaolol/" "/youtubesynk/" "/couple/"; do
  echo -n "$p -> "; curl -sk -o /dev/null -w "%{http_code}\n" "https://localhost$p"
done
```

---

## 5. 환경변수 및 런타임 파일 체크리스트

배포 전 아래 파일이 서버에 존재해야 합니다 (`.gitignore`에 의해 Git에서 제외됨):
- `apps/lolsearch/backend/.env` (`RIOT_API_KEY`)
- `apps/kakaolol/.env` (`RIOT_API_KEY`, `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET`, ...)
- `apps/kakaolol/kakao_tokens.json`, `apps/kakaolol/config.json`
- `apps/couple/data/couple.db`
- `apps/portal-hub/backend/guestbook.json`
- `apps/fastapi-lab/board_data.json`
- `apps/champdle/data/champdle_records.json`
- `data/talkrelay/talkrelay.db` 및 루트 `.env` (`GEMINI_API_KEY`, `TALKRELAY_BRIDGE_TOKEN`)
- `/etc/letsencrypt/live/yeardayhour.duckdns.org/` (SSL 인증서)
