document.addEventListener("DOMContentLoaded", () => {
    const cfgEnabled = document.getElementById("cfg-enabled");
    const cfgTime = document.getElementById("cfg-time");
    const cfgHours = document.getElementById("cfg-hours");
    const btnSave = document.getElementById("btn-save-settings");
    const btnTriggerNow = document.getElementById("btn-trigger-now");
    const btnAddSummoner = document.getElementById("btn-add-summoner");
    const summonersList = document.getElementById("summoners-list");
    const lastRunTime = document.getElementById("last-run-time");
    const lastRunStatus = document.getElementById("last-run-status");
    const lastMessagePreview = document.getElementById("last-message-preview");
    const kakaoStatusBadge = document.getElementById("kakao-status-badge");
    const authMainStatus = document.getElementById("auth-main-status");
    const authSubDesc = document.getElementById("auth-sub-desc");
    const btnKakaoLogin = document.getElementById("btn-kakao-login");
    const btnKakaoText = document.getElementById("btn-kakao-text");
    const toast = document.getElementById("toast");

    let currentConfig = {};

    function showToast(message, type = "success") {
        toast.textContent = message;
        toast.className = "toast show";
        if (type === "error") {
            toast.style.borderColor = "#ef4444";
            toast.style.color = "#f87171";
        } else {
            toast.style.borderColor = "#10b981";
            toast.style.color = "#34d399";
        }
        setTimeout(() => {
            toast.className = "toast";
        }, 3500);
    }

    // Check URL parameters for OAuth success
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("auth_success") === "true") {
        showToast("🎉 카카오 계정이 성공적으로 연동되었습니다!");
        window.history.replaceState({}, document.title, window.location.pathname);
    }

    async function loadAuthStatus() {
        try {
            const res = await fetch("api/auth/status");
            const data = await res.json();
            if (data.connected) {
                kakaoStatusBadge.className = "badge badge-success";
                kakaoStatusBadge.innerHTML = `<span class="status-dot"></span> 카카오 연동됨`;
                authMainStatus.textContent = "카카오 계정 연동 완료 (메시지 수신 가능)";
                authSubDesc.textContent = "현재 등록된 카카오 계정으로 매일 일일 전적이 전송됩니다.";
                btnKakaoText.textContent = "계정 변경 또는 재연동";
            } else {
                kakaoStatusBadge.className = "badge badge-warning";
                kakaoStatusBadge.innerHTML = `<span class="status-dot"></span> 미연동`;
                authMainStatus.textContent = "카카오 계정 연동이 필요합니다.";
                authSubDesc.textContent = "아래 버튼을 눌러 카카오 계정을 로그인하면 알림을 받을 수 있습니다.";
                btnKakaoText.textContent = "카카오 로그인 및 연동하기";
            }
        } catch (e) {
            console.error(e);
        }
    }

    async function loadConfig() {
        try {
            const res = await fetch("api/config");
            const data = await res.json();
            currentConfig = data;

            cfgEnabled.checked = data.enabled !== false;
            cfgTime.value = data.schedule_time || "23:30";
            cfgHours.value = data.hours_range || 24;
            lastRunTime.textContent = data.last_run || "아직 실행된 적 없음";
            lastRunStatus.textContent = data.last_status || "Ready";
            lastMessagePreview.textContent = data.last_message || "생성된 메시지가 없습니다.";

            renderSummoners(data.summoners || []);
        } catch (e) {
            console.error(e);
            showToast("설정 불러오기 실패", "error");
        }
    }

    function renderSummoners(summoners) {
        summonersList.innerHTML = "";
        if (!summoners || summoners.length === 0) {
            summonersList.innerHTML = `<div style="text-align:center; padding: 20px; color: var(--text-muted); font-size:13px;">등록된 소환사가 없습니다. 위의 [+ 소환사 추가] 버튼을 눌러주세요.</div>`;
            return;
        }

        summoners.forEach((s, idx) => {
            const item = document.createElement("div");
            item.className = "summoner-item";
            item.innerHTML = `
                <div class="summoner-index-label">${idx + 1}</div>
                <input type="text" class="form-input summoner-name-input" placeholder="소환사명 (예: Hide on bush)" value="${s.name || ''}" data-idx="${idx}">
                <div class="tag-input-wrap">
                    <span class="tag-hash">#</span>
                    <input type="text" class="form-input summoner-tag-input" placeholder="KR1" value="${s.tag || 'KR1'}" data-idx="${idx}">
                </div>
                <button type="button" class="btn-danger-sm btn-delete-summoner" data-idx="${idx}" title="삭제">
                    🗑️
                </button>
            `;
            summonersList.appendChild(item);
        });

        document.querySelectorAll(".btn-delete-summoner").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const idx = parseInt(e.currentTarget.dataset.idx);
                currentConfig.summoners.splice(idx, 1);
                renderSummoners(currentConfig.summoners);
            });
        });
    }

    btnAddSummoner.addEventListener("click", () => {
        if (!currentConfig.summoners) currentConfig.summoners = [];
        currentConfig.summoners.push({
            id: "summoner_" + Date.now(),
            name: "",
            tag: "KR1",
            active: true
        });
        renderSummoners(currentConfig.summoners);
        // Focus the last added input
        setTimeout(() => {
            const inputs = document.querySelectorAll(".summoner-name-input");
            if (inputs.length > 0) inputs[inputs.length - 1].focus();
        }, 50);
    });

    btnSave.addEventListener("click", async () => {
        const nameInputs = document.querySelectorAll(".summoner-name-input");
        const tagInputs = document.querySelectorAll(".summoner-tag-input");
        const newSummoners = [];

        for (let i = 0; i < nameInputs.length; i++) {
            const name = nameInputs[i].value.trim();
            const tag = tagInputs[i].value.trim().replace(/^#/, '');
            if (name) {
                newSummoners.push({
                    id: "summoner_" + (i + 1),
                    name: name,
                    tag: tag || "KR1",
                    active: true
                });
            }
        }

        const payload = {
            enabled: cfgEnabled.checked,
            schedule_time: cfgTime.value,
            hours_range: parseInt(cfgHours.value),
            summoners: newSummoners,
            last_run: currentConfig.last_run,
            last_status: currentConfig.last_status,
            last_message: currentConfig.last_message
        };

        try {
            btnSave.disabled = true;
            btnSave.textContent = "저장 중...";
            const res = await fetch("api/config", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const resData = await res.json();
            if (res.ok) {
                showToast("🎉 설정이 성공적으로 저장 및 반영되었습니다!");
                loadConfig();
            } else {
                showToast(resData.detail || "설정 저장 실패", "error");
            }
        } catch (e) {
            showToast("네트워크 오류 발생", "error");
        } finally {
            btnSave.disabled = false;
            btnSave.textContent = "💾 설정 저장 및 스케줄 반영";
        }
    });

    btnTriggerNow.addEventListener("click", async () => {
        try {
            btnTriggerNow.disabled = true;
            btnTriggerNow.innerHTML = `<span class="btn-icon">⏳</span> <span class="btn-text">전송 중...</span>`;
            const res = await fetch("api/trigger", { method: "POST" });
            const data = await res.json();
            if (res.ok) {
                showToast("🚀 카카오톡으로 즉시 전송되었습니다!");
                loadConfig();
            } else {
                showToast("전송 실패: " + (data.detail || data.message), "error");
            }
        } catch (e) {
            showToast("전송 요청 실패", "error");
        } finally {
            btnTriggerNow.disabled = false;
            btnTriggerNow.innerHTML = `<span class="btn-icon">⚡</span> <span class="btn-text">지금 즉시 전송</span>`;
        }
    });

    // Kakao Login Click
    btnKakaoLogin.addEventListener("click", () => {
        window.location.href = "api/auth/kakao/login";
    });

    // Initial Load
    loadAuthStatus();
    loadConfig();
});
