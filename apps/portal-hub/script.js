document.addEventListener("DOMContentLoaded", () => {
  const config = window.PORTAL_CONFIG || { services: [] };
  const services = Array.isArray(config.services) ? config.services : [];

  // =========================================================================
  // 1. Custom Crisp SVG Service Icons & Watermarks
  // =========================================================================
  const SERVICE_SVGS = {
    champdle: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M14.5 6.5L18 3h3v3l-3.5 3.5"/><path d="M5 14l4 4"/><path d="M7 17l-3 3"/></svg>`,
    pokemantle: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h6"/><path d="M15 12h6"/><circle cx="12" cy="12" r="3"/></svg>`,
    strike: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/></svg>`,
    onecard: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="13" height="17" rx="2.5"/><path d="M4 7v12a2 2 0 0 0 2 2h9"/><path d="M13.5 9.5l2 2.5-2 2.5-2-2.5z"/></svg>`,
    youtubesynk: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="3.5"/><polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none"/></svg>`,
    drop: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
    lolsearch: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/><path d="M11 8v6M8 11h6"/></svg>`,
    kakaolol: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    "fastapi-lab": `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2"/></svg>`,
    mnist154: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 17c0-3 1.5-5 3-5s3 2 3 5"/><path d="M10 10c.5-2 2-3 4-3"/></svg>`,
    pickroom: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.4 6.4"/><path d="M12 12l-6.4 6.4"/><path d="M12 12L3 12"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>`,
    soundmesh: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h3l2-6 4 12 3-9 2 3h4"/></svg>`,
    sandforge: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 15H4L12 3z"/><circle cx="10" cy="14" r="1" fill="currentColor"/><circle cx="14" cy="14" r="1" fill="currentColor"/><circle cx="12" cy="11" r="1" fill="currentColor"/></svg>`,
    reflexlab: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>`,
    default: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 12h6M12 9v6"/></svg>`
  };

  function getServiceSvg(id) {
    return SERVICE_SVGS[id] || SERVICE_SVGS.default;
  }

  function resolveServiceUrls(service) {
    const isFileProtocol = window.location.protocol === "file:";
    if (service.path && !isFileProtocol) {
      return {
        fullUrl: `${window.location.origin}${service.path}`,
        displayPath: service.path
      };
    }
    if (service.path) {
      return {
        fullUrl: `https://yeardayhour.duckdns.org${service.path}`,
        displayPath: service.path
      };
    }
    return { fullUrl: "#", displayPath: "/" };
  }

  function getKstTodayKey() {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).format(new Date());
    } catch (_e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  // =========================================================================
  // 2. Toast Notification & Clipboard Helper
  // =========================================================================
  const toastEl = document.getElementById("toast-banner");
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2800);
  }

  async function copyToClipboard(value, toastMessage) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const temp = document.createElement("textarea");
        temp.value = value;
        temp.setAttribute("readonly", "");
        temp.style.position = "fixed";
        temp.style.opacity = "0";
        document.body.appendChild(temp);
        temp.select();
        document.execCommand("copy");
        document.body.removeChild(temp);
      }
      showToast(toastMessage);
    } catch (_e) {
      showToast(value);
    }
  }

  // =========================================================================
  // 3. Theme Switch, Clock & Copy Portal URL
  // =========================================================================
  const themeBtn = document.getElementById("theme-toggle-btn");
  const themeLabel = document.getElementById("theme-label");

  function syncThemeUI(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    if (themeBtn) {
      themeBtn.setAttribute("aria-checked", theme === "dark" ? "true" : "false");
    }
    if (themeLabel) {
      themeLabel.textContent = theme === "dark" ? "다크" : "라이트";
    }
  }

  syncThemeUI(document.documentElement.getAttribute("data-theme") || "light");

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "light";
      const next = current === "dark" ? "light" : "dark";
      syncThemeUI(next);
      try {
        localStorage.setItem("portal-theme", next);
      } catch (_e) {}
    });
  }

  window.addEventListener("storage", (e) => {
    if (e.key === "portal-theme" && (e.newValue === "light" || e.newValue === "dark")) {
      syncThemeUI(e.newValue);
    }
  });

  function updateClock() {
    const clockEl = document.getElementById("clock-time");
    if (!clockEl) return;
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString("en-GB", {
      timeZone: "Asia/Seoul",
      hour12: false
    });
  }
  updateClock();
  setInterval(updateClock, 1000);

  const copyBtn = document.getElementById("copy-portal-btn");
  if (copyBtn) {
    copyBtn.addEventListener("click", () => {
      const shareUrl = config.domainUrl || window.location.origin + "/";
      copyToClipboard(shareUrl, "포털 주소가 클립보드에 복사되었습니다.");
    });
  }

  // =========================================================================
  // 4. PWA Registration, Install Prompt & Offline Indicator
  // =========================================================================
  const pwaInstallBtn = document.getElementById("pwa-install-btn");
  const iosModal = document.getElementById("ios-install-modal");
  const iosModalClose = document.getElementById("ios-install-close");
  const iosModalOk = document.getElementById("ios-install-ok");
  const offlineBanner = document.getElementById("offline-banner");

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  let deferredInstallPrompt = null;
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent || "");

  function syncInstallButton() {
    if (!pwaInstallBtn) return;
    if (isStandalone) {
      pwaInstallBtn.hidden = true;
      return;
    }
    pwaInstallBtn.hidden = !(deferredInstallPrompt || isIOS);
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncInstallButton();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (pwaInstallBtn) pwaInstallBtn.hidden = true;
    showToast("yeardayhour 앱이 설치되었습니다.");
  });

  if (pwaInstallBtn) {
    pwaInstallBtn.addEventListener("click", async () => {
      if (deferredInstallPrompt) {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === "accepted") {
          deferredInstallPrompt = null;
          pwaInstallBtn.hidden = true;
        }
      } else if (isIOS && iosModal) {
        iosModal.hidden = false;
      }
    });
  }

  if (iosModalClose) iosModalClose.addEventListener("click", () => { iosModal.hidden = true; });
  if (iosModalOk) iosModalOk.addEventListener("click", () => { iosModal.hidden = true; });
  if (iosModal) {
    iosModal.addEventListener("click", (e) => {
      if (e.target === iosModal) iosModal.hidden = true;
    });
  }

  syncInstallButton();

  function syncOnlineStatus() {
    if (!offlineBanner) return;
    offlineBanner.hidden = navigator.onLine !== false;
  }
  window.addEventListener("online", syncOnlineStatus);
  window.addEventListener("offline", syncOnlineStatus);
  syncOnlineStatus();

  // =========================================================================
  // 5. Live Presence (/api/presence) & Minecraft Server Status (/api/minecraft)
  // =========================================================================
  const visitorsEl = document.getElementById("active-visitors-count");
  let sessionId = "";

  try {
    sessionId = sessionStorage.getItem("portal-presence-id") || "";
    if (!sessionId) {
      sessionId = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem("portal-presence-id", sessionId);
    }
  } catch (_e) {
    sessionId = `s-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  async function heartbeatPresence() {
    try {
      const res = await fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId })
      });
      if (!res.ok) return;
      const data = await res.json();
      if (visitorsEl && typeof data.activeCount === "number") {
        visitorsEl.textContent = `${Math.max(1, data.activeCount)}명`;
      }
    } catch (_e) {}
  }

  heartbeatPresence();
  setInterval(heartbeatPresence, 20000);

  window.addEventListener("pagehide", () => {
    if (navigator.sendBeacon && sessionId) {
      const blob = new Blob([JSON.stringify({ sessionId })], { type: "application/json" });
      navigator.sendBeacon("/api/presence/leave", blob);
    }
  });

  const mcBtn = document.getElementById("mc-status-btn");
  const mcDot = document.getElementById("mc-status-dot");
  const mcText = document.getElementById("mc-status-text");
  const mcModal = document.getElementById("mc-modal");
  const mcModalClose = document.getElementById("mc-modal-close");
  const mcModalStatus = document.getElementById("mc-modal-status");
  const mcModalHost = document.getElementById("mc-modal-host");
  const mcModalVersion = document.getElementById("mc-modal-version");
  const mcModalLatency = document.getElementById("mc-modal-latency");
  const mcModalPlayersCount = document.getElementById("mc-modal-players-count");
  const mcModalMotdRow = document.getElementById("mc-modal-motd-row");
  const mcModalMotd = document.getElementById("mc-modal-motd");
  const mcModalPlayersRow = document.getElementById("mc-modal-players-row");
  const mcModalPlayers = document.getElementById("mc-modal-players");
  const mcModalRefresh = document.getElementById("mc-modal-refresh");
  const mcModalCopy = document.getElementById("mc-modal-copy");
  let latestMcInfo = null;

  function renderMcModal() {
    const host = config.mcServerHost || "yeardayhour.duckdns.org";
    if (mcModalHost) mcModalHost.textContent = latestMcInfo?.host || host;
    if (!latestMcInfo) {
      if (mcModalStatus) mcModalStatus.textContent = "확인 중";
      if (mcModalVersion) mcModalVersion.textContent = "—";
      if (mcModalLatency) mcModalLatency.textContent = "—";
      if (mcModalPlayersCount) mcModalPlayersCount.textContent = "—";
      if (mcModalMotdRow) mcModalMotdRow.hidden = true;
      if (mcModalPlayersRow) mcModalPlayersRow.hidden = true;
      return;
    }
    if (mcModalStatus) {
      mcModalStatus.textContent = latestMcInfo.online ? "온라인" : "오프라인";
      mcModalStatus.style.color = latestMcInfo.online ? "var(--status-online)" : "var(--status-offline)";
    }
    if (mcModalVersion) mcModalVersion.textContent = latestMcInfo.online ? (latestMcInfo.version || "Online") : "—";
    if (mcModalLatency) {
      mcModalLatency.textContent = latestMcInfo.online && typeof latestMcInfo.latencyMs === "number"
        ? `${latestMcInfo.latencyMs}ms`
        : "—";
    }
    if (mcModalPlayersCount) {
      mcModalPlayersCount.textContent = latestMcInfo.online
        ? `${latestMcInfo.playersOnline} / ${latestMcInfo.playersMax}명`
        : "0명";
    }
    if (mcModalMotdRow && mcModalMotd) {
      if (latestMcInfo.online && latestMcInfo.motd) {
        mcModalMotd.textContent = latestMcInfo.motd;
        mcModalMotdRow.hidden = false;
      } else {
        mcModalMotdRow.hidden = true;
      }
    }
    if (mcModalPlayersRow && mcModalPlayers) {
      const players = Array.isArray(latestMcInfo.samplePlayers) ? latestMcInfo.samplePlayers : [];
      if (latestMcInfo.online && players.length > 0) {
        mcModalPlayers.textContent = players.join(", ");
        mcModalPlayersRow.hidden = false;
      } else {
        mcModalPlayersRow.hidden = true;
      }
    }
  }

  function openMcModal() {
    if (!mcModal) return;
    renderMcModal();
    mcModal.hidden = false;
  }

  function closeMcModal() {
    if (!mcModal) return;
    mcModal.hidden = true;
  }

  async function fetchMinecraftStatus(fresh = false) {
    try {
      const url = fresh ? "/api/minecraft?fresh=1" : "/api/minecraft";
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      latestMcInfo = data;
      if (mcDot) {
        mcDot.className = `live-dot ${data.online ? "is-online" : "is-offline"}`;
      }
      if (mcText) {
        mcText.textContent = data.online
          ? `${data.playersOnline}/${data.playersMax}명`
          : "오프라인";
      }
      if (mcModal && !mcModal.hidden) renderMcModal();
      if (fresh) showToast("마인크래프트 서버 상태를 새로고침했습니다.");
    } catch (_e) {
      if (mcDot) mcDot.className = "live-dot is-offline";
      if (mcText) mcText.textContent = "오프라인";
    }
  }

  if (mcBtn) {
    mcBtn.addEventListener("click", openMcModal);
  }
  if (mcModalClose) mcModalClose.addEventListener("click", closeMcModal);
  if (mcModal) {
    mcModal.addEventListener("click", (e) => {
      if (e.target === mcModal) closeMcModal();
    });
  }
  if (mcModalRefresh) {
    mcModalRefresh.addEventListener("click", () => fetchMinecraftStatus(true));
  }
  if (mcModalCopy) {
    mcModalCopy.addEventListener("click", () => {
      const host = config.mcServerHost || "yeardayhour.duckdns.org";
      copyToClipboard(host, `마인크래프트 서버 주소 ${host} 복사됨`);
    });
  }

  fetchMinecraftStatus();
  setInterval(() => fetchMinecraftStatus(false), 15000);

  // =========================================================================
  // 6. Unified Switch Console + Asymmetric Bento Catalog + Pin + Live Health
  // =========================================================================
  const consoleFrameEl = document.getElementById("services-console-frame");
  const servicesListEl = document.getElementById("services-list");
  const countTextEl = document.getElementById("service-count-text");
  const healthSummaryBtn = document.getElementById("health-summary-btn");
  const dockRecentBarEl = document.getElementById("dock-recent-bar");
  const searchInputEl = document.getElementById("service-search");
  const filterBtns = document.querySelectorAll(".segmented-control[role='tablist'] .segment-btn");
  const viewGridBtn = document.getElementById("view-grid-btn");
  const viewListBtn = document.getElementById("view-list-btn");
  const toggleServicesBtn = document.getElementById("toggle-services-btn");
  const toggleBtnText = document.getElementById("toggle-btn-text");

  const PIN_STORAGE_KEY = "portal-pinned-ids";
  const DAILY_STORAGE_KEY = "portal-daily-visited";
  const RECENT_STORAGE_KEY = "portal-recent-ids";

  let activeFilter = "all";
  let searchQuery = "";
  let viewMode = "grid";
  let selectedIndex = 0;
  let visibleCards = [];
  let serviceHealthMap = {};

  function loadPinnedIds() {
    try {
      const parsed = JSON.parse(localStorage.getItem(PIN_STORAGE_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  }

  function savePinnedIds(ids) {
    try {
      localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(ids));
    } catch (_e) {}
  }

  let pinnedIds = loadPinnedIds();

  function loadRecentIds() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  }

  let recentIds = loadRecentIds();

  function recordRecentVisit(serviceId) {
    recentIds = [serviceId, ...recentIds.filter((id) => id !== serviceId)].slice(0, 4);
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentIds));
    } catch (_e) {}
    renderRecentDock();
  }

  function renderRecentDock() {
    if (!dockRecentBarEl) return;
    const validRecent = recentIds
      .map((id) => services.find((s) => s.id === id))
      .filter(Boolean);
    dockRecentBarEl.innerHTML = "";
    if (validRecent.length === 0) {
      const tip = document.createElement("span");
      tip.className = "dock-tip";
      tip.textContent = "핀 아이콘을 눌러 자주 쓰는 서비스를 상단에 고정할 수 있습니다";
      dockRecentBarEl.appendChild(tip);
      return;
    }
    const label = document.createElement("span");
    label.className = "recent-label";
    label.textContent = "최근 방문";
    dockRecentBarEl.appendChild(label);

    validRecent.forEach((svc, idx) => {
      if (idx > 0) {
        const sep = document.createElement("span");
        sep.className = "recent-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "·";
        dockRecentBarEl.appendChild(sep);
      }
      const { fullUrl } = resolveServiceUrls(svc);
      const link = document.createElement("a");
      link.href = fullUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "recent-link";
      link.textContent = svc.title;
      link.addEventListener("click", () => {
        recordRecentVisit(svc.id);
        if (svc.daily) markDailyVisited(svc.id);
      });
      dockRecentBarEl.appendChild(link);
    });
  }

  function getKstMidnightCountdown() {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Seoul",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).formatToParts(new Date());
      const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
      const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
      const remMins = Math.max(0, 24 * 60 - (h * 60 + m));
      const rh = String(Math.floor(remMins / 60)).padStart(2, "0");
      const rm = String(remMins % 60).padStart(2, "0");
      return `${rh}:${rm}`;
    } catch (_e) {
      return "";
    }
  }

  function getDailyVisitedSet() {
    const today = getKstTodayKey();
    try {
      const data = JSON.parse(localStorage.getItem(DAILY_STORAGE_KEY) || "{}");
      if (data.date === today && Array.isArray(data.ids)) {
        return new Set(data.ids);
      }
    } catch (_e) {}
    return new Set();
  }

  function markDailyVisited(serviceId) {
    const today = getKstTodayKey();
    const set = getDailyVisitedSet();
    set.add(serviceId);
    try {
      localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify({ date: today, ids: Array.from(set) }));
    } catch (_e) {}
  }

  try {
    const savedView = localStorage.getItem("portal-view-mode");
    if (savedView === "list" || savedView === "grid") {
      viewMode = savedView;
    }
  } catch (_e) {}

  function setSelectedCard(index) {
    if (visibleCards.length === 0) return;
    selectedIndex = (index + visibleCards.length) % visibleCards.length;
    visibleCards.forEach((card, idx) => {
      card.classList.toggle("is-selected", idx === selectedIndex);
    });
  }

  function applyViewMode(mode) {
    viewMode = mode;
    if (servicesListEl) {
      servicesListEl.classList.toggle("is-list", mode === "list");
    }
    if (viewGridBtn && viewListBtn) {
      viewGridBtn.classList.toggle("is-active", mode === "grid");
      viewGridBtn.setAttribute("aria-pressed", mode === "grid" ? "true" : "false");
      viewListBtn.classList.toggle("is-active", mode === "list");
      viewListBtn.setAttribute("aria-pressed", mode === "list" ? "true" : "false");
    }
    try {
      localStorage.setItem("portal-view-mode", mode);
    } catch (_e) {}
  }

  function getStatusDisplay(id) {
    const info = serviceHealthMap[id];
    if (!info) {
      return { dotClass: "is-checking", label: "확인 중" };
    }
    if (info.status === "online") {
      const ms = typeof info.latencyMs === "number" ? ` · ${info.latencyMs}ms` : "";
      return { dotClass: "is-online", label: `정상${ms}` };
    }
    if (info.status === "standby") {
      return { dotClass: "is-standby", label: "대기" };
    }
    return { dotClass: "is-offline", label: "오프라인" };
  }

  function renderCatalog() {
    if (!servicesListEl) return;

    const q = searchQuery.trim().toLowerCase();
    const filtered = services.filter((svc) => {
      const matchesGroup = activeFilter === "all" || svc.filterGroup === activeFilter;
      if (!matchesGroup) return false;
      if (!q) return true;
      const haystack = [
        svc.title,
        svc.category,
        svc.description,
        svc.path,
        ...(svc.tags || [])
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    // Sort pinned items to the front while preserving relative order
    const sorted = [...filtered].sort((a, b) => {
      const aPin = pinnedIds.indexOf(a.id);
      const bPin = pinnedIds.indexOf(b.id);
      if (aPin !== -1 && bPin !== -1) return aPin - bPin;
      if (aPin !== -1) return -1;
      if (bPin !== -1) return 1;
      return 0;
    });

    // Use asymmetric 4-column Bento Grid only in default "all" grid with no search/custom pins,
    // and uniform responsive grid when filtered/pinned so rows never leave awkward gaps.
    const useAsymmetricBento =
      viewMode === "grid" &&
      activeFilter === "all" &&
      !q &&
      pinnedIds.length === 0;

    servicesListEl.classList.toggle("is-uniform", !useAsymmetricBento && viewMode === "grid");

    if (countTextEl) {
      countTextEl.textContent = `${sorted.length}개`;
    }

    servicesListEl.innerHTML = "";
    visibleCards = [];
    selectedIndex = 0;

    if (sorted.length === 0) {
      const emptyBox = document.createElement("div");
      emptyBox.className = "empty-filter-state";

      const msg = document.createElement("p");
      msg.className = "empty-filter-text";
      msg.textContent = "조건과 일치하는 서비스가 없습니다.";

      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "ghost-btn";
      resetBtn.textContent = "필터 초기화";
      resetBtn.addEventListener("click", () => {
        activeFilter = "all";
        searchQuery = "";
        if (searchInputEl) searchInputEl.value = "";
        filterBtns.forEach((b) => {
          const isAll = b.dataset.filter === "all";
          b.classList.toggle("is-active", isAll);
          b.setAttribute("aria-selected", isAll ? "true" : "false");
        });
        renderCatalog();
      });

      emptyBox.appendChild(msg);
      emptyBox.appendChild(resetBtn);
      servicesListEl.appendChild(emptyBox);
      return;
    }

    const dailySet = getDailyVisitedSet();

    sorted.forEach((service, idx) => {
      const { fullUrl, displayPath } = resolveServiceUrls(service);
      const isPinned = pinnedIds.includes(service.id);
      const isFeatured = useAsymmetricBento && Boolean(service.featured);

      const card = document.createElement("a");
      card.href = fullUrl;
      card.target = "_blank";
      card.rel = "noopener noreferrer";
      card.className = `service-card${idx === 0 ? " is-selected" : ""}${isFeatured ? " is-featured" : ""}`;
      card.style.setProperty("--card-accent", service.accent || "#0071e3");
      card.style.setProperty("--card-accent-soft", service.accentSoft || "rgba(0, 113, 227, 0.14)");

      // Subtle bottom-right line-art watermark
      const watermark = document.createElement("div");
      watermark.className = "service-watermark";
      watermark.setAttribute("aria-hidden", "true");
      watermark.innerHTML = getServiceSvg(service.id).replace('width="24" height="24"', 'width="100%" height="100%"');

      const top = document.createElement("div");
      top.className = "service-card-top";

      const iconBox = document.createElement("div");
      iconBox.className = "squircle-icon";
      iconBox.style.background = `linear-gradient(135deg, ${service.accent || "#0071e3"} 0%, ${service.accentEnd || service.accent || "#0055c4"} 100%)`;
      iconBox.innerHTML = getServiceSvg(service.id);

      const topRight = document.createElement("div");
      topRight.className = "card-top-right";

      const statusBadge = document.createElement("span");
      statusBadge.className = "service-status-badge";
      const statusInfo = getStatusDisplay(service.id);
      const statusDot = document.createElement("span");
      statusDot.className = `live-dot ${statusInfo.dotClass}`;
      statusDot.setAttribute("aria-hidden", "true");
      const statusText = document.createElement("span");
      statusText.textContent = statusInfo.label;
      statusBadge.appendChild(statusDot);
      statusBadge.appendChild(statusText);

      const copyCardBtn = document.createElement("button");
      copyCardBtn.type = "button";
      copyCardBtn.className = "card-copy-btn";
      copyCardBtn.title = "링크 복사";
      copyCardBtn.setAttribute("aria-label", `${service.title} 링크 복사`);
      copyCardBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
      copyCardBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        copyToClipboard(fullUrl, `${service.title} 링크가 복사되었습니다.`);
      });

      const pinBtn = document.createElement("button");
      pinBtn.type = "button";
      pinBtn.className = `pin-btn${isPinned ? " is-pinned" : ""}`;
      pinBtn.title = isPinned ? "고정 해제" : "상단 고정";
      pinBtn.setAttribute("aria-label", isPinned ? `${service.title} 고정 해제` : `${service.title} 상단 고정`);
      pinBtn.setAttribute("aria-pressed", isPinned ? "true" : "false");
      pinBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="${isPinned ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
      pinBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pinnedIds.includes(service.id)) {
          pinnedIds = pinnedIds.filter((id) => id !== service.id);
          showToast(`${service.title} 고정을 해제했습니다.`);
        } else {
          pinnedIds = [service.id, ...pinnedIds];
          showToast(`${service.title}을(를) 상단에 고정했습니다.`);
        }
        savePinnedIds(pinnedIds);
        renderCatalog();
      });

      topRight.appendChild(statusBadge);
      topRight.appendChild(copyCardBtn);
      topRight.appendChild(pinBtn);

      top.appendChild(iconBox);
      top.appendChild(topRight);

      const body = document.createElement("div");
      body.className = "service-card-body";

      const titleRow = document.createElement("div");
      titleRow.className = "service-title-row";

      const title = document.createElement("h3");
      title.className = "service-name";
      title.textContent = service.title;
      titleRow.appendChild(title);

      if (service.daily && dailySet.has(service.id)) {
        const doneEl = document.createElement("span");
        doneEl.className = "daily-done-text";
        const cd = getKstMidnightCountdown();
        doneEl.textContent = cd ? `오늘 확인함 · ${cd} 후 초기화` : "오늘 확인함";
        titleRow.appendChild(doneEl);
      }

      const meta = document.createElement("div");
      meta.className = "service-meta-line";
      const metaParts = [isPinned ? "고정됨" : null, service.category, ...(service.tags || [])].filter(Boolean);
      meta.textContent = metaParts.join(" · ");

      const desc = document.createElement("p");
      desc.className = "service-desc";
      desc.textContent = service.description;

      body.appendChild(titleRow);
      body.appendChild(meta);
      body.appendChild(desc);

      const foot = document.createElement("div");
      foot.className = "service-card-foot";

      const pathSpan = document.createElement("span");
      pathSpan.className = "service-path";
      pathSpan.textContent = displayPath;

      const openCta = document.createElement("span");
      openCta.className = "service-open-cta";
      const footLabel = document.createElement("span");
      footLabel.textContent = "열기";
      const arrow = document.createElement("span");
      arrow.className = "service-card-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M7 7h10v10"/></svg>`;
      openCta.appendChild(footLabel);
      openCta.appendChild(arrow);

      foot.appendChild(pathSpan);
      foot.appendChild(openCta);

      card.appendChild(watermark);
      card.appendChild(top);
      card.appendChild(body);
      card.appendChild(foot);

      card.addEventListener("mouseenter", () => setSelectedCard(idx));
      card.addEventListener("focus", () => setSelectedCard(idx));
      card.addEventListener("click", () => {
        recordRecentVisit(service.id);
        if (service.daily) {
          markDailyVisited(service.id);
          setTimeout(renderCatalog, 200);
        }
      });

      servicesListEl.appendChild(card);
      visibleCards.push(card);
    });
  }

  async function fetchServiceStatuses(fresh = false) {
    try {
      const url = fresh ? "/api/services/status?fresh=1" : "/api/services/status";
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.services) {
        serviceHealthMap = data.services;
        const total = services.length;
        const onlineCount = services.filter((s) => serviceHealthMap[s.id]?.status === "online").length;
        if (healthSummaryBtn) {
          healthSummaryBtn.textContent = `· ${onlineCount}/${total} 정상 응답 ↻`;
        }
        renderCatalog();
        if (fresh) showToast("서비스 상태를 새로고침했습니다.");
      }
    } catch (_e) {}
  }

  if (healthSummaryBtn) {
    healthSummaryBtn.addEventListener("click", () => fetchServiceStatuses(true));
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter || "all";
      filterBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", active ? "true" : "false");
      });
      renderCatalog();
    });
  });

  if (searchInputEl) {
    searchInputEl.addEventListener("input", (e) => {
      searchQuery = e.target.value || "";
      renderCatalog();
    });
  }

  if (viewGridBtn) {
    viewGridBtn.addEventListener("click", () => {
      applyViewMode("grid");
      renderCatalog();
    });
  }
  if (viewListBtn) {
    viewListBtn.addEventListener("click", () => {
      applyViewMode("list");
      renderCatalog();
    });
  }

  if (toggleServicesBtn && consoleFrameEl) {
    toggleServicesBtn.addEventListener("click", () => {
      const collapsed = consoleFrameEl.classList.toggle("is-collapsed");
      toggleServicesBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      if (toggleBtnText) {
        toggleBtnText.textContent = collapsed ? "펼치기" : "접기";
      }
    });
  }

  applyViewMode(viewMode);
  renderRecentDock();
  renderCatalog();
  fetchServiceStatuses(false);
  setInterval(() => fetchServiceStatuses(false), 30000);

  // =========================================================================
  // 7. Command Palette (Ctrl+K / Cmd+K) & 4-Way Keyboard Navigation
  // =========================================================================
  const cmdModal = document.getElementById("command-modal");
  const cmdInput = document.getElementById("cmd-input");
  const cmdList = document.getElementById("cmd-list");
  const cmdClose = document.getElementById("command-modal-close");

  let cmdItems = [];
  let cmdActiveIndex = 0;

  function buildCommandItems(query) {
    const q = (query || "").trim().toLowerCase();
    const svcItems = services
      .filter((svc) => {
        if (!q) return true;
        return [svc.title, svc.category, svc.description, svc.path, ...(svc.tags || [])]
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .map((svc) => {
        const { fullUrl, displayPath } = resolveServiceUrls(svc);
        return {
          group: "서비스",
          title: svc.title,
          desc: svc.description,
          meta: displayPath,
          color: svc.accent || "var(--accent)",
          run: () => {
            recordRecentVisit(svc.id);
            if (svc.daily) markDailyVisited(svc.id);
            window.open(fullUrl, "_blank", "noopener,noreferrer");
            closeCommandModal();
          }
        };
      });

    const actions = [
      {
        group: "빠른 작업",
        title: "라이트 / 다크 테마 전환",
        desc: "포탈 및 하위 서비스 공통 테마를 변경합니다",
        meta: "테마",
        color: "#0071E3",
        run: () => {
          if (themeBtn) themeBtn.click();
          closeCommandModal();
        }
      },
      {
        group: "빠른 작업",
        title: "포털 주소 복사",
        desc: config.domainUrl || window.location.origin + "/",
        meta: "복사",
        color: "#0D9488",
        run: () => {
          copyToClipboard(config.domainUrl || window.location.origin + "/", "포털 주소가 클립보드에 복사되었습니다.");
          closeCommandModal();
        }
      },
      {
        group: "빠른 작업",
        title: "마인크래프트 서버 정보 열기",
        desc: "버전, 접속 인원, 응답 속도 및 주소 복사",
        meta: "MC",
        color: "#16A34A",
        run: () => {
          closeCommandModal();
          openMcModal();
        }
      },
      {
        group: "빠른 작업",
        title: "서비스 상태 새로고침",
        desc: "모든 컨테이너 헬스체크를 즉시 다시 실행합니다",
        meta: "진단",
        color: "#D97706",
        run: () => {
          closeCommandModal();
          fetchServiceStatuses(true);
        }
      },
      {
        group: "빠른 작업",
        title: "방명록으로 이동",
        desc: "방명록 작성 및 목록 섹션으로 스크롤",
        meta: "#guestbook",
        color: "#6D28D9",
        run: () => {
          closeCommandModal();
          const el = document.getElementById("guestbook");
          if (el) el.scrollIntoView({ behavior: "smooth" });
        }
      }
    ].filter((act) => {
      if (!q) return true;
      return `${act.title} ${act.desc} ${act.meta}`.toLowerCase().includes(q);
    });

    return [...svcItems, ...actions];
  }

  function renderCommandList() {
    if (!cmdList) return;
    cmdItems = buildCommandItems(cmdInput ? cmdInput.value : "");
    cmdActiveIndex = 0;
    cmdList.innerHTML = "";

    if (cmdItems.length === 0) {
      const empty = document.createElement("div");
      empty.className = "cmd-empty";
      empty.textContent = "일치하는 서비스나 작업이 없습니다.";
      cmdList.appendChild(empty);
      return;
    }

    let lastGroup = "";
    cmdItems.forEach((item, idx) => {
      if (item.group !== lastGroup) {
        lastGroup = item.group;
        const gLabel = document.createElement("div");
        gLabel.className = "cmd-group-label";
        gLabel.textContent = item.group;
        cmdList.appendChild(gLabel);
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cmd-item${idx === 0 ? " is-active" : ""}`;
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", idx === 0 ? "true" : "false");

      const main = document.createElement("div");
      main.className = "cmd-item-main";
      const dot = document.createElement("span");
      dot.className = "cmd-item-dot";
      dot.style.backgroundColor = item.color;
      const textWrap = document.createElement("div");
      textWrap.className = "cmd-item-text";
      const title = document.createElement("span");
      title.className = "cmd-item-title";
      title.textContent = item.title;
      const desc = document.createElement("span");
      desc.className = "cmd-item-desc";
      desc.textContent = item.desc;
      textWrap.appendChild(title);
      textWrap.appendChild(desc);
      main.appendChild(dot);
      main.appendChild(textWrap);

      const meta = document.createElement("span");
      meta.className = "cmd-item-meta";
      meta.textContent = item.meta;

      btn.appendChild(main);
      btn.appendChild(meta);

      btn.addEventListener("mouseenter", () => setCmdActive(idx));
      btn.addEventListener("click", () => item.run());
      cmdList.appendChild(btn);
    });
  }

  function setCmdActive(index) {
    if (!cmdList || cmdItems.length === 0) return;
    cmdActiveIndex = (index + cmdItems.length) % cmdItems.length;
    const nodes = cmdList.querySelectorAll(".cmd-item");
    nodes.forEach((node, idx) => {
      const active = idx === cmdActiveIndex;
      node.classList.toggle("is-active", active);
      node.setAttribute("aria-selected", active ? "true" : "false");
      if (active) node.scrollIntoView({ block: "nearest" });
    });
  }

  function openCommandModal() {
    if (!cmdModal) return;
    if (cmdInput) cmdInput.value = "";
    renderCommandList();
    cmdModal.hidden = false;
    setTimeout(() => {
      if (cmdInput) cmdInput.focus();
    }, 15);
  }

  function closeCommandModal() {
    if (!cmdModal) return;
    cmdModal.hidden = true;
  }

  if (cmdClose) cmdClose.addEventListener("click", closeCommandModal);
  if (cmdModal) {
    cmdModal.addEventListener("click", (e) => {
      if (e.target === cmdModal) closeCommandModal();
    });
  }
  if (cmdInput) {
    cmdInput.addEventListener("input", renderCommandList);
  }

  function moveSelectionVertically(direction) {
    if (visibleCards.length <= 1) return;
    const currRect = visibleCards[selectedIndex].getBoundingClientRect();
    const currCx = currRect.left + currRect.width / 2;
    const currCy = currRect.top + currRect.height / 2;

    let bestIdx = -1;
    let bestRowDist = Infinity;
    let bestColDist = Infinity;

    visibleCards.forEach((card, idx) => {
      if (idx === selectedIndex) return;
      const r = card.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dy = cy - currCy;
      const isTargetDir = direction > 0 ? dy > 16 : dy < -16;
      if (!isTargetDir) return;

      const absDy = Math.abs(dy);
      const absDx = Math.abs(cx - currCx);
      if (absDy < bestRowDist - 12 || (Math.abs(absDy - bestRowDist) <= 12 && absDx < bestColDist)) {
        bestRowDist = absDy;
        bestColDist = absDx;
        bestIdx = idx;
      }
    });

    if (bestIdx !== -1) {
      setSelectedCard(bestIdx);
      visibleCards[selectedIndex].scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  document.addEventListener("keydown", (e) => {
    const deleteModal = document.getElementById("delete-modal");
    const isDeleteOpen = deleteModal && !deleteModal.hidden;
    const isIosOpen = iosModal && !iosModal.hidden;
    const isCmdOpen = cmdModal && !cmdModal.hidden;
    const isMcOpen = mcModal && !mcModal.hidden;

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (isCmdOpen) {
        closeCommandModal();
      } else if (!isDeleteOpen && !isIosOpen && !isMcOpen) {
        openCommandModal();
      }
      return;
    }

    if (e.key === "Escape") {
      if (isCmdOpen) {
        closeCommandModal();
        return;
      }
      if (isMcOpen) {
        closeMcModal();
        return;
      }
      if (isDeleteOpen) {
        closeDeleteModal();
        return;
      }
      if (isIosOpen) {
        iosModal.hidden = true;
        return;
      }
      if (document.activeElement === searchInputEl && searchInputEl.value) {
        searchInputEl.value = "";
        searchQuery = "";
        renderCatalog();
      } else if (document.activeElement === searchInputEl) {
        searchInputEl.blur();
      }
      return;
    }

    if (isCmdOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setCmdActive(cmdActiveIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setCmdActive(cmdActiveIndex - 1);
      } else if (e.key === "Enter" && cmdItems[cmdActiveIndex]) {
        e.preventDefault();
        cmdItems[cmdActiveIndex].run();
      }
      return;
    }

    if (isDeleteOpen || isIosOpen || isMcOpen) return;

    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const isTyping = tag === "INPUT" || tag === "TEXTAREA";

    if (e.key === "/" && !isTyping) {
      if (searchInputEl) {
        e.preventDefault();
        searchInputEl.focus();
      }
      return;
    }

    if (isTyping || visibleCards.length === 0) return;

    if (e.key === "ArrowRight") {
      e.preventDefault();
      setSelectedCard(selectedIndex + 1);
      visibleCards[selectedIndex].scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSelectedCard(selectedIndex - 1);
      visibleCards[selectedIndex].scrollIntoView({ behavior: "smooth", block: "nearest" });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      moveSelectionVertically(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveSelectionVertically(-1);
    } else if (e.key === "Enter" && tag !== "A" && tag !== "BUTTON") {
      const targetCard = visibleCards[selectedIndex];
      if (targetCard) {
        targetCard.click();
      }
    }
  });

  // =========================================================================
  // 8. Guestbook System (/api/guestbook + Reactions + Accessible Modal)
  // =========================================================================
  const gbForm = document.getElementById("guestbook-form");
  const gbNickname = document.getElementById("gb-nickname");
  const gbPassword = document.getElementById("gb-password");
  const gbMessage = document.getElementById("gb-message");
  const gbCharCount = document.getElementById("gb-char-count");
  const gbSubmitBtn = document.getElementById("gb-submit-btn");
  const gbList = document.getElementById("guestbook-list");
  const gbCountText = document.getElementById("guestbook-count-text");

  const deleteModal = document.getElementById("delete-modal");
  const deleteModalDesc = document.getElementById("delete-modal-desc");
  const deleteModalForm = document.getElementById("delete-modal-form");
  const deleteModalPassword = document.getElementById("delete-modal-password");
  const deleteModalError = document.getElementById("delete-modal-error");
  const deleteModalCancel = document.getElementById("delete-modal-cancel");
  const deleteModalClose = document.getElementById("delete-modal-close");

  const REACTIONS = ["👍", "❤️", "🎮"];
  const GB_NICKNAME_KEY = "portal-gb-nickname";
  const GB_REACTED_KEY = "portal-gb-reacted";
  let guestbookEntries = [];
  let guestbookVisibleCount = 8;
  let pendingDeleteId = null;

  try {
    const savedNick = localStorage.getItem(GB_NICKNAME_KEY);
    if (savedNick && gbNickname && !gbNickname.value) {
      gbNickname.value = savedNick;
    }
  } catch (_e) {}

  function loadReactedSet() {
    try {
      const arr = JSON.parse(localStorage.getItem(GB_REACTED_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_e) {
      return new Set();
    }
  }

  let reactedSet = loadReactedSet();

  function saveReactedSet() {
    try {
      localStorage.setItem(GB_REACTED_KEY, JSON.stringify(Array.from(reactedSet).slice(-200)));
    } catch (_e) {}
  }

  function formatRelativeKst(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return "";
    const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/);
    if (!m) return dateStr;
    const isoKst = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+09:00`;
    const ts = Date.parse(isoKst);
    if (Number.isNaN(ts)) return dateStr;
    const diffMs = Date.now() - ts;
    if (diffMs < 0) return dateStr;
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 1) return "방금 전";
    if (diffMin < 60) return `${diffMin}분 전`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}시간 전`;
    const todayKey = getKstTodayKey();
    const yest = new Date(Date.now() - 86_400_000);
    const yestKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(yest);
    const entryKey = `${m[1]}-${m[2]}-${m[3]}`;
    if (entryKey === yestKey && todayKey !== entryKey) {
      return `어제 ${m[4]}:${m[5]}`;
    }
    return dateStr;
  }

  if (gbMessage && gbCharCount) {
    gbMessage.addEventListener("input", () => {
      gbCharCount.textContent = `${gbMessage.value.length} / 200`;
    });
  }

  function renderGuestbookSkeleton() {
    if (!gbList) return;
    gbList.innerHTML = "";
    for (let i = 0; i < 3; i += 1) {
      const row = document.createElement("div");
      row.className = "gb-skeleton-row";
      row.innerHTML = `
        <div class="gb-skeleton-box" style="width:38px;height:38px;border-radius:12px;flex-shrink:0;"></div>
        <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
          <div class="gb-skeleton-box" style="width:140px;height:14px;"></div>
          <div class="gb-skeleton-box" style="width:85%;height:14px;"></div>
        </div>
      `;
      gbList.appendChild(row);
    }
  }

  function renderGuestbookError() {
    if (!gbList) return;
    gbList.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "gb-empty-state";

    const text = document.createElement("p");
    text.textContent = "방명록을 불러오지 못했습니다.";

    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "ghost-btn";
    retry.style.marginTop = "12px";
    retry.textContent = "다시 불러오기";
    retry.addEventListener("click", fetchGuestbook);

    wrap.appendChild(text);
    wrap.appendChild(retry);
    gbList.appendChild(wrap);
  }

  async function reactToEntry(entryId, emoji) {
    const key = `${entryId}:${emoji}`;
    const alreadyReacted = reactedSet.has(key);
    const action = alreadyReacted ? "remove" : "add";
    try {
      const res = await fetch(`/api/guestbook/${entryId}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji, action })
      });
      if (!res.ok) return;
      if (alreadyReacted) reactedSet.delete(key);
      else reactedSet.add(key);
      saveReactedSet();
      const data = await res.json();
      guestbookEntries = Array.isArray(data.entries) ? data.entries : [];
      renderGuestbook();
    } catch (_e) {}
  }

  function renderGuestbook() {
    if (!gbList) return;
    gbList.innerHTML = "";

    if (gbCountText) {
      gbCountText.textContent = `${guestbookEntries.length}개`;
    }

    if (guestbookEntries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "gb-empty-state";
      empty.textContent = "아직 작성된 방명록이 없습니다. 첫 번째 메시지를 남겨보세요.";
      gbList.appendChild(empty);
      return;
    }

    const visibleEntries = guestbookEntries.slice(0, guestbookVisibleCount);
    visibleEntries.forEach((entry) => {
      const row = document.createElement("article");
      row.className = "gb-row";

      const avatar = document.createElement("div");
      avatar.className = "gb-avatar";
      avatar.textContent = (entry.nickname || "?").trim().substring(0, 1).toUpperCase();

      const content = document.createElement("div");
      content.className = "gb-content";

      const metaRow = document.createElement("div");
      metaRow.className = "gb-meta-row";

      const authorWrap = document.createElement("div");
      authorWrap.className = "gb-author-wrap";

      const authorName = document.createElement("span");
      authorName.className = "gb-author";
      authorName.textContent = entry.nickname || "익명";

      const createdDate = document.createElement("time");
      createdDate.className = "gb-date";
      createdDate.textContent = formatRelativeKst(entry.date || "");
      createdDate.title = entry.date || "";

      authorWrap.appendChild(authorName);
      authorWrap.appendChild(createdDate);

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "gb-delete-btn";
      deleteBtn.textContent = "삭제";
      deleteBtn.addEventListener("click", () => openDeleteModal(entry));

      metaRow.appendChild(authorWrap);
      metaRow.appendChild(deleteBtn);

      const messageEl = document.createElement("p");
      messageEl.className = "gb-message";
      messageEl.textContent = entry.message || "";

      const reactionsRow = document.createElement("div");
      reactionsRow.className = "gb-reactions";
      REACTIONS.forEach((emoji) => {
        const count = Number(entry.reactions?.[emoji] || 0);
        const isReacted = reactedSet.has(`${entry.id}:${emoji}`);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `gb-react-btn${isReacted ? " is-reacted" : ""}`;
        btn.textContent = count > 0 ? `${emoji} ${count}` : emoji;
        btn.setAttribute("aria-label", `${emoji} 반응 ${isReacted ? "취소" : "남기기"}`);
        btn.setAttribute("aria-pressed", isReacted ? "true" : "false");
        btn.addEventListener("click", () => reactToEntry(entry.id, emoji));
        reactionsRow.appendChild(btn);
      });

      content.appendChild(metaRow);
      content.appendChild(messageEl);
      content.appendChild(reactionsRow);

      row.appendChild(avatar);
      row.appendChild(content);
      gbList.appendChild(row);
    });

    const remaining = guestbookEntries.length - visibleEntries.length;
    if (remaining > 0) {
      const moreWrap = document.createElement("div");
      moreWrap.className = "gb-load-more-wrap";
      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "gb-load-more-btn";
      moreBtn.textContent = `더 보기 (${remaining}개 남음)`;
      moreBtn.addEventListener("click", () => {
        guestbookVisibleCount += 8;
        renderGuestbook();
      });
      moreWrap.appendChild(moreBtn);
      gbList.appendChild(moreWrap);
    }
  }

  async function fetchGuestbook() {
    renderGuestbookSkeleton();
    try {
      const res = await fetch("/api/guestbook");
      if (!res.ok) throw new Error("API error");
      const data = await res.json();
      guestbookEntries = Array.isArray(data.entries) ? data.entries : [];
      renderGuestbook();
    } catch (_e) {
      renderGuestbookError();
    }
  }

  async function addGuestbook(nickname, password, message) {
    const res = await fetch("/api/guestbook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname, password, message })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "등록에 실패했습니다.");
    }
    const data = await res.json();
    guestbookEntries = Array.isArray(data.entries) ? data.entries : [];
    renderGuestbook();
  }

  function openDeleteModal(entry) {
    if (!deleteModal) return;
    pendingDeleteId = entry.id;
    if (deleteModalDesc) {
      deleteModalDesc.textContent = `[${entry.nickname}] 님의 방명록을 삭제하려면 작성 시 설정한 비밀번호를 입력하세요.`;
    }
    if (deleteModalPassword) {
      deleteModalPassword.value = "";
    }
    if (deleteModalError) {
      deleteModalError.hidden = true;
      deleteModalError.textContent = "";
    }
    deleteModal.hidden = false;
    setTimeout(() => {
      if (deleteModalPassword) deleteModalPassword.focus();
    }, 20);
  }

  function closeDeleteModal() {
    if (!deleteModal) return;
    deleteModal.hidden = true;
    pendingDeleteId = null;
  }

  if (deleteModalCancel) deleteModalCancel.addEventListener("click", closeDeleteModal);
  if (deleteModalClose) deleteModalClose.addEventListener("click", closeDeleteModal);
  if (deleteModal) {
    deleteModal.addEventListener("click", (e) => {
      if (e.target === deleteModal) closeDeleteModal();
    });
  }

  if (deleteModalForm) {
    deleteModalForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (pendingDeleteId === null || !deleteModalPassword) return;
      const password = deleteModalPassword.value.trim();
      if (!password) return;

      try {
        const res = await fetch(`/api/guestbook/${pendingDeleteId}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (deleteModalError) {
            deleteModalError.textContent = data.error || "비밀번호가 일치하지 않습니다.";
            deleteModalError.hidden = false;
          }
          return;
        }
        guestbookEntries = Array.isArray(data.entries) ? data.entries : [];
        renderGuestbook();
        closeDeleteModal();
        showToast("방명록이 삭제되었습니다.");
      } catch (_err) {
        if (deleteModalError) {
          deleteModalError.textContent = "삭제 요청 중 오류가 발생했습니다.";
          deleteModalError.hidden = false;
        }
      }
    });
  }

  if (gbForm) {
    gbForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nickname = gbNickname ? gbNickname.value.trim() : "";
      const password = gbPassword ? gbPassword.value.trim() : "";
      const message = gbMessage ? gbMessage.value.trim() : "";
      if (!nickname || !password || !message) return;

      if (gbSubmitBtn) {
        gbSubmitBtn.disabled = true;
        gbSubmitBtn.textContent = "등록 중...";
      }

      try {
        await addGuestbook(nickname, password, message);
        try { localStorage.setItem(GB_NICKNAME_KEY, nickname); } catch (_e) {}
        if (gbMessage) gbMessage.value = "";
        if (gbPassword) gbPassword.value = "";
        if (gbCharCount) gbCharCount.textContent = "0 / 200";
        showToast("방명록이 등록되었습니다.");
      } catch (err) {
        showToast(err.message || "방명록 등록 중 오류가 발생했습니다.");
      } finally {
        if (gbSubmitBtn) {
          gbSubmitBtn.disabled = false;
          gbSubmitBtn.textContent = "등록하기";
        }
      }
    });
  }

  fetchGuestbook();
});
