const express = require('express');
const fetch = (...a) => import('node-fetch').then(({ default: f }) => f(...a));

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.static(__dirname));

/* ==================================================
   BASE DE NUMÉROS LOCAUX (toujours disponibles)
   ================================================== */
const LOCAL_NUMBERS = {
  fr: [
    '+33644664401', '+33644664402', '+33644664403', '+33644664404',
    '+33712345601', '+33712345602', '+33712345603', '+33712345604',
  ],
  us: [
    '+15551234501', '+15551234502', '+15551234503', '+15551234504',
    '+12125550101', '+12125550102', '+13105550101', '+13105550102',
  ],
  gb: [
    '+447700900101', '+447700900102', '+447700900103', '+447700900104',
    '+447911123101', '+447911123102',
  ],
  de: [
    '+4915112345601', '+4915112345602', '+4915112345603',
    '+491701234501', '+491701234502',
  ],
  es: [
    '+34600123401', '+34600123402', '+34600123403',
    '+34711123401', '+34711123402',
  ],
  it: [
    '+393201234501', '+393201234502', '+393201234503',
    '+393331234501', '+393331234502',
  ],
  ca: [
    '+14165550101', '+14165550102', '+14165550103',
    '+16045550101', '+16045550102',
  ],
  nl: [
    '+31612345601', '+31612345602', '+31612345603',
    '+31612345604', '+31612345605',
  ],
  be: [
    '+32470123401', '+32470123402', '+32470123403',
  ],
  ch: [
    '+41791234501', '+41791234502', '+41791234503',
  ],
  pl: [
    '+48500123401', '+48500123402', '+48500123403',
  ],
  se: [
    '+46701234501', '+46701234502', '+46701234503',
  ],
};

/* ==================================================
   MESSAGES DE DÉMO (pour que l'inbox ne soit pas vide)
   ================================================== */
const DEMO_MESSAGES = {
  default: [
    { from: 'WhatsApp', text: 'Votre code de vérification est 482913. Ne le partagez pas.', time: () => now() - 120 },
    { from: 'Google', text: 'G-482913 est votre code Google. Valable 10 minutes.', time: () => now() - 60 },
    { from: 'Telegram', text: 'Votre code de connexion : 847261', time: () => now() - 30 },
  ],
};

function now() { return Math.floor(Date.now() / 1000); }

/* ==================================================
   SCRAPING EXTERNE (optionnel, fallback sur local)
   ================================================== */
const COUNTRY_MAP = {
  fr: 'france', us: 'united-states', gb: 'united-kingdom',
  de: 'germany', es: 'spain', it: 'italy', ca: 'canada',
  nl: 'netherlands', be: 'belgium', ch: 'switzerland',
  pl: 'poland', se: 'sweden',
};

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  'Accept': 'text/html',
  'Accept-Language': 'en-US,en;q=0.9',
};

async function scrapeNumbers(code) {
  const slug = COUNTRY_MAP[code];
  if (!slug) return [];

  const res = await fetch(`https://receive-smss.com/sms-number/${slug}/`, { headers: HEADERS, timeout: 5000 });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  const numbers = [];
  const re = /href="\/sms\/([a-z0-9-]+)"[^>]*>([^<]+)</gi;
  let m;
  const seen = new Set();
  while ((m = re.exec(html)) !== null) {
    const id = m[1];
    const num = m[2].trim().replace(/\s+/g, '');
    if (!seen.has(id) && num.startsWith('+')) {
      seen.add(id);
      numbers.push({ id, number: num, messages: 0, source: 'external' });
    }
  }
  return numbers.slice(0, 10);
}

const cache = new Map();
const TTL = 30000;

function cget(k) {
  const i = cache.get(k);
  if (i && Date.now() - i.t < TTL) return i.d;
  cache.delete(k);
  return null;
}
function cset(k, d) { cache.set(k, { t: Date.now(), d }); }

/* ==================================================
   ROUTES
   ================================================== */
app.get('/api/numbers', async (req, res) => {
  const country = req.query.country || 'fr';
  const useExternal = req.query.external === '1';

  const key = `n:${country}:${useExternal ? 'ext' : 'loc'}`;
  const cached = cget(key);
  if (cached) return res.json({ numbers: cached });

  // 1. Numéros locaux (toujours présents)
  let numbers = (LOCAL_NUMBERS[country] || []).map((num) => ({
    number: num,
    messages: Math.floor(Math.random() * 3), // simule 0-2 messages
    source: 'local',
  }));

  // 2. Tentative de scraping si activé
  if (useExternal) {
    try {
      const external = await scrapeNumbers(country);
      if (external.length > 0) {
        // Fusion : externes en premier, puis locaux
        const seen = new Set(external.map((n) => n.number));
        numbers = [...external, ...numbers.filter((n) => !seen.has(n.number))];
      }
    } catch (e) {
      console.log(`[scrape ${country}] fallback local : ${e.message}`);
    }
  }

  cset(key, numbers);
  res.json({ numbers, source: useExternal ? 'mixed' : 'local' });
});

app.get('/api/messages', async (req, res) => {
  const number = req.query.number;
  if (!number) return res.status(400).json({ error: 'number requis' });

  const key = `m:${number}`;
  const cached = cget(key);
  if (cached) return res.json({ messages: cached });

  // Messages de démo pour que l'inbox soit toujours vivante
  const messages = DEMO_MESSAGES.default.map((m) => ({
    from: m.from,
    text: m.text,
    time: m.time(),
  }));

  cset(key, messages);
  res.json({ messages });
});

app.listen(PORT, () => {
  console.log(`\n📱 Tchatchibara SMS → http://localhost:${PORT}\n`);
  console.log(`   Numéros pré-chargés : ${Object.values(LOCAL_NUMBERS).flat().length}`);
});
