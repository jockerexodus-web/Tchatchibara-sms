const API = '/api';

const COUNTRIES = [
  { code: 'fr', flag: '🇫🇷', name: 'France' },
  { code: 'us', flag: '🇺🇸', name: 'États-Unis' },
  { code: 'gb', flag: '🇬🇧', name: 'Royaume-Uni' },
  { code: 'de', flag: '🇩🇪', name: 'Allemagne' },
  { code: 'es', flag: '🇪🇸', name: 'Espagne' },
  { code: 'it', flag: '🇮🇹', name: 'Italie' },
  { code: 'ca', flag: '🇨🇦', name: 'Canada' },
  { code: 'nl', flag: '🇳🇱', name: 'Pays-Bas' },
  { code: 'be', flag: '🇧🇪', name: 'Belgique' },
  { code: 'ch', flag: '🇨🇭', name: 'Suisse' },
  { code: 'pl', flag: '🇵🇱', name: 'Pologne' },
  { code: 'se', flag: '🇸🇪', name: 'Suède' },
];

const $ = (id) => document.getElementById(id);
const STORAGE = {
  favs: 'tch_favs',
  recents: 'tch_recents',
  theme: 'tch_theme',
  settings: 'tch_settings',
};

let currentNumber = null;
let refreshTimer = null;
let allNumbers = [];
let currentChip = 'all';
let searchQuery = '';
let countryFilter = '';
let sortMode = 'default';
let lastMessagesCount = 0;

/* ============ SETTINGS ============ */
function getSettings() {
  return JSON.parse(localStorage.getItem(STORAGE.settings) || '{"auto":true,"interval":10,"notify":true}');
}
function saveSettings(s) {
  localStorage.setItem(STORAGE.settings, JSON.stringify(s));
}

/* ============ FAVORIS / RÉCENTS ============ */
function getFavs() {
  return JSON.parse(localStorage.getItem(STORAGE.favs) || '[]');
}
function toggleFav(number) {
  const favs = getFavs();
  const i = favs.indexOf(number);
  if (i === -1) favs.push(number);
  else favs.splice(i, 1);
  localStorage.setItem(STORAGE.favs, JSON.stringify(favs));
  renderNumbers();
}

function getRecents() {
  return JSON.parse(localStorage.getItem(STORAGE.recents) || '[]');
}
function addRecent(number) {
  let r = getRecents().filter((n) => n !== number);
  r.unshift(number);
  r = r.slice(0, 20);
  localStorage.setItem(STORAGE.recents, JSON.stringify(r));
}

/* ============ UTILS ============ */
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2000);
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function extractCode(text) {
  const m = text.match(/\b\d{4,6}\b/);
  return m ? m[0] : null;
}

function formatTime(ts) {
  if (!ts) return "à l'instant";
  const d = new Date(ts * 1000);
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function getFlagForNumber(num) {
  const map = {
    '+33': '🇫🇷', '+1': '🇺🇸', '+44': '🇬🇧', '+49': '🇩🇪',
    '+34': '🇪🇸', '+39': '🇮🇹', '+31': '🇳🇱', '+32': '🇧🇪',
    '+41': '🇨🇭', '+48': '🇵🇱', '+46': '🇸🇪',
  };
  for (const p of Object.keys(map)) {
    if (num.startsWith(p)) return map[p];
  }
  return '🌍';
}

/* ============ TABS ============ */
document.querySelectorAll('.tab').forEach((tab) => {
  tab.onclick = () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const name = tab.dataset.tab;
    $('viewNumbers').classList.toggle('hidden', name !== 'numbers');
    $('viewAdmin').classList.toggle('hidden', name !== 'admin');
  };
});

/* ============ THEME ============ */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : '');
  $('themeToggle').textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(STORAGE.theme, theme);
}

$('themeToggle').onclick = () => {
  const current = localStorage.getItem(STORAGE.theme) || 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
};

/* ============ PAYS SELECT ============ */
function renderCountrySelect() {
  const sel = $('countrySelect');
  COUNTRIES.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.code;
    opt.textContent = `${c.flag} ${c.name}`;
    sel.appendChild(opt);
  });
  sel.onchange = () => {
    countryFilter = sel.value;
    loadAllNumbers();
  };
}

/* ============ CHIPS ============ */
document.querySelectorAll('.chip').forEach((chip) => {
  chip.onclick = () => {
    document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    currentChip = chip.dataset.chip;
    renderNumbers();
  };
});

/* ============ SEARCH + SORT ============ */
$('searchInput').oninput = (e) => {
  searchQuery = e.target.value.toLowerCase().trim();
  renderNumbers();
};
$('sortSelect').onchange = (e) => {
  sortMode = e.target.value;
  renderNumbers();
};

/* ============ CHARGEMENT DES NUMÉROS ============ */
async function loadAllNumbers() {
  const list = $('numbersList');
  list.innerHTML = `<div class="empty-state"><div class="spinner"></div><p>Chargement...</p></div>`;

  const countriesToLoad = countryFilter
    ? COUNTRIES.filter((c) => c.code === countryFilter)
    : COUNTRIES.slice(0, 6); // limite au premier chargement

  try {
    const results = await Promise.all(
      countriesToLoad.map(async (c) => {
        try {
          const res = await fetch(`${API}/numbers?country=${c.code}`);
          const data = await res.json();
          return (data.numbers || []).map((n) => ({ ...n, country: c }));
        } catch (e) {
          return [];
        }
      })
    );

    allNumbers = results.flat();
    updateStats();
    renderNumbers();
  } catch (e) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><p>Erreur de chargement</p></div>`;
  }
}

function updateStats() {
  $('statNumbers').textContent = allNumbers.length;
  $('statCountries').textContent = new Set(allNumbers.map((n) => n.country?.code)).size || 0;
}

/* ============ RENDU DE LA LISTE ============ */
function renderNumbers() {
  const list = $('numbersList');
  const favs = getFavs();
  const recents = getRecents();

  let filtered = [...allNumbers];

  // Chip
  if (currentChip === 'fav') {
    filtered = filtered.filter((n) => favs.includes(n.number));
  } else if (currentChip === 'recent') {
    filtered = filtered
      .filter((n) => recents.includes(n.number))
      .sort((a, b) => recents.indexOf(a.number) - recents.indexOf(b.number));
  }

  // Search
  if (searchQuery) {
    filtered = filtered.filter(
      (n) =>
        n.number.toLowerCase().includes(searchQuery) ||
        n.country.name.toLowerCase().includes(searchQuery)
    );
  }

  // Sort
  if (sortMode === 'new') {
    filtered.reverse();
  } else if (sortMode === 'active') {
    filtered.sort((a, b) => (b.messages || 0) - (a.messages || 0));
  }

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>Aucun numéro disponible</p></div>`;
    return;
  }

  list.innerHTML = '';
  filtered.forEach((n) => {
    const flag = n.country?.flag || getFlagForNumber(n.number);
    const countryName = n.country?.name || '';
    const isFav = favs.includes(n.number);

    const card = document.createElement('div');
    card.className = 'number-card';
    card.innerHTML = `
      <div class="number-flag">${flag}</div>
      <div class="number-info">
        <span class="number-value">${n.number}</span>
        <div class="number-country">${countryName}</div>
      </div>
      <div class="number-actions">
        <button class="icon-action copy" title="Copier">📋</button>
        <button class="icon-action fav ${isFav ? 'active' : ''}" title="Favori">${isFav ? '⭐' : '☆'}</button>
      </div>
    `;

    card.querySelector('.copy').onclick = (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(n.number);
      toast('Numéro copié !');
    };

    card.querySelector('.fav').onclick = (e) => {
      e.stopPropagation();
      toggleFav(n.number);
    };

    card.onclick = () => openInbox(n.number);
    list.appendChild(card);
  });
}

/* ============ INBOX ============ */
async function openInbox(number) {
  currentNumber = number;
  lastMessagesCount = 0;
  addRecent(number);

  $('modalNumber').textContent = number;
  $('inboxModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';

  await fetchMessages();
  startRefresh();
}

async function fetchMessages() {
  if (!currentNumber) return;
  const box = $('messages');

  try {
    const res = await fetch(`${API}/messages?number=${encodeURIComponent(currentNumber)}`);
    const data = await res.json();
    const messages = data.messages || [];

    // Notification si nouveau message
    if (messages.length > lastMessagesCount && lastMessagesCount > 0) {
      const s = getSettings();
      if (s.notify) toast('💬 Nouveau SMS reçu !');
    }
    lastMessagesCount = messages.length;

    // Stat SMS
    const totalSms = parseInt($('statSms').textContent) || 0;
    $('statSms').textContent = Math.max(totalSms, messages.length);

    if (messages.length === 0) {
      box.innerHTML = `
        <div class="empty-state small">
          <div class="empty-icon">📭</div>
          <p>Aucun message reçu</p>
        </div>`;
      return;
    }

    box.innerHTML = '';
    messages.forEach((m) => {
      const code = extractCode(m.text);
      const el = document.createElement('div');
      el.className = 'message';
      el.innerHTML = `
        <div class="message-meta">
          <span class="message-from">${escapeHtml(m.from || 'Inconnu')}</span>
          <span>${formatTime(m.time)}</span>
        </div>
        <div class="message-text">${escapeHtml(m.text)}</div>
        ${code ? `<button class="message-code">📋 ${code}</button>` : ''}
      `;
      if (code) {
        el.querySelector('.message-code').onclick = () => {
          navigator.clipboard.writeText(code);
          toast(`Code ${code} copié !`);
        };
      }
      box.appendChild(el);
    });
  } catch (e) {
    box.innerHTML = `<div class="empty-state small"><div class="empty-icon">⚠️</div><p>Erreur</p></div>`;
  }
}

function startRefresh() {
  stopRefresh();
  const s = getSettings();
  if (!s.auto) return;
  refreshTimer = setInterval(fetchMessages, (s.interval || 10) * 1000);
}
function stopRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = null;
}

/* ============ MODAL ACTIONS ============ */
$('closeModal').onclick = () => {
  $('inboxModal').classList.add('hidden');
  document.body.style.overflow = '';
  stopRefresh();
  currentNumber = null;
};

$('refreshInbox').onclick = () => {
  fetchMessages();
  toast('Actualisé');
};

$('copyNumber').onclick = () => {
  if (!currentNumber) return;
  navigator.clipboard.writeText(currentNumber);
  toast('Numéro copié !');
};

$('clearMessages').onclick = () => {
  $('messages').innerHTML = `
    <div class="empty-state small">
      <div class="empty-icon">📭</div>
      <p>Aucun message reçu</p>
    </div>`;
  toast('Messages vidés');
};

$('exportMessages').onclick = () => {
  const messages = Array.from(document.querySelectorAll('.message')).map((el) => ({
    from: el.querySelector('.message-from')?.textContent,
    text: el.querySelector('.message-text')?.textContent,
    time: el.querySelector('.message-meta span:last-child')?.textContent,
  }));
  if (messages.length === 0) return toast('Aucun message à exporter');

  const blob = new Blob([JSON.stringify({ number: currentNumber, messages }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sms-${currentNumber}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Export téléchargé');
};

/* ============ ADMIN ============ */
$('swAutoRefresh').onchange = (e) => {
  const s = getSettings();
  s.auto = e.target.checked;
  saveSettings(s);
  toast(s.auto ? 'Auto activé' : 'Auto désactivé');
};

$('refreshInterval').onchange = (e) => {
  const s = getSettings();
  s.interval = parseInt(e.target.value);
  saveSettings(s);
  toast(`Intervalle : ${s.interval}s`);
  if (currentNumber) startRefresh();
};

$('swNotify').onchange = (e) => {
  const s = getSettings();
  s.notify = e.target.checked;
  saveSettings(s);
};

$('clearCacheBtn').onclick = () => {
  localStorage.removeItem(STORAGE.favs);
  localStorage.removeItem(STORAGE.recents);
  toast('Cache vidé');
  renderNumbers();
};

function loadSettingsToUI() {
  const s = getSettings();
  $('swAutoRefresh').checked = s.auto;
  $('refreshInterval').value = String(s.interval);
  $('swNotify').checked = s.notify;
}

/* ============ INIT ============ */
(function init() {
  applyTheme(localStorage.getItem(STORAGE.theme) || 'light');
  renderCountrySelect();
  loadSettingsToUI();
  loadAllNumbers();
})();
