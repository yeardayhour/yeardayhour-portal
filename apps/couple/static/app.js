// Couple Space App Client Logic
(function () {
  'use strict';

  // API Base URL (works both on root and subpath /couple/)
  const getApiBase = () => {
    // pathname based prefix
    const path = window.location.pathname;
    if (path.startsWith('/couple')) {
      return '/couple/api';
    }
    return '/api';
  };

  const API_BASE = getApiBase();

  // State Management
  const state = {
    currentTab: 'savings',
    savingsPeriod: 'all',
    savingsCategory: '전체',
    savingsAuthor: 'all', // 'all', '동환', '현영', '우리'
    savingsSearch: '',
    currentCalYear: 2026,
    currentCalMonth: 2, // 1-12
    selectedCalDate: null,
    meetingsMap: {}, // 'YYYY-MM-DD' -> object
    settings: {
      start_date: '2026-02-20',
      couple_title: '동환 & 현영의 러브 다이어리 💕',
      partner1: '동환',
      partner2: '현영'
    }
  };

  // Helper: Format number with commas
  const formatWon = (num) => {
    if (num === null || num === undefined) return '0';
    return Number(num).toLocaleString('ko-KR');
  };

  // Helper: Get today KST string (YYYY-MM-DD)
  const getTodayKST = () => {
    const now = new Date();
    // UTC + 9
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const kstDate = new Date(utc + (9 * 60 * 60000));
    const year = kstDate.getFullYear();
    const month = String(kstDate.getMonth() + 1).padStart(2, '0');
    const day = String(kstDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Toast Notification
  const showToast = (message) => {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 3000);
  };

  // Category Icon Resolver
  const getCategoryIcon = (cat) => {
    switch (cat) {
      case '식비': return '🍔';
      case '카페/간식': return '☕';
      case '교통': return '🚕';
      case '쇼핑': return '🛍️';
      case '데이트': return '🎡';
      default: return '✨';
    }
  };

  // -------------------------------------------------------------
  // Tab Navigation Handling
  // -------------------------------------------------------------
  const initTabs = () => {
    const desktopTabs = document.querySelectorAll('.nav-tab');
    const mobileTabs = document.querySelectorAll('.m-nav-item');

    const switchTab = (tabId) => {
      state.currentTab = tabId;

      desktopTabs.forEach(t => t.classList.toggle('active', t.dataset.tab === tabId));
      mobileTabs.forEach(t => t.classList.toggle('active', t.dataset.tab === tabId));

      document.querySelectorAll('.tab-section').forEach(s => {
        s.classList.toggle('active', s.id === `${tabId}Section`);
      });

      // Lazy load tab data
      if (tabId === 'savings') {
        loadSavingsStats();
        loadSavingsList();
      } else if (tabId === 'meetings') {
        loadMeetingsStats();
        renderCalendar();
      } else if (tabId === 'milestones') {
        loadMilestones();
      } else if (tabId === 'settings') {
        loadSettingsForm();
      }
    };

    desktopTabs.forEach(tab => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    mobileTabs.forEach(tab => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });
  };

  // -------------------------------------------------------------
  // Savings (아낀 돈) Module
  // -------------------------------------------------------------
  const loadSavingsStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/savings/stats`);
      if (!res.ok) throw new Error('통계 불러오기 실패');
      const data = await res.json();

      document.getElementById('statAllTotal').textContent = formatWon(data.all_total);
      document.getElementById('statTodayTotal').textContent = `₩${formatWon(data.today_total)}`;
      document.getElementById('statWeekTotal').textContent = `₩${formatWon(data.week_total)}`;
      document.getElementById('statMonthTotal').textContent = `₩${formatWon(data.month_total)}`;
      document.getElementById('statYearTotal').textContent = `₩${formatWon(data.year_total)}`;

      // Partner Breakdown Stats (동환 & 현영 & 함께)
      const p1 = data.partner1_name || '동환';
      const p2 = data.partner2_name || '현영';

      if (document.getElementById('labelP1Name')) document.getElementById('labelP1Name').textContent = p1;
      if (document.getElementById('labelP2Name')) document.getElementById('labelP2Name').textContent = p2;

      if (document.getElementById('statP1Total')) document.getElementById('statP1Total').textContent = `₩${formatWon(data.partner1_total)}`;
      if (document.getElementById('statP1Count')) document.getElementById('statP1Count').textContent = `${data.partner1_count}건 절약`;

      if (document.getElementById('statP2Total')) document.getElementById('statP2Total').textContent = `₩${formatWon(data.partner2_total)}`;
      if (document.getElementById('statP2Count')) document.getElementById('statP2Count').textContent = `${data.partner2_count}건 절약`;

      if (document.getElementById('statTogetherTotal')) document.getElementById('statTogetherTotal').textContent = `₩${formatWon(data.together_total)}`;
      if (document.getElementById('statTogetherCount')) document.getElementById('statTogetherCount').textContent = `${data.together_count}건 절약`;

      // Subtabs badge values
      if (document.getElementById('tabBadgeP1')) document.getElementById('tabBadgeP1').textContent = `₩${formatWon(data.partner1_total)}`;
      if (document.getElementById('tabBadgeP2')) document.getElementById('tabBadgeP2').textContent = `₩${formatWon(data.partner2_total)}`;

      // Render fun conversion showcase
      const convContainer = document.getElementById('convCarousel');
      convContainer.innerHTML = '';
      if (data.conversions && data.conversions.length > 0) {
        data.conversions.forEach(c => {
          const item = document.createElement('div');
          item.className = 'conv-item';
          item.innerHTML = `
            <span class="conv-item-icon">${c.icon}</span>
            <span>${c.name.split(' (')[0]} <strong class="conv-item-val">${c.count}${c.unit}</strong> 절약!</span>
          `;
          convContainer.appendChild(item);
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadSavingsList = async () => {
    const listEl = document.getElementById('savingsList');
    listEl.innerHTML = '<div class="empty-state"><p>로딩 중...</p></div>';

    try {
      const params = new URLSearchParams({
        period: state.savingsPeriod
      });
      if (state.savingsCategory && state.savingsCategory !== '전체') {
        params.append('category', state.savingsCategory);
      }
      if (state.savingsAuthor && state.savingsAuthor !== 'all') {
        params.append('author', state.savingsAuthor);
      }
      if (state.savingsSearch.trim()) {
        params.append('search', state.savingsSearch.trim());
      }

      const res = await fetch(`${API_BASE}/savings?${params.toString()}`);
      if (!res.ok) throw new Error('목록 조회 실패');
      const data = await res.json();

      document.getElementById('savingsListCount').textContent = data.count;
      document.getElementById('currentFilterSum').textContent = `₩${formatWon(data.total_amount)}`;

      // Update author label in section title
      const authorLabelEl = document.getElementById('savingsListAuthorLabel');
      if (authorLabelEl) {
        if (state.savingsAuthor === '동환') authorLabelEl.textContent = '👨 동환의';
        else if (state.savingsAuthor === '현영') authorLabelEl.textContent = '👩 현영의';
        else if (state.savingsAuthor === '우리') authorLabelEl.textContent = '👫 함께한';
        else authorLabelEl.textContent = '전체';
      }

      if (!data.items || data.items.length === 0) {
        listEl.innerHTML = `
          <div class="empty-state glassmorphism">
            <div class="empty-icon">🐷</div>
            <p>기록된 아낀 돈 내역이 없습니다.</p>
            <p style="font-size: 0.85rem; margin-top: 0.3rem;">[아낀 돈 기록하기]를 눌러 첫 절약을 기록해보세요!</p>
          </div>
        `;
        return;
      }

      listEl.innerHTML = '';
      data.items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'saving-item-card';

        let authorColorClass = '';
        if (item.author === '동환') authorColorClass = 'author-blue';
        else if (item.author === '현영') authorColorClass = 'author-pink';

        const authorBadge = item.author ? `<span class="saving-author-tag ${authorColorClass}">${item.author}</span>` : '';
        const descHtml = item.description ? `<p class="saving-desc">${escapeHtml(item.description)}</p>` : '';

        card.innerHTML = `
          <div class="saving-item-left">
            <div class="saving-cat-icon">${getCategoryIcon(item.category)}</div>
            <div class="saving-info">
              <div class="saving-title-row">
                <span class="saving-title">${escapeHtml(item.title)}</span>
                ${authorBadge}
              </div>
              ${descHtml}
              <span class="saving-date-tag">📅 ${item.date} · ${item.category}</span>
            </div>
          </div>
          <div class="saving-item-right">
            <div class="saving-amount-val">+₩${formatWon(item.amount)}</div>
            <div class="saving-item-actions">
              <button class="action-icon-btn edit" title="수정" data-id="${item.id}">✏️</button>
              <button class="action-icon-btn delete" title="삭제" data-id="${item.id}">🗑️</button>
            </div>
        `;

        // Event: Delete
        card.querySelector('.delete').addEventListener('click', async () => {
          if (confirm(`'${item.title}' (${formatWon(item.amount)}원) 기록을 삭제하시겠습니까?`)) {
            await deleteSaving(item.id);
          }
        });

        // Event: Edit
        card.querySelector('.edit').addEventListener('click', () => {
          openEditSavingModal(item);
        });

        listEl.appendChild(card);
      });
    } catch (err) {
      console.error(err);
      listEl.innerHTML = '<div class="empty-state"><p>데이터를 불러오는 중 오류가 발생했습니다.</p></div>';
    }
  };

  const deleteSaving = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/savings/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('삭제 실패');
      showToast('삭제되었습니다.');
      loadSavingsStats();
      loadSavingsList();
    } catch (err) {
      alert(err.message);
    }
  };

  // Modal Handlers
  const modal = document.getElementById('addSavingModal');
  const savingForm = document.getElementById('savingForm');

  const openAddSavingModal = () => {
    document.getElementById('modalSavingTitle').textContent = '아낀 돈 기록하기';
    document.getElementById('savingEditId').value = '';
    document.getElementById('savingAmountInput').value = '';
    document.getElementById('savingTitleInput').value = '';
    document.getElementById('savingDescInput').value = '';
    document.getElementById('savingDateInput').value = getTodayKST();
    document.getElementById('savingCategorySelect').value = '기타';

    // Author radio selection according to current active tab
    if (state.savingsAuthor === '동환') {
      const r = document.getElementById('radioAuthorDonghwan');
      if (r) r.checked = true;
    } else if (state.savingsAuthor === '현영') {
      const r = document.getElementById('radioAuthorHyunyoung');
      if (r) r.checked = true;
    } else {
      const r = document.getElementById('radioAuthorTogether');
      if (r) r.checked = true;
    }

    modal.style.display = 'flex';
    setTimeout(() => document.getElementById('savingAmountInput').focus(), 100);
  };

  const openEditSavingModal = (item) => {
    document.getElementById('modalSavingTitle').textContent = '아낀 돈 수정하기';
    document.getElementById('savingEditId').value = item.id;
    document.getElementById('savingAmountInput').value = item.amount;
    document.getElementById('savingTitleInput').value = item.title;
    document.getElementById('savingDescInput').value = item.description || '';
    document.getElementById('savingDateInput').value = item.date;
    document.getElementById('savingCategorySelect').value = item.category || '기타';

    const authorRadio = document.querySelector(`input[name="savingAuthor"][value="${item.author}"]`);
    if (authorRadio) {
      authorRadio.checked = true;
    } else {
      document.querySelector('input[name="savingAuthor"][value="우리"]').checked = true;
    }

    modal.style.display = 'flex';
  };

  const closeSavingModal = () => {
    modal.style.display = 'none';
  };

  const initSavingsForm = () => {
    document.getElementById('openAddSavingModalBtn').addEventListener('click', openAddSavingModal);
    document.getElementById('closeSavingModalBtn').addEventListener('click', closeSavingModal);
    document.getElementById('cancelSavingBtn').addEventListener('click', closeSavingModal);

    // Author Subtabs (전체 / 동환 / 현영 / 함께)
    document.querySelectorAll('#authorSubTabs .author-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#authorSubTabs .author-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.savingsAuthor = btn.dataset.author;

        // Button label dynamic update
        const btnText = document.getElementById('btnAddSavingText');
        if (btnText) {
          if (state.savingsAuthor === '동환') btnText.textContent = '동환이 아낀 돈 기록하기 💙';
          else if (state.savingsAuthor === '현영') btnText.textContent = '현영이 아낀 돈 기록하기 💖';
          else btnText.textContent = '아낀 돈 기록하기 ➕';
        }

        loadSavingsList();
      });
    });

    // Quick Amount buttons
    document.querySelectorAll('.q-chip[data-add]').forEach(btn => {
      btn.addEventListener('click', () => {
        const addVal = parseInt(btn.dataset.add, 10);
        const amountInput = document.getElementById('savingAmountInput');
        const curr = parseInt(amountInput.value || 0, 10);
        amountInput.value = curr + addVal;
      });
    });

    document.getElementById('clearAmountBtn').addEventListener('click', () => {
      document.getElementById('savingAmountInput').value = '';
    });

    // Example Template chips (카레 대신 햄버거 등)
    document.querySelectorAll('.ex-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('savingTitleInput').value = btn.dataset.text;
        if (btn.dataset.cat) {
          document.getElementById('savingCategorySelect').value = btn.dataset.cat;
        }
      });
    });

    // Form Submit
    savingForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('savingEditId').value;
      const amount = parseInt(document.getElementById('savingAmountInput').value, 10);
      const title = document.getElementById('savingTitleInput').value.trim();
      const date = document.getElementById('savingDateInput').value;
      const category = document.getElementById('savingCategorySelect').value;
      const description = document.getElementById('savingDescInput').value.trim();

      const authorEl = document.querySelector('input[name="savingAuthor"]:checked');
      const author = authorEl ? authorEl.value : (state.savingsAuthor !== 'all' ? state.savingsAuthor : '우리');

      if (!amount || amount <= 0) {
        alert('올바른 아낀 금액을 입력해주세요.');
        return;
      }
      if (!title) {
        alert('항목(제목)을 입력해주세요.');
        return;
      }

      const payload = {
        amount,
        title,
        date: date || getTodayKST(),
        category,
        description,
        author
      };

      try {
        let res;
        if (editId) {
          res = await fetch(`${API_BASE}/savings/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        } else {
          res = await fetch(`${API_BASE}/savings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        }

        if (!res.ok) throw new Error('저장에 실패했습니다.');

        closeSavingModal();
        showToast(editId ? '수정되었습니다! ✨' : `${author}의 아낀 돈이 기록되었습니다! 🎉`);
        loadSavingsStats();
        loadSavingsList();
      } catch (err) {
        alert(err.message);
      }
    });

    // Period Segments
    document.querySelectorAll('#periodSegments .segment-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#periodSegments .segment-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.savingsPeriod = btn.dataset.period;
        loadSavingsList();
      });
    });

    // Category Chips
    document.querySelectorAll('#categoryChips .chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#categoryChips .chip-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.savingsCategory = btn.dataset.cat;
        loadSavingsList();
      });
    });

    // Search Input debounce
    let searchTimeout = null;
    document.getElementById('savingsSearchInput').addEventListener('input', (e) => {
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        state.savingsSearch = e.target.value;
        loadSavingsList();
      }, 300);
    });
  };

  // -------------------------------------------------------------
  // Meetings & Calendar (만난 날 & 캘린더) Module
  // -------------------------------------------------------------
  const loadMeetingsStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/meetings/stats`);
      if (!res.ok) throw new Error('만남 통계 로드 실패');
      const data = await res.json();

      document.getElementById('dDayCount').textContent = data.d_day;
      document.getElementById('calDdayDisplay').textContent = `D+${data.d_day}`;
      document.getElementById('calTotalMeetings').textContent = `${data.total_meetings}일`;
      document.getElementById('calMonthMeetings').textContent = `${data.month_meetings}회`;

      // Next Milestone Replacement (만남 비율 대신 다음 다가오는 기념일 표시!)
      if (data.milestones && data.milestones.length > 0) {
        const upcoming = data.milestones.find(m => m.remaining_days >= 0);
        const nextMilestone = upcoming || data.milestones[data.milestones.length - 1];
        if (nextMilestone) {
          const lbl = document.getElementById('calNextMilestoneLabel');
          const val = document.getElementById('calNextMilestoneVal');
          if (lbl) lbl.textContent = `다음: ${nextMilestone.title}`;
          if (val) val.textContent = nextMilestone.remaining_days === 0 ? '오늘! 🎉' : `D-${nextMilestone.remaining_days}`;
        }
      }

      // Header D-day update
      document.getElementById('msHeroDday').textContent = `D+${data.d_day}`;

      // Render recent meetings feed
      const recentList = document.getElementById('recentMeetingsList');
      recentList.innerHTML = '';
      if (!data.recent_meetings || data.recent_meetings.length === 0) {
        recentList.innerHTML = `
          <div class="empty-state" style="padding: 1.5rem;">
            <p>아직 기록된 최근 만남이 없습니다. 캘린더에서 하트를 눌러보세요!</p>
          </div>
        `;
      } else {
        data.recent_meetings.forEach(m => {
          const item = document.createElement('div');
          item.className = 'recent-item';
          const locText = m.location ? ` @ ${m.location}` : '';
          item.innerHTML = `
            <div class="recent-left">
              <span class="recent-icon">${m.mood_icon || '❤️'}</span>
              <div>
                <div class="recent-date">${m.date}${locText}</div>
                <div class="recent-memo">${escapeHtml(m.note || '소중한 만남 💕')}</div>
              </div>
            </div>
          `;
          recentList.appendChild(item);
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const renderCalendar = async () => {
    const year = state.currentCalYear;
    const month = state.currentCalMonth;

    document.getElementById('calCurrentMonthTitle').textContent = `${year}년 ${month}월`;

    // Fetch meetings for this month
    try {
      const res = await fetch(`${API_BASE}/meetings?year=${year}&month=${month}`);
      const data = await res.json();
      state.meetingsMap = {};
      if (data.meetings) {
        data.meetings.forEach(m => {
          state.meetingsMap[m.date] = m;
        });
      }
    } catch (err) {
      console.error(err);
    }

    const grid = document.getElementById('calDaysGrid');
    grid.innerHTML = '';

    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);

    const prevMonthLastDay = new Date(year, month - 1, 0);
    const startWeekday = firstDay.getDay(); // 0 is Sunday
    const totalDays = lastDay.getDate();

    const todayStr = getTodayKST();
    const startDateStr = state.settings.start_date || '2026-02-20';

    // 1. Previous month trailing days
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = prevMonthLastDay.getDate() - i;
      const cell = document.createElement('div');
      cell.className = 'cal-day-cell other-month';
      cell.innerHTML = `
        <div class="cal-day-top">
          <span class="cal-day-num">${d}</span>
        </div>
      `;
      grid.appendChild(cell);
    }

    // 2. Current month days
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayDate = new Date(year, month - 1, d);
      const weekday = dayDate.getDay();

      const cell = document.createElement('div');
      cell.className = 'cal-day-cell';
      if (weekday === 0) cell.classList.add('sun');
      if (weekday === 6) cell.classList.add('sat');
      if (dateStr === todayStr) cell.classList.add('today');
      if (state.selectedCalDate === dateStr) cell.classList.add('selected');

      const meetingData = state.meetingsMap[dateStr];
      const isMeeting = Boolean(meetingData);
      if (isMeeting) cell.classList.add('meeting-day');

      // Top badges (Start Date ribbon, etc)
      let badgeHtml = '';
      if (dateStr === startDateStr) {
        badgeHtml = '<span class="cal-day-badge">🎀 1일</span>';
      }

      let centerHtml = '';
      if (isMeeting) {
        const icon = meetingData.mood_icon || '❤️';
        centerHtml = `<div class="cal-meeting-heart">${icon}</div>`;
      }

      let noteHtml = '';
      if (meetingData && (meetingData.location || meetingData.note)) {
        const text = meetingData.location || meetingData.note;
        noteHtml = `<div class="cal-day-note-preview">${escapeHtml(text)}</div>`;
      }

      cell.innerHTML = `
        <div class="cal-day-top">
          <span class="cal-day-num">${d}</span>
          ${badgeHtml}
        </div>
        <div class="cal-day-center">${centerHtml}</div>
        ${noteHtml}
      `;

      // Click: Open Detail Box
      cell.addEventListener('click', () => {
        selectDate(dateStr, meetingData);
      });

      grid.appendChild(cell);
    }

    // 3. Next month leading days to complete grid row
    const totalRendered = startWeekday + totalDays;
    const remaining = (7 - (totalRendered % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const cell = document.createElement('div');
      cell.className = 'cal-day-cell other-month';
      cell.innerHTML = `
        <div class="cal-day-top">
          <span class="cal-day-num">${d}</span>
        </div>
      `;
      grid.appendChild(cell);
    }
  };

  const selectDate = (dateStr, meetingData) => {
    state.selectedCalDate = dateStr;

    // Highlight cell in UI
    document.querySelectorAll('.cal-day-cell').forEach(c => c.classList.remove('selected'));

    const detailBox = document.getElementById('dateDetailBox');
    detailBox.style.display = 'block';

    document.getElementById('detailDateText').textContent = dateStr;

    // Calculate D-Day from start date
    const start = new Date(state.settings.start_date);
    const curr = new Date(dateStr);
    const diffDays = Math.floor((curr - start) / (1000 * 60 * 60 * 24)) + 1;
    document.getElementById('detailDdayBadge').textContent = diffDays > 0 ? `D+${diffDays}` : `D${diffDays}`;

    if (meetingData) {
      document.getElementById('detailLocationInput').value = meetingData.location || '';
      document.getElementById('detailNoteInput').value = meetingData.note || '';
      document.getElementById('detailIcon').textContent = meetingData.mood_icon || '❤️';
      setDetailMood(meetingData.mood_icon || '❤️');
      document.getElementById('detailDeleteBtn').style.display = 'inline-block';
    } else {
      document.getElementById('detailLocationInput').value = '';
      document.getElementById('detailNoteInput').value = '';
      document.getElementById('detailIcon').textContent = '❤️';
      setDetailMood('❤️');
      document.getElementById('detailDeleteBtn').style.display = 'none';
    }

    // Scroll into view on mobile
    if (window.innerWidth <= 768) {
      detailBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const setDetailMood = (mood) => {
    document.querySelectorAll('#moodIconsContainer .mood-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mood === mood);
    });
    document.getElementById('detailIcon').textContent = mood;
  };

  const initCalendarControls = () => {
    // Current date defaults to today's month
    const today = new Date();
    state.currentCalYear = today.getFullYear();
    state.currentCalMonth = today.getMonth() + 1;

    document.getElementById('calPrevMonthBtn').addEventListener('click', () => {
      state.currentCalMonth--;
      if (state.currentCalMonth < 1) {
        state.currentCalMonth = 12;
        state.currentCalYear--;
      }
      renderCalendar();
    });

    document.getElementById('calNextMonthBtn').addEventListener('click', () => {
      state.currentCalMonth++;
      if (state.currentCalMonth > 12) {
        state.currentCalMonth = 1;
        state.currentCalYear++;
      }
      renderCalendar();
    });

    document.getElementById('calTodayBtn').addEventListener('click', () => {
      const now = new Date();
      state.currentCalYear = now.getFullYear();
      state.currentCalMonth = now.getMonth() + 1;
      renderCalendar();
      selectDate(getTodayKST(), state.meetingsMap[getTodayKST()]);
    });

    document.getElementById('closeDetailBoxBtn').addEventListener('click', () => {
      document.getElementById('dateDetailBox').style.display = 'none';
      state.selectedCalDate = null;
      renderCalendar();
    });

    // Mood Selector Buttons
    document.querySelectorAll('#moodIconsContainer .mood-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        setDetailMood(btn.dataset.mood);
      });
    });

    // Save Meeting Detail
    document.getElementById('detailSaveBtn').addEventListener('click', async () => {
      if (!state.selectedCalDate) return;
      const date = state.selectedCalDate;
      const location = document.getElementById('detailLocationInput').value.trim();
      const note = document.getElementById('detailNoteInput').value.trim();
      const activeMoodBtn = document.querySelector('#moodIconsContainer .mood-btn.active');
      const mood_icon = activeMoodBtn ? activeMoodBtn.dataset.mood : '❤️';

      try {
        const res = await fetch(`${API_BASE}/meetings/toggle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            date,
            location,
            note,
            mood_icon
          })
        });
        if (!res.ok) throw new Error('만남 저장 실패');
        showToast('만난 날이 기록되었습니다! 💕');
        await loadMeetingsStats();
        await renderCalendar();
        selectDate(date, state.meetingsMap[date]);
      } catch (err) {
        alert(err.message);
      }
    });

    // Delete Meeting
    document.getElementById('detailDeleteBtn').addEventListener('click', async () => {
      if (!state.selectedCalDate) return;
      if (!confirm(`${state.selectedCalDate} 만남 체크를 해제하시겠습니까?`)) return;

      try {
        const res = await fetch(`${API_BASE}/meetings/${state.selectedCalDate}`, {
          method: 'DELETE'
        });
        if (!res.ok) throw new Error('만남 해제 실패');
        showToast('만남 체크가 해제되었습니다.');
        document.getElementById('dateDetailBox').style.display = 'none';
        state.selectedCalDate = null;
        await loadMeetingsStats();
        await renderCalendar();
      } catch (err) {
        alert(err.message);
      }
    });
  };

  // -------------------------------------------------------------
  // Milestones & D-Day Module
  // -------------------------------------------------------------
  const loadMilestones = async () => {
    try {
      const res = await fetch(`${API_BASE}/meetings/stats`);
      if (!res.ok) throw new Error('기념일 로드 실패');
      const data = await res.json();

      document.getElementById('msHeroDday').textContent = `D+${data.d_day}`;

      const grid = document.getElementById('milestonesGrid');
      grid.innerHTML = '';

      if (data.milestones) {
        data.milestones.forEach(ms => {
          const card = document.createElement('div');
          card.className = 'milestone-card';

          let statusBadgeClass = 'future';
          let statusText = `D-${ms.remaining_days}`;

          if (ms.is_today) {
            statusBadgeClass = 'd-day';
            statusText = '오늘! 🎉';
            card.classList.add('today');
          } else if (ms.is_past) {
            statusBadgeClass = 'passed';
            statusText = `${Math.abs(ms.remaining_days)}일 전`;
            card.classList.add('passed');
          }

          card.innerHTML = `
            <div class="ms-card-top">
              <span class="ms-title">💖 ${ms.title}</span>
              <span class="ms-status-badge ${statusBadgeClass}">${statusText}</span>
            </div>
            <div class="ms-date">${ms.target_date}</div>
            <div class="ms-remain-text">${ms.is_today ? '오늘 기념일!' : (ms.is_past ? '지나간 추억' : `${ms.remaining_days}일 남음`)}</div>
          `;
          grid.appendChild(card);
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  // -------------------------------------------------------------
  // Settings Module
  // -------------------------------------------------------------
  const loadSettings = async () => {
    try {
      const res = await fetch(`${API_BASE}/settings`);
      if (!res.ok) return;
      const data = await res.json();
      state.settings = { ...state.settings, ...data };

      if (state.settings.couple_title) {
        document.getElementById('coupleTitle').textContent = state.settings.couple_title;
        document.title = `${state.settings.couple_title} 💕`;
      }
      if (state.settings.partner1) {
        document.getElementById('lblAuthorMe').textContent = state.settings.partner1;
      }
      if (state.settings.partner2) {
        document.getElementById('lblAuthorYou').textContent = state.settings.partner2;
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadSettingsForm = () => {
    document.getElementById('settingStartDate').value = state.settings.start_date || '2026-02-20';
    document.getElementById('settingCoupleTitle').value = state.settings.couple_title || '동환 & 현영의 러브 다이어리 💕';
    document.getElementById('settingPartner1').value = state.settings.partner1 || '동환';
    document.getElementById('settingPartner2').value = state.settings.partner2 || '현영';
  };

  const initSettingsForm = () => {
    document.getElementById('settingsForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        start_date: document.getElementById('settingStartDate').value,
        couple_title: document.getElementById('settingCoupleTitle').value.trim() || '동환 & 현영의 러브 다이어리 💕',
        partner1: document.getElementById('settingPartner1').value.trim() || '동환',
        partner2: document.getElementById('settingPartner2').value.trim() || '현영'
      };

      try {
        const res = await fetch(`${API_BASE}/settings`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error('설정 저장 실패');
        showToast('설정이 저장되었습니다! ✨');
        await loadSettings();
        await loadMeetingsStats();
      } catch (err) {
        alert(err.message);
      }
    });
  };

  // Helper: HTML escaping
  const escapeHtml = (text) => {
    if (!text) return '';
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return text.toString().replace(/[&<>"']/g, m => map[m]);
  };

  // -------------------------------------------------------------
  // Application Entry Point
  // -------------------------------------------------------------
  const initApp = async () => {
    await loadSettings();
    initTabs();
    initSavingsForm();
    initCalendarControls();
    initSettingsForm();

    // Default first tab load
    loadSavingsStats();
    loadSavingsList();
    loadMeetingsStats();
  };

  document.addEventListener('DOMContentLoaded', initApp);
})();
