/* ============================================
   DONNÉES INTÉGRÉES (fonctionne même sans serveur)
   ============================================ */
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

const NUMBERS_BY_COUNTRY = {
  fr: ['+33644664401','+33644664402','+33644664403','+33644664404','+33712345601','+33712345602','+33712345603','+33712345604'],
  us: ['+15551234501','+15551234502','+15551234503','+15551234504','+12125550101','+12125550102','+13105550101','+13105550102'],
  gb: ['+447700900101','+447700900102','+447700900103','+447700900104','+447911123101','+447911123102'],
  de: ['+4915112345601','+4915112345602','+4915112345603','+491701234501','+491701234502'],
  es: ['+34600123401','+34600123402','+34600123403','+34711123401','+34711123402'],
  it: ['+393201234501','+393201234502','+393201234503','+393331234501','+393331234502'],
  ca: ['+14165550101','+14165550102','+14165550103','+16045550101','+16045550102'],
  nl: ['+31612345601','+31612345602','+31612345603','+31612345604','+31612345605'],
  be: ['+32470123401','+32470123402','+32470123403'],
  ch: ['+41791234501','+41791234502','+41791234503'],
  pl: ['+48500123401','+48500123402','+48500123403'],
  se: ['+46701234501','+46701234502','+46701234503'],
};

/* Messages de démo — utilisés pour la boîte de réception */
const DEMO_MESSAGES = [
  { from: 'WhatsApp',  text: 'Votre code de vérification est 482913. Ne le partagez pas.', offset: 180 },
  { from: 'Google',    text: 'G-482913 est votre code Google. Valable 10 minutes.',       offset: 120 },
  { from: 'Telegram',  text: 'Votre code de connexion : 847261',                          offset: 60 },
  { from: 'Instagram', text: '832 974 est votre code de sécurité Instagram.',             offset: 30 },
];

/* ============================================ */
const $ = (id) => document.getElementById(id);
const STORAGE = { favs: 'tch_favs', recents: 'tch_recents', theme: 'tch_theme', settings: 'tch_settings' };

let allNumbers = [];
let currentNumber = null;
let currentChip = 'all';
let searchQuery = '';
let countryFilter = '';
let sortMode = 'default';
let refreshTimer = null;
let lastMessagesCount = 0;

function getSettings() {
  return JSON.parse(localStorage.getItem(STORAGE.settings) || '{"auto":true,"interval":10,"notify":true}');
}
function saveSettings(s) { localStorage.setItem(STORAGE.settings, JSON.stringify(s)); }

function getFavs() { return JSON.parse(localStorage.getItem(STORAGE.favs) || '[]'); }
function toggleFav(number) {
  const favs = getFavs();
  const i = favs.indexOf(number);
  if (i === -1) favs.push(number); else favs.splice(i, 1);
  localStorage.setItem(STORAGE.favs, JSON.stringify(favs));
  renderNumbers();
}

function getRecents() { return JSON.parse(localStorage.getItem(STORAGE.recents) || '[]'); }
function addRecent(number) {
  let r = getRecents().filter((n) => n !== number);
  r.unshift(number);
  r = r.slice(0, 20);
  localStorage.setItem(STORAGE.recents, JSON.stringify(r));
}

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

/* ============ CONSTRUCTION DE LA LISTE ============ */
function buildLocalNumbers(countryFilterCode) {
  const result = [];
  const countries = countryFilterCode
    ? COUNTRIES.filter((c) => c.code === countryFilterCode)
    : COUNTRIES;

  countries.forEach((country) => {
    const nums = NUMBERS_BY_COUNTRY[country.code] || [];
    nums.forEach((num, i) => {
      result.push({
        number: num,
        country,
        messages: (i % 4), // 0, 1, 2, 3 pour varier
      });
    });
  });
  return result;
}

/* ============ CHARGEMENT ============ */
function loadAllNumbers() {
  allNumbers = buildLocalNumbers(countryFilter);
  updateStats();
  renderNumbers();
}

function updateStats() {
  $('statNumbers').textContent = allNumbers.length;
  $('statCountries').textContent = new Set(allNumbers.map((n) => n.country.code)).size;
}

/* ============ RENDU ============ */
function renderNumbers() {
  const list = $('numbersList');
  const favs = getFavs();
  const recents = getRecents();

  let filtered = [...allNumbers];

  if (currentChip === 'fav') {
    filtered = filtered.filter((n) => favs.includes(n.number));
  } else if (currentChip === 'recent') {
    filtered = filtered
      .filter((n) => recents.includes(n.number))
      .sort((a, b) => recents.indexOf(a.number) - recents.indexOf(b.number));
  }

  if (searchQuery) {
    filtered = filtered.filter(
      (n) =>
        n.number.toLowerCase().includes(searchQuery) ||
        n.country.name.toLowerCase().includes(searchQuery)
    );
  }

  if (sortMode === 'new') filtered.reverse();
  else if (sortMode === 'active') filtered.sort((a, b) => (b.messages || 0) - (a.messages || 0));

  if (filtered.length === 0) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">📭</div><p>Aucun numéro disponible</p></div>`;
    return;
  }

  list.innerHTML = '';
  filtered.forEach((n) => {
    const isFav = favs.includes(n.number);

    const card = document.createElement('div');
    card.className = 'number-card';
    card.innerHTML = `
      <div class="number-flag">${n.country.flag}</div>
      <div class="number-info">
        <span class="number-value">${n.number}</span>
        <div class="number-country">${n.country.name}${n.messages ? ' · ' + n.messages + ' msg' : ''}</div>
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
function openInbox(number) {
  currentNumber = number;
  lastMessagesCount = 0;
  addRecent(number);
  $('modalNumber').textContent = number;
  $('inboxModal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  renderMessages();
  startRefresh();
}

function getMessagesFor(number) {
  // Retourne les messages de démo (avec timestamp décalé)
  const nowTs = Math.floor(Date.now() / 1000);
  return DEMO_MESSAGES.map((m) => ({
    from: m.from,
    text: m.text,
    time: nowTs - m.offset,
  }));
}

function renderMessages() {
  if (!currentNumber) return;
  const box = $('messages');
  const messages = getMessagesFor(currentNumber);

  if (messages.length > lastMessagesCount && lastMessagesCount > 0) {
    const s = getSettings();
    if (s.notify) toast('💬 Nouveau SMS reçu !');
  }
  lastMessagesCount = messages.length;

  $('statSms').textContent = messages.length;

  if (messages.length === 0) {
    box.innerHTML = `<div class="empty-state small"><div class="empty-icon">📭</div><p>Aucun message reçu</p></div>`;
    return;
  }

  box.innerHTML = '';
  messages.forEach((m) => {
    const code = extractCode(m.text);
    const el = document.createElement('div');
    el.className = 'message';
    el.innerHTML = `
      <div class="message-meta">
        <span class="message-from">${escapeHtml(m.from)}</span>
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
}

function startRefresh() {
  stopRefresh();
  const s = getSettings();
  if (!s.auto) return;
  refreshTimer = setInterval(renderMessages, (s.interval || 10) * 1000);
}
function stopRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = null;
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

/* ============ SEARCH / SORT ============ */
$('searchInput').oninput = (e) => {
  searchQuery = e.target.value.toLowerCase().trim();
  renderNumbers();
};
$('sortSelect').onchange = (e) => {
  sortMode = e.target.value;
  renderNumbers();
};

/* ============ MODAL ACTIONS ============ */
$('closeModal').onclick = () => {
  $('inboxModal').classList.add('hidden');
  document.body.style.overflow = '';
  stopRefresh();
  currentNumber = null;
};

$('refreshInbox').onclick = () => {
  renderMessages();
  toast('Actualisé');
};

$('copyNumber').onclick = () => {
  if (!currentNumber) return;
  navigator.clipboard.writeText(currentNumber);
  toast('Numéro copié !');
};

$('exportMessages').onclick = () => {
  if (!currentNumber) return;
  const messages = getMessagesFor(currentNumber);
  const blob = new Blob([JSON.stringify({ number: currentNumber, messages }, null, 2)], { type: 'application/json' });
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
  const s = getSettings(); s.auto = e.target.checked; saveSettings(s);
  toast(s.auto ? 'Auto activé' : 'Auto désactivé');
};
$('refreshInterval').onchange = (e) => {
  const s = getSettings(); s.interval = parseInt(e.target.value); saveSettings(s);
  toast(`Intervalle : ${s.interval}s`);
  if (currentNumber) startRefresh();
};
$('swNotify').onchange = (e) => {
  const s = getSettings(); s.notify = e.target.checked; saveSettings(s);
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
  loadAllNumbers();  // ← NUMÉROS AFFICHÉS IMMÉDIATEMENT
})();
