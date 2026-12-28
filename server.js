const express = require('express');
const fetch = (...a) => import('node-fetch').then(({ default: f }) => f(...a));

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.static(__dirname));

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

const cache = new Map();
const TTL = 15000;

function cget(k) {
  const i = cache.get(k);
  if (i && Date.now() - i.t < TTL) return i.d;
  cache.delete(k);
  return null;
}
function cset(k, d) { cache.set(k, { t: Date.now(), d }); }

async function scrapeNumbers(code) {
  const slug = COUNTRY_MAP[code];
  if (!slug) throw new Error('Pays inconnu');

  const res = await fetch(`https://receive-smss.com/sms-number/${slug}/`, { headers: HEADERS });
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
      numbers.push({ id, number: num, messages: 0 });
    }
  }
  return numbers.slice(0, 15);
}

async function scrapeMessages(number) {
  const index = cget('index') || [];
  const found = index.find((n) => n.number === number);
  const id = found?.id || number.replace(/[^0-9]/g, '');

  const res = await fetch(`https://receive-smss.com/sms/${id}/`, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();

  const messages = [];
  const blockRe = /<div class="message_div"[\s\S]*?<\/div>\s*<\/div>/gi;
  const blocks = html.match(blockRe) || [];

  for (const b of blocks) {
    const from = b.match(/class="sender"[^>]*>([^<]+)</i);
    const text = b.match(/class="sms-text"[^>]*>([\s\S]*?)<\/div>/i)
              || b.match(/class="message_body"[^>]*>([\s\S]*?)<\/div>/i);
    if (text) {
      messages.push({
        from: from ? from[1].trim() : 'Inconnu',
        text: text[1].replace(/<[^>]+>/g, '').trim(),
        time: Math.floor(Date.now() / 1000),
      });
    }
  }

  if (messages.length === 0) {
    const code = html.match(/\b\d{4,6}\b/);
    if (code) {
      messages.push({ from: 'Système', text: `Code : ${code[0]}`, time: Math.floor(Date.now() / 1000) });
    }
  }
  return messages;
}

app.get('/api/numbers', async (req, res) => {
  const country = req.query.country || 'fr';
  const key = `n:${country}`;
  const cached = cget(key);
  if (cached) return res.json({ numbers: cached });

  try {
    const numbers = await scrapeNumbers(country);
    cset(key, numbers);
    const idx = cget('index') || [];
    cset('index', [...idx.filter((x) => !numbers.some((n) => n.number === x.number)), ...numbers]);
    res.json({ numbers });
  } catch (e) {
    console.error(`[numbers/${country}]`, e.message);
    res.json({ numbers: [], error: e.message });
  }
});

app.get('/api/messages', async (req, res) => {
  const number = req.query.number;
  if (!number) return res.status(400).json({ error: 'number requis' });

  const key = `m:${number}`;
  const cached = cget(key);
  if (cached) return res.json({ messages: cached });

  try {
    const messages = await scrapeMessages(number);
    cset(key, messages);
    res.json({ messages });
  } catch (e) {
    console.error(`[messages/${number}]`, e.message);
    res.json({ messages: [], error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`Tchatchibara SMS → http://localhost:${PORT}`);
});
