# 🍿 YouTube Synk (실시간 유튜브 동시 시청 웹 서비스)

친구들과 실시간으로 유튜브 영상을 싱크 맞춰 함께 시청하고, 라이브 채팅 및 화면 리액션(이모지 폭탄)을 나눌 수 있는 Watch Party 웹 서비스입니다.

---

## 🌟 주요 기능
- **실시간 비디오 동기화 (Precision Sync)**:
  - YouTube IFrame Player API 연동
  - 방장/참여자 간 재생, 일시정지, 탐색(Seek), 배속 실시간 동기화
  - 1.5초 이상 지연 발생 시 자동 스마트 드리프트 보정 (Smart Drift Correction)
  - `⚡ 싱크 맞추기` 원클릭 강제 동기화 지원
  - 방장 전용 제어 모드 (Host-only Mode) vs 자유 제어 모드
- **스마트 대기열 & 추천 플레이리스트**:
  - 유튜브 링크, Shorts, Video ID 입력 시 제목/썸네일 자동 파싱
  - 대기열 순서 변경, 삭제, 즉시 재생 지원
  - 영상 종료 시 다음 영상 자동 재생
  - 인기 K-POP, Lo-Fi, 에센셜 등 원클릭 추천 리스트
- **인터랙티브 라이브 채팅 & 화면 이모지 폭탄**:
  - 실시간 방 채팅 및 입장/퇴장/시점 이동 시스템 알림
  - 화면 위로 떠오르는 실시간 리액션 이모지 파티클 애니메이션
- **시네마틱 UI & 앰비언트 백라이트**:
  - 고급 다크 테마 및 글래스모피즘
  - 영상 분위기에 반응하는 앰비언트 글로우 백라이트

---

## 🚀 로컬 실행 방법

```bash
# 의존성 설치
pip install -r requirements.txt

# 서버 실행 (Port 8008)
python -m uvicorn main:app --host 0.0.0.0 --port 8008 --reload
```

브라우저에서 `http://localhost:8008/` 또는 `http://localhost:8008/youtubesynk/` 접속

---

## 🐳 OCI Docker 컨테이너 배포

```bash
# 백그라운드 빌드 및 실행
docker compose up -d --build
```
