document.addEventListener('DOMContentLoaded', () => {
  const themeBtn = document.getElementById('theme-toggle-btn');
  const themeLabel = document.getElementById('theme-label');

  function syncTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeLabel) themeLabel.textContent = theme === 'dark' ? '다크' : '라이트';
  }
  syncTheme(document.documentElement.getAttribute('data-theme') || 'light');

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const curr = document.documentElement.getAttribute('data-theme') || 'light';
      const next = curr === 'dark' ? 'light' : 'dark';
      syncTheme(next);
      try { localStorage.setItem('portal-theme', next); } catch (_e) {}
    });
  }

  const toastEl = document.getElementById('toast-banner');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2500);
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${(bytes / (1024 ** i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  function formatRemaining(expiresAt) {
    const diff = expiresAt - Date.now();
    if (diff <= 0) return '만료됨';
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${Math.max(1, mins)}분 남음`;
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hrs}시간 ${remMins}분 남음` : `${hrs}시간 남음`;
  }

  // Mode Switching
  let activeMode = 'text';
  let selectedFile = null;

  const modeBtns = document.querySelectorAll('.segment-btn[data-mode]');
  const textPanel = document.getElementById('text-mode-panel');
  const filePanel = document.getElementById('file-mode-panel');
  const textInput = document.getElementById('drop-text');
  const textCharCount = document.getElementById('text-char-count');

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.mode || 'text';
      modeBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (textPanel) textPanel.hidden = activeMode !== 'text';
      if (filePanel) filePanel.hidden = activeMode !== 'file';
    });
  });

  if (textInput && textCharCount) {
    textInput.addEventListener('input', () => {
      textCharCount.textContent = `${textInput.value.length.toLocaleString()}자`;
    });
  }

  // File Dropzone
  const dropzone = document.getElementById('file-dropzone');
  const fileInput = document.getElementById('drop-file-input');
  const dropzoneTitle = document.getElementById('file-dropzone-title');
  const dropzoneMeta = document.getElementById('file-dropzone-meta');

  function setSelectedFile(file) {
    selectedFile = file || null;
    if (selectedFile) {
      if (dropzoneTitle) dropzoneTitle.textContent = selectedFile.name;
      if (dropzoneMeta) dropzoneMeta.textContent = `${formatBytes(selectedFile.size)} · 업로드 준비 완료`;
    } else {
      if (dropzoneTitle) dropzoneTitle.textContent = '파일을 끌어다 놓거나 클릭해 선택하세요';
      if (dropzoneMeta) dropzoneMeta.textContent = '최대 500MB · 이미지, 압축파일, 문서 등 모든 형식';
    }
  }

  if (dropzone && fileInput) {
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener('change', () => setSelectedFile(fileInput.files?.[0]));
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('is-dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      if (e.dataTransfer?.files?.[0]) {
        setSelectedFile(e.dataTransfer.files[0]);
      }
    });
  }

  // Recent Drops in localStorage
  const RECENT_KEY = 'yeardayhour-recent-drops';
  function getRecentDrops() {
    try {
      const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(list) ? list.filter((d) => d && d.expiresAt > Date.now()) : [];
    } catch (_e) {
      return [];
    }
  }
  function saveRecentDrop(entry) {
    const list = getRecentDrops().filter((d) => d.code !== entry.code);
    list.unshift(entry);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12))); } catch (_e) {}
    renderRecentDrops();
  }
  function removeRecentDrop(code) {
    const list = getRecentDrops().filter((d) => d.code !== code);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch (_e) {}
    renderRecentDrops();
  }

  const recentListEl = document.getElementById('recent-list');
  function renderRecentDrops() {
    if (!recentListEl) return;
    const list = getRecentDrops();
    recentListEl.innerHTML = '';
    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty-hint small';
      empty.textContent = '아직 생성한 유효한 드롭이 없습니다.';
      recentListEl.appendChild(empty);
      return;
    }
    list.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'recent-row';

      const left = document.createElement('span');
      left.className = 'recent-row-title';
      left.textContent = `${item.kind === 'file' ? '파일' : '텍스트'} · ${item.title}`;

      const right = document.createElement('span');
      right.className = 'recent-row-code';
      right.textContent = item.code;

      btn.appendChild(left);
      btn.appendChild(right);
      btn.addEventListener('click', () => loadDropByCode(item.code));
      recentListEl.appendChild(btn);
    });
  }

  const clearRecentBtn = document.getElementById('clear-recent-btn');
  if (clearRecentBtn) {
    clearRecentBtn.addEventListener('click', () => {
      try { localStorage.removeItem(RECENT_KEY); } catch (_e) {}
      renderRecentDrops();
      showToast('최근 목록을 비웠습니다.');
    });
  }

  // Create Drop Submit
  const createForm = document.getElementById('drop-create-form');
  const submitBtn = document.getElementById('drop-submit-btn');
  const titleInput = document.getElementById('drop-title');
  const expirySelect = document.getElementById('drop-expiry');
  const maxDownloadsSelect = document.getElementById('drop-max-downloads');
  const passcodeInput = document.getElementById('drop-passcode');
  const resultBox = document.getElementById('created-result-box');
  const createdCodeText = document.getElementById('created-code-text');
  const createdMetaText = document.getElementById('created-meta-text');
  const copyCodeBtn = document.getElementById('copy-code-btn');
  const copyLinkBtn = document.getElementById('copy-link-btn');

  let lastCreatedUrl = '';
  let lastCreatedCode = '';

  if (createForm) {
    createForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitBtn) submitBtn.disabled = true;

      try {
        let res;
        if (activeMode === 'text') {
          res = await fetch('api/drops/text', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: titleInput?.value || '',
              text: textInput?.value || '',
              expiry: expirySelect?.value || '1h',
              maxDownloads: Number(maxDownloadsSelect?.value || 0),
              passcode: passcodeInput?.value || '',
            }),
          });
        } else {
          if (!selectedFile) {
            showToast('업로드할 파일을 먼저 선택해 주세요.');
            return;
          }
          const formData = new FormData();
          formData.append('file', selectedFile);
          formData.append('title', titleInput?.value || '');
          formData.append('expiry', expirySelect?.value || '1h');
          formData.append('maxDownloads', maxDownloadsSelect?.value || '0');
          formData.append('passcode', passcodeInput?.value || '');
          res = await fetch('api/drops/file', { method: 'POST', body: formData });
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || '생성에 실패했습니다.');
        }

        lastCreatedCode = data.code;
        const shareUrl = new URL(window.location.href);
        shareUrl.search = `?code=${data.code}`;
        shareUrl.hash = '';
        lastCreatedUrl = shareUrl.toString();

        if (createdCodeText) createdCodeText.textContent = data.code;
        if (createdMetaText) {
          const limitLabel = data.maxDownloads > 0 ? `최대 ${data.maxDownloads}회` : '횟수 무제한';
          createdMetaText.textContent = `${formatBytes(data.sizeBytes)} · ${formatRemaining(data.expiresAt)} · ${limitLabel}`;
        }
        if (resultBox) resultBox.hidden = false;

        saveRecentDrop({
          code: data.code,
          kind: data.kind,
          title: data.title,
          expiresAt: data.expiresAt,
          ownerToken: data.ownerToken,
        });

        if (textInput) textInput.value = '';
        if (textCharCount) textCharCount.textContent = '0자';
        if (titleInput) titleInput.value = '';
        if (passcodeInput) passcodeInput.value = '';
        setSelectedFile(null);
        if (fileInput) fileInput.value = '';

        showToast(`코드 ${data.code}가 생성되었습니다.`);
        loadDropByCode(data.code);
      } catch (err) {
        showToast(err.message || '오류가 발생했습니다.');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  async function copyText(str, msg) {
    try {
      await navigator.clipboard.writeText(str);
      showToast(msg);
    } catch (_e) {
      showToast(str);
    }
  }

  if (copyCodeBtn) copyCodeBtn.addEventListener('click', () => copyText(lastCreatedCode, '코드를 복사했습니다.'));
  if (copyLinkBtn) copyLinkBtn.addEventListener('click', () => copyText(lastCreatedUrl, '공유 링크를 복사했습니다.'));

  // Lookup & Viewer
  const lookupForm = document.getElementById('lookup-form');
  const lookupInput = document.getElementById('lookup-code-input');
  const lookupState = document.getElementById('lookup-state');
  const viewer = document.getElementById('drop-viewer');
  const viewerTitle = document.getElementById('viewer-title');
  const viewerMeta = document.getElementById('viewer-meta');
  const viewerCopyBtn = document.getElementById('viewer-copy-btn');
  const viewerDownloadBtn = document.getElementById('viewer-download-btn');
  const viewerDeleteBtn = document.getElementById('viewer-delete-btn');
  const unlockForm = document.getElementById('unlock-form');
  const unlockInput = document.getElementById('unlock-passcode-input');
  const unlockError = document.getElementById('unlock-error');
  const viewerTextBody = document.getElementById('viewer-text-body');
  const viewerFileBody = document.getElementById('viewer-file-body');
  const viewerFileName = document.getElementById('viewer-file-name');
  const viewerFileSize = document.getElementById('viewer-file-size');

  let currentDropCode = '';
  let currentDropText = '';
  let currentPasscode = '';

  function resetViewer() {
    if (viewer) viewer.hidden = true;
    if (viewerCopyBtn) viewerCopyBtn.hidden = true;
    if (viewerDownloadBtn) viewerDownloadBtn.hidden = true;
    if (viewerDeleteBtn) viewerDeleteBtn.hidden = true;
    if (unlockForm) unlockForm.hidden = true;
    if (unlockError) unlockError.hidden = true;
    if (viewerTextBody) {
      viewerTextBody.hidden = true;
      viewerTextBody.textContent = '';
    }
    if (viewerFileBody) viewerFileBody.hidden = true;
  }

  async function openDropContent(code, passcode = '') {
    const res = await fetch(`api/drops/${encodeURIComponent(code)}/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || '열람에 실패했습니다.');
    }

    currentPasscode = passcode;
    if (unlockForm) unlockForm.hidden = true;
    if (unlockError) unlockError.hidden = true;

    if (data.kind === 'text') {
      currentDropText = data.text || '';
      if (viewerTextBody) {
        viewerTextBody.textContent = currentDropText;
        viewerTextBody.hidden = false;
      }
      if (viewerCopyBtn) viewerCopyBtn.hidden = false;
      if (data.burnedAfterOpen) {
        showToast('1회 열람 제한으로 서버에서 즉시 삭제되었습니다.');
        removeRecentDrop(code);
      }
    } else {
      if (viewerFileBody) viewerFileBody.hidden = false;
      if (viewerFileName) viewerFileName.textContent = data.originalName || data.title;
      if (viewerFileSize) viewerFileSize.textContent = formatBytes(data.sizeBytes);
      if (viewerDownloadBtn) {
        const tokenParam = data.downloadToken ? `?token=${encodeURIComponent(data.downloadToken)}` : '';
        viewerDownloadBtn.href = `api/drops/${encodeURIComponent(code)}/file${tokenParam}`;
        viewerDownloadBtn.hidden = false;
      }
    }
  }

  function showLookupMessage(text, isError = false) {
    if (!lookupState) return;
    lookupState.hidden = false;
    lookupState.innerHTML = '';
    const p = document.createElement('p');
    p.className = isError ? 'error-text' : 'empty-hint';
    p.textContent = text;
    lookupState.appendChild(p);
  }

  async function loadDropByCode(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return;
    if (lookupInput) lookupInput.value = code;
    resetViewer();

    try {
      const res = await fetch(`api/drops/${encodeURIComponent(code)}`);
      const meta = await res.json().catch(() => ({}));
      if (!res.ok) {
        showLookupMessage(meta.error || '코드를 찾을 수 없습니다.', true);
        removeRecentDrop(code);
        return;
      }

      currentDropCode = meta.code;
      if (lookupState) lookupState.hidden = true;
      if (viewer) viewer.hidden = false;
      if (viewerTitle) viewerTitle.textContent = meta.title;

      const limitText = meta.maxDownloads > 0 ? `${meta.downloads}/${meta.maxDownloads}회` : `${meta.downloads}회 열람`;
      if (viewerMeta) {
        viewerMeta.textContent = `${meta.code} · ${formatBytes(meta.sizeBytes)} · ${formatRemaining(meta.expiresAt)} · ${limitText}`;
      }

      const recentMatch = getRecentDrops().find((d) => d.code === meta.code);
      if (viewerDeleteBtn) {
        viewerDeleteBtn.hidden = !recentMatch && !meta.requiresPasscode;
      }

      if (meta.requiresPasscode) {
        if (unlockForm) unlockForm.hidden = false;
        if (unlockInput) {
          unlockInput.value = '';
          unlockInput.focus();
        }
      } else {
        await openDropContent(meta.code, '');
      }
    } catch (_err) {
      showLookupMessage('조회 중 오류가 발생했습니다.', true);
    }
  }

  if (lookupForm) {
    lookupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      loadDropByCode(lookupInput?.value || '');
    });
  }

  if (unlockForm) {
    unlockForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentDropCode) return;
      try {
        await openDropContent(currentDropCode, unlockInput?.value || '');
      } catch (err) {
        if (unlockError) {
          unlockError.textContent = err.message;
          unlockError.hidden = false;
        }
      }
    });
  }

  if (viewerCopyBtn) {
    viewerCopyBtn.addEventListener('click', () => copyText(currentDropText, '내용을 클립보드에 복사했습니다.'));
  }

  if (viewerDeleteBtn) {
    viewerDeleteBtn.addEventListener('click', async () => {
      if (!currentDropCode) return;
      const recentMatch = getRecentDrops().find((d) => d.code === currentDropCode);
      const res = await fetch(`api/drops/${encodeURIComponent(currentDropCode)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerToken: recentMatch?.ownerToken || '',
          passcode: currentPasscode || unlockInput?.value || '',
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || '삭제할 수 없습니다.');
        return;
      }
      removeRecentDrop(currentDropCode);
      resetViewer();
      if (lookupState) {
        lookupState.hidden = false;
        lookupState.innerHTML = '<p class="empty-hint">드롭이 즉시 삭제되었습니다.</p>';
      }
      showToast('드롭을 즉시 삭제했습니다.');
    });
  }

  renderRecentDrops();

  const params = new URLSearchParams(window.location.search);
  const initialCode = params.get('code');
  if (initialCode) {
    loadDropByCode(initialCode);
  }
});
