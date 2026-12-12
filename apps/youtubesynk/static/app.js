/**
 * YouTube Synk - High Precision Watch Party Client Engine
 * YouTube IFrame API + WebSocket Real-time Sync + Interactive Chat
 */

(function () {
  const AVATAR_COLORS = [
    "#f43f5e", "#fb7185", "#38bdf8", "#0284c7", 
    "#34d399", "#10b981", "#c084fc", "#a855f7", 
    "#fbbf24", "#f97316", "#e879f9", "#06b6d4"
  ];

  function getRandomColor() {
    return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  }

  // Detect Subpath
  const isSubpath = window.location.pathname.startsWith("/youtubesynk");
  const apiBase = isSubpath ? "/youtubesynk" : "";

  // Global State
  const state = {
    userId: localStorage.getItem("yt_synk_uid") || "u_" + Math.random().toString(36).substring(2, 8),
    nickname: localStorage.getItem("yt_synk_nick") || "",
    avatarColor: localStorage.getItem("yt_synk_color") || getRandomColor(),
    roomId: null,
    roomName: "",
    isHost: false,
    hostOnlyControl: false,
    
    // Playback Sync State
    currentVideo: null,
    playbackState: "paused", // "playing", "paused", "ended", "buffering"
    serverTimeAnchor: 0,
    serverTimestampAnchor: 0,
    playbackRate: 1.0,
    
    // Flags
    isPlayerReady: false,
    isExternalUpdate: false,
    isSeeking: false,
    ambientGlowEnabled: true,
    
    // Collections
    playlist: [],
    members: []
  };

  localStorage.setItem("yt_synk_uid", state.userId);

  // YouTube Player Instance
  let ytPlayer = null;
  let socket = null;
  let syncInterval = null;
  let progressInterval = null;
  let heartbeatInterval = null;

  // DOM Elements Map
  const el = {};

  function initElements() {
    el.ambientGlow = document.getElementById("ambient-glow");
    el.lobbyContainer = document.getElementById("lobby-container");
    el.partyContainer = document.getElementById("party-container");
    el.roomPill = document.getElementById("room-pill");
    el.headerRoomName = document.getElementById("header-room-name");
    el.headerRoomId = document.getElementById("header-room-id");
    el.btnCopyInvite = document.getElementById("btn-copy-invite");
    el.btnSwitchRoom = document.getElementById("btn-switch-room");
    el.myAvatar = document.getElementById("my-avatar");
    el.myNickname = document.getElementById("my-nickname");

    // Player Elements
    el.playerPlaceholder = document.getElementById("player-placeholder");
    el.syncDriftToast = document.getElementById("sync-drift-toast");
    el.videoTitle = document.getElementById("video-title");
    el.videoChannel = document.getElementById("video-channel");
    el.videoAddedBy = document.getElementById("video-added-by");
    el.btnSyncNow = document.getElementById("btn-sync-now");
    el.btnToggleAmbient = document.getElementById("btn-toggle-ambient");
    el.btnCtrlPlay = document.getElementById("btn-ctrl-play");
    el.iconCtrlPlay = document.getElementById("icon-ctrl-play");
    el.btnCtrlNext = document.getElementById("btn-ctrl-next");
    el.timeCurrent = document.getElementById("time-current");
    el.timeDuration = document.getElementById("time-duration");
    el.timelineSlider = document.getElementById("timeline-slider");
    el.timelineProgressFill = document.getElementById("timeline-progress-fill");
    el.speedSelect = document.getElementById("speed-select");
    el.qualitySelect = document.getElementById("quality-select");
    el.btnFullscreen = document.getElementById("btn-fullscreen");
    el.iconFullscreen = document.getElementById("icon-fullscreen");
    el.playerStageCard = document.querySelector(".player-stage-card");
    el.btnToggleHostLock = document.getElementById("btn-toggle-host-lock");
    el.iconHostLock = document.getElementById("icon-host-lock");
    el.textHostLock = document.getElementById("text-host-lock");

    // Add Video
    el.videoInputForm = document.getElementById("video-input-form");
    el.inputVideoUrl = document.getElementById("input-video-url");
    el.btnClearInput = document.getElementById("btn-clear-input");
    el.btnAddToQueue = document.getElementById("btn-add-to-queue");
    el.btnPlayImmediately = document.getElementById("btn-play-immediately");
    el.btnOpenAddDialog = document.getElementById("btn-open-add-dialog");
    el.curatedGrid = document.getElementById("curated-grid");

    // Tabs & Sidebar
    el.tabBtns = document.querySelectorAll(".tab-btn");
    el.tabContents = document.querySelectorAll(".tab-content");
    el.chatMessagesContainer = document.getElementById("chat-messages-container");
    el.chatInputForm = document.getElementById("chat-input-form");
    el.chatInputText = document.getElementById("chat-input-text");
    el.emojiBtns = document.querySelectorAll(".emoji-btn");
    el.queueSummaryText = document.getElementById("queue-summary-text");
    el.queueListContainer = document.getElementById("queue-list-container");
    el.emptyQueueNotice = document.getElementById("empty-queue-notice");
    el.queueCountBadge = document.getElementById("queue-count-badge");
    el.membersCountBadge = document.getElementById("members-count-badge");
    el.membersListContainer = document.getElementById("members-list-container");
    el.membersOnlineTitle = document.getElementById("members-online-title");
    el.btnInviteCopySide = document.getElementById("btn-invite-copy-side");
    el.btnNextInQueue = document.getElementById("btn-next-in-queue");

    // Lobby Elements
    el.lobbyNickname = document.getElementById("lobby-nickname");
    el.avatarColorPreview = document.getElementById("avatar-color-preview");
    el.btnRandomColor = document.getElementById("btn-random-color");
    el.tabBtnCreateRoom = document.getElementById("tab-btn-create-room");
    el.tabBtnJoinRoom = document.getElementById("tab-btn-join-room");
    el.formCreateRoom = document.getElementById("form-create-room");
    el.formJoinRoom = document.getElementById("form-join-room");
    el.newRoomName = document.getElementById("new-room-name");
    el.newRoomVideo = document.getElementById("new-room-video");
    el.joinRoomId = document.getElementById("join-room-id");
    el.publicRoomsList = document.getElementById("public-rooms-list");
    el.btnRefreshRooms = document.getElementById("btn-refresh-rooms");
    el.iconRefreshRooms = document.getElementById("icon-refresh-rooms");

    // Global
    el.reactionsLayer = document.getElementById("reactions-layer");
    el.toastContainer = document.getElementById("toast-container");
  }

  // ==========================================================================
  // Helper Functions
  // ==========================================================================
  function showToast(message, type = "normal") {
    const container = el.toastContainer || document.getElementById("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast-item ${type}`;
    toast.innerText = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(10px)";
      setTimeout(() => toast.remove(), 300);
    }, 3200);
  }

  function formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0) return "00:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  function extractYouTubeId(urlOrId) {
    if (!urlOrId) return null;
    const clean = urlOrId.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean;
    const match = clean.match(/(?:v=|\/|youtu\.be\/|embed\/|shorts\/)([0-9A-Za-z_-]{11})/);
    return match ? match[1] : null;
  }

  function getCalculatedServerTime() {
    if (state.playbackState === "playing") {
      const nowSec = Date.now() / 1000;
      const elapsed = (nowSec - state.serverTimestampAnchor) * state.playbackRate;
      return Math.max(0, state.serverTimeAnchor + elapsed);
    }
    return state.serverTimeAnchor;
  }

  function updateAmbientBacklight(color) {
    if (!state.ambientGlowEnabled || !el.ambientGlow) return;
    if (color) {
      el.ambientGlow.style.background = `radial-gradient(circle, ${color} 0%, rgba(56, 189, 248, 0.06) 50%, transparent 70%)`;
    }
  }

  // ==========================================================================
  // YouTube IFrame API Initialization
  // ==========================================================================
  window.onYouTubeIframeAPIReady = function () {
    const playerDiv = document.getElementById("youtube-player");
    if (!playerDiv) return;

    ytPlayer = new YT.Player('youtube-player', {
      height: '100%',
      width: '100%',
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 0,
        enablejsapi: 1,
        modestbranding: 1,
        rel: 0,
        iv_load_policy: 3,
        origin: window.location.origin
      },
      events: {
        onReady: onPlayerReady,
        onStateChange: onPlayerStateChange,
        onError: onPlayerError
      }
    });
  };

  function onPlayerReady(event) {
    state.isPlayerReady = true;
    console.log("[YouTube API] Player is Ready");

    if (state.currentVideo) {
      loadVideoInPlayer(state.currentVideo.videoId, state.serverTimeAnchor, state.playbackState === "playing");
    }

    startProgressTracker();
  }

  function onPlayerStateChange(event) {
    if (state.isExternalUpdate) return;

    const currentT = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
    const rate = ytPlayer.getPlaybackRate ? ytPlayer.getPlaybackRate() : 1.0;

    if (event.data === YT.PlayerState.PLAYING) {
      if (state.playbackState !== "playing") {
        sendWsMessage({
          type: "playback_change",
          state: "playing",
          currentTime: currentT,
          playbackRate: rate
        });
      }
    } else if (event.data === YT.PlayerState.PAUSED) {
      if (state.playbackState !== "paused") {
        sendWsMessage({
          type: "playback_change",
          state: "paused",
          currentTime: currentT,
          playbackRate: rate
        });
      }
    } else if (event.data === YT.PlayerState.ENDED) {
      sendWsMessage({ type: "play_next" });
    }
  }

  function onPlayerError(event) {
    console.warn("[YouTube API Error]", event.data);
    showToast("영상을 재생할 수 없습니다 (비공개 또는 임베드 제한)", "warning");
  }

  function loadVideoInPlayer(videoId, startSeconds = 0, shouldPlay = true) {
    if (!state.isPlayerReady || !ytPlayer || !ytPlayer.loadVideoById) return;

    state.isExternalUpdate = true;
    if (el.playerPlaceholder) el.playerPlaceholder.style.display = "none";

    ytPlayer.loadVideoById({
      videoId: videoId,
      startSeconds: startSeconds
    });

    if (shouldPlay) {
      ytPlayer.playVideo();
      updatePlayButtonUI(true);
    } else {
      ytPlayer.pauseVideo();
      updatePlayButtonUI(false);
    }

    if (ytPlayer.setPlaybackRate && state.playbackRate) {
      ytPlayer.setPlaybackRate(state.playbackRate);
    }

    setTimeout(() => {
      state.isExternalUpdate = false;
    }, 800);
  }

  function updatePlayButtonUI(isPlaying) {
    if (el.iconCtrlPlay) {
      el.iconCtrlPlay.className = isPlaying ? "ph-fill ph-pause" : "ph-fill ph-play";
    }
  }

  // ==========================================================================
  // Precision Drift Synchronization Engine
  // ==========================================================================
  function startSyncEngine() {
    if (syncInterval) clearInterval(syncInterval);

    syncInterval = setInterval(() => {
      if (!state.isPlayerReady || !ytPlayer || state.isSeeking || state.isExternalUpdate) return;
      if (!state.currentVideo || !ytPlayer.getCurrentTime) return;

      const clientTime = ytPlayer.getCurrentTime();
      const serverTargetTime = getCalculatedServerTime();
      const drift = clientTime - serverTargetTime;

      const clientPlayerState = ytPlayer.getPlayerState ? ytPlayer.getPlayerState() : -1;
      if (state.playbackState === "playing" && clientPlayerState === YT.PlayerState.PAUSED) {
        state.isExternalUpdate = true;
        ytPlayer.playVideo();
        setTimeout(() => { state.isExternalUpdate = false; }, 400);
      } else if (state.playbackState === "paused" && clientPlayerState === YT.PlayerState.PLAYING) {
        state.isExternalUpdate = true;
        ytPlayer.pauseVideo();
        setTimeout(() => { state.isExternalUpdate = false; }, 400);
      }

      if (Math.abs(drift) > 1.5) {
        if (el.syncDriftToast) {
          el.syncDriftToast.style.display = "flex";
          setTimeout(() => { el.syncDriftToast.style.display = "none"; }, 1400);
        }

        state.isExternalUpdate = true;
        ytPlayer.seekTo(serverTargetTime, true);
        setTimeout(() => { state.isExternalUpdate = false; }, 600);
      }
    }, 1200);
  }

  function startProgressTracker() {
    if (progressInterval) clearInterval(progressInterval);

    progressInterval = setInterval(() => {
      if (!state.isPlayerReady || !ytPlayer || state.isSeeking) return;

      const currentT = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
      const durationT = ytPlayer.getDuration ? ytPlayer.getDuration() : 0;

      if (el.timeCurrent) el.timeCurrent.innerText = formatTime(currentT);
      if (el.timeDuration) el.timeDuration.innerText = formatTime(durationT);

      if (durationT > 0 && el.timelineSlider) {
        const percent = (currentT / durationT) * 100;
        el.timelineSlider.value = percent;
        if (el.timelineProgressFill) {
          el.timelineProgressFill.style.width = `${percent}%`;
        }
      }
    }, 250);
  }

  // ==========================================================================
  // WebSocket Communication Layer
  // ==========================================================================
  function connectWebSocket(roomId) {
    if (socket) {
      try { socket.close(); } catch(e) {}
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const wsPath = isSubpath ? `/youtubesynk/ws/${roomId}` : `/ws/${roomId}`;
    const wsUrl = `${protocol}//${host}${wsPath}`;

    console.log(`[WS] Connecting to ${wsUrl}`);
    socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      console.log("[WS] Connected successfully");
      sendWsMessage({
        type: "join",
        userId: state.userId,
        nickname: state.nickname || "Guest",
        avatarColor: state.avatarColor,
        roomName: state.roomName
      });

      if (heartbeatInterval) clearInterval(heartbeatInterval);
      heartbeatInterval = setInterval(() => {
        sendWsMessage({ type: "ping" });
      }, 25000);
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleServerMessage(data);
      } catch (err) {
        console.error("[WS Message Error]", err);
      }
    };

    socket.onclose = () => {
      console.log("[WS] Connection closed");
      if (heartbeatInterval) clearInterval(heartbeatInterval);
    };

    socket.onerror = (err) => {
      console.error("[WS Error]", err);
      showToast("서버 연결에 실패했습니다. 다시 시도해주세요.", "warning");
    };
  }

  function sendWsMessage(msg) {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(msg));
    }
  }

  function handleServerMessage(data) {
    switch (data.type) {
      case "init_state":
        applyInitState(data.state);
        break;
      case "playback_updated":
        applyPlaybackUpdate(data);
        if (data.systemMessage) appendSystemMessage(data.systemMessage);
        break;
      case "seek_updated":
        applySeekUpdate(data);
        if (data.systemMessage) appendSystemMessage(data.systemMessage);
        break;
      case "rate_updated":
        applyRateUpdate(data);
        if (data.systemMessage) appendSystemMessage(data.systemMessage);
        break;
      case "video_changed":
        applyVideoChanged(data);
        if (data.systemMessage) appendSystemMessage(data.systemMessage);
        break;
      case "queue_updated":
        state.playlist = data.playlist || [];
        renderQueue();
        if (data.systemMessage) appendSystemMessage(data.systemMessage);
        break;
      case "host_only_toggled":
        state.hostOnlyControl = data.hostOnlyControl;
        updateHostLockUI();
        if (data.systemMessage) appendSystemMessage(data.systemMessage);
        break;
      case "user_joined":
        appendSystemMessage(data.systemMessage);
        refreshRoomInfo();
        break;
      case "user_left":
        appendSystemMessage(data.systemMessage);
        if (data.newHostId) {
          state.isHost = (data.newHostId === state.userId);
          updateHostLockUI();
        }
        refreshRoomInfo();
        break;
      case "chat_message":
        appendChatMessage(data);
        break;
      case "reaction_burst":
        triggerFloatingReaction(data.emoji);
        break;
      case "sync_response":
        state.serverTimeAnchor = data.currentTime;
        state.serverTimestampAnchor = data.serverTimestamp;
        state.playbackState = data.playbackState;
        if (ytPlayer && ytPlayer.seekTo) {
          state.isExternalUpdate = true;
          ytPlayer.seekTo(data.currentTime, true);
          setTimeout(() => { state.isExternalUpdate = false; }, 500);
        }
        showToast("⚡ 방장/서버와 싱크를 동기화했습니다!");
        break;
      case "toast":
        showToast(data.message, data.level || "normal");
        break;
    }
  }

  function applyInitState(s) {
    state.roomId = s.roomId;
    state.roomName = s.roomName;
    state.isHost = s.isHost;
    state.hostOnlyControl = s.hostOnlyControl;
    state.currentVideo = s.currentVideo;
    state.playbackState = s.playbackState;
    state.serverTimeAnchor = s.currentTime;
    state.serverTimestampAnchor = s.serverTimestamp;
    state.playbackRate = s.playbackRate || 1.0;
    state.playlist = s.playlist || [];
    state.members = s.members || [];

    if (el.headerRoomName) el.headerRoomName.innerText = state.roomName;
    if (el.headerRoomId) el.headerRoomId.innerText = `#${state.roomId}`;
    if (el.roomPill) el.roomPill.style.display = "flex";

    updateHostLockUI();
    renderQueue();
    renderMembers();

    if (state.currentVideo) {
      updateVideoMetaUI(state.currentVideo);
      if (state.isPlayerReady) {
        loadVideoInPlayer(state.currentVideo.videoId, state.serverTimeAnchor, state.playbackState === "playing");
      }
    } else {
      if (el.playerPlaceholder) el.playerPlaceholder.style.display = "flex";
    }

    startSyncEngine();
  }

  function applyPlaybackUpdate(data) {
    state.playbackState = data.playbackState;
    state.serverTimeAnchor = data.currentTime;
    state.serverTimestampAnchor = data.serverTimestamp;
    state.playbackRate = data.playbackRate || state.playbackRate;

    const isPlaying = state.playbackState === "playing";
    updatePlayButtonUI(isPlaying);

    if (state.isPlayerReady && ytPlayer) {
      state.isExternalUpdate = true;
      if (isPlaying) {
        ytPlayer.playVideo();
      } else {
        ytPlayer.pauseVideo();
      }
      setTimeout(() => { state.isExternalUpdate = false; }, 500);
    }
  }

  function applySeekUpdate(data) {
    state.serverTimeAnchor = data.currentTime;
    state.serverTimestampAnchor = data.serverTimestamp;

    if (state.isPlayerReady && ytPlayer && ytPlayer.seekTo) {
      state.isExternalUpdate = true;
      ytPlayer.seekTo(data.currentTime, true);
      setTimeout(() => { state.isExternalUpdate = false; }, 600);
    }
  }

  function applyRateUpdate(data) {
    state.playbackRate = data.playbackRate;
    state.serverTimeAnchor = data.currentTime;
    state.serverTimestampAnchor = data.serverTimestamp;

    if (el.speedSelect) el.speedSelect.value = state.playbackRate.toString();
    if (state.isPlayerReady && ytPlayer && ytPlayer.setPlaybackRate) {
      ytPlayer.setPlaybackRate(state.playbackRate);
    }
  }

  function applyVideoChanged(data) {
    state.currentVideo = data.video;
    state.playbackState = data.playbackState || "playing";
    state.serverTimeAnchor = data.currentTime || 0;
    state.serverTimestampAnchor = data.serverTimestamp || (Date.now() / 1000);
    if (data.playlist) state.playlist = data.playlist;

    updateVideoMetaUI(state.currentVideo);
    renderQueue();

    if (state.isPlayerReady) {
      loadVideoInPlayer(state.currentVideo.videoId, 0, state.playbackState === "playing");
    }
  }

  function updateVideoMetaUI(v) {
    if (!v) return;
    if (el.videoTitle) el.videoTitle.innerText = v.title;
    if (el.videoChannel) el.videoChannel.innerHTML = `<i class="ph ph-broadcast"></i> ${v.channel || 'YouTube'}`;
    if (el.videoAddedBy) el.videoAddedBy.innerHTML = `<i class="ph ph-user-circle"></i> ${v.addedBy || '파티 호스트'}`;

    if (state.ambientGlowEnabled) {
      updateAmbientBacklight("rgba(244, 63, 94, 0.22)");
    }
  }

  function updateHostLockUI() {
    if (!el.btnToggleHostLock) return;
    if (state.hostOnlyControl) {
      el.btnToggleHostLock.classList.add("locked");
      if (el.iconHostLock) el.iconHostLock.className = "ph-bold ph-lock-key";
      if (el.textHostLock) el.textHostLock.innerText = "방장 전용";
    } else {
      el.btnToggleHostLock.classList.remove("locked");
      if (el.iconHostLock) el.iconHostLock.className = "ph-bold ph-lock-open";
      if (el.textHostLock) el.textHostLock.innerText = "자유 모드";
    }
  }

  // ==========================================================================
  // Live Chat & Reactions
  // ==========================================================================
  function appendChatMessage(msg) {
    if (!el.chatMessagesContainer) return;

    const div = document.createElement("div");
    div.className = "chat-msg-item";

    const initial = (msg.nickname || "G").substring(0, 1).toUpperCase();
    const hostTag = msg.isHost ? '<span class="host-badge-tiny">HOST</span>' : '';

    div.innerHTML = `
      <div class="chat-author-avatar" style="background-color: ${msg.avatarColor || '#f43f5e'};">${initial}</div>
      <div class="chat-msg-body">
        <div class="chat-msg-header">
          <span class="chat-nickname">${escapeHtml(msg.nickname)}</span>
          ${hostTag}
          <span class="chat-time">${msg.timestamp || ''}</span>
        </div>
        <div class="chat-text">${escapeHtml(msg.text)}</div>
      </div>
    `;

    el.chatMessagesContainer.appendChild(div);
    el.chatMessagesContainer.scrollTop = el.chatMessagesContainer.scrollHeight;
  }

  function appendSystemMessage(text) {
    if (!el.chatMessagesContainer || !text) return;
    const div = document.createElement("div");
    div.className = "chat-system-item";
    div.innerText = text;
    el.chatMessagesContainer.appendChild(div);
    el.chatMessagesContainer.scrollTop = el.chatMessagesContainer.scrollHeight;
  }

  function triggerFloatingReaction(emoji) {
    if (!el.reactionsLayer) return;

    const particle = document.createElement("div");
    particle.className = "reaction-particle";
    particle.innerText = emoji;

    const randomLeft = Math.floor(Math.random() * 200) + 20;
    particle.style.left = `${randomLeft}px`;

    el.reactionsLayer.appendChild(particle);
    setTimeout(() => {
      particle.remove();
    }, 2900);
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // ==========================================================================
  // Queue & Members Rendering
  // ==========================================================================
  function renderQueue() {
    if (!el.queueListContainer) return;
    el.queueListContainer.innerHTML = "";

    const count = state.playlist.length;
    if (el.queueSummaryText) el.queueSummaryText.innerText = `대기 중인 영상 ${count}개`;
    if (el.queueCountBadge) el.queueCountBadge.innerText = count.toString();

    if (count === 0) {
      if (el.emptyQueueNotice) {
        el.queueListContainer.appendChild(el.emptyQueueNotice);
      }
      return;
    }

    state.playlist.forEach((v, index) => {
      const card = document.createElement("div");
      card.className = "queue-item-card";

      card.innerHTML = `
        <div class="queue-item-thumb">
          <img src="${v.thumbnail || `https://img.youtube.com/vi/${v.videoId}/hqdefault.jpg`}" alt="thumbnail" loading="lazy">
        </div>
        <div class="queue-item-info">
          <div class="queue-item-title" title="${escapeHtml(v.title)}">${escapeHtml(v.title)}</div>
          <div class="queue-item-sub">${escapeHtml(v.channel || 'YouTube')} • ${escapeHtml(v.addedBy || '참여자')}</div>
        </div>
        <div class="queue-item-actions">
          <button class="btn-q-action btn-q-play" title="지금 즉시 재생" data-idx="${index}">
            <i class="ph-fill ph-play"></i>
          </button>
          <button class="btn-q-action btn-q-delete" title="대기열에서 삭제" data-idx="${index}">
            <i class="ph ph-trash"></i>
          </button>
        </div>
      `;

      card.querySelector(".btn-q-play").addEventListener("click", () => {
        sendWsMessage({ type: "play_queue_index", index: index });
      });

      card.querySelector(".btn-q-delete").addEventListener("click", () => {
        sendWsMessage({ type: "remove_queue", index: index });
      });

      el.queueListContainer.appendChild(card);
    });
  }

  function renderMembers() {
    if (!el.membersListContainer) return;
    el.membersListContainer.innerHTML = "";

    const count = state.members.length || 1;
    if (el.membersOnlineTitle) el.membersOnlineTitle.innerText = `현재 접속 중 (${count}명)`;
    if (el.membersCountBadge) el.membersCountBadge.innerText = count.toString();

    state.members.forEach((m) => {
      const item = document.createElement("div");
      item.className = "member-row-item";

      const initial = (m.nickname || "G").substring(0, 1).toUpperCase();
      const hostBadge = m.isHost ? '<span class="host-badge-tiny">HOST</span>' : '';
      const isMe = m.userId === state.userId ? ' <span style="font-size:0.75rem; color:var(--text-muted);">(나)</span>' : '';

      item.innerHTML = `
        <div class="member-left">
          <div class="member-avatar" style="background-color: ${m.avatarColor || '#f43f5e'};">${initial}</div>
          <span class="member-name">${escapeHtml(m.nickname)}${isMe}</span>
        </div>
        <div class="member-right">
          ${hostBadge}
        </div>
      `;

      el.membersListContainer.appendChild(item);
    });
  }

  async function refreshRoomInfo() {
    if (!state.roomId) return;
    try {
      const res = await fetch(`${apiBase}/api/rooms/${state.roomId}`);
      if (res.ok) {
        const d = await res.json();
        if (el.membersCountBadge) el.membersCountBadge.innerText = (d.memberCount || 1).toString();
      }
    } catch(e) {}
  }

  // ==========================================================================
  // Curated Videos & Search Handler
  // ==========================================================================
  async function loadCuratedVideos() {
    if (!el.curatedGrid) return;
    try {
      const res = await fetch(`${apiBase}/api/curated`);
      if (res.ok) {
        const data = await res.json();
        renderCuratedGrid(data.curated || []);
      }
    } catch (e) {
      console.warn("Failed to load curated videos:", e);
    }
  }

  function renderCuratedGrid(videos) {
    if (!el.curatedGrid) return;
    el.curatedGrid.innerHTML = "";
    videos.forEach((v) => {
      const card = document.createElement("div");
      card.className = "curated-card";

      card.innerHTML = `
        <div class="curated-thumb-box">
          <img src="${v.thumbnail}" alt="${escapeHtml(v.title)}" loading="lazy">
          <span class="curated-tag">${v.category || '인기'}</span>
        </div>
        <div class="curated-info">
          <div class="curated-title">${escapeHtml(v.title)}</div>
          <div class="curated-channel">${escapeHtml(v.channel)}</div>
        </div>
      `;

      card.addEventListener("click", () => {
        if (!state.roomId) {
          showToast("먼저 방을 생성하거나 입장해주세요!");
          return;
        }
        sendWsMessage({
          type: "change_video",
          video: {
            videoId: v.videoId,
            title: v.title,
            channel: v.channel,
            thumbnail: v.thumbnail
          }
        });
      });

      el.curatedGrid.appendChild(card);
    });
  }

  async function fetchVideoMetadata(query) {
    try {
      const res = await fetch(`${apiBase}/api/youtube/info?query=${encodeURIComponent(query)}`);
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn("oEmbed fetch failed:", e);
    }
    const vid = extractYouTubeId(query);
    return {
      videoId: vid,
      title: `YouTube Video (${vid})`,
      channel: "YouTube",
      thumbnail: `https://img.youtube.com/vi/${vid}/hqdefault.jpg`
    };
  }

  // ==========================================================================
  // UI Interactions & Event Listeners
  // ==========================================================================
  function setupEventListeners() {
    // Nickname & Avatar Setup
    if (el.lobbyNickname) {
      el.lobbyNickname.value = state.nickname;
      el.lobbyNickname.addEventListener("input", (e) => {
        state.nickname = e.target.value.trim();
        localStorage.setItem("yt_synk_nick", state.nickname);
        updateNavProfile();
      });
    }

    if (el.btnRandomColor) {
      el.btnRandomColor.addEventListener("click", () => {
        state.avatarColor = getRandomColor();
        localStorage.setItem("yt_synk_color", state.avatarColor);
        if (el.avatarColorPreview) el.avatarColorPreview.style.backgroundColor = state.avatarColor;
        updateNavProfile();
      });
    }

    // Lobby Tabs
    if (el.tabBtnCreateRoom && el.tabBtnJoinRoom) {
      el.tabBtnCreateRoom.addEventListener("click", () => {
        el.tabBtnCreateRoom.classList.add("active");
        el.tabBtnJoinRoom.classList.remove("active");
        if (el.formCreateRoom) el.formCreateRoom.style.display = "flex";
        if (el.formJoinRoom) el.formJoinRoom.style.display = "none";
      });

      el.tabBtnJoinRoom.addEventListener("click", () => {
        el.tabBtnJoinRoom.classList.add("active");
        el.tabBtnCreateRoom.classList.remove("active");
        if (el.formJoinRoom) el.formJoinRoom.style.display = "flex";
        if (el.formCreateRoom) el.formCreateRoom.style.display = "none";
      });
    }

    window.handleCreateRoomClick = async function () {
      const nameEl = document.getElementById("new-room-name");
      const videoEl = document.getElementById("new-room-video");
      const nickEl = document.getElementById("lobby-nickname");

      const rName = nameEl ? nameEl.value.trim() : "";
      const initVid = videoEl ? videoEl.value.trim() : "";

      const nickInput = nickEl ? nickEl.value.trim() : "";
      state.nickname = nickInput || state.nickname || ("Host_" + Math.random().toString(36).substring(2, 6));
      localStorage.setItem("yt_synk_nick", state.nickname);
      updateNavProfile();

      const submitBtn = document.getElementById("btn-submit-create-room");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="ph-bold ph-arrows-clockwise spin-anim"></i> 방 생성 중...';
      }

      try {
        let endpoint = `${apiBase}/api/rooms`;
        let res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomName: rName,
            initialVideoUrl: initVid || null
          })
        }).catch(() => null);

        if (!res || !res.ok) {
          res = await fetch("api/rooms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              roomName: rName,
              initialVideoUrl: initVid || null
            })
          }).catch(() => null);
        }

        if (res && res.ok) {
          const data = await res.json();
          enterRoom(data.roomId, data.roomName);
        } else {
          showToast("방 생성에 실패했습니다. 다시 시도해주세요.", "warning");
        }
      } catch (err) {
        console.error("Create Room Error:", err);
        showToast("방 생성 중 오류가 발생했습니다: " + (err.message || err), "warning");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<i class="ph-bold ph-rocket-launch"></i> 파티방 생성하고 입장하기';
        }
      }
    };

    window.handleJoinRoomClick = function () {
      const joinEl = document.getElementById("join-room-id");
      const nickEl = document.getElementById("lobby-nickname");

      const rId = joinEl ? joinEl.value.trim() : "";
      if (!rId) {
        showToast("방 ID를 입력해주세요.", "warning");
        if (joinEl) joinEl.focus();
        return;
      }

      const nickInput = nickEl ? nickEl.value.trim() : "";
      state.nickname = nickInput || state.nickname || ("Guest_" + Math.random().toString(36).substring(2, 6));
      localStorage.setItem("yt_synk_nick", state.nickname);
      updateNavProfile();

      enterRoom(rId);
    };

    // Form: Create Room
    if (el.formCreateRoom) {
      el.formCreateRoom.addEventListener("submit", (e) => {
        e.preventDefault();
        window.handleCreateRoomClick();
      });
    }

    // Form: Join Room
    if (el.formJoinRoom) {
      el.formJoinRoom.addEventListener("submit", (e) => {
        e.preventDefault();
        window.handleJoinRoomClick();
      });
    }

    // Public Rooms Refresh
    if (el.btnRefreshRooms) {
      el.btnRefreshRooms.addEventListener("click", () => {
        if (el.iconRefreshRooms) el.iconRefreshRooms.classList.add("spin-anim");
        loadPublicRooms().finally(() => {
          setTimeout(() => {
            if (el.iconRefreshRooms) el.iconRefreshRooms.classList.remove("spin-anim");
          }, 600);
        });
      });
    }

    // Switch Room / Leave
    if (el.btnSwitchRoom) {
      el.btnSwitchRoom.addEventListener("click", () => {
        if (confirm("현재 파티방을 나가고 로비로 이동하시겠습니까?")) {
          leaveRoom();
        }
      });
    }

    // Copy Invite Link
    const copyInviteHandler = () => {
      const shareUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomId}`;
      try {
        navigator.clipboard.writeText(shareUrl);
        showToast("📋 초대 링크가 클립보드에 복사되었습니다!");
      } catch (e) {
        prompt("초대 링크를 복사하세요:", shareUrl);
      }
    };
    if (el.btnCopyInvite) el.btnCopyInvite.addEventListener("click", copyInviteHandler);
    if (el.btnInviteCopySide) el.btnInviteCopySide.addEventListener("click", copyInviteHandler);

    // Play / Pause Button
    if (el.btnCtrlPlay) {
      el.btnCtrlPlay.addEventListener("click", () => {
        if (!state.isPlayerReady || !ytPlayer) return;
        const willPlay = state.playbackState !== "playing";
        const currentT = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
        const rate = ytPlayer.getPlaybackRate ? ytPlayer.getPlaybackRate() : 1.0;

        sendWsMessage({
          type: "playback_change",
          state: willPlay ? "playing" : "paused",
          currentTime: currentT,
          playbackRate: rate
        });
      });
    }

    // Next Video Button
    if (el.btnCtrlNext) {
      el.btnCtrlNext.addEventListener("click", () => {
        sendWsMessage({ type: "play_next" });
      });
    }
    if (el.btnNextInQueue) {
      el.btnNextInQueue.addEventListener("click", () => {
        sendWsMessage({ type: "play_next" });
      });
    }

    // Sync Now Button
    if (el.btnSyncNow) {
      el.btnSyncNow.addEventListener("click", () => {
        sendWsMessage({ type: "sync_request" });
      });
    }

    // Timeline Scrubber
    if (el.timelineSlider) {
      el.timelineSlider.addEventListener("mousedown", () => { state.isSeeking = true; });
      el.timelineSlider.addEventListener("touchstart", () => { state.isSeeking = true; });

      el.timelineSlider.addEventListener("input", (e) => {
        const percent = parseFloat(e.target.value);
        if (el.timelineProgressFill) el.timelineProgressFill.style.width = `${percent}%`;
        if (state.isPlayerReady && ytPlayer && ytPlayer.getDuration) {
          const duration = ytPlayer.getDuration();
          if (el.timeCurrent) el.timeCurrent.innerText = formatTime((percent / 100) * duration);
        }
      });

      const commitSeek = (e) => {
        if (!state.isSeeking) return;
        state.isSeeking = false;
        if (!state.isPlayerReady || !ytPlayer || !ytPlayer.getDuration) return;

        const percent = parseFloat(el.timelineSlider.value);
        const targetSec = (percent / 100) * ytPlayer.getDuration();

        sendWsMessage({
          type: "seek",
          currentTime: targetSec
        });
      };

      el.timelineSlider.addEventListener("mouseup", commitSeek);
      el.timelineSlider.addEventListener("touchend", commitSeek);
    }

    // Playback Speed Select (Up to 4.0x)
    if (el.speedSelect) {
      el.speedSelect.addEventListener("change", (e) => {
        const newRate = parseFloat(e.target.value);
        sendWsMessage({
          type: "rate_change",
          playbackRate: newRate
        });
      });
    }

    // Video Quality Select
    if (el.qualitySelect) {
      el.qualitySelect.addEventListener("change", (e) => {
        const quality = e.target.value;
        if (state.isPlayerReady && ytPlayer) {
          try {
            if (ytPlayer.setPlaybackQuality) ytPlayer.setPlaybackQuality(quality);
            if (ytPlayer.setPlaybackQualityRange) ytPlayer.setPlaybackQualityRange(quality, quality);
            const label = e.target.options[e.target.selectedIndex].text;
            showToast(`화질을 [${label}] 로 설정했습니다.`);
          } catch(err) {
            console.warn("Set quality error:", err);
          }
        }
      });
    }

    // Fullscreen Toggle
    function toggleFullscreen() {
      const stageCard = el.playerStageCard || document.querySelector(".player-stage-card") || document.getElementById("player-container");
      if (!stageCard) return;

      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (stageCard.requestFullscreen) {
          stageCard.requestFullscreen();
        } else if (stageCard.webkitRequestFullscreen) {
          stageCard.webkitRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      }
    }

    function updateFullscreenUI() {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (el.iconFullscreen) {
        el.iconFullscreen.className = isFs ? "ph-bold ph-arrows-in" : "ph-bold ph-arrows-out";
      }
      if (el.btnFullscreen) {
        el.btnFullscreen.title = isFs ? "전체화면 종료 (F / ESC)" : "전체화면 (F)";
      }
    }

    if (el.btnFullscreen) {
      el.btnFullscreen.addEventListener("click", toggleFullscreen);
    }

    document.addEventListener("fullscreenchange", updateFullscreenUI);
    document.addEventListener("webkitfullscreenchange", updateFullscreenUI);

    // Keyboard shortcut F for Fullscreen & Space for Play/Pause
    document.addEventListener("keydown", (e) => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      }
    });

    // Host Lock Toggle
    if (el.btnToggleHostLock) {
      el.btnToggleHostLock.addEventListener("click", () => {
        if (!state.isHost) {
          showToast("방장만 제어 모드를 변경할 수 있습니다.", "warning");
          return;
        }
        sendWsMessage({
          type: "toggle_host_only",
          hostOnlyControl: !state.hostOnlyControl
        });
      });
    }

    // Ambient Toggle
    if (el.btnToggleAmbient) {
      el.btnToggleAmbient.addEventListener("click", () => {
        state.ambientGlowEnabled = !state.ambientGlowEnabled;
        el.btnToggleAmbient.classList.toggle("active", state.ambientGlowEnabled);
        if (el.ambientGlow) {
          el.ambientGlow.style.display = state.ambientGlowEnabled ? "block" : "none";
        }
      });
    }

    // Add Video Form
    if (el.videoInputForm) {
      el.videoInputForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const url = el.inputVideoUrl ? el.inputVideoUrl.value.trim() : "";
        if (!url) return;

        const meta = await fetchVideoMetadata(url);
        if (!meta || !meta.videoId) {
          showToast("유효한 유튜브 링크나 Video ID를 입력해주세요.", "warning");
          return;
        }

        sendWsMessage({
          type: "add_queue",
          video: meta
        });

        if (el.inputVideoUrl) el.inputVideoUrl.value = "";
        if (el.btnClearInput) el.btnClearInput.style.display = "none";
      });
    }

    // Play Immediately Button
    if (el.btnPlayImmediately) {
      el.btnPlayImmediately.addEventListener("click", async () => {
        const url = el.inputVideoUrl ? el.inputVideoUrl.value.trim() : "";
        if (!url) return;

        const meta = await fetchVideoMetadata(url);
        if (!meta || !meta.videoId) {
          showToast("유효한 유튜브 링크나 Video ID를 입력해주세요.", "warning");
          return;
        }

        sendWsMessage({
          type: "change_video",
          video: meta
        });

        if (el.inputVideoUrl) el.inputVideoUrl.value = "";
        if (el.btnClearInput) el.btnClearInput.style.display = "none";
      });
    }

    if (el.btnOpenAddDialog) {
      el.btnOpenAddDialog.addEventListener("click", () => {
        if (el.inputVideoUrl) el.inputVideoUrl.focus();
      });
    }

    // Clear Input
    if (el.inputVideoUrl && el.btnClearInput) {
      el.inputVideoUrl.addEventListener("input", (e) => {
        el.btnClearInput.style.display = e.target.value ? "block" : "none";
      });
      el.btnClearInput.addEventListener("click", () => {
        el.inputVideoUrl.value = "";
        el.btnClearInput.style.display = "none";
        el.inputVideoUrl.focus();
      });
    }

    // Sidebar Tabs
    if (el.tabBtns) {
      el.tabBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          const targetTab = btn.getAttribute("data-tab");
          el.tabBtns.forEach(b => b.classList.remove("active"));
          if (el.tabContents) el.tabContents.forEach(c => c.classList.remove("active"));

          btn.classList.add("active");
          const targetContent = document.getElementById(`tab-content-${targetTab}`);
          if (targetContent) targetContent.classList.add("active");
        });
      });
    }

    // Chat Message Form
    if (el.chatInputForm) {
      el.chatInputForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = el.chatInputText ? el.chatInputText.value.trim() : "";
        if (!text) return;

        sendWsMessage({
          type: "chat",
          text: text
        });

        if (el.chatInputText) el.chatInputText.value = "";
      });
    }

    // Floating Emoji Reactions
    if (el.emojiBtns) {
      el.emojiBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          const emoji = btn.getAttribute("data-emoji");
          sendWsMessage({
            type: "reaction",
            emoji: emoji
          });
        });
      });
    }
  }

  function updateNavProfile() {
    if (el.myNickname) el.myNickname.innerText = state.nickname || "Guest";
    if (el.myAvatar) {
      el.myAvatar.style.backgroundColor = state.avatarColor;
      el.myAvatar.innerText = (state.nickname || "G").substring(0, 1).toUpperCase();
    }
  }

  function enterRoom(roomId, roomName = "") {
    state.roomId = roomId;
    state.roomName = roomName || `Watch Party #${roomId}`;

    try {
      const url = new URL(window.location);
      url.searchParams.set("room", roomId);
      window.history.pushState({}, "", url);
    } catch(e) {}

    const lobby = document.getElementById("lobby-container");
    const party = document.getElementById("party-container");
    const pill = document.getElementById("room-pill");
    const hName = document.getElementById("header-room-name");
    const hId = document.getElementById("header-room-id");

    if (lobby) lobby.style.setProperty("display", "none", "important");
    if (party) party.style.setProperty("display", "grid", "important");
    if (pill) pill.style.setProperty("display", "flex", "important");
    if (hName) hName.innerText = state.roomName;
    if (hId) hId.innerText = `#${state.roomId}`;

    connectWebSocket(roomId);
  }

  function leaveRoom() {
    if (socket) {
      try { socket.close(); } catch(e) {}
    }
    state.roomId = null;
    state.currentVideo = null;

    try {
      const url = new URL(window.location);
      url.searchParams.delete("room");
      window.history.pushState({}, "", url);
    } catch(e) {}

    const lobby = document.getElementById("lobby-container");
    const party = document.getElementById("party-container");
    const pill = document.getElementById("room-pill");

    if (pill) pill.style.setProperty("display", "none", "important");
    if (party) party.style.setProperty("display", "none", "important");
    if (lobby) lobby.style.setProperty("display", "flex", "important");

    loadPublicRooms();
  }

  async function loadPublicRooms() {
    if (!el.publicRoomsList) return;
    try {
      const res = await fetch(`${apiBase}/api/rooms`);
      if (res.ok) {
        const data = await res.json();
        const rooms = data.rooms || [];
        el.publicRoomsList.innerHTML = "";

        if (rooms.length === 0) {
          el.publicRoomsList.innerHTML = '<div class="no-public-rooms">현재 진행 중인 공개 파티가 없습니다. 첫 방을 만들어보세요!</div>';
          return;
        }

        rooms.forEach(r => {
          const div = document.createElement("div");
          div.className = "public-room-item";
          div.innerHTML = `
            <div class="pub-room-left">
              <span class="pub-room-title">${escapeHtml(r.roomName)}</span>
              <span class="pub-room-sub">${r.currentVideoTitle ? escapeHtml(r.currentVideoTitle) : '대기 중'}</span>
            </div>
            <span class="pub-room-badge">${r.memberCount}명 참여 중</span>
          `;
          div.addEventListener("click", () => {
            const nickInput = el.lobbyNickname ? el.lobbyNickname.value.trim() : "";
            state.nickname = nickInput || state.nickname || ("Guest_" + Math.random().toString(36).substring(2, 6));
            localStorage.setItem("yt_synk_nick", state.nickname);
            updateNavProfile();
            enterRoom(r.roomId, r.roomName);
          });
          el.publicRoomsList.appendChild(div);
        });
      }
    } catch(e) {}
  }

  function checkUrlForRoomInvite() {
    const urlParams = new URLSearchParams(window.location.search);
    const roomParam = urlParams.get("room") || window.location.hash.replace("#", "");
    if (roomParam) {
      const nickInput = el.lobbyNickname ? el.lobbyNickname.value.trim() : "";
      state.nickname = nickInput || state.nickname || ("Guest_" + Math.random().toString(36).substring(2, 6));
      localStorage.setItem("yt_synk_nick", state.nickname);
      updateNavProfile();
      enterRoom(roomParam);
    } else {
      loadPublicRooms();
    }
  }

  // ==========================================================================
  // Safe Self-Initializing Bootstrap
  // ==========================================================================
  function initApp() {
    initElements();
    updateNavProfile();
    if (el.avatarColorPreview) el.avatarColorPreview.style.backgroundColor = state.avatarColor;
    setupEventListeners();
    loadCuratedVideos();
    checkUrlForRoomInvite();

    // Check if YouTube API already ready
    if (window.YT && window.YT.Player) {
      window.onYouTubeIframeAPIReady();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
  } else {
    initApp();
  }

})();
