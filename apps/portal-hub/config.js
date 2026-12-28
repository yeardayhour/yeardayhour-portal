/**
 * Hub Portal Service Configuration
 * 서브패스 기반 서비스 링크 및 카탈로그 설정
 */
const PORTAL_CONFIG = {
  brandName: "yeardayhour",
  domainUrl: "https://yeardayhour.duckdns.org/",
  mcServerHost: "yeardayhour.duckdns.org",
  title: "yeardayhour",
  subtitle: "yeardayhour.duckdns.org · 친구들과 바로 여는 웹 게임, 워치파티, 그리고 실시간 도구들",

  services: [
    {
      id: "champdle",
      title: "Champdle",
      category: "게임",
      filterGroup: "game",
      featured: true,
      daily: true,
      accent: "#7C3AED",
      accentEnd: "#5B21B6",
      accentSoft: "rgba(124, 58, 237, 0.16)",
      description: "매일 새로운 리그 오브 레전드 챔피언을 추리해 맞추는 데일리 퍼즐 게임",
      path: "/champdle/",
      tags: ["Nuxt 3", "FastAPI", "Daily"]
    },
    {
      id: "pokemantle",
      title: "Pokémantle",
      category: "게임",
      filterGroup: "game",
      featured: true,
      daily: true,
      accent: "#E11D48",
      accentEnd: "#9F1239",
      accentSoft: "rgba(225, 29, 72, 0.16)",
      description: "힌트와 유사도를 단서로 오늘의 포켓몬을 찾아내는 데일리 추리 게임",
      path: "/pokemantle/",
      tags: ["Nuxt 3", "FastAPI", "Daily"]
    },
    {
      id: "reflexlab",
      title: "ReflexLab",
      category: "게임 · 벤치마크",
      filterGroup: "game",
      featured: true,
      accent: "#06B6D4",
      accentEnd: "#0E7490",
      accentSoft: "rgba(6, 182, 212, 0.16)",
      description: "반응속도·에임·순서/숫자기억·침팬지 테스트 5종과 5축 레이더 티어 및 실시간 랭킹 보드",
      path: "/reflex/",
      tags: ["Benchmark", "Radar", "Ranking"]
    },
    {
      id: "strike",
      title: "Strike",
      category: "게임",
      filterGroup: "game",
      accent: "#0284C7",
      accentEnd: "#0369A1",
      accentSoft: "rgba(2, 132, 199, 0.16)",
      description: "3D 주사위와 전략으로 승부하는 실시간 멀티플레이 스트라이크 보드게임",
      path: "/strike/",
      tags: ["Vue 3", "Socket.IO", "3D Dice"]
    },
    {
      id: "onecard",
      title: "One Card",
      category: "게임",
      filterGroup: "game",
      accent: "#D97706",
      accentEnd: "#B45309",
      accentSoft: "rgba(217, 119, 6, 0.16)",
      description: "친구들과 방을 만들어 실시간으로 즐길 수 있는 온라인 원카드 게임",
      path: "/onecard/",
      tags: ["Vue 3", "Socket.IO", "Card"]
    },
    {
      id: "soundmesh",
      title: "SoundMesh",
      category: "도구 · 오디오",
      filterGroup: "tool",
      featured: true,
      accent: "#EC4899",
      accentEnd: "#BE185D",
      accentSoft: "rgba(236, 72, 153, 0.16)",
      description: "유클리드 리듬 생성기와 WebAudio 실시간 신스로 친구들과 합주하고 WAV로 저장하는 스튜디오",
      path: "/soundmesh/",
      tags: ["WebAudio", "Euclidean", "WAV"]
    },
    {
      id: "sandforge",
      title: "SandForge",
      category: "도구 · 물리 실험",
      filterGroup: "tool",
      featured: true,
      accent: "#F59E0B",
      accentEnd: "#B45309",
      accentSoft: "rgba(245, 158, 11, 0.16)",
      description: "모래·물·용암·산성액·화약·번개 등 14가지 원소가 실시간 반응하는 60fps 모래 물리 실험실",
      path: "/sandforge/",
      tags: ["Automata", "Chemistry", "60FPS"]
    },
    {
      id: "pickroom",
      title: "PickRoom",
      category: "도구 · 파티",
      filterGroup: "tool",
      featured: true,
      accent: "#EA580C",
      accentEnd: "#C2410C",
      accentSoft: "rgba(234, 88, 12, 0.16)",
      description: "친구들과 실시간 동기화 룰렛·사다리·내전 팀 밸런서·투표를 함께 돌리는 파티 결정 스튜디오",
      path: "/pick/",
      tags: ["WebSocket", "룰렛·사다리", "팀 밸런서"]
    },
    {
      id: "youtubesynk",
      title: "YouTube Synk",
      category: "도구 · 워치파티",
      filterGroup: "tool",
      accent: "#DC2626",
      accentEnd: "#991B1B",
      accentSoft: "rgba(220, 38, 38, 0.16)",
      description: "친구들과 유튜브 영상을 실시간으로 동기화해 함께 보고 채팅하는 워치파티",
      path: "/youtubesynk/",
      tags: ["FastAPI", "WebSocket", "Watch Party"]
    },
    {
      id: "mnist154",
      title: "MNIST 154B",
      category: "도구 · AI 실험",
      filterGroup: "tool",
      accent: "#6D28D9",
      accentEnd: "#4C1D95",
      accentSoft: "rgba(109, 40, 217, 0.16)",
      description: "가중치까지 단 154바이트의 NumPy 코드로 손글씨 숫자(0~9)를 실시간 분류하고 TTA로 정확도를 비교하는 AI 체험장",
      path: "/mnist154/",
      tags: ["NumPy", "154 Bytes", "TTA"]
    },
    {
      id: "drop",
      title: "임시 드롭",
      category: "도구",
      filterGroup: "tool",
      accent: "#0D9488",
      accentEnd: "#115E59",
      accentSoft: "rgba(13, 148, 136, 0.16)",
      description: "로그인 없이 6자리 코드로 텍스트·링크·파일을 잠깐 공유하고 자동 삭제되는 임시 보관함",
      path: "/drop/",
      tags: ["Express", "500MB", "Auto Expire"]
    },
    {
      id: "lolsearch",
      title: "LoLSearch",
      category: "도구 · 전적",
      filterGroup: "tool",
      accent: "#2563EB",
      accentEnd: "#1D4ED8",
      accentSoft: "rgba(37, 99, 235, 0.16)",
      description: "소환사 티어, 최근 매치, 챔피언 통계를 빠르게 조회하는 전적 검색 서비스",
      path: "/lolsearch/",
      tags: ["Express", "Riot API", "Stats"]
    },
    {
      id: "kakaolol",
      title: "LoL 전적 알리미",
      category: "도구 · 자동화",
      filterGroup: "tool",
      accent: "#CA8A04",
      accentEnd: "#A16207",
      accentSoft: "rgba(202, 138, 4, 0.16)",
      description: "매일 정해진 시간에 일일 롤 전적 요약을 카카오톡으로 발송하는 자동화 대시보드",
      path: "/kakaolol/",
      tags: ["FastAPI", "KakaoTalk", "Scheduler"]
    },
    {
      id: "fastapi-lab",
      title: "FastAPI Lab",
      category: "도구 · 협업",
      filterGroup: "tool",
      accent: "#059669",
      accentEnd: "#047857",
      accentSoft: "rgba(5, 150, 105, 0.16)",
      description: "WebSocket 기반 실시간 공유 화이트보드 및 비동기 백엔드 실험 공간",
      path: "/fastapi/",
      tags: ["Python", "FastAPI", "Whiteboard"]
    }
  ]
};

if (typeof window !== "undefined") {
  window.PORTAL_CONFIG = PORTAL_CONFIG;
}
