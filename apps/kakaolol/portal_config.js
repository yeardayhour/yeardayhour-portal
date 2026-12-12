/**
 * Hub Portal Service Configuration
 * OCI IP 및 포트/서브패스 서비스 링크 설정
 */
const PORTAL_CONFIG = {
  defaultOciIp: "129.225.197.60",
  title: "http://yeardayhour.duckdns.org/",
  subtitle: "Personal Microservices Portal",

  services: [
    {
      id: "youtubesynk",
      title: "YouTube Synk",
      category: "Web App",
      icon: "🍿",
      description: "친구들과 실시간으로 유튜브 영상을 싱크 맞춰 함께 보고 채팅하는 Watch Party",
      path: "/youtubesynk/",
      protocol: "http",
      badge: "Party",
      badgeColor: "rose",
      tags: ["FastAPI", "WebSocket", "YouTube API", "WatchParty"]
    },
    {
      id: "kakaolol",
      title: "LoL 전적 알리미",
      category: "Automation",
      icon: "🤖",
      description: "매일 지정된 시간에 롤 일일 전적을 카카오톡으로 발송하는 자동화 대시보드",
      path: "/kakaolol/",
      protocol: "http",
      badge: "Bot",
      badgeColor: "amber",
      tags: ["FastAPI", "KakaoTalk", "Riot API", "APScheduler"]
    },
    {
      id: "champdle",
      title: "Champdle Game",
      category: "Web App",
      icon: "⚔️",
      description: "오늘의 롤(LoL) 챔피언 맞추기 추리 게임",
      path: "/champdle/",
      protocol: "http",
      badge: "Game",
      badgeColor: "purple",
      tags: ["Nuxt.js", "FastAPI", "LoL"]
    },
    {
      id: "strike",
      title: "Strike Game",
      category: "Web App",
      icon: "🎲",
      description: "주사위와 운으로 승부하는 짜릿한 스트라이크 보드게임 (3D & 실시간 멀티)",
      path: "/strike/",
      protocol: "http",
      badge: "Game",
      badgeColor: "purple",
      tags: ["Vue3", "Socket.IO", "BoardGame"]
    },
    {
      id: "pokemantle",
      title: "Pokémantle Game",
      category: "Web App",
      icon: "🎮",
      description: "오늘의 포켓몬 맞추기 추리 게임 (Date/Puzzle 오버라이드 지원)",
      path: "/pokemantle/",
      protocol: "http",
      badge: "Game",
      badgeColor: "purple",
      tags: ["Nuxt.js", "FastAPI", "Vue3"]
    },
    {
      id: "onecard",
      title: "One Card Online",
      category: "Web App",
      icon: "🃏",
      description: "실시간 멀티플레이어 원카드 게임! 친구들과 방을 파서 대결해보세요.",
      path: "/onecard/",
      protocol: "http",
      badge: "Game",
      badgeColor: "purple",
      tags: ["Vue3", "Socket.IO", "Multiplayer"]
    },
    {
      id: "lolsearch",
      title: "LoLSearch",
      category: "Web App",
      icon: "🔍",
      description: "리그오브레전드 프리미엄 소환사 전적검색 서비스",
      path: "/lolsearch/",
      protocol: "http",
      badge: "Search",
      badgeColor: "cyan",
      tags: ["Express", "Riot API", "LoL"]
    },
    {
      id: "fastapi-lab",
      title: "FastAPI Lab",
      category: "Backend API",
      icon: "⚡",
      description: "FastAPI 비동기 백엔드 연습 및 API 서버 (80번 포트 Nginx 연동)",
      path: "/fastapi/",
      protocol: "http",
      badge: "Dev API",
      badgeColor: "emerald",
      tags: ["Python", "FastAPI", "Uvicorn"]
    }
  ]
};

if (typeof window !== "undefined") {
  window.PORTAL_CONFIG = PORTAL_CONFIG;
}
