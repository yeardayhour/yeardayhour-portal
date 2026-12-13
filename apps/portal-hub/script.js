document.addEventListener("DOMContentLoaded", () => {
  const config = window.PORTAL_CONFIG || { services: [] };
  const services = Array.isArray(config.services) ? config.services : [];

  // =========================================================================
  // 1. Custom Crisp SVG Service Icons
  // =========================================================================
  const SERVICE_SVGS = {
    champdle: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/><path d="M14.5 6.5L18 3h3v3l-3.5 3.5"/><path d="M5 14l4 4"/><path d="M7 17l-3 3"/></svg>`,
    pokemantle: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h6"/><path d="M15 12h6"/><circle cx="12" cy="12" r="3"/></svg>`,
    strike: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.1" fill="currentColor"/></svg>`,
    onecard: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="13" height="17" rx="2.5"/><path d="M4 7v12a2 2 0 0 0 2 2h9"/><path d="M13.5 9.5l2 2.5-2 2.5-2-2.5z"/></svg>`,
    youtubesynk: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="3.5"/><polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none"/></svg>`,
    lolsearch: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/><path d="M11 8v6M8 11h6"/></svg>`,
    kakaolol: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`,
    "fastapi-lab": `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2"/></svg>`,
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

  // =========================================================================
  // 2. Toast Notification (No window.alert)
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
    }, 2600);
  }

  // =========================================================================
  // 3. Theme Switch (Light / Dark) & KST Clock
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

  // Copy Portal Link
  const copyBtn = document.getElementById("copy-portal-btn");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      const shareUrl = config.domainUrl || window.location.origin + "/";
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(shareUrl);
        } else {
          const temp = document.createElement("textarea");
          temp.value = shareUrl;
          temp.setAttribute("readonly", "");
          temp.style.position = "fixed";
          temp.style.opacity = "0";
          document.body.appendChild(temp);
          temp.select();
          document.execCommand("copy");
          document.body.removeChild(temp);
        }
        showToast("포털 주소가 클립보드에 복사되었습니다.");
      } catch (_e) {
        showToast(shareUrl);
      }
    });
  }

  // =========================================================================
  // 4. Live Active Visitors Presence (/api/presence)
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

  // =========================================================================
  // 5. Unified Switch Console + Apple Bento Catalog
  // =========================================================================
  const consoleFrameEl = document.getElementById("services-console-frame");
  const servicesListEl = document.getElementById("services-list");
  const countTextEl = document.getElementById("service-count-text");
  const searchInputEl = document.getElementById("service-search");
  const filterBtns = document.querySelectorAll(".segmented-control[role='tablist'] .segment-btn");
  const viewGridBtn = document.getElementById("view-grid-btn");
  const viewListBtn = document.getElementById("view-list-btn");
  const toggleServicesBtn = document.getElementById("toggle-services-btn");
  const toggleBtnText = document.getElementById("toggle-btn-text");

  let activeFilter = "all";
  let searchQuery = "";
  let viewMode = "grid";
  let selectedIndex = 0;
  let visibleCards = [];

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

    if (countTextEl) {
      countTextEl.textContent = `${filtered.length}개`;
    }

    servicesListEl.innerHTML = "";
    visibleCards = [];
    selectedIndex = 0;

    if (filtered.length === 0) {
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

    filtered.forEach((service, idx) => {
      const { fullUrl, displayPath } = resolveServiceUrls(service);
      const card = document.createElement("a");
      card.href = fullUrl;
      card.target = "_blank";
      card.rel = "noopener noreferrer";
      card.className = `service-card${idx === 0 ? " is-selected" : ""}`;

      const top = document.createElement("div");
      top.className = "service-card-top";

      const iconBox = document.createElement("div");
      iconBox.className = "squircle-icon";
      iconBox.style.backgroundColor = service.accent || "#0071e3";
      iconBox.innerHTML = getServiceSvg(service.id);

      const pathSpan = document.createElement("span");
      pathSpan.className = "service-path";
      pathSpan.textContent = displayPath;

      top.appendChild(iconBox);
      top.appendChild(pathSpan);

      const body = document.createElement("div");
      body.className = "service-card-body";

      const title = document.createElement("h3");
      title.className = "service-name";
      title.textContent = service.title;

      const meta = document.createElement("div");
      meta.className = "service-meta-line";
      meta.textContent = [service.category, ...(service.tags || [])].filter(Boolean).join(" · ");

      const desc = document.createElement("p");
      desc.className = "service-desc";
      desc.textContent = service.description;

      body.appendChild(title);
      body.appendChild(meta);
      body.appendChild(desc);

      const foot = document.createElement("div");
      foot.className = "service-card-foot";

      const footLabel = document.createElement("span");
      footLabel.textContent = "열기";

      const arrow = document.createElement("span");
      arrow.className = "service-card-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M7 7h10v10"/></svg>`;

      foot.appendChild(footLabel);
      foot.appendChild(arrow);

      card.appendChild(top);
      card.appendChild(body);
      card.appendChild(foot);

      card.addEventListener("mouseenter", () => setSelectedCard(idx));
      card.addEventListener("focus", () => setSelectedCard(idx));

      servicesListEl.appendChild(card);
      visibleCards.push(card);
    });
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
    viewGridBtn.addEventListener("click", () => applyViewMode("grid"));
  }
  if (viewListBtn) {
    viewListBtn.addEventListener("click", () => applyViewMode("list"));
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
  renderCatalog();

  // =========================================================================
  // 6. Keyboard Navigation (Switch Arrow Launcher + / Search)
  // =========================================================================
  document.addEventListener("keydown", (e) => {
    const deleteModal = document.getElementById("delete-modal");
    const isModalOpen = deleteModal && !deleteModal.hidden;

    if (e.key === "Escape") {
      if (isModalOpen) {
        closeDeleteModal();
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

    if (isModalOpen) return;

    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const isTyping = tag === "INPUT" || tag === "TEXTAREA";

    if ((e.key === "/" && !isTyping) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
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
    } else if (e.key === "Enter" && tag !== "A" && tag !== "BUTTON") {
      const targetCard = visibleCards[selectedIndex];
      if (targetCard) {
        targetCard.click();
      }
    }
  });

  // =========================================================================
  // 7. Guestbook System (/api/guestbook + Accessible Modal)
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

  let guestbookEntries = [];
  let pendingDeleteId = null;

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

    guestbookEntries.forEach((entry) => {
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
      createdDate.textContent = entry.date || "";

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

      content.appendChild(metaRow);
      content.appendChild(messageEl);

      row.appendChild(avatar);
      row.appendChild(content);
      gbList.appendChild(row);
    });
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
