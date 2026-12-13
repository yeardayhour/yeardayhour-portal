/**
 * Hub Portal Service Configuration
 * 서브패스 기반 서비스 링크 및 카탈로그 설정
 */
const PORTAL_CONFIG = {
  brandName: "yeardayhour",
  domainUrl: "https://yeardayhour.duckdns.org/",
  title: "yeardayhour.duckdns.org",
  subtitle: "하나의 공간에서 바로 여는 웹 게임, 워치파티, 그리고 개인 자동화 도구들",

  services: [
    {
      id: "champdle",
      title: "Champdle",
      category: "게임",
      filterGroup: "game",
      accent: "#7C3AED",
      accentSoft: "rgba(124, 58, 237, 0.14)",
      icon: "⚔️",
      description: "매일 새로운 리그 오브 레전드 챔피언을 추리해 맞추는 데일리 퍼즐 게임",
      path: "/champdle/",
      badge: "Daily Puzzle",
      tags: ["Nuxt 3", "FastAPI", "LoL"]
    },
    {
      id: "pokemantle",
      title: "Pokémantle",
      category: "게임",
      filterGroup: "game",
      accent: "#E11D48",
      accentSoft: "rgba(225, 29, 72, 0.14)",
      icon: "🎮",
      description: "힌트와 유사도를 단서로 오늘의 포켓몬을 찾아내는 데일리 추리 게임",
      path: "/pokemantle/",
      badge: "Daily Puzzle",
      tags: ["Nuxt 3", "FastAPI", "Pokémon"]
    },
    {
      id: "strike",
      title: "Strike",
      category: "게임",
      filterGroup: "game",
      accent: "#0284C7",
      accentSoft: "rgba(2, 132, 199, 0.14)",
      icon: "🎲",
      description: "3D 주사위와 전략으로 승부하는 실시간 멀티플레이 스트라이크 보드게임",
      path: "/strike/",
      badge: "Multiplayer",
      tags: ["Vue 3", "Socket.IO", "3D Dice"]
    },
    {
      id: "onecard",
      title: "One Card",
      category: "게임",
      filterGroup: "game",
      accent: "#D97706",
      accentSoft: "rgba(217, 119, 6, 0.14)",
      icon: "🃏",
      description: "친구들과 방을 만들어 실시간으로 즐길 수 있는 온라인 원카드 게임",
      path: "/onecard/",
      badge: "Multiplayer",
      tags: ["Vue 3", "Socket.IO", "Card"]
    },
    {
      id: "youtubesynk",
      title: "YouTube Synk",
      category: "워치파티",
      filterGroup: "media",
      accent: "#DC2626",
      accentSoft: "rgba(220, 38, 38, 0.14)",
      icon: "🍿",
      description: "친구들과 유튜브 영상을 실시간으로 동기화해 함께 보고 채팅하는 워치파티",
      path: "/youtubesynk/",
      badge: "Watch Party",
      tags: ["FastAPI", "WebSocket", "YouTube"]
    },
    {
      id: "lolsearch",
      title: "LoLSearch",
      category: "전적 & 검색",
      filterGroup: "tool",
      accent: "#2563EB",
      accentSoft: "rgba(37, 99, 235, 0.14)",
      icon: "🔍",
      description: "소환사 티어, 최근 매치, 챔피언 통계를 빠르게 조회하는 전적 검색 서비스",
      path: "/lolsearch/",
      badge: "Lookup",
      tags: ["Express", "Riot API", "Stats"]
    },
    {
      id: "kakaolol",
      title: "LoL 전적 알리미",
      category: "자동화",
      filterGroup: "tool",
      accent: "#CA8A04",
      accentSoft: "rgba(202, 138, 4, 0.14)",
      icon: "🤖",
      description: "매일 정해진 시간에 일일 롤 전적 요약을 카카오톡으로 발송하는 자동화 대시보드",
      path: "/kakaolol/",
      badge: "Automation",
      tags: ["FastAPI", "KakaoTalk", "Scheduler"]
    },
    {
      id: "fastapi-lab",
      title: "FastAPI Lab",
      category: "협업 & 실험",
      filterGroup: "tool",
      accent: "#059669",
      accentSoft: "rgba(5, 150, 105, 0.14)",
      icon: "⚡",
      description: "WebSocket 기반 실시간 공유 화이트보드 및 비동기 백엔드 실험 공간",
      path: "/fastapi/",
      badge: "Whiteboard",
      tags: ["Python", "FastAPI", "WebSocket"]
    }
  ]
};

if (typeof window !== "undefined") {
  window.PORTAL_CONFIG = PORTAL_CONFIG;
}
