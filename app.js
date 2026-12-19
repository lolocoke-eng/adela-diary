const STORAGE_KEY = 'adela_monet_pwa_v2';

const DEFAULT_STATE = {
  categories: ['工作事務', '屋企雜務', '個人事務', '貓咪護理'],
  icalUrl: '',
  customAvatar: './assets/icon-nav.png',
  reminders: [],
  todos: [],
  expenses: [],
  calendarEvents: [],
  hiddenEventIds: [],
  lastSyncedAt: '',
  weatherCache: null
};

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('monet_family_pwa_v1');
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      categories: Array.isArray(parsed.categories) && parsed.categories.length === 4
        ? parsed.categories
        : [...DEFAULT_STATE.categories],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      todos: Array.isArray(parsed.todos) ? parsed.todos : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
      hiddenEventIds: Array.isArray(parsed.hiddenEventIds) ? parsed.hiddenEventIds : []
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getTodayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMonthKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatChineseDate(date = new Date()) {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return {
    dateStr: `${y}年${m}月${d}日`,
    weekdayStr: weekdays[date.getDay()]
  };
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------------- Weather (Hong Kong Observatory Open Data) ---------------- */
const HKO_ICON_MAP = {
  50: '☀️ 陽光充沛',
  51: '🌤️ 間有陽光',
  52: '⛅ 短暫陽光',
  53: '🌦️ 間有驟雨',
  54: '🌦️ 間有驟雨',
  60: '☁️ 多雲',
  61: '☁️ 密雲',
  62: '🌧️ 微雨',
  63: '🌧️ 有雨',
  64: '🌧️ 大雨',
  65: '⛈️ 雷暴',
  70: '🌙 天色良好',
  71: '🌙 天色良好',
  72: '🌙 天色良好',
  73: '🌙 天色良好',
  74: '🌙 天色良好',
  75: '🌙 天色良好',
  76: '☁️ 大致多雲',
  77: '🌤️ 天色大致良好',
  80: '💨 大風',
  81: '🍂 乾燥',
  82: '💧 潮濕',
  83: '🌫️ 有霧',
  84: '🌫️ 薄霧',
  85: '🌫️ 煙霞',
  90: '🌡️ 炎熱',
  91: '🌡️ 酷熱',
  92: '❄️ 寒冷',
  93: '❄️ 嚴寒'
};

function describeHkoIcon(iconCode) {
  return HKO_ICON_MAP[iconCode] || '🌤️ 天氣';
}

function renderWeatherFromCache() {
  const el = document.getElementById('todayWeatherText');
  if (!state.weatherCache) {
    el.textContent = '香港天氣：點擊「更新」讀取實時天氣';
    return;
  }
  const w = state.weatherCache;
  const rangeText = (w.min != null && w.max != null) ? `（${w.min}°–${w.max}°）` : '';
  el.textContent = `香港天氣：${w.desc} ${w.temp}°C${rangeText} · 濕度 ${w.humidity}%`;
}

async function fetchTodayWeather() {
  const el = document.getElementById('todayWeatherText');
  el.textContent = '香港天氣：更新中…';
  try {
    const url = 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc';
    const res = await fetch(url);
    if (!res.ok) throw new Error('weather_fetch_failed');
    const data = await res.json();
    const temps = data.temperature?.data || [];
    const hkoTemp = temps.find((t) => t.place === '香港天文台') || temps[0];
    const hums = data.humidity?.data || [];
    const hkoHum = hums[0];
    const iconCode = Array.isArray(data.icon) ? data.icon[0] : data.icon;
    if (!hkoTemp || hkoTemp.value == null) throw new Error('weather_missing_temp');

    state.weatherCache = {
      desc: describeHkoIcon(iconCode),
      temp: Math.round(hkoTemp.value),
      humidity: Math.round(hkoHum?.value ?? 70),
      min: null,
      max: null,
      updatedAt: Date.now()
    };
    saveState();
    renderWeatherFromCache();
  } catch {
    renderWeatherFromCache();
  }
}

/* ---------------- Tab Navigation ---------------- */
function initNavigation() {
  const navBtns = document.querySelectorAll('.nav-btn');
  const views = document.querySelectorAll('.tab-view');

  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.tab;
      navBtns.forEach((b) => b.classList.toggle('active', b === btn));
      views.forEach((v) => v.classList.toggle('active', v.id === targetId));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

/* ---------------- Render Today Overview ---------------- */
function renderHero() {
  const now = new Date();
  const { dateStr, weekdayStr } = formatChineseDate(now);
  document.getElementById('todayDateText').textContent = dateStr;
  document.getElementById('todayWeekdayText').textContent = weekdayStr;
  renderWeatherFromCache();
}

function renderTodayReminders() {
  const container = document.getElementById('todayRemindersList');
  const todayKey = getTodayKey();
  const manualToday = state.reminders.filter((r) => !r.date || r.date === todayKey);

  const calToday = state.calendarEvents.filter(
    (ev) => ev.date === todayKey && !state.hiddenEventIds.includes(ev.id)
  );

  if (manualToday.length === 0 && calToday.length === 0) {
    container.innerHTML = '<div class="empty-hint">暫無提醒</div>';
    return;
  }

  let html = '';

  manualToday.forEach((item) => {
    html += `
      <div class="reminder-item ${item.done ? 'done' : ''}">
        <label class="item-main">
          <input class="item-check" type="checkbox" data-action="toggle-reminder" data-id="${escapeHtml(item.id)}" ${item.done ? 'checked' : ''} />
          <div>
            <div class="item-text">${escapeHtml(item.text)}</div>
            <span class="item-tag">手動提醒</span>
          </div>
        </label>
        <button class="btn-hide" type="button" data-action="delete-reminder" data-id="${escapeHtml(item.id)}" title="刪除提醒" aria-label="刪除提醒">✕</button>
      </div>
    `;
  });

  calToday.forEach((ev) => {
    const timeLabel = ev.allDay ? '全天日曆' : `${ev.startTime || ''} 日曆`;
    html += `
      <div class="reminder-item">
        <div class="item-main">
          <div>
            <div class="item-text">${escapeHtml(ev.title)}</div>
            <span class="item-tag cal">${escapeHtml(timeLabel)}</span>
          </div>
        </div>
        <button class="btn-hide" type="button" data-action="hide-cal-event" data-id="${escapeHtml(ev.id)}" title="隱藏此日曆活動" aria-label="隱藏此日曆活動">✕</button>
      </div>
    `;
  });

  container.innerHTML = html;
}

function timeSlotSortWeight(slot, customTime) {
  if (customTime) {
    const [hh, mm] = customTime.split(':').map(Number);
    return (hh || 0) * 60 + (mm || 0);
  }
  switch (slot) {
    case '全天': return 0;
    case '上午': return 9 * 60;
    case '下午': return 14 * 60;
    case '晚上': return 19 * 60;
    default: return 12 * 60;
  }
}

function renderTodaySchedule() {
  const container = document.getElementById('todayScheduleList');
  const todayKey = getTodayKey();

  const calItems = state.calendarEvents
    .filter((ev) => ev.date === todayKey && !state.hiddenEventIds.includes(ev.id))
    .map((ev) => ({
      isCal: true,
      title: ev.title,
      timeDisplay: ev.allDay ? '全天' : (ev.endTime ? `${ev.startTime} - ${ev.endTime}` : ev.startTime || '日曆活動'),
      note: ev.location || '',
      weight: ev.allDay ? 0 : timeSlotSortWeight('自訂時間', ev.startTime)
    }));

  const todoItems = state.todos
    .filter((t) => t.date === todayKey && !t.done)
    .map((t) => ({
      isCal: false,
      title: t.title,
      timeDisplay: t.timeSlot === '自訂時間' && t.customTime ? t.customTime : (t.timeSlot || '全天'),
      note: `${t.category}${t.note ? ' · ' + t.note : ''}`,
      weight: timeSlotSortWeight(t.timeSlot, t.customTime)
    }));

  const merged = [...calItems, ...todoItems].sort((a, b) => a.weight - b.weight);

  if (merged.length === 0) {
    container.innerHTML = '<div class="empty-hint">今日清閒</div>';
    return;
  }

  container.innerHTML = merged
    .map(
      (item) => `
      <div class="schedule-item ${item.isCal ? 'cal-event' : ''}">
        <div class="schedule-time">${escapeHtml(item.timeDisplay)}</div>
        <div class="schedule-title">${escapeHtml(item.title)}</div>
        ${item.note ? `<div class="schedule-note">${escapeHtml(item.note)}</div>` : ''}
      </div>
    `
    )
    .join('');
}

/* ---------------- Render Todos by Category ---------------- */
function renderTodoCategories() {
  const container = document.getElementById('todoCategoriesContainer');
  const categories = state.categories;

  container.innerHTML = categories
    .map((cat) => {
      const items = state.todos
        .filter((t) => t.category === cat)
        .sort((a, b) => Number(a.done) - Number(b.done) || (a.date || '').localeCompare(b.date || ''));

      const rowsHtml = items.length
        ? items
            .map((t) => {
              const slotText = t.timeSlot === '自訂時間' && t.customTime ? t.customTime : (t.timeSlot || '全天');
              return `
                <div class="todo-row ${t.done ? 'done' : ''}">
                  <label class="item-main" style="cursor: pointer;">
                    <input class="item-check" type="checkbox" data-action="toggle-todo" data-id="${escapeHtml(t.id)}" ${t.done ? 'checked' : ''} />
                    <div class="todo-body">
                      <div class="todo-title">${escapeHtml(t.title)}</div>
                      <div class="todo-meta">
                        <span class="meta-pill">${escapeHtml(t.date || '未設日期')}</span>
                        <span class="meta-pill slot">${escapeHtml(slotText)}</span>
                      </div>
                      ${t.note ? `<div class="todo-note">${escapeHtml(t.note)}</div>` : ''}
                    </div>
                  </label>
                  <div class="todo-actions">
                    <button class="btn-icon-soft" type="button" data-action="edit-todo" data-id="${escapeHtml(t.id)}" title="編輯" aria-label="編輯">✎</button>
                    <button class="btn-icon-soft danger" type="button" data-action="delete-todo" data-id="${escapeHtml(t.id)}" title="刪除" aria-label="刪除">✕</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : '<div class="empty-hint" style="padding: 10px 4px;">此分類暫無待辦事項。</div>';

      return `
        <article class="glass-card category-card">
          <div class="category-header">
            <div class="category-title-wrap">
              <span class="category-dot"></span>
              <h3 class="category-name">${escapeHtml(cat)}</h3>
              <span class="category-count">${items.filter((i) => !i.done).length} 項</span>
            </div>
            <button class="btn-add-cat" type="button" data-action="open-add-todo" data-category="${escapeHtml(cat)}">+ 新增</button>
          </div>
          <div class="item-list">${rowsHtml}</div>
        </article>
      `;
    })
    .join('');
}

/* ---------------- Render Shopping & Expenses ---------------- */
function formatHKD(val) {
  const num = Number(val) || 0;
  return 'HK$ ' + (Number.isInteger(num) ? num.toLocaleString('en-US') : num.toFixed(1));
}

function renderExpenses() {
  const todayKey = getTodayKey();
  const monthKey = getMonthKey();

  const todaySum = state.expenses
    .filter((e) => e.date === todayKey)
    .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

  const monthSum = state.expenses
    .filter((e) => (e.date || '').startsWith(monthKey))
    .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);

  document.getElementById('todayExpenseTotal').textContent = formatHKD(todaySum);
  document.getElementById('monthExpenseTotal').textContent = formatHKD(monthSum);
  document.getElementById('expenseCountBadge').textContent = `${state.expenses.length} 筆`;

  const listEl = document.getElementById('expenseList');
  if (state.expenses.length === 0) {
    listEl.innerHTML = '<div class="empty-hint">暫無購物記賬紀錄，可在上方新增第一筆。</div>';
    return;
  }

  const sorted = [...state.expenses].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  listEl.innerHTML = sorted
    .map(
      (ex) => `
      <div class="todo-row">
        <div class="todo-body">
          <div class="todo-title">${escapeHtml(ex.title)}</div>
          <div class="todo-meta">
            <span class="meta-pill price">${formatHKD(ex.amount)}</span>
            <span class="meta-pill slot">${escapeHtml(ex.category)}</span>
            <span class="meta-pill">${escapeHtml(ex.date || '')}</span>
          </div>
          ${ex.note ? `<div class="todo-note">${escapeHtml(ex.note)}</div>` : ''}
        </div>
        <div class="todo-actions">
          <button class="btn-icon-soft danger" type="button" data-action="delete-expense" data-id="${escapeHtml(ex.id)}" title="刪除" aria-label="刪除">✕</button>
        </div>
      </div>
    `
    )
    .join('');
}

/* ---------------- Render Settings & Avatar ---------------- */
function renderSettings() {
  for (let i = 0; i < 4; i++) {
    const inp = document.getElementById(`catInput${i}`);
    if (inp) inp.value = state.categories[i] || '';
  }
  document.getElementById('icalUrlInput').value = state.icalUrl || '';

  const avatarSrc = state.customAvatar || './assets/icon-nav.png';
  document.getElementById('brandAvatar').src = avatarSrc;

  document.querySelectorAll('#catPickerGrid .cat-pick-btn').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.avatar === avatarSrc);
  });

  const syncStatus = document.getElementById('syncStatus');
  if (state.lastSyncedAt) {
    syncStatus.textContent = `上次同步：${state.lastSyncedAt}（已載入 ${state.calendarEvents.length} 項活動）`;
    syncStatus.classList.remove('error');
  }
}

function renderAll() {
  renderHero();
  renderTodayReminders();
  renderTodaySchedule();
  renderTodoCategories();
  renderExpenses();
  renderSettings();
}

/* ---------------- Inline Reminder Events ---------------- */
function initTodayReminderHandlers() {
  const toggleBtn = document.getElementById('toggleAddReminderBtn');
  const box = document.getElementById('inlineReminderBox');
  const input = document.getElementById('reminderInput');
  const saveBtn = document.getElementById('saveReminderBtn');
  const cancelBtn = document.getElementById('cancelReminderBtn');

  toggleBtn.addEventListener('click', () => {
    box.classList.toggle('open');
    if (box.classList.contains('open')) input.focus();
  });

  cancelBtn.addEventListener('click', () => {
    input.value = '';
    box.classList.remove('open');
  });

  const submitReminder = () => {
    const text = input.value.trim();
    if (!text) return;
    state.reminders.unshift({
      id: 'rem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      text,
      date: getTodayKey(),
      done: false
    });
    saveState();
    input.value = '';
    box.classList.remove('open');
    renderTodayReminders();
  };

  saveBtn.addEventListener('click', submitReminder);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitReminder();
    }
  });

  document.getElementById('todayRemindersList').addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id;

    if (action === 'toggle-reminder') {
      const item = state.reminders.find((r) => r.id === id);
      if (item) {
        item.done = !item.done;
        saveState();
        renderTodayReminders();
      }
    } else if (action === 'delete-reminder') {
      state.reminders = state.reminders.filter((r) => r.id !== id);
      saveState();
      renderTodayReminders();
    } else if (action === 'hide-cal-event') {
      if (!state.hiddenEventIds.includes(id)) {
        state.hiddenEventIds.push(id);
        saveState();
        renderTodayReminders();
        renderTodaySchedule();
      }
    }
  });

  document.getElementById('refreshWeatherBtn').addEventListener('click', fetchTodayWeather);
}

/* ---------------- Todo Modal & CRUD ---------------- */
function initTodoHandlers() {
  const modal = document.getElementById('todoModal');
  const form = document.getElementById('todoForm');
  const titleEl = document.getElementById('todoModalTitle');
  const editIdEl = document.getElementById('todoEditId');
  const catField = document.getElementById('todoCategoryField');
  const titleInput = document.getElementById('todoTitleInput');
  const dateInput = document.getElementById('todoDateInput');
  const slotInput = document.getElementById('todoTimeSlotInput');
  const customTimeGroup = document.getElementById('customTimeGroup');
  const customTimeInput = document.getElementById('todoCustomTimeInput');
  const noteInput = document.getElementById('todoNoteInput');

  const closeModal = () => {
    modal.classList.remove('open');
    form.reset();
    customTimeGroup.style.display = 'none';
  };

  slotInput.addEventListener('change', () => {
    customTimeGroup.style.display = slotInput.value === '自訂時間' ? 'flex' : 'none';
  });

  document.getElementById('closeTodoModalBtn').addEventListener('click', closeModal);
  document.getElementById('cancelTodoModalBtn').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.getElementById('todoCategoriesContainer').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'open-add-todo') {
      const cat = btn.dataset.category;
      titleEl.textContent = `新增「${cat}」`;
      editIdEl.value = '';
      catField.value = cat;
      titleInput.value = '';
      dateInput.value = getTodayKey();
      slotInput.value = '全天';
      customTimeGroup.style.display = 'none';
      customTimeInput.value = '09:00';
      noteInput.value = '';
      modal.classList.add('open');
      titleInput.focus();
    } else if (action === 'toggle-todo') {
      const id = btn.dataset.id;
      const item = state.todos.find((t) => t.id === id);
      if (item) {
        item.done = !item.done;
        saveState();
        renderTodoCategories();
        renderTodaySchedule();
      }
    } else if (action === 'edit-todo') {
      const id = btn.dataset.id;
      const item = state.todos.find((t) => t.id === id);
      if (!item) return;
      titleEl.textContent = `編輯「${item.category}」`;
      editIdEl.value = item.id;
      catField.value = item.category;
      titleInput.value = item.title;
      dateInput.value = item.date || getTodayKey();
      slotInput.value = item.timeSlot || '全天';
      customTimeGroup.style.display = slotInput.value === '自訂時間' ? 'flex' : 'none';
      customTimeInput.value = item.customTime || '09:00';
      noteInput.value = item.note || '';
      modal.classList.add('open');
      titleInput.focus();
    } else if (action === 'delete-todo') {
      const id = btn.dataset.id;
      state.todos = state.todos.filter((t) => t.id !== id);
      saveState();
      renderTodoCategories();
      renderTodaySchedule();
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = titleInput.value.trim();
    if (!title) return;

    const payload = {
      category: catField.value || state.categories[0],
      title,
      date: dateInput.value || getTodayKey(),
      timeSlot: slotInput.value,
      customTime: slotInput.value === '自訂時間' ? customTimeInput.value : '',
      note: noteInput.value.trim()
    };

    const existingId = editIdEl.value;
    if (existingId) {
      const idx = state.todos.findIndex((t) => t.id === existingId);
      if (idx !== -1) {
        state.todos[idx] = { ...state.todos[idx], ...payload };
      }
    } else {
      state.todos.unshift({
        id: 'todo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        done: false,
        ...payload
      });
    }

    saveState();
    closeModal();
    renderTodoCategories();
    renderTodaySchedule();
  });
}

/* ---------------- Shopping & Expense Handlers ---------------- */
function initExpenseHandlers() {
  const dateInp = document.getElementById('expenseDateInput');
  dateInp.value = getTodayKey();

  document.getElementById('expenseForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('expenseTitleInput').value.trim();
    const amount = parseFloat(document.getElementById('expenseAmountInput').value);
    const category = document.getElementById('expenseCategoryInput').value;
    const date = dateInp.value || getTodayKey();
    const note = document.getElementById('expenseNoteInput').value.trim();

    if (!title || isNaN(amount)) return;

    state.expenses.unshift({
      id: 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      title,
      amount,
      category,
      date,
      note
    });
    saveState();
    e.target.reset();
    dateInp.value = getTodayKey();
    renderExpenses();
  });

  document.getElementById('expenseList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="delete-expense"]');
    if (!btn) return;
    const id = btn.dataset.id;
    state.expenses = state.expenses.filter((ex) => ex.id !== id);
    saveState();
    renderExpenses();
  });
}

/* ---------------- iCal (.ics) Parser ---------------- */
function parseIcsDate(rawVal) {
  const val = rawVal.trim();
  if (/^\d{8}$/.test(val)) {
    return {
      date: `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`,
      time: '',
      allDay: true
    };
  }
  const m = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;

  const d = m[7] === 'Z'
    ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]))
    : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);

  return {
    date: getTodayKey(d),
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
    allDay: false
  };
}

function parseIcsText(icsText) {
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const events = [];
  let current = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = {};
    } else if (line === 'END:VEVENT') {
      if (current && current.dtstart && current.summary) {
        events.push({
          id: current.uid || `${current.dtstart.date}_${current.summary}`,
          title: current.summary.replace(/\\n/g, ' ').replace(/\\,/g, ','),
          date: current.dtstart.date,
          startTime: current.dtstart.time,
          endTime: current.dtend ? current.dtend.time : '',
          allDay: current.dtstart.allDay,
          location: (current.location || '').replace(/\\,/g, ',')
        });
      }
      current = null;
    } else if (current) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const keyPart = line.slice(0, colonIdx).split(';')[0].toUpperCase();
      const valuePart = line.slice(colonIdx + 1);

      if (keyPart === 'UID') current.uid = valuePart.trim();
      else if (keyPart === 'SUMMARY') current.summary = valuePart.trim();
      else if (keyPart === 'LOCATION') current.location = valuePart.trim();
      else if (keyPart === 'DTSTART') current.dtstart = parseIcsDate(valuePart);
      else if (keyPart === 'DTEND') current.dtend = parseIcsDate(valuePart);
    }
  }
  return events;
}

async function syncIcalFromUrl(url) {
  const statusEl = document.getElementById('syncStatus');
  if (!url) {
    statusEl.textContent = '請先貼上私人 iCal 網址，或改用「匯入 .ics 檔案」。';
    statusEl.classList.add('error');
    return;
  }

  statusEl.textContent = '正在同步 Google 日曆…';
  statusEl.classList.remove('error');

  const candidates = [
    url,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    `https://corsproxy.io/?${encodeURIComponent(url)}`
  ];

  let icsText = '';
  for (const targetUrl of candidates) {
    try {
      const res = await fetch(targetUrl);
      if (res.ok) {
        const text = await res.text();
        if (text.includes('BEGIN:VCALENDAR')) {
          icsText = text;
          break;
        }
      }
    } catch {
      // Try next fallback
    }
  }

  if (!icsText) {
    statusEl.textContent = '無法直接連線讀取該網址（可能受瀏覽器跨域限制）。建議從 Google 日曆匯出 .ics 後，使用「匯入 .ics 檔案」。';
    statusEl.classList.add('error');
    return;
  }

  const parsed = parseIcsText(icsText);
  state.calendarEvents = parsed;
  state.lastSyncedAt = new Date().toLocaleString('zh-HK', { hour12: false });
  saveState();
  renderTodayReminders();
  renderTodaySchedule();
  renderSettings();
}

/* ---------------- Settings & Backup Handlers ---------------- */
function initSettingsHandlers() {
  const catStatus = document.getElementById('catStatus');
  const avatarStatus = document.getElementById('avatarStatus');
  const syncStatus = document.getElementById('syncStatus');
  const backupStatus = document.getElementById('backupStatus');

  document.getElementById('saveCategoriesBtn').addEventListener('click', () => {
    const nextCats = [0, 1, 2, 3].map((i) => {
      const val = document.getElementById(`catInput${i}`).value.trim();
      return val || DEFAULT_STATE.categories[i];
    });
    const oldCats = [...state.categories];
    state.categories = nextCats;

    // Migrate existing todos if a category slot was renamed
    state.todos.forEach((t) => {
      const oldIdx = oldCats.indexOf(t.category);
      if (oldIdx !== -1) {
        t.category = nextCats[oldIdx];
      }
    });

    saveState();
    renderAll();
    catStatus.textContent = '已更新日常待辦四項分類名稱！';
    catStatus.classList.remove('error');
  });

  document.getElementById('catPickerGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.cat-pick-btn');
    if (!btn) return;
    state.customAvatar = btn.dataset.avatar;
    saveState();
    renderSettings();
    avatarStatus.textContent = '已更換頂部徽章圖示！';
    avatarStatus.classList.remove('error');
  });

  document.getElementById('syncIcalBtn').addEventListener('click', () => {
    const url = document.getElementById('icalUrlInput').value.trim();
    state.icalUrl = url;
    saveState();
    syncIcalFromUrl(url);
  });

  document.getElementById('quickSyncBtn').addEventListener('click', () => {
    if (!state.icalUrl) {
      document.querySelector('[data-tab="tab-settings"]').click();
      syncStatus.textContent = '請先在此貼上 Google Calendar iCal 網址或匯入 .ics 檔案。';
      syncStatus.classList.add('error');
      return;
    }
    syncIcalFromUrl(state.icalUrl);
  });

  document.getElementById('icsFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseIcsText(String(reader.result || ''));
      state.calendarEvents = parsed;
      state.lastSyncedAt = new Date().toLocaleString('zh-HK', { hour12: false });
      saveState();
      renderTodayReminders();
      renderTodaySchedule();
      renderSettings();
      syncStatus.textContent = `已從檔案匯入 ${parsed.length} 項日曆活動！`;
      syncStatus.classList.remove('error');
    };
    reader.readAsText(file);
  });

  document.getElementById('unhideEventsBtn').addEventListener('click', () => {
    state.hiddenEventIds = [];
    saveState();
    renderTodayReminders();
    renderTodaySchedule();
    syncStatus.textContent = '已恢復所有被隱藏的日曆活動。';
    syncStatus.classList.remove('error');
  });

  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `adela-daily-backup-${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    backupStatus.textContent = '已匯出 JSON 備份檔案！';
    backupStatus.classList.remove('error');
  });

  document.getElementById('importJsonInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result || '{}'));
        state = { ...structuredClone(DEFAULT_STATE), ...imported };
        saveState();
        renderAll();
        backupStatus.textContent = '已成功還原 JSON 備份資料！';
        backupStatus.classList.remove('error');
      } catch {
        backupStatus.textContent = 'JSON 格式無效，請確認備份檔案是否正確。';
        backupStatus.classList.add('error');
      }
    };
    reader.readAsText(file);
  });
}

/* ---------------- Service Worker ---------------- */
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

/* ---------------- Init ---------------- */
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initTodayReminderHandlers();
  initTodoHandlers();
  initExpenseHandlers();
  initSettingsHandlers();
  renderAll();
  fetchTodayWeather();
  registerServiceWorker();
});
