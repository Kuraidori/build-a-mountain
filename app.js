"use strict";

const PLAN = {
  mon: {
    title: "Day 1 (Mon): X3 Push + Zone 2",
    strengthTime: "~15–18 min",
    cardioLabel: "Zone 2 Walk (Low Impact)",
    cardioTarget: "42–45 min · 105–120 BPM",
    exercises: [
      { id: "mon_chest", name: "Chest Press" },
      { id: "mon_tri", name: "Tricep Press" },
      { id: "mon_ohp", name: "Overhead Press" },
      { id: "mon_squat", name: "Front Squat" }
    ],
    saunaOptional: false
  },
  tue: {
    title: "Day 2 (Tue): Pure Low-Impact Cardio",
    cardioLabel: "Zone 2 Walk or Ruck",
    cardioTarget: "60 min · 105–120 BPM",
    exercises: [],
    saunaOptional: true
  },
  wed: {
    title: "Day 3 (Wed): X3 Pull + Zone 2",
    strengthTime: "~15–18 min",
    cardioLabel: "Zone 2 Walk (Low Impact)",
    cardioTarget: "42–45 min · 105–120 BPM",
    exercises: [
      { id: "wed_deadlift", name: "Deadlift" },
      { id: "wed_row", name: "Bent-Over Row" },
      { id: "wed_curl", name: "Bicep Curl" },
      { id: "wed_calf", name: "Calf Raise" }
    ],
    saunaOptional: false
  },
  thu: {
    title: "Day 4 (Thu): Cardio + Core / Mobility",
    cardioLabel: "Zone 2 Walk (Low Impact)",
    cardioTarget: "50 min · 105–120 BPM",
    coreLabel: "Core & Mobility (10 min)",
    coreSub: "Planks, dead bugs, hips/shoulders",
    exercises: [],
    saunaOptional: true
  },
  fri: {
    title: "Day 5 (Fri): X3 Full / Lower Accent + Zone 2",
    strengthTime: "~18 min",
    cardioLabel: "Zone 2 Walk (Low Impact)",
    cardioTarget: "42 min · 105–120 BPM",
    exercises: [
      { id: "fri_squat", name: "Front Squat" },
      { id: "fri_deadlift", name: "Deadlift" },
      { id: "fri_alt", name: "Chest Press", altName: "Overhead Press", toggleable: true },
      { id: "fri_row", name: "Bent-Over Row" }
    ],
    saunaOptional: false
  }
};

const STORAGE_KEY = "x3_zone2_tracker_v1";
const PREFS_KEY = "x3_zone2_prefs_v1";
const HISTORY_KEY = "x3_zone2_history_v1";

const memoryStorage = {};
function safeGetItem(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return Object.prototype.hasOwnProperty.call(memoryStorage, key) ? memoryStorage[key] : null;
  }
}

function safeSetItem(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memoryStorage[key] = value;
  }
}

function isPlainObject(val) {
  return val !== null && typeof val === "object" && !Array.isArray(val);
}

function loadJson(key, fallback) {
  try {
    const raw = safeGetItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function loadState() {
  return loadJson(STORAGE_KEY, {});
}

function saveState() {
  safeSetItem(STORAGE_KEY, JSON.stringify(state));
}

function loadPrefs() {
  const saved = loadJson(PREFS_KEY, {});
  const theme = ["auto", "light", "dark"].includes(saved.theme) ? saved.theme : "auto";
  const sound = typeof saved.sound === "boolean" ? saved.sound : true;
  return { theme, sound };
}

function savePrefs() {
  safeSetItem(PREFS_KEY, JSON.stringify(prefs));
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getInitialDay(date = new Date()) {
  const jsDay = date.getDay();
  const map = { 1: "mon", 2: "tue", 3: "wed", 4: "thu", 5: "fri" };
  return map[jsDay] || "mon";
}

let state = loadState();
let prefs = loadPrefs();
let history = loadHistory();
let currentDay = getInitialDay();
let lastSyncedDate = formatLocalDate(new Date());

let timerInterval = null;
let timerEndTime = null;
let timerTotalMs = 90000;
let audioCtx = null;
let toastTimer = null;

function applyTheme(theme) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.dataset.theme = theme;
  } else {
    delete document.documentElement.dataset.theme;
  }
  document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
    const active = btn.dataset.themeChoice === theme;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

function getExData(id) {
  const raw = state[id];
  if (!isPlainObject(raw)) {
    return { full: "", partial: "", useAlt: false };
  }
  return {
    full: raw.full !== undefined && raw.full !== null ? String(raw.full) : "",
    partial: raw.partial !== undefined && raw.partial !== null ? String(raw.partial) : "",
    useAlt: Boolean(raw.useAlt)
  };
}

function updateExData(id, field, value) {
  state[id] = { ...getExData(id), [field]: value };
  saveState();
}

function getCardioData(day) {
  const raw = state[`cardio_${day}`];
  if (!isPlainObject(raw)) {
    return { mins: "", bpm: "", notes: "", sauna: false, coreDone: false };
  }
  return {
    mins: raw.mins !== undefined && raw.mins !== null ? String(raw.mins) : "",
    bpm: raw.bpm !== undefined && raw.bpm !== null ? String(raw.bpm) : "",
    notes: typeof raw.notes === "string" ? raw.notes : "",
    sauna: Boolean(raw.sauna),
    coreDone: Boolean(raw.coreDone)
  };
}

function updateCardioData(day, field, value) {
  const key = `cardio_${day}`;
  state[key] = { ...getCardioData(day), [field]: value };
  saveState();
}

function getProgressionInfo(fullStr) {
  const trimmed = String(fullStr ?? "").trim();
  if (!trimmed) {
    return { text: "Target: 15–40 full reps, then partials", cls: "" };
  }
  const reps = parseInt(trimmed, 10);
  if (Number.isNaN(reps)) {
    return { text: "Target: 15–40 full reps, then partials", cls: "" };
  }
  if (reps >= 40) {
    return { text: "↑ Cleared 40 — move up a band next session", cls: "status-up" };
  }
  if (reps < 15) {
    return { text: "↓ Under 15 — drop a band or check leverage", cls: "status-down" };
  }
  return { text: "In the 15–40 rep pocket. Nice work.", cls: "" };
}

function getBpmInfo(bpmStr) {
  const trimmed = String(bpmStr ?? "").trim();
  if (!trimmed) {
    return { text: "Zone 2 target: 105–120 BPM", cls: "" };
  }
  const bpm = parseInt(trimmed, 10);
  if (Number.isNaN(bpm)) {
    return { text: "Zone 2 target: 105–120 BPM", cls: "" };
  }
  if (bpm < 105) {
    return { text: "Below Zone 2 (< 105 BPM)", cls: "out-zone" };
  }
  if (bpm > 120) {
    return { text: "Above Zone 2 (> 120 BPM)", cls: "out-zone" };
  }
  return { text: "In Zone 2 (105–120 BPM)", cls: "in-zone" };
}

function formatLocalDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getWeekStartKey(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offsetToMon = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offsetToMon);
  return formatLocalDate(d);
}

function shiftWeekKey(weekKey, deltaWeeks) {
  const parts = String(weekKey).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return getWeekStartKey();
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  d.setDate(d.getDate() + deltaWeeks * 7);
  return formatLocalDate(d);
}

function isValidWeekKey(key) {
  return typeof key === "string" && /^\d{4}-\d{2}-\d{2}$/.test(key);
}

function sanitizeHistory(raw) {
  const validDays = new Set(Object.keys(PLAN));
  const currentWeekKey = isValidWeekKey(raw && raw.currentWeekKey)
    ? raw.currentWeekKey
    : getWeekStartKey();
  const weeks = {};
  if (raw && isPlainObject(raw.weeks)) {
    Object.entries(raw.weeks).forEach(([wk, days]) => {
      if (!isValidWeekKey(wk) || !Array.isArray(days)) return;
      const clean = [...new Set(days.filter((d) => validDays.has(d)))];
      if (clean.length > 0) weeks[wk] = clean;
    });
  }
  return { currentWeekKey, weeks };
}

function loadHistory() {
  const saved = loadJson(HISTORY_KEY, null);
  return sanitizeHistory(saved);
}

function saveHistory() {
  safeSetItem(HISTORY_KEY, JSON.stringify(history));
}

function dayIsCompleted(day) {
  const info = PLAN[day];
  if (!info) return false;
  const exLogged = info.exercises.some((ex) => {
    const d = getExData(ex.id);
    return Boolean(d.full.trim() || d.partial.trim());
  });
  if (exLogged) return true;
  const c = getCardioData(day);
  return Boolean(c.mins.trim() || c.bpm.trim() || c.coreDone || c.sauna);
}

function getCompletedDaysFromState() {
  return Object.keys(PLAN).filter((day) => dayIsCompleted(day));
}

function checkWeekRollover(now = new Date()) {
  const todayWeekKey = getWeekStartKey(now);
  if (history.currentWeekKey === todayWeekKey) {
    return false;
  }
  const prevKey = history.currentWeekKey;
  if (isValidWeekKey(prevKey)) {
    const prevCompleted = getCompletedDaysFromState();
    if (prevCompleted.length > 0) {
      history.weeks[prevKey] = prevCompleted;
    }
  }
  state = {};
  saveState();
  history.currentWeekKey = todayWeekKey;
  saveHistory();
  return true;
}

function computeStats(now = new Date()) {
  let totalWorkouts = 0;
  Object.values(history.weeks).forEach((days) => {
    if (Array.isArray(days)) totalWorkouts += days.length;
  });

  const hasWorkout = (wk) => Array.isArray(history.weeks[wk]) && history.weeks[wk].length > 0;
  const todayWeek = getWeekStartKey(now);
  let cursor = null;
  if (hasWorkout(todayWeek)) {
    cursor = todayWeek;
  } else if (hasWorkout(shiftWeekKey(todayWeek, -1))) {
    cursor = shiftWeekKey(todayWeek, -1);
  } else {
    return { consecutiveWeeks: 0, totalWorkouts };
  }

  let consecutiveWeeks = 0;
  while (hasWorkout(cursor)) {
    consecutiveWeeks += 1;
    cursor = shiftWeekKey(cursor, -1);
  }
  return { consecutiveWeeks, totalWorkouts };
}

function updateStatsUI(now = new Date()) {
  const { consecutiveWeeks, totalWorkouts } = computeStats(now);
  const streakEl = document.getElementById("streakCount");
  const workoutsEl = document.getElementById("workoutsCount");
  if (streakEl) {
    streakEl.textContent = String(consecutiveWeeks);
    streakEl.classList.toggle("active", consecutiveWeeks > 0);
  }
  if (workoutsEl) {
    workoutsEl.textContent = String(totalWorkouts);
    workoutsEl.classList.toggle("active", totalWorkouts > 0);
  }
}

function syncCurrentWeekHistory(now = new Date()) {
  const completedDays = getCompletedDaysFromState();
  if (completedDays.length > 0) {
    history.weeks[history.currentWeekKey] = completedDays;
  } else {
    delete history.weeks[history.currentWeekKey];
  }
  saveHistory();
  updateStatsUI(now);
}

function syncDayToToday(now = new Date()) {
  const todayDate = formatLocalDate(now);
  const rolledOver = checkWeekRollover(now);
  const dateChanged = todayDate !== lastSyncedDate;
  if (!rolledOver && !dateChanged) {
    return false;
  }
  lastSyncedDate = todayDate;
  currentDay = getInitialDay(now);
  if (rolledOver) {
    syncCurrentWeekHistory(now);
  }
  renderDay();
  return true;
}

function dayHasData(day) {
  return dayIsCompleted(day);
}

function updateDayDots() {
  document.querySelectorAll(".tab[data-day]").forEach((tab) => {
    const day = tab.dataset.day;
    tab.classList.toggle("active", day === currentDay);
    tab.classList.toggle("has-data", dayHasData(day));
  });
}

function renderNumberOptions(min, max, selectedValue) {
  const selStr = selectedValue !== undefined && selectedValue !== null ? String(selectedValue).trim() : "";
  const hasSel = selStr !== "";
  let inRange = false;
  let opts = `<option value=""${hasSel ? "" : " selected"}>Select</option>`;
  for (let i = min; i <= max; i++) {
    const s = String(i);
    const isSel = hasSel && selStr === s;
    if (isSel) inRange = true;
    opts += `<option value="${s}"${isSel ? " selected" : ""}>${s}</option>`;
  }
  if (hasSel && !inRange) {
    const esc = escapeHtml(selStr);
    opts += `<option value="${esc}" selected>${esc}</option>`;
  }
  return opts;
}

function renderDay() {
  const plan = PLAN[currentDay];
  const container = document.getElementById("workoutContainer");
  let html = "";

  if (plan.exercises.length > 0) {
    html += `
      <section class="card" aria-label="Strength Training">
        <div class="card-header">
          <div class="card-header-stack">
            <h2 class="card-title">${escapeHtml(plan.title)}</h2>
            <p class="card-meta">2s up / 2s down &bull; 1 set to failure + partials &bull; 60–90s rest</p>
          </div>
          <span class="pill">${escapeHtml(plan.strengthTime)}</span>
        </div>
        <div class="exercise-list">
    `;

    plan.exercises.forEach((ex) => {
      const data = getExData(ex.id);
      const displayName = ex.toggleable && data.useAlt ? ex.altName : ex.name;
      const prog = getProgressionInfo(data.full);
      html += `
          <div class="exercise-item" data-ex-row="${escapeHtml(ex.id)}">
            <div class="exercise-top">
              <span class="exercise-name">${escapeHtml(displayName)}</span>
              ${
                ex.toggleable
                  ? `<button type="button" class="swap-btn" data-toggle="${escapeHtml(ex.id)}">Swap to ${escapeHtml(
                      data.useAlt ? ex.name : ex.altName
                    )}</button>`
                  : ""
              }
            </div>
            <div class="input-grid-2">
              <div class="field">
                <label class="field-label" for="full_${escapeHtml(ex.id)}">Full Reps</label>
                <select id="full_${escapeHtml(ex.id)}" class="${data.full === "" ? "is-placeholder" : ""}" data-ex="${escapeHtml(ex.id)}" data-field="full">${renderNumberOptions(0, 80, data.full)}</select>
              </div>
              <div class="field">
                <label class="field-label" for="part_${escapeHtml(ex.id)}">Partials</label>
                <select id="part_${escapeHtml(ex.id)}" class="${data.partial === "" ? "is-placeholder" : ""}" data-ex="${escapeHtml(ex.id)}" data-field="partial">${renderNumberOptions(0, 40, data.partial)}</select>
              </div>
            </div>
            <p class="progression-hint ${prog.cls}" data-prog-hint="${escapeHtml(ex.id)}">${escapeHtml(prog.text)}</p>
          </div>
      `;
    });

    html += `
        </div>
      </section>
    `;
  } else {
    html += `
      <section class="card" aria-label="Day Overview">
        <div class="card-header">
          <div class="card-header-stack">
            <h2 class="card-title">${escapeHtml(plan.title)}</h2>
          </div>
          <span class="pill">60 min</span>
        </div>
        <p class="rest-note">Pure aerobic base day. Stay low-impact and keep heart rate steady inside 105–120 BPM.</p>
      </section>
    `;
  }

  const cData = getCardioData(currentDay);
  const bpmInfo = getBpmInfo(cData.bpm);
  const hasChecks = Boolean(plan.coreLabel || plan.saunaOptional);

  html += `
    <section class="card" aria-label="Cardio and Recovery">
      <div class="card-header">
        <div class="card-header-stack">
          <h2 class="card-title">${escapeHtml(plan.cardioLabel)}</h2>
          <p class="card-meta">${escapeHtml(plan.cardioTarget)}</p>
        </div>
      </div>
      <div class="card-body">
        <div class="input-grid-2">
          <div class="field">
            <label class="field-label" for="mins_${escapeHtml(currentDay)}">Minutes</label>
            <input id="mins_${escapeHtml(currentDay)}" type="number" inputmode="numeric" min="0" max="300" placeholder="45" value="${escapeHtml(
              cData.mins
            )}" data-cardio="${escapeHtml(currentDay)}" data-field="mins" />
          </div>
          <div class="field">
            <label class="field-label" for="bpm_${escapeHtml(currentDay)}">Avg BPM</label>
            <input id="bpm_${escapeHtml(currentDay)}" type="number" inputmode="numeric" min="30" max="220" placeholder="114" value="${escapeHtml(
              cData.bpm
            )}" data-cardio="${escapeHtml(currentDay)}" data-field="bpm" />
          </div>
        </div>
        <div class="bpm-status ${bpmInfo.cls}" id="bpmStatus">${escapeHtml(bpmInfo.text)}</div>

        ${
          hasChecks
            ? `<div class="check-list">
                ${
                  plan.coreLabel
                    ? `<label class="switch-row" for="core_${escapeHtml(currentDay)}">
                        <span>
                          <span class="switch-title">${escapeHtml(plan.coreLabel)}</span>
                          <span class="switch-subtitle">${escapeHtml(plan.coreSub || "")}</span>
                        </span>
                        <input id="core_${escapeHtml(currentDay)}" type="checkbox" class="ios-switch" ${
                          cData.coreDone ? "checked" : ""
                        } data-cardio-check="${escapeHtml(currentDay)}" data-field="coreDone" />
                      </label>`
                    : ""
                }
                ${
                  plan.saunaOptional
                    ? `<label class="switch-row" for="sauna_${escapeHtml(currentDay)}">
                        <span>
                          <span class="switch-title">Dry Sauna (Optional)</span>
                          <span class="switch-subtitle">20 min at 200&deg;F+</span>
                        </span>
                        <input id="sauna_${escapeHtml(currentDay)}" type="checkbox" class="ios-switch" ${
                          cData.sauna ? "checked" : ""
                        } data-cardio-check="${escapeHtml(currentDay)}" data-field="sauna" />
                      </label>`
                    : ""
                }
              </div>`
            : ""
        }

        <div class="field notes-field">
          <label class="field-label" for="notes_${escapeHtml(currentDay)}">Notes</label>
          <input id="notes_${escapeHtml(currentDay)}" type="text" placeholder="Energy, terrain, ruck weight..." value="${escapeHtml(
            cData.notes
          )}" data-cardio="${escapeHtml(currentDay)}" data-field="notes" />
        </div>
      </div>
    </section>
  `;

  container.innerHTML = html;
  bindDayEvents(container);
  updateDayDots();
  const actionsBar = document.getElementById("actionsBar");
  if (actionsBar) {
    actionsBar.hidden = currentDay !== "fri";
  }
}

function bindDayEvents(container) {
  // Update in place so progression hints and counters refresh immediately
  container.querySelectorAll("select[data-ex]").forEach((el) => {
    const handler = (e) => {
      const id = e.target.dataset.ex;
      const field = e.target.dataset.field;
      const val = e.target.value;
      updateExData(id, field, val);
      e.target.classList.toggle("is-placeholder", val === "");
      if (field === "full") {
        const hintEl = container.querySelector(`[data-prog-hint="${id}"]`);
        if (hintEl) {
          const info = getProgressionInfo(val);
          hintEl.textContent = info.text;
          hintEl.className = `progression-hint ${info.cls}`.trim();
        }
      }
      updateDayDots();
      syncCurrentWeekHistory();
    };
    el.addEventListener("change", handler);
  });

  container.querySelectorAll("button[data-toggle]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const id = e.currentTarget.dataset.toggle;
      updateExData(id, "useAlt", !getExData(id).useAlt);
      renderDay();
    });
  });

  container.querySelectorAll("input[data-cardio]").forEach((el) => {
    el.addEventListener("input", (e) => {
      const day = e.target.dataset.cardio;
      const field = e.target.dataset.field;
      const val = e.target.value;
      updateCardioData(day, field, val);
      if (field === "bpm") {
        const badge = document.getElementById("bpmStatus");
        if (badge) {
          const info = getBpmInfo(val);
          badge.textContent = info.text;
          badge.className = `bpm-status ${info.cls}`.trim();
        }
      }
      updateDayDots();
      syncCurrentWeekHistory();
    });
  });

  container.querySelectorAll("input[data-cardio-check]").forEach((el) => {
    el.addEventListener("change", (e) => {
      updateCardioData(e.target.dataset.cardioCheck, e.target.dataset.field, e.target.checked);
      updateDayDots();
      syncCurrentWeekHistory();
    });
  });
}

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

function formatTime(sec) {
  const clamped = Math.max(0, sec);
  const m = String(Math.floor(clamped / 60)).padStart(2, "0");
  const s = String(clamped % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function ensureAudioContext() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  } catch {
    // Ignore audio initialization failures
  }
}

function playChime() {
  if (!prefs.sound || !audioCtx) return;
  try {
    const now = audioCtx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.34);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.36);
    });
  } catch {
    // Ignore playback errors
  }
}

function updateTimerUI() {
  const display = document.getElementById("timerDisplay");
  const label = document.getElementById("timerLabel");
  const progress = document.getElementById("timerProgress");
  const stopBtn = document.getElementById("btnStop");

  if (!timerEndTime) {
    display.textContent = "01:30";
    display.classList.remove("running", "done");
    label.textContent = "Rest";
    progress.style.width = "0%";
    progress.classList.remove("done");
    stopBtn.disabled = true;
    return;
  }

  const remainingMs = timerEndTime - Date.now();
  if (remainingMs <= 0) {
    clearInterval(timerInterval);
    timerInterval = null;
    timerEndTime = null;
    display.classList.remove("running");
    display.classList.add("done");
    display.textContent = "GO!";
    label.textContent = "Rest done";
    progress.style.width = "100%";
    progress.classList.add("done");
    stopBtn.disabled = false;
    playChime();
    if (navigator.vibrate) navigator.vibrate([180, 90, 180]);
    return;
  }

  const secLeft = Math.ceil(remainingMs / 1000);
  const pct = Math.min(100, Math.max(0, ((timerTotalMs - remainingMs) / timerTotalMs) * 100));
  display.classList.remove("done");
  display.classList.add("running");
  display.textContent = formatTime(secLeft);
  label.textContent = "Resting…";
  progress.classList.remove("done");
  progress.style.width = `${pct.toFixed(1)}%`;
  stopBtn.disabled = false;
}

function startTimer(durationSec) {
  ensureAudioContext();
  clearInterval(timerInterval);
  timerTotalMs = durationSec * 1000;
  timerEndTime = Date.now() + timerTotalMs;
  updateTimerUI();
  timerInterval = setInterval(updateTimerUI, 200);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  timerEndTime = null;
  updateTimerUI();
}

function buildWeekLog() {
  const lines = ["Week Log (Build a Mountain):"];
  const stats = computeStats();
  if (stats.totalWorkouts > 0) {
    lines.push(
      `Progress: ${stats.consecutiveWeeks} consecutive wk${
        stats.consecutiveWeeks === 1 ? "" : "s"
      } · ${stats.totalWorkouts} workout${stats.totalWorkouts === 1 ? "" : "s"} complete`
    );
  }
  Object.entries(PLAN).forEach(([day, info]) => {
    const parts = [];
    info.exercises.forEach((ex) => {
      const d = getExData(ex.id);
      if (d.full.trim() || d.partial.trim()) {
        const name = ex.toggleable && d.useAlt ? ex.altName : ex.name;
        parts.push(`${name} ${d.full.trim() || 0}+${d.partial.trim() || 0}`);
      }
    });
    const c = getCardioData(day);
    if (c.mins.trim() || c.bpm.trim()) {
      parts.push(`Walk ${c.mins.trim() || "?"}m @ ${c.bpm.trim() || "?"} avg`);
    }
    if (c.coreDone) parts.push("Core/Mobility ✓");
    if (c.sauna) parts.push("Sauna 20m ✓");
    if (c.notes.trim()) parts.push(`[${c.notes.trim()}]`);
    if (parts.length > 0) lines.push(`${day.toUpperCase()}: ${parts.join(" | ")}`);
  });
  return lines.length > 1 ? lines.join("\n") : "No sessions logged yet this week.";
}

function fallbackCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

function openSettings() {
  const modal = document.getElementById("settingsModal");
  modal.hidden = false;
  document.body.classList.add("modal-open");
}

function closeSettings() {
  const modal = document.getElementById("settingsModal");
  modal.hidden = true;
  document.body.classList.remove("modal-open");
}

function exportBackup() {
  const dateStr = new Date().toISOString().slice(0, 10);
  const payload = {
    app: "build-a-mountain",
    version: 2,
    exportedAt: new Date().toISOString(),
    data: state,
    history
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `build-a-mountain-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Backup downloaded");
}

function importBackupFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      const candidate =
        isPlainObject(parsed) && isPlainObject(parsed.data) ? parsed.data : parsed;
      if (!isPlainObject(candidate)) {
        throw new Error("Invalid backup shape");
      }
      state = candidate;
      saveState();
      if (isPlainObject(parsed) && isPlainObject(parsed.history)) {
        history = sanitizeHistory(parsed.history);
      } else {
        history = { currentWeekKey: getWeekStartKey(), weeks: { ...history.weeks } };
      }
      saveHistory();
      checkWeekRollover();
      syncCurrentWeekHistory();
      renderDay();
      closeSettings();
      showToast("Backup restored");
    } catch {
      showToast("Invalid backup file");
    }
  };
  reader.readAsText(file);
}

// Wire global listeners
document.querySelectorAll(".tab[data-day]").forEach((tab) => {
  tab.addEventListener("click", () => {
    currentDay = tab.dataset.day;
    renderDay();
  });
});

document.getElementById("btn60").addEventListener("click", () => startTimer(60));
document.getElementById("btn90").addEventListener("click", () => startTimer(90));
document.getElementById("btnStop").addEventListener("click", stopTimer);

function handleAppResume() {
  syncDayToToday();
  if (timerEndTime) {
    updateTimerUI();
  }
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    handleAppResume();
  }
});
window.addEventListener("pageshow", handleAppResume);
window.addEventListener("focus", handleAppResume);

document.getElementById("copyLogBtn").addEventListener("click", async () => {
  const text = buildWeekLog();
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast("Week log copied");
      return;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  if (fallbackCopy(text)) {
    showToast("Week log copied");
  } else {
    showToast("Couldn't copy automatically");
  }
});

document.getElementById("settingsBtn").addEventListener("click", openSettings);
document.getElementById("closeSettingsBtn").addEventListener("click", closeSettings);
document.getElementById("settingsModal").addEventListener("click", (e) => {
  if (e.target.id === "settingsModal") closeSettings();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !document.getElementById("settingsModal").hidden) {
    closeSettings();
  }
});

document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
  btn.addEventListener("click", () => {
    prefs.theme = btn.dataset.themeChoice;
    savePrefs();
    applyTheme(prefs.theme);
  });
});

const soundToggle = document.getElementById("soundToggle");
soundToggle.checked = prefs.sound;
soundToggle.addEventListener("change", (e) => {
  prefs.sound = e.target.checked;
  savePrefs();
  if (prefs.sound) {
    ensureAudioContext();
    playChime();
  }
});

document.getElementById("exportBtn").addEventListener("click", exportBackup);
document.getElementById("importBtn").addEventListener("click", () => {
  const input = document.getElementById("importFile");
  input.value = "";
  input.click();
});
document.getElementById("importFile").addEventListener("change", (e) => {
  importBackupFile(e.target.files && e.target.files[0]);
});

document.getElementById("resetWeekBtn").addEventListener("click", () => {
  if (window.confirm("Clear this week's logged workouts? Past weeks in your history will be kept.")) {
    state = {};
    saveState();
    syncCurrentWeekHistory();
    renderDay();
    closeSettings();
    showToast("Week reset");
  }
});

checkWeekRollover();
syncCurrentWeekHistory();
applyTheme(prefs.theme);
renderDay();

if (
  "serviceWorker" in navigator &&
  (location.protocol === "https:" || location.hostname === "localhost")
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
