'use strict';

/* ============================================================
   AURORA — script.js
   Módulos independientes: Clock, Agenda (calendario + tareas),
   Player, Customizer, Carousel. Cada uno se inicializa una sola
   vez y no depende de los demás salvo por las variables CSS.
   ============================================================ */

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

function buzz(ms) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* no-op */ }
}

let toastHideTimer = null;
function showToast(msg, ms = 2200) {
  const el = $('#globalToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastHideTimer);
  toastHideTimer = setTimeout(() => el.classList.remove('show'), ms);
}

function safeScrollIntoView(el, opts) {
  if (!el || typeof el.scrollIntoView !== 'function') return;
  try { el.scrollIntoView(opts); } catch (e) { /* algunos entornos no lo soportan */ }
}

const ES_DAYS_SHORT = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];
const ES_DAYS_FULL = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const ES_MONTHS_SHORT = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];
const ES_MONTHS_FULL = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const pad2 = n => String(n).padStart(2, '0');

/* ============================================================
   1. RELOJ 3D EN BLOQUES + METADATA (batería / día)
   ============================================================ */

const Clock = (() => {
  const timeEl = $('#widgetTime');
  const secEl = $('#widgetSeconds');
  const dateLabelEl = $('#clockDateLabel');
  const battFillBar = $('#batteryFillBar');
  const battLabel = $('#batteryLabel');
  const dateBadge = $('#dateBadge');
  const giantDayEl = $('#giantDayBg');

  let fallbackBattery = null;

  function tick() {
    const now = new Date();
    const h = pad2(now.getHours());
    const m = pad2(now.getMinutes());
    const s = pad2(now.getSeconds());

    setText(timeEl, `${h}:${m}`);
    setText(secEl, s);

    const label = `${ES_DAYS_SHORT[now.getDay()]} ${now.getDate()}  ${ES_MONTHS_SHORT[now.getMonth()]}`;
    setText(dateLabelEl, label);
    setText(dateBadge, `${ES_DAYS_SHORT[now.getDay()]} ${now.getDate()} ${ES_MONTHS_SHORT[now.getMonth()]}`);
    setText(giantDayEl, ES_DAYS_FULL[now.getDay()]);
  }

  function setText(el, val) {
    if (el && el.textContent !== val) el.textContent = val;
  }

  function renderBattery(level) {
    const clamped = Math.max(0, Math.min(1, level));
    if (battFillBar) battFillBar.style.width = `${(clamped * 100).toFixed(0)}%`;
    if (battLabel) battLabel.textContent = `${Math.round(clamped * 100)}%`;
  }

  async function initBattery() {
    try {
      if (navigator.getBattery) {
        const battery = await navigator.getBattery();
        const update = () => renderBattery(battery.level);
        update();
        battery.addEventListener('levelchange', update);
        return;
      }
    } catch (e) { /* fall through to static value */ }
    fallbackBattery = 0.6 + Math.random() * 0.35;
    renderBattery(fallbackBattery);
  }

  function init() {
    tick();
    setInterval(tick, 1000);
    initBattery();
  }

  return { init };
})();

/* ============================================================
   2. AGENDA — Calendario + Tareas con temporizador propio
   ============================================================ */

const Agenda = (() => {
  const calGrid = $('#calGrid');
  const taskInput = $('#taskInput');
  const taskDuration = $('#taskDuration');
  const addBtn = $('#addTaskBtn');
  const taskList = $('#taskList');
  const taskEmpty = $('#taskEmpty');

  let tasks = [];
  let uid = 0;

  function buildCalendar() {
    calGrid.innerHTML = '';
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const today = now.getDate();

    const firstDay = new Date(year, month, 1);
    // Convert JS Sunday-first (0-6) to Monday-first (0-6)
    const leadingBlanks = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells = [];
    for (let i = leadingBlanks; i > 0; i--) {
      cells.push({ day: daysInPrevMonth - i + 1, muted: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, muted: false, today: d === today });
    }
    let nextDay = 1;
    while (cells.length % 7 !== 0) {
      cells.push({ day: nextDay++, muted: true });
    }

    for (const cell of cells) {
      const div = document.createElement('div');
      div.className = 'cal-day' + (cell.muted ? ' muted' : '') + (cell.today ? ' today' : '');
      div.textContent = cell.day;
      if (!cell.muted) {
        div.addEventListener('click', () => DayFocus.open(cell.day));
      }
      calGrid.appendChild(div);
    }
  }

  function formatTime(totalSeconds) {
    const s = Math.max(0, totalSeconds);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    if (h > 0) return `${h}:${pad2(m)}:${pad2(sec)}`;
    return `${pad2(m)}:${pad2(sec)}`;
  }

  function createTask(name, minutes) {
    tasks.push({
      id: ++uid,
      name,
      total: minutes * 60,
      remaining: minutes * 60,
      running: false,
      intervalId: null,
    });
    render();
    buzz(8);
  }

  function addTask() {
    const name = taskInput.value.trim();
    const minutes = Math.max(1, Math.min(180, Number(taskDuration.value) || 25));
    if (!name) {
      taskInput.focus();
      taskInput.classList.add('shake');
      setTimeout(() => taskInput.classList.remove('shake'), 300);
      return;
    }
    createTask(name, minutes);
    taskInput.value = '';
  }

  function clearAllTasks() {
    tasks.forEach(t => t.intervalId && clearInterval(t.intervalId));
    tasks = [];
    render();
  }

  function toggleTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task || task.remaining <= 0) return;
    task.running = !task.running;
    if (task.running) {
      task.intervalId = setInterval(() => {
        task.remaining -= 1;
        if (task.remaining <= 0) {
          task.remaining = 0;
          task.running = false;
          clearInterval(task.intervalId);
        }
        updateTaskCard(task);
      }, 1000);
    } else {
      clearInterval(task.intervalId);
    }
    render();
  }

  function deleteTask(id) {
    const task = tasks.find(t => t.id === id);
    if (task && task.intervalId) clearInterval(task.intervalId);
    tasks = tasks.filter(t => t.id !== id);
    render();
  }

  function updateTaskCard(task) {
    const card = taskList.querySelector(`[data-id="${task.id}"]`);
    if (!card) return;
    const timerEl = card.querySelector('.task-timer span');
    const timerWrap = card.querySelector('.task-timer');
    const btn = card.querySelector('.task-btn');
    timerEl.textContent = formatTime(task.remaining);
    timerWrap.classList.toggle('running', task.running);
    timerWrap.classList.toggle('done', task.remaining <= 0);
    if (task.remaining <= 0) {
      btn.textContent = 'Listo';
      btn.disabled = true;
      btn.classList.remove('running');
    }
  }

  function render() {
    taskEmpty.classList.toggle('hidden', tasks.length > 0);
    taskList.innerHTML = '';
    for (const task of tasks) {
      const card = document.createElement('div');
      card.className = 'task-card';
      card.dataset.id = task.id;
      card.innerHTML = `
        <div class="task-main">
          <div class="task-name">${escapeHtml(task.name)}</div>
          <div class="task-timer${task.running ? ' running' : ''}${task.remaining <= 0 ? ' done' : ''}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 3"></path></svg>
            <span>${formatTime(task.remaining)}</span>
          </div>
        </div>
        <div class="task-actions">
          <button class="task-btn${task.running ? ' running' : ''}" ${task.remaining <= 0 ? 'disabled' : ''}>
            ${task.remaining <= 0 ? 'Listo' : (task.running ? 'Pausar' : 'Iniciar')}
          </button>
          <button class="task-del" aria-label="Eliminar tarea">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg>
          </button>
        </div>
      `;
      card.querySelector('.task-btn').addEventListener('click', () => toggleTask(task.id));
      card.querySelector('.task-del').addEventListener('click', () => deleteTask(task.id));
      taskList.appendChild(card);
    }
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function init() {
    buildCalendar();
    render();
    addBtn.addEventListener('click', addTask);
    taskInput.addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });
    const clearBtn = $('#clearTasksBtn');
    if (clearBtn) clearBtn.addEventListener('click', clearAllTasks);

    const toggleBtn = $('#toggleCalendarBtn');
    const calCard = $('.calendar-card');
    if (toggleBtn && calCard) {
      toggleBtn.addEventListener('click', () => {
        const collapsed = calCard.classList.toggle('collapsed');
        toggleBtn.classList.toggle('collapsed', collapsed);
        buzz(8);
      });
    }
  }

  return { init, createTask };
})();

/* ============================================================
   2b. DAY FOCUS — tarea rápida al tocar un día del calendario
   ============================================================ */

const DayFocus = (() => {
  const veil = $('#dayVeil');
  const sheet = $('#daySheet');
  const closeBtn = $('#closeDaySheet');
  const titleEl = $('#daySheetTitle');
  const input = $('#dayTaskInput');
  const addBtn = $('#dayAddBtn');
  const presets = $$('.preset-btn');

  let currentDay = null;
  let currentMinutes = 60;

  function selectPreset(btn) {
    presets.forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    currentMinutes = Number(btn.dataset.min);
  }

  function open(day) {
    currentDay = day;
    currentMinutes = 60;
    titleEl.textContent = `Día ${day}`;
    input.value = '';
    presets.forEach(p => p.classList.remove('active'));
    presets[0].classList.add('active');
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    veil.classList.add('show');
    setTimeout(() => input.focus(), 300);
  }

  function close() {
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
    veil.classList.remove('show');
  }

  function confirm() {
    const focus = input.value.trim() || 'Enfoque';
    Agenda.createTask(`${focus} (Día ${currentDay})`, currentMinutes);
    close();
  }

  function init() {
    presets.forEach(p => p.addEventListener('click', () => selectPreset(p)));
    addBtn.addEventListener('click', confirm);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') confirm(); });
    closeBtn.addEventListener('click', close);
    veil.addEventListener('click', close);
  }

  return { init, open, close };
})();

/* ============================================================
   3. REPRODUCTOR — Cromo Líquido / Glass
   ============================================================ */

const Player = (() => {
  const card = $('#playerCard');
  const orb = $('#orb');
  const titleEl = $('#trackTitle');
  const artistEl = $('#trackArtist');
  const elapsedEl = $('#timeElapsed');
  const totalEl = $('#timeTotal');
  const fillEl = $('#progressFill');
  const thumbEl = $('#progressThumb');
  const trackEl = $('#progressTrack');
  const playBtn = $('#playBtn');
  const playIcon = $('#playIcon');
  const prevBtn = $('#prevBtn');
  const nextBtn = $('#nextBtn');
  const repeatBtn = $('#repeatBtn');
  const styleToggleBtn = $('#styleToggleBtn');
  const dotsWrap = $('#trackDots');

  const tracks = [
    { title: 'Midnight Glass', artist: 'Aurora Chrome', duration: 202 },
    { title: 'Liquid Horizon', artist: 'Nimbus Field', duration: 187 },
    { title: 'Static Bloom', artist: 'Vaporline', duration: 214 },
  ];

  let index = 0;
  let elapsed = 0;
  let playing = false;
  let tickHandle = null;
  let repeat = false;

  const ICON_PLAY = 'M8 5l12 7-12 7z';
  const ICON_PAUSE = 'M8 5h3v14H8zM13 5h3v14h-3z';

  function fmt(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${pad2(s)}`;
  }

  function renderDots() {
    dotsWrap.innerHTML = tracks.map((_, i) =>
      `<span class="tdot${i === index ? ' active' : ''}"></span>`).join('');
  }

  function renderTrack() {
    const t = tracks[index];
    titleEl.textContent = t.title;
    artistEl.textContent = t.artist;
    totalEl.textContent = fmt(t.duration);
    renderDots();
  }

  function renderProgress() {
    const t = tracks[index];
    const pct = Math.min(100, (elapsed / t.duration) * 100);
    fillEl.style.width = `${pct}%`;
    thumbEl.style.left = `${pct}%`;
    elapsedEl.textContent = fmt(elapsed);
  }

  function setPlaying(state) {
    playing = state;
    playIcon.setAttribute('d', playing ? ICON_PAUSE : ICON_PLAY);
    playBtn.title = playing ? 'Pausar' : 'Reproducir';
    orb.classList.toggle('playing', playing);
    if (playing) {
      clearInterval(tickHandle);
      tickHandle = setInterval(() => {
        elapsed += 0.25;
        const t = tracks[index];
        if (elapsed >= t.duration) {
          if (repeat) {
            elapsed = 0;
          } else {
            goTo(index + 1);
            return;
          }
        }
        renderProgress();
      }, 250);
    } else {
      clearInterval(tickHandle);
    }
  }

  function goTo(newIndex) {
    index = (newIndex + tracks.length) % tracks.length;
    elapsed = 0;
    renderTrack();
    renderProgress();
    if (playing) setPlaying(true);
  }

  function seek(clientX) {
    const rect = trackEl.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    elapsed = pct * tracks[index].duration;
    renderProgress();
  }

  function setStyle(style) {
    card.classList.toggle('chrome', style === 'chrome');
    card.classList.toggle('glass', style === 'glass');
    $$('.toggle-btn[data-style]', $('#playerStyleToggle')).forEach(btn => {
      btn.classList.toggle('active', btn.dataset.style === style);
    });
  }

  function currentStyle() {
    return card.classList.contains('chrome') ? 'chrome' : 'glass';
  }

  function init() {
    renderTrack();
    renderProgress();

    playBtn.addEventListener('click', () => { buzz(10); setPlaying(!playing); });
    nextBtn.addEventListener('click', () => goTo(index + 1));
    prevBtn.addEventListener('click', () => {
      if (elapsed > 3) { elapsed = 0; renderProgress(); }
      else goTo(index - 1);
    });
    repeatBtn.addEventListener('click', () => {
      repeat = !repeat;
      repeatBtn.classList.toggle('active', repeat);
    });
    trackEl.addEventListener('click', e => seek(e.clientX));
    styleToggleBtn.addEventListener('click', () => {
      setStyle(currentStyle() === 'glass' ? 'chrome' : 'glass');
    });
    $('#queueBtn').addEventListener('click', () => goTo(index + 1));
    $('#listBtn').addEventListener('click', () => goTo(index + 1));

    $$('.toggle-btn[data-style]', $('#playerStyleToggle')).forEach(btn => {
      btn.addEventListener('click', () => setStyle(btn.dataset.style));
    });
  }

  return { init, setStyle };
})();

/* ============================================================
   4. CATÁLOGO DE APPS — compartido por el dock y el cajón
   ============================================================ */

const APPS_CATALOG = [
  { id: 'aurora', name: 'Aurora Player', url: null,
    icon: '<path d="M9 18V5l11-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="17" cy="16" r="3"></circle>' },
  { id: 'spotify', name: 'Spotify', url: 'https://open.spotify.com',
    icon: '<path d="M6 10.5c4-1.2 8.2-.9 11.6 1"></path><path d="M6.5 14c3.2-.9 6.6-.7 9.3.8"></path><path d="M7 17.3c2.6-.7 5.3-.5 7.4.7"></path>' },
  { id: 'audiomack', name: 'Audiomack', url: 'https://audiomack.com',
    icon: '<path d="M4 15V9a2 2 0 0 1 2-2h1l5-4v18l-5-4H6a2 2 0 0 1-2-2z"></path><path d="M16.5 8.5a5 5 0 0 1 0 7"></path><path d="M19 6a8.5 8.5 0 0 1 0 12"></path>' },
  { id: 'ytmusic', name: 'YT Music', url: 'https://music.youtube.com',
    icon: '<circle cx="12" cy="12" r="9"></circle><path d="M10 8.5l6 3.5-6 3.5z"></path>' },
  { id: 'whatsapp', name: 'WhatsApp', url: 'https://web.whatsapp.com',
    icon: '<path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 8.6 8.6 0 0 1-3.5-.7L3 21l1.8-5.4A8.4 8.4 0 1 1 21 11.5z"></path>' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com',
    icon: '<path d="M12 3l1.8 5.6L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.4z"></path>' },
  { id: 'maps', name: 'Maps', url: 'https://maps.google.com',
    icon: '<path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z"></path><circle cx="12" cy="9.5" r="2.4"></circle>' },
  { id: 'instagram', name: 'Instagram', url: 'https://instagram.com',
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"></rect><circle cx="12" cy="12" r="4"></circle>' },
  { id: 'facebook', name: 'Facebook', url: 'https://facebook.com',
    icon: '<circle cx="12" cy="12" r="9"></circle><path d="M14 8h-1.5a1.5 1.5 0 0 0-1.5 1.5V11h3l-.5 3H11v6"></path>' },
  { id: 'gmail', name: 'Gmail', url: 'https://mail.google.com',
    icon: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><path d="M4 6.5l8 6 8-6"></path>' },
  { id: 'camera', name: 'Cámara', url: null,
    icon: '<path d="M4 8h3l2-2h6l2 2h3v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8z"></path><circle cx="12" cy="13.5" r="3.5"></circle>' },
  { id: 'photos', name: 'Fotos', url: null,
    icon: '<rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="8.5" cy="9.5" r="1.7"></circle><path d="M21 16l-5.5-5.5L7 19"></path>' },
  { id: 'notes', name: 'Notas', url: null,
    icon: '<path d="M6 3h9l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"></path><path d="M14 3v5h5"></path><path d="M8 13h8M8 17h5"></path>' },
  { id: 'calculator', name: 'Calculadora', url: null,
    icon: '<rect x="5" y="3" width="14" height="18" rx="2"></rect><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01"></path>' },
  { id: 'phone', name: 'Teléfono', url: null,
    icon: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.7a2 2 0 0 1-.4 2.1L8.1 9.7a16 16 0 0 0 6.2 6.2l1.2-1.2a2 2 0 0 1 2.1-.4c.9.3 1.8.5 2.7.6a2 2 0 0 1 1.7 2z"></path>' },
  { id: 'browser', name: 'Navegador', url: null,
    icon: '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3c2.5 2.7 3.8 6 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-6-3.8-9S9.5 5.7 12 3z"></path>' },
  { id: 'clockapp', name: 'Reloj', url: null,
    icon: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3.5 2"></path>' },
  { id: 'uber', name: 'Uber', url: 'https://m.uber.com',
    icon: '<rect x="3" y="10" width="18" height="7" rx="2"></rect><path d="M6 10l1.5-4h9L18 10"></path><circle cx="7.5" cy="17.5" r="1.3"></circle><circle cx="16.5" cy="17.5" r="1.3"></circle>' },
  { id: 'sysettings', name: 'Ajustes', url: null,
    icon: '<circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' },
];

const DEFAULT_PINNED = ['spotify', 'whatsapp', 'gemini', 'maps'];
const MAX_PINNED = 6;

/**
 * Abre un enlace externo simulando el click de un <a> real en vez de
 * usar window.open(). Muchos entornos de vista previa (iframes en
 * sandbox, algunos navegadores in-app) bloquean window.open() por
 * seguridad pero sí permiten el click de un enlace genuino con
 * target="_blank". En un navegador normal ambos funcionan igual.
 */
function openExternal(url) {
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 0);
}

/* ============================================================
   4b. COLOR POR APP — personalización individual
   ============================================================ */

const AppColors = (() => {
  const colors = new Map();
  function get(id) { return colors.get(id) || null; }
  function set(id, color) { colors.set(id, color); }
  function clear(id) { colors.delete(id); }
  return { get, set, clear };
})();

/* ============================================================
   5. DOCK — apps ancladas al reloj, elegidas por la persona
   ============================================================ */

const Dock = (() => {
  const appStack = $('#appStack');
  let pinned = [...DEFAULT_PINNED];
  let colors = {}; // { appId: '#rrggbb' }

  function iconSvg(app) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${app.icon}</svg>`;
  }

  function openApp(app) {
    if (app.url) window.open(app.url, '_blank', 'noopener');
  }

  function render() {
    if (!appStack) return;
    appStack.innerHTML = '';
    pinned.forEach(id => {
      const app = APPS_CATALOG.find(a => a.id === id);
      if (!app) return;
      const btn = document.createElement('button');
      btn.className = 'widget-app';
      btn.type = 'button';
      btn.dataset.app = app.id;
      btn.innerHTML = `<span class="widget-app-icon">${iconSvg(app)}</span><span class="app-label">${app.name}</span>`;
      if (colors[app.id]) btn.style.setProperty('--app-color', colors[app.id]);
      btn.addEventListener('click', () => openApp(app));
      appStack.appendChild(btn);
    });
  }

  function isPinned(id) { return pinned.includes(id); }

  function togglePin(id) {
    if (pinned.includes(id)) {
      pinned = pinned.filter(p => p !== id);
      render();
      return true;
    }
    if (pinned.length >= MAX_PINNED) return false;
    pinned.push(id);
    render();
    return true;
  }

  function getColor(id) { return colors[id] || null; }

  function setColor(id, color) {
    if (color) colors[id] = color;
    else delete colors[id];
    render();
  }

  function setColorForPinned(color) {
    pinned.forEach(id => { colors[id] = color; });
    render();
  }

  function resetColors() {
    colors = {};
    render();
  }

  function init() { render(); }

  return { init, isPinned, togglePin, getColor, setColor, setColorForPinned, resetColors };
})();

/* ============================================================
   6. APP DRAWER — cajón estilo Niagara con índice A-Z
   ============================================================ */

const AppDrawer = (() => {
  const veil = $('#appDrawerVeil');
  const sheet = $('#appDrawerSheet');
  const closeBtn = $('#closeAppDrawer');
  const resetColorsBtn = $('#resetColorsBtn');
  const listEl = $('#drawerList');
  const azEl = $('#azIndex');
  const toastEl = $('#pinToast');
  const moreBtn = $('#moreAppsBtn');

  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function pinIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.6 6.6L21 9.3l-5 4.6 1.4 6.8L12 17.6 6.6 20.7 8 13.9 3 9.3l6.4-.7z"></path></svg>';
  }

  function buildList() {
    const sorted = [...APPS_CATALOG].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const groups = {};
    sorted.forEach(app => {
      const letter = app.name[0].toUpperCase();
      (groups[letter] = groups[letter] || []).push(app);
    });

    listEl.innerHTML = '';
    Object.keys(groups).sort().forEach(letter => {
      const header = document.createElement('div');
      header.className = 'drawer-letter-header';
      header.id = `letra-${letter}`;
      header.textContent = letter;
      listEl.appendChild(header);

      groups[letter].forEach(app => {
        const currentColor = Dock.getColor(app.id);
        const row = document.createElement('div');
        row.className = 'drawer-row';
        row.innerHTML = `
          <span class="drawer-row-icon"${currentColor ? ` style="--app-color:${currentColor}"` : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${app.icon}</svg>
          </span>
          <span class="drawer-row-name">${app.name}</span>
          <label class="color-swatch-btn"${currentColor ? ` style="--app-color:${currentColor}"` : ''} title="Color de ${app.name}">
            <input type="color" data-id="${app.id}" value="${currentColor || '#8a8d96'}">
          </label>
          <button class="pin-btn${Dock.isPinned(app.id) ? ' pinned' : ''}" type="button" aria-label="Anclar ${app.name} al reloj">${pinIcon()}</button>
        `;

        row.addEventListener('click', e => {
          if (e.target.closest('.pin-btn') || e.target.closest('.color-swatch-btn')) return;
          if (app.url) window.open(app.url, '_blank', 'noopener');
        });

        const pinBtn = row.querySelector('.pin-btn');
        pinBtn.addEventListener('click', e => {
          e.stopPropagation();
          const ok = Dock.togglePin(app.id);
          if (!ok) { showToast(`Máximo ${MAX_PINNED} apps ancladas. Desanclá una primero.`); return; }
          pinBtn.classList.toggle('pinned');
        });

        const swatchLabel = row.querySelector('.color-swatch-btn');
        const colorInput = row.querySelector('input[type="color"]');
        swatchLabel.addEventListener('click', e => e.stopPropagation());
        colorInput.addEventListener('input', e => {
          e.stopPropagation();
          Dock.setColor(app.id, e.target.value);
          const rowIcon = row.querySelector('.drawer-row-icon');
          swatchLabel.style.setProperty('--app-color', e.target.value);
          rowIcon.style.setProperty('--app-color', e.target.value);
        });

        listEl.appendChild(row);
      });
    });

    buildIndex(Object.keys(groups));
  }

  function buildIndex(activeLetters) {
    azEl.innerHTML = '';
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(letter => {
      const btn = document.createElement('button');
      const active = activeLetters.includes(letter);
      btn.className = 'az-letter' + (active ? ' has-apps' : '');
      btn.type = 'button';
      btn.textContent = letter;
      if (active) {
        btn.addEventListener('click', () => {
          const target = $(`#letra-${letter}`);
          safeScrollIntoView(target, { block: 'start', behavior: 'smooth' });
        });
      }
      azEl.appendChild(btn);
    });
  }

  function open() {
    buildList();
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    veil.classList.add('show');
  }

  function close() {
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
    veil.classList.remove('show');
  }

  function initSwipeDownGesture() {
    const panelClock = $('#panelClock');
    if (!panelClock) return;
    let startY = null;
    let startX = null;
    let startTarget = null;

    panelClock.addEventListener('touchstart', e => {
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      startTarget = e.target;
    }, { passive: true });

    panelClock.addEventListener('touchend', e => {
      if (startY === null) return;
      const dy = e.changedTouches[0].clientY - startY;
      const dx = e.changedTouches[0].clientX - startX;
      const target = startTarget;
      startY = null;
      startX = null;
      startTarget = null;
      if (target && target.closest('button, a, input, .settings-drawer, .sheet')) return;
      if (dy > 70 && Math.abs(dy) > Math.abs(dx) * 1.4) {
        open();
        buzz(10);
      }
    }, { passive: true });
  }

  function init() {
    moreBtn.addEventListener('click', open);
    closeBtn.addEventListener('click', close);
    veil.addEventListener('click', close);
    resetColorsBtn.addEventListener('click', () => {
      Dock.resetColors();
      buildList();
      showToast('Colores restablecidos.');
    });

    const groupColorInput = $('#groupColorInput');
    if (groupColorInput) {
      groupColorInput.addEventListener('input', e => {
        Dock.setColorForPinned(e.target.value);
        buildList();
      });
    }

    initSwipeDownGesture();
  }

  return { init, open, close };
})();

/* ============================================================
   7. SOURCE PICKER — con qué reproducir (Aurora / apps reales)
   ============================================================ */

const SourcePicker = (() => {
  const veil = $('#sourceVeil');
  const sheet = $('#sourceSheet');
  const closeBtn = $('#closeSourceSheet');
  const openBtn = $('#sourceBtn');
  const listEl = $('#sourceList');
  const labelEl = $('#playerSource');

  const SOURCES = [
    { id: 'aurora', name: 'Aurora Player', desc: 'Reproductor de demostración incluido', url: null,
      icon: '<path d="M9 18V5l11-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="17" cy="16" r="3"></circle>' },
    { id: 'spotify', name: 'Spotify', desc: 'Abre la app o open.spotify.com', url: 'https://open.spotify.com',
      icon: '<path d="M6 10.5c4-1.2 8.2-.9 11.6 1"></path><path d="M6.5 14c3.2-.9 6.6-.7 9.3.8"></path><path d="M7 17.3c2.6-.7 5.3-.5 7.4.7"></path>' },
    { id: 'audiomack', name: 'Audiomack', desc: 'Abre audiomack.com', url: 'https://audiomack.com',
      icon: '<path d="M4 15V9a2 2 0 0 1 2-2h1l5-4v18l-5-4H6a2 2 0 0 1-2-2z"></path><path d="M16.5 8.5a5 5 0 0 1 0 7"></path>' },
    { id: 'ytmusic', name: 'YouTube Music', desc: 'Abre music.youtube.com', url: 'https://music.youtube.com',
      icon: '<circle cx="12" cy="12" r="9"></circle><path d="M10 8.5l6 3.5-6 3.5z"></path>' },
  ];

  let current = 'aurora';

  function render() {
    listEl.innerHTML = '';
    SOURCES.forEach(src => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'source-row' + (src.id === current ? ' active' : '');
      row.innerHTML = `
        <span class="source-row-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${src.icon}</svg></span>
        <span class="source-row-text">
          <span class="source-row-name">${src.name}</span>
          <span class="source-row-desc">${src.desc}</span>
        </span>
        ${src.url
          ? '<svg class="source-row-external" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3h7v7"></path><path d="M10 14L21 3"></path><path d="M21 14v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h6"></path></svg>'
          : '<span class="source-row-check"></span>'}
      `;
      row.addEventListener('click', () => select(src));
      listEl.appendChild(row);
    });
  }

  function select(src) {
    current = src.id;
    labelEl.textContent = src.name;
    if (src.url) window.open(src.url, '_blank', 'noopener');
    close();
  }

  function open() {
    render();
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    veil.classList.add('show');
  }

  function close() {
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
    veil.classList.remove('show');
  }

  function init() {
    openBtn.addEventListener('click', open);
    closeBtn.addEventListener('click', close);
    veil.addEventListener('click', close);
  }

  return { init };
})();

/* ============================================================
   8. CUSTOMIZER — Fondo, acento, tipografía
   ============================================================ */

const Customizer = (() => {
  const root = document.documentElement;
  const drawer = $('#settingsDrawer');
  const veil = $('#drawerVeil');
  const closeBtn = $('#closeSettings');

  const bgSwatchWrap = $('#bgSwatches');
  const bgColorPicker = $('#bgColorPicker');
  const bgImageInput = $('#bgImageInput');
  const clearBgBtn = $('#clearBgImage');
  const overlayRange = $('#overlayRange');

  const accentSwatchWrap = $('#accentSwatches');
  const accentColorPicker = $('#accentColorPicker');

  const fontSelect = $('#fontSelect');

  const BG_PRESETS = [
    { name: 'Vacío', color: '#0a0a0c' },
    { name: 'Tinta', color: '#0d1117' },
    { name: 'Ciruela', color: '#180f1e' },
    { name: 'Pino', color: '#0c1512' },
    { name: 'Rosa noche', color: '#1f0e13' },
    { name: 'Pizarra', color: '#111318' },
  ];

  const ACCENT_PRESETS = [
    { name: 'Ion', color: '#6e7bff' },
    { name: 'Menta', color: '#59e3a6' },
    { name: 'Ámbar', color: '#ffb454' },
    { name: 'Coral', color: '#ff6f61' },
    { name: 'Lila', color: '#c792ea' },
    { name: 'Cian', color: '#4fd1e8' },
  ];

  const FONT_PAIRS = {
    bricolage: { display: "'Bricolage Grotesque', 'Inter', sans-serif", body: "'Inter', sans-serif" },
    mono: { display: "'JetBrains Mono', monospace", body: "'JetBrains Mono', monospace" },
    serif: { display: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif", body: "'Inter', sans-serif" },
    system: { display: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", body: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" },
  };

  function buildSwatches(wrap, presets, onPick, valueKey) {
    wrap.innerHTML = '';
    presets.forEach((p, i) => {
      const btn = document.createElement('button');
      btn.className = 'swatch' + (i === 0 ? ' active' : '');
      btn.style.background = p.color;
      btn.title = p.name;
      btn.type = 'button';
      btn.addEventListener('click', () => {
        $$('.swatch', wrap).forEach(s => s.classList.remove('active'));
        btn.classList.add('active');
        onPick(p.color);
      });
      wrap.appendChild(btn);
    });
  }

  function setBgColor(color) {
    root.style.setProperty('--bg-base', color);
    bgColorPicker.value = color;
  }

  function setAccent(color) {
    root.style.setProperty('--accent', color);
    root.style.setProperty('--accent-soft', color + '2e');
    accentColorPicker.value = color;
  }

  function setFont(key) {
    const pair = FONT_PAIRS[key] || FONT_PAIRS.bricolage;
    root.style.setProperty('--font-display', pair.display);
    root.style.setProperty('--font-body', pair.body);
  }

  function setClockMode(mode) {
    const panelClock = $('#panelClock');
    if (!panelClock) return;
    panelClock.dataset.clockMode = mode;
    $$('.toggle-btn[data-clockstyle]', $('#clockStyleToggle')).forEach(btn => {
      btn.classList.toggle('active', btn.dataset.clockstyle === mode);
    });
  }

  function setClockPos(pos) {
    const panelClock = $('#panelClock');
    if (!panelClock) return;
    panelClock.dataset.clockPos = pos;
    $$('.toggle-btn[data-clockpos]', $('#clockPosToggle')).forEach(btn => {
      btn.classList.toggle('active', btn.dataset.clockpos === pos);
    });
  }

  function setOrbStyle(style) {
    const orb = $('#orb');
    if (!orb) return;
    orb.classList.toggle('solid', style === 'solid');
    $$('.toggle-btn[data-orbstyle]', $('#orbStyleToggle')).forEach(btn => {
      btn.classList.toggle('active', btn.dataset.orbstyle === style);
    });
  }

  function openDrawer(group) {
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    veil.classList.add('show');
    if (group) {
      const targets = $$(`.settings-group[data-group="${group}"]`);
      if (targets.length) {
        setTimeout(() => {
          safeScrollIntoView(targets[0], { block: 'start', behavior: 'smooth' });
          targets.forEach(t => t.classList.add('flash'));
          setTimeout(() => targets.forEach(t => t.classList.remove('flash')), 1500);
        }, 200);
      }
    }
  }

  function closeDrawer() {
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    veil.classList.remove('show');
  }

  function isOpen() {
    return drawer.classList.contains('open');
  }

  function init() {
    buildSwatches(bgSwatchWrap, BG_PRESETS, setBgColor);
    buildSwatches(accentSwatchWrap, ACCENT_PRESETS, setAccent);

    closeBtn.addEventListener('click', closeDrawer);
    veil.addEventListener('click', closeDrawer);

    bgColorPicker.addEventListener('input', e => setBgColor(e.target.value));
    accentColorPicker.addEventListener('input', e => setAccent(e.target.value));

    bgImageInput.addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        root.style.setProperty('--bg-image', `url(${ev.target.result})`);
      };
      reader.readAsDataURL(file);
    });

    clearBgBtn.addEventListener('click', () => {
      root.style.setProperty('--bg-image', 'none');
      bgImageInput.value = '';
    });

    overlayRange.addEventListener('input', e => {
      root.style.setProperty('--overlay-alpha', (Number(e.target.value) / 100).toFixed(2));
    });

    fontSelect.addEventListener('change', e => setFont(e.target.value));

    $$('.toggle-btn[data-style]', $('#playerStyleToggle')).forEach(btn => {
      btn.addEventListener('click', () => Player.setStyle(btn.dataset.style));
    });

    $$('.toggle-btn[data-clockstyle]', $('#clockStyleToggle')).forEach(btn => {
      btn.addEventListener('click', () => setClockMode(btn.dataset.clockstyle));
    });

    $$('.toggle-btn[data-clockpos]', $('#clockPosToggle')).forEach(btn => {
      btn.addEventListener('click', () => setClockPos(btn.dataset.clockpos));
    });

    $$('.toggle-btn[data-orbstyle]', $('#orbStyleToggle')).forEach(btn => {
      btn.addEventListener('click', () => setOrbStyle(btn.dataset.orbstyle));
    });

    const manageAppsBtn = $('#manageAppsBtn');
    if (manageAppsBtn) {
      manageAppsBtn.addEventListener('click', () => {
        closeDrawer();
        AppDrawer.open();
      });
    }
  }

  return { init, open: openDrawer, close: closeDrawer, isOpen };
})();

/* ============================================================
   9. LONG PRESS — mantener presionado el fondo abre Personalizar
   ============================================================ */

const LongPress = (() => {
  const ring = $('#pressRing');
  const HOLD_MS = 550;
  const MOVE_TOLERANCE = 12;
  let timer = null;
  let pressing = false;
  let startX = 0;
  let startY = 0;

  function isInteractive(el) {
    return !!el.closest('button, input, select, a, textarea, label, .settings-drawer, .drawer-veil, .sheet, .sheet-veil, .task-card, .press-ring');
  }

  function groupForTarget(target) {
    if (target.closest('.panel-agenda')) return 'agenda';
    if (target.closest('.panel-clock')) return 'clock';
    if (target.closest('.panel-player')) return 'player';
    return null;
  }

  function start(x, y, target) {
    if (isInteractive(target)) return;
    if (Customizer.isOpen()) return;
    pressing = true;
    startX = x;
    startY = y;
    const group = groupForTarget(target);
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    ring.style.setProperty('--press-duration', `${HOLD_MS}ms`);
    ring.classList.remove('pop');
    void ring.offsetWidth; // reinicia la transición
    ring.classList.add('charging');

    timer = setTimeout(() => {
      if (!pressing) return;
      pressing = false;
      ring.classList.remove('charging');
      ring.classList.add('pop');
      if (group === 'agenda' && PanelOptimizer.registerAgendaLongPress()) {
        return; // la segunda pulsada ocultó la página; no abrimos Personalizar
      }
      Customizer.open(group);
      buzz(15);
    }, HOLD_MS);
  }

  function cancel() {
    pressing = false;
    clearTimeout(timer);
    ring.classList.remove('charging');
  }

  function init() {
    document.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      start(e.clientX, e.clientY, e.target);
    });
    document.addEventListener('pointerup', cancel);
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('pointermove', e => {
      if (!pressing) return;
      if (Math.abs(e.clientX - startX) > MOVE_TOLERANCE || Math.abs(e.clientY - startY) > MOVE_TOLERANCE) cancel();
    });
    const carousel = $('#carousel');
    if (carousel) carousel.addEventListener('scroll', cancel, { passive: true });
  }

  return { init };
})();

/* ============================================================
   10. PANEL OPTIMIZER — ocultar/recuperar Agenda (modo "power user")
   Doble mantener-presionado en Agenda la saca del carrusel por
   completo (menos trabajo de fondo); 3 intentos de deslizar hacia
   donde estaba, la traen de vuelta.
   ============================================================ */

const PanelOptimizer = (() => {
  const panelAgenda = $('#panelAgenda');
  const carousel = $('#carousel');
  const HIDE_WINDOW_MS = 3500;
  const RESTORE_SWIPES = 3;
  const SWIPE_WINDOW_MS = 4500;

  let lastAgendaPressAt = 0;
  let agendaHidden = false;
  let restoreAttempts = 0;
  let restoreTimer = null;
  let touchStartX = null;

  function agendaDot() {
    const dots = $$('.dot', $('#panelDots'));
    return dots[0] || null;
  }

  function registerAgendaLongPress() {
    if (agendaHidden) return false;
    const now = Date.now();
    const withinWindow = now - lastAgendaPressAt < HIDE_WINDOW_MS && lastAgendaPressAt !== 0;
    lastAgendaPressAt = withinWindow ? 0 : now;
    if (withinWindow) {
      hideAgenda();
      return true;
    }
    return false;
  }

  function hideAgenda() {
    agendaHidden = true;
    panelAgenda.classList.add('panel-hidden');
    const dot = agendaDot();
    if (dot) dot.classList.add('dot-hidden');
    buzz([20, 40, 20]);
    showToast('Agenda desactivada. Deslizá 3 veces hacia la izquierda para recuperarla.', 3200);
    const clockPanel = $('#panelClock');
    safeScrollIntoView(clockPanel, { behavior: 'instant', inline: 'center' });
    CarouselNav.syncDots();
  }

  function restoreAgenda() {
    agendaHidden = false;
    panelAgenda.classList.remove('panel-hidden');
    const dot = agendaDot();
    if (dot) dot.classList.remove('dot-hidden');
    restoreAttempts = 0;
    buzz([15, 30, 15, 30, 15]);
    showToast('Agenda reactivada.');
    safeScrollIntoView(panelAgenda, { behavior: 'smooth', inline: 'center' });
  }

  function registerBoundarySwipe() {
    if (!agendaHidden) return;
    restoreAttempts++;
    buzz(10);
    clearTimeout(restoreTimer);
    restoreTimer = setTimeout(() => { restoreAttempts = 0; }, SWIPE_WINDOW_MS);
    if (restoreAttempts >= RESTORE_SWIPES) restoreAgenda();
  }

  function init() {
    carousel.addEventListener('touchstart', e => {
      touchStartX = e.touches[0].clientX;
    }, { passive: true });

    carousel.addEventListener('touchend', e => {
      if (touchStartX === null) return;
      const diff = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      // Intento de "correr hacia la izquierda" (revelar lo que había antes)
      // estando ya en el primer panel visible.
      if (diff > 45 && carousel.scrollLeft <= 4) {
        registerBoundarySwipe();
      }
    }, { passive: true });
  }

  return { init, registerAgendaLongPress, isAgendaHidden: () => agendaHidden };
})();

/* ============================================================
   11. CARRUSEL — indicadores de panel (dinámico ante paneles ocultos)
   ============================================================ */

/* ============================================================
   11. UNINSTALLER — sacar Aurora del todo (lo real que se puede hacer)
   Una web no tiene forma de borrarse el ícono de la pantalla de
   inicio: eso lo hace el sistema operativo. Lo que sí podemos
   hacer de verdad es desregistrar el service worker y vaciar el
   caché, para que quede "apagada" hasta que borren el ícono a mano.
   ============================================================ */

const Uninstaller = (() => {
  const btn = $('#uninstallBtn');
  const CONFIRM_LABEL = 'Confirmar: borra el caché y la desactiva';
  const DEFAULT_LABEL = 'Quitar Aurora Launcher';
  let confirming = false;
  let resetTimer = null;

  async function wipe() {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
    } catch (e) { /* no-op */ }
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    } catch (e) { /* no-op */ }
  }

  function resetButton() {
    confirming = false;
    if (!btn) return;
    btn.textContent = DEFAULT_LABEL;
    btn.classList.remove('confirming');
  }

  function init() {
    if (!btn) return;
    btn.addEventListener('click', async () => {
      if (!confirming) {
        confirming = true;
        btn.textContent = CONFIRM_LABEL;
        btn.classList.add('confirming');
        buzz(10);
        clearTimeout(resetTimer);
        resetTimer = setTimeout(resetButton, 4000);
        return;
      }
      clearTimeout(resetTimer);
      confirming = false;
      btn.disabled = true;
      btn.textContent = 'Quitando…';
      await wipe();
      btn.textContent = 'Listo ✓';
      buzz([20, 40, 20]);
      showToast('Apagada. Para sacar el ícono: mantené presionado el ícono de Aurora en tu pantalla de inicio y elegí "Eliminar".', 7000);
      setTimeout(() => { btn.disabled = false; resetButton(); }, 5000);
    });
  }

  return { init };
})();

/* ============================================================
   12. CARRUSEL — indicadores de panel (dinámico ante paneles ocultos)
   ============================================================ */

const CarouselNav = (() => {
  const carousel = $('#carousel');
  const dotsWrap = $('#panelDots');

  function visiblePanels() {
    return $$('.panel', carousel).filter(p => p.style.display !== 'none');
  }
  function visibleDots() {
    return $$('.dot', dotsWrap).filter(d => !d.classList.contains('dot-hidden'));
  }

  function goToPanel(i) {
    const panels = visiblePanels();
    safeScrollIntoView(panels[i], { behavior: 'smooth', inline: 'center', block: 'nearest' });
  }

  function syncDots() {
    const panels = visiblePanels();
    const dots = visibleDots();
    if (!panels.length || !dots.length) return;
    const i = Math.round(carousel.scrollLeft / carousel.clientWidth);
    dots.forEach((d, idx) => d.classList.toggle('active', idx === i));
  }

  function init() {
    dotsWrap.addEventListener('click', e => {
      const dot = e.target.closest('.dot');
      if (!dot) return;
      const idx = visibleDots().indexOf(dot);
      if (idx > -1) goToPanel(idx);
    });
    let raf = null;
    carousel.addEventListener('scroll', () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { syncDots(); raf = null; });
    });
  }

  return { init, syncDots };
})();

/* ============================================================
   BOOT
   ============================================================ */

function boot() {
  const modules = { Clock, Agenda, DayFocus, Player, Dock, AppDrawer, SourcePicker, Customizer, LongPress, PanelOptimizer, Uninstaller, CarouselNav };
  for (const [name, mod] of Object.entries(modules)) {
    try {
      mod.init();
    } catch (err) {
      // Un módulo roto nunca debe impedir que los demás (ej. Customizer) arranquen.
      console.error(`[Aurora] falló al inicializar "${name}":`, err);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

// Service worker: solo tiene sentido en un sitio real (http/https), no al
// abrir el archivo con doble clic (file://) ni en el preview del chat.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {
      // Si falla (ej. GitHub Pages en subcarpeta con ruta distinta), no rompe la app.
    });
  });
}
