const WEATHER_CODES = {
  0:  { icon: '☀️',  desc: '快晴',          bg: 'sunny' },
  1:  { icon: '🌤️', desc: 'ほぼ晴れ',      bg: 'sunny' },
  2:  { icon: '⛅',  desc: '一部曇り',      bg: 'cloudy' },
  3:  { icon: '☁️',  desc: '曇り',          bg: 'cloudy' },
  45: { icon: '🌫️', desc: '霧',            bg: 'cloudy' },
  48: { icon: '🌫️', desc: '霧氷',          bg: 'cloudy' },
  51: { icon: '🌦️', desc: '霧雨(弱)',      bg: 'rainy' },
  53: { icon: '🌦️', desc: '霧雨',          bg: 'rainy' },
  55: { icon: '🌧️', desc: '霧雨(強)',      bg: 'rainy' },
  61: { icon: '🌧️', desc: '小雨',          bg: 'rainy' },
  63: { icon: '🌧️', desc: '雨',            bg: 'rainy' },
  65: { icon: '🌧️', desc: '大雨',          bg: 'rainy' },
  71: { icon: '❄️',  desc: '小雪',          bg: 'snowy' },
  73: { icon: '❄️',  desc: '雪',            bg: 'snowy' },
  75: { icon: '❄️',  desc: '大雪',          bg: 'snowy' },
  77: { icon: '🌨️', desc: '霧雪',          bg: 'snowy' },
  80: { icon: '🌦️', desc: 'にわか雨',      bg: 'rainy' },
  81: { icon: '🌦️', desc: 'にわか雨(強)',  bg: 'rainy' },
  82: { icon: '⛈️',  desc: '激しい雨',     bg: 'stormy' },
  85: { icon: '🌨️', desc: 'にわか雪',      bg: 'snowy' },
  86: { icon: '🌨️', desc: 'にわか大雪',    bg: 'snowy' },
  95: { icon: '⛈️',  desc: '雷雨',         bg: 'stormy' },
  96: { icon: '⛈️',  desc: '雷雨(ひょう)', bg: 'stormy' },
  99: { icon: '⛈️',  desc: '激しい雷雨',   bg: 'stormy' },
};

// ===== STATE =====
let todos = JSON.parse(localStorage.getItem('todos') || '[]');
let weatherData = {};
let filterStatus = 'all';
let locationState = JSON.parse(localStorage.getItem('savedLocation') || 'null');
let citySearchTimer = null;

// ===== UTILITY =====
function todayStr() {
  return new Date().toLocaleDateString('en-CA');
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

// ===== LOCATION =====
async function initLocation() {
  if (locationState) {
    setLocationBtnText(locationState.name);
    await fetchWeather(locationState.latitude, locationState.longitude);
  } else {
    useGeolocation();
  }
}

function useGeolocation() {
  const el = document.getElementById('currentWeather');
  el.innerHTML = '<div class="weather-loading">📍 位置情報を取得中...</div>';

  if (!navigator.geolocation) {
    el.innerHTML = '<span>📍 位置情報が利用できません。都市を検索してください。</span>';
    openLocationPanel();
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async ({ coords: { latitude, longitude } }) => {
      locationState = { type: 'geo', latitude, longitude, name: '現在地' };
      localStorage.setItem('savedLocation', JSON.stringify(locationState));
      setLocationBtnText('現在地');
      closeLocationPanel();
      await fetchWeather(latitude, longitude);
    },
    () => {
      el.innerHTML = '<span>📍 位置情報を取得できませんでした</span>';
      openLocationPanel();
    }
  );
}

function setLocationBtnText(name) {
  document.getElementById('locationBtn').textContent = `📍 ${name} ▾`;
}

function openLocationPanel() {
  document.getElementById('locationPanel').style.display = 'block';
  document.getElementById('cityInput').focus();
}

function closeLocationPanel() {
  document.getElementById('locationPanel').style.display = 'none';
  document.getElementById('cityResults').innerHTML = '';
  document.getElementById('cityInput').value = '';
}

async function searchCities(query) {
  const resultsEl = document.getElementById('cityResults');
  if (!query) { resultsEl.innerHTML = ''; return; }

  resultsEl.innerHTML = '<div class="no-results">🔍 検索中...</div>';

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=ja&format=json`;
    const data = await (await fetch(url)).json();

    resultsEl.innerHTML = '';
    if (!data.results?.length) {
      resultsEl.innerHTML = '<div class="no-results">都市が見つかりませんでした</div>';
      return;
    }

    data.results.forEach(city => {
      const label = [city.name, city.admin1, city.country_code].filter(Boolean).join(', ');
      const btn = document.createElement('button');
      btn.className = 'city-result-btn';
      btn.textContent = label;
      btn.addEventListener('click', () => selectCity(city.latitude, city.longitude, label));
      resultsEl.appendChild(btn);
    });
  } catch {
    resultsEl.innerHTML = '<div class="no-results">検索エラーが発生しました</div>';
  }
}

async function selectCity(lat, lon, name) {
  locationState = { type: 'city', latitude: lat, longitude: lon, name };
  localStorage.setItem('savedLocation', JSON.stringify(locationState));
  setLocationBtnText(name);
  closeLocationPanel();

  document.getElementById('currentWeather').innerHTML = '<div class="weather-loading">🌤️ 天気を取得中...</div>';
  document.getElementById('weeklySection').style.display = 'none';
  weatherData = {};

  await fetchWeather(lat, lon);
}

// ===== WEATHER =====
async function fetchWeather(lat, lon) {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&daily=weathercode,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=16`;
    const data = await (await fetch(url)).json();

    weatherData = {};
    data.daily.time.forEach((date, i) => {
      weatherData[date] = {
        code: data.daily.weathercode[i],
        maxTemp: Math.round(data.daily.temperature_2m_max[i]),
        minTemp: Math.round(data.daily.temperature_2m_min[i]),
      };
    });

    renderCurrentWeather();
    renderWeeklyForecast();
    renderTodos();
  } catch {
    document.getElementById('currentWeather').innerHTML = '<span>⚠️ 天気情報の取得に失敗しました</span>';
  }
}

function renderCurrentWeather() {
  const el = document.getElementById('currentWeather');
  const today = weatherData[todayStr()];
  if (!today) return;

  const w = WEATHER_CODES[today.code] || { icon: '🌡️', desc: '不明' };
  el.innerHTML = `
    <span class="w-icon">${w.icon}</span>
    <div class="w-info">
      <div class="w-desc">${w.desc}</div>
      <div class="w-location">${esc(locationState?.name || '現在地')}</div>
    </div>
    <span class="w-temp">${today.maxTemp}° / ${today.minTemp}°</span>
  `;
}

function renderWeeklyForecast() {
  const section  = document.getElementById('weeklySection');
  const scroll   = document.getElementById('weeklyScroll');
  const locLabel = document.getElementById('weeklyLocation');

  const dates = Object.keys(weatherData).sort().slice(0, 7);
  if (!dates.length) { section.style.display = 'none'; return; }

  section.style.display = 'block';
  locLabel.textContent  = locationState?.name || '';
  scroll.innerHTML      = '';

  const today    = todayStr();
  const tmrDate  = new Date();
  tmrDate.setDate(tmrDate.getDate() + 1);
  const tomorrow = tmrDate.toLocaleDateString('en-CA');

  dates.forEach(date => {
    const w    = weatherData[date];
    const info = WEATHER_CODES[w.code] || { icon: '🌡️', bg: 'cloudy' };
    const isToday = date === today;

    let dayLabel;
    if (isToday)         dayLabel = '今日';
    else if (date === tomorrow) dayLabel = '明日';
    else dayLabel = new Date(date + 'T00:00:00').toLocaleDateString('ja-JP', { weekday: 'short' });

    const dateLabel = new Date(date + 'T00:00:00').toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' });

    const card = document.createElement('div');
    card.className = `day-card${isToday ? ' today' : ''} weather-${info.bg}`;
    card.innerHTML = `
      <div class="day-label">${dayLabel}</div>
      <div class="day-date">${dateLabel}</div>
      <div class="day-icon">${info.icon}</div>
      <div class="day-max">${w.maxTemp}°</div>
      <div class="day-min">${w.minTemp}°</div>
    `;
    scroll.appendChild(card);
  });
}

// ===== TODOS =====
function getWeather(dateStr) {
  if (!dateStr) return null;
  if (dateStr < todayStr()) return { past: true };
  const w = weatherData[dateStr];
  return w || { outOfRange: true };
}

function weatherBadgeHtml(dateStr) {
  const w = getWeather(dateStr);
  if (!w) return '';
  if (w.past)         return `<span class="weather-badge past">📅 期限切れ</span>`;
  if (w.outOfRange)   return `<span class="weather-badge out-of-range">🌐 予報範囲外</span>`;
  const info = WEATHER_CODES[w.code] || { icon: '🌡️', desc: '不明', bg: 'cloudy' };
  return `
    <span class="weather-badge ${info.bg}">
      ${info.icon} ${info.desc}
      <span class="badge-temp">${w.maxTemp}°/${w.minTemp}°</span>
    </span>
  `;
}

function formatDate(dateStr) {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });
}

const PRIORITY_LABELS = { high: '🔴 高', medium: '🟡 中', low: '🟢 低' };

function renderTodos() {
  const list       = document.getElementById('todoList');
  const emptyState = document.getElementById('emptyState');

  list.querySelectorAll('.todo-card').forEach(el => el.remove());

  let filtered = todos.filter(t => {
    if (filterStatus === 'active')    return !t.completed;
    if (filterStatus === 'completed') return t.completed;
    return true;
  });

  filtered.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return { high: 0, medium: 1, low: 2 }[a.priority] - { high: 0, medium: 1, low: 2 }[b.priority];
  });

  emptyState.style.display = filtered.length === 0 ? 'block' : 'none';

  filtered.forEach(todo => {
    const card = document.createElement('div');
    card.className = `todo-card priority-${todo.priority}${todo.completed ? ' completed' : ''}`;
    card.innerHTML = `
      <div class="card-header">
        <div class="card-left">
          <button class="complete-btn" data-id="${todo.id}" title="${todo.completed ? '未完了に戻す' : '完了にする'}">
            ${todo.completed ? '✅' : '⬜'}
          </button>
          <div class="card-content">
            <div class="todo-title">${esc(todo.title)}</div>
            ${todo.description ? `<div class="todo-desc">${esc(todo.description)}</div>` : ''}
          </div>
        </div>
        <button class="delete-btn" data-id="${todo.id}" title="削除">🗑️</button>
      </div>
      ${todo.dueDate ? `
        <div class="card-footer">
          <div class="due-date"><span class="due-label">期限:</span><span>${formatDate(todo.dueDate)}</span></div>
          ${weatherBadgeHtml(todo.dueDate)}
        </div>
      ` : ''}
      <span class="priority-tag">${PRIORITY_LABELS[todo.priority]}</span>
    `;
    list.appendChild(card);
  });
}

function saveTodos() {
  localStorage.setItem('todos', JSON.stringify(todos));
}

function addTodo() {
  const titleEl = document.getElementById('todoTitle');
  const title   = titleEl.value.trim();
  if (!title) {
    titleEl.focus();
    titleEl.style.borderColor = '#FF6B9D';
    return;
  }

  todos.unshift({
    id: Date.now().toString(),
    title,
    description: document.getElementById('todoDesc').value.trim(),
    dueDate:     document.getElementById('todoDueDate').value,
    priority:    document.getElementById('todoPriority').value,
    completed:   false,
    createdAt:   new Date().toISOString(),
  });

  saveTodos();
  renderTodos();
  closeForm();
}

function closeForm() {
  document.getElementById('todoTitle').value    = '';
  document.getElementById('todoDesc').value     = '';
  document.getElementById('todoDueDate').value  = '';
  document.getElementById('todoPriority').value = 'medium';
  document.getElementById('todoTitle').style.borderColor = '';
  document.getElementById('todoForm').style.display   = 'none';
  document.getElementById('toggleForm').style.display = 'block';
}

// ===== EVENT LISTENERS =====

// Location button
document.getElementById('locationBtn').addEventListener('click', () => {
  const panel  = document.getElementById('locationPanel');
  const isOpen = panel.style.display === 'block';
  isOpen ? closeLocationPanel() : openLocationPanel();
});

// Close location panel on outside click
document.addEventListener('click', e => {
  const panel = document.getElementById('locationPanel');
  const btn   = document.getElementById('locationBtn');
  if (panel.style.display === 'block' && !panel.contains(e.target) && !btn.contains(e.target)) {
    closeLocationPanel();
  }
});

// City search input (debounced)
document.getElementById('cityInput').addEventListener('input', e => {
  clearTimeout(citySearchTimer);
  citySearchTimer = setTimeout(() => searchCities(e.target.value.trim()), 350);
});

// Use geolocation button
document.getElementById('useGeoBtn').addEventListener('click', useGeolocation);

// Add todo
document.getElementById('toggleForm').addEventListener('click', () => {
  document.getElementById('todoForm').style.display   = 'block';
  document.getElementById('toggleForm').style.display = 'none';
  document.getElementById('todoTitle').focus();
});

document.getElementById('cancelForm').addEventListener('click', closeForm);
document.getElementById('saveTodo').addEventListener('click', addTodo);

document.getElementById('todoTitle').addEventListener('keydown', e => {
  if (e.key === 'Enter') addTodo();
  else e.target.style.borderColor = '';
});

// Complete / Delete via event delegation
document.getElementById('todoList').addEventListener('click', e => {
  const completeBtn = e.target.closest('.complete-btn');
  const deleteBtn   = e.target.closest('.delete-btn');

  if (completeBtn) {
    const id = completeBtn.dataset.id;
    todos = todos.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
    saveTodos();
    renderTodos();
  }

  if (deleteBtn) {
    const id = deleteBtn.dataset.id;
    todos = todos.filter(t => t.id !== id);
    saveTodos();
    renderTodos();
  }
});

// Filters
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    filterStatus = btn.dataset.filter;
    renderTodos();
  });
});

// ===== INIT =====
renderTodos();
initLocation();
