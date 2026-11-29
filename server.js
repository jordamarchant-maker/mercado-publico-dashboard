require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cron = require('node-cron');
const TelegramBot = require('node-telegram-bot-api');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const MERCADO_PUBLICO_TICKET = process.env.MERCADO_PUBLICO_TICKET;
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const EMAIL_USER = process.env.EMAIL_USER;
const EMAIL_PASS = process.env.EMAIL_PASS;
const EMAIL_TO = process.env.EMAIL_TO || EMAIL_USER;
const PORT = process.env.PORT || 3000;

// Keywords to monitor (configurable via env or API)
let keywords = (process.env.KEYWORDS || '').split(',').map(k => k.trim()).filter(Boolean);

// In-memory store for tenders
let tenders = [];
let lastCheck = null;

// Telegram bot (optional)
let telegramBot = null;
if (TELEGRAM_BOT_TOKEN) {
  telegramBot = new TelegramBot(TELEGRAM_BOT_TOKEN, { polling: false });
}

// WhatsApp (Meta Cloud API) - optional
const WHATSAPP_PHONE_ID = process.env.WHATSAPP_PHONE_ID;
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const WHATSAPP_TO = process.env.WHATSAPP_TO;
let whatsappEnabled = !!(WHATSAPP_PHONE_ID && WHATSAPP_TOKEN && WHATSAPP_TO);

// Fetch tenders from Mercado Público API (Licitaciones + Compra Ágil)
async function fetchTenders() {
  if (!MERCADO_PUBLICO_TICKET) {
    console.error('MERCADO_PUBLICO_TICKET not set');
    return [];
  }
  const results = [];
  const endpoints = [
    { url: `https://api.mercadopublico.cl/servicios/v1/publico/licitaciones.json?ticket=${MERCADO_PUBLICO_TICKET}`, type: 'Licitación' },
    { url: `https://api.mercadopublico.cl/servicios/v1/publico/ordenesdecompra.json?ticket=${MERCADO_PUBLICO_TICKET}`, type: 'Compra Ágil' }
  ];
  for (const ep of endpoints) {
    try {
      const res = await axios.get(ep.url, { timeout: 30000 });
      const data = res.data?.Listado || res.data?.listado || [];
      if (Array.isArray(data)) {
        // Limit órdenes de compra to most recent 100 to avoid memory issues
        const items = ep.type === 'Compra Ágil' ? data.slice(0, 100) : data;
        for (const item of items) {
          item._tipo = ep.type;
          results.push(item);
        }
      }
    } catch (err) {
      console.error(`Error fetching ${ep.type}:`, err.message);
    }
  }
  return results;
}

// Check if tender matches keywords
function matchesKeywords(tender) {
  if (keywords.length === 0) return true;
  const text = `${tender.Nombre || ''} ${tender.Descripcion || ''} ${tender.Organismo || ''} ${tender._tipo || ''}`.toLowerCase();
  return keywords.some(kw => text.includes(kw.toLowerCase()));
}

// Send notification via Telegram
async function notifyTelegram(tender) {
  if (!telegramBot || !TELEGRAM_CHAT_ID) return;
  const msg = `📋 *Nueva ${tender._tipo || 'Licitación'}*\n\n*${tender.Nombre || 'Sin nombre'}*\n\nOrganismo: ${tender.Organismo || 'N/A'}\nCierre: ${tender.FechaCierre || 'N/A'}\n\n🔗 ${tender.CodigoExterno || ''}`;
  try {
    await telegramBot.sendMessage(TELEGRAM_CHAT_ID, msg, { parse_mode: 'Markdown' });
  } catch (err) {
    console.error('Telegram error:', err.message);
  }
}

// Send notification via WhatsApp (Meta Cloud API)
async function notifyWhatsApp(tender) {
  if (!whatsappEnabled) return;
  const text = `📋 Nueva ${tender._tipo || 'Licitación'}\n\n${tender.Nombre || 'Sin nombre'}\n\nOrganismo: ${tender.Organismo || 'N/A'}\nCierre: ${tender.FechaCierre || 'N/A'}\nCódigo: ${tender.CodigoExterno || 'N/A'}`;
  try {
    await axios.post(
      `https://graph.facebook.com/v18.0/${WHATSAPP_PHONE_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        to: WHATSAPP_TO,
        type: 'text',
        text: { body: text }
      },
      { headers: { 'Authorization': `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('WhatsApp error:', err.response?.data || err.message);
  }
}

// Main check routine
async function checkTenders() {
  console.log('Checking tenders...', new Date().toISOString());
  const fresh = await fetchTenders();
  const newTenders = fresh.filter(t => !tenders.some(existing => existing.CodigoExterno === t.CodigoExterno));
  
  for (const tender of newTenders) {
    if (matchesKeywords(tender)) {
      await notifyTelegram(tender);
      await notifyWhatsApp(tender);
    }
  }
  
  tenders = fresh;
  lastCheck = new Date().toISOString();
  console.log(`Found ${fresh.length} tenders, ${newTenders.length} new`);
}

// API routes
app.get('/api/tenders', (req, res) => {
  const filtered = keywords.length > 0 
    ? tenders.filter(matchesKeywords) 
    : tenders;
  res.json({ tenders: filtered, lastCheck, keywords });
});

app.get('/api/keywords', (req, res) => {
  res.json({ keywords });
});

app.post('/api/keywords', (req, res) => {
  const { keywords: newKeywords } = req.body;
  if (Array.isArray(newKeywords)) {
    keywords = newKeywords.map(k => k.trim()).filter(Boolean);
    res.json({ keywords });
  } else {
    res.status(400).json({ error: 'keywords must be an array' });
  }
});

app.post('/api/check', async (req, res) => {
  await checkTenders();
  res.json({ status: 'checked', lastCheck, count: tenders.length });
});

app.get('/api/status', (req, res) => {
  res.json({
    status: 'ok',
    lastCheck,
    tenderCount: tenders.length,
    keywordCount: keywords.length,
    telegramEnabled: !!telegramBot,
    whatsappEnabled: whatsappEnabled
  });
});

// Serve dashboard
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
  console.log(`Dashboard running on port ${PORT}`);
  // Initial check
  checkTenders();
  // Schedule checks every 15 minutes
  cron.schedule('*/15 * * * *', checkTenders);

  // Self keep-alive: en Render el plan gratuito duerme el servicio tras 15 minutos
  // sin trafico entrante. Este ping propio (cada 5 minutos) reinicia ese contador,
  // de modo que el servicio permanece despierto aunque no haya pings externos.
  const SELF_URL = process.env.RENDER_EXTERNAL_URL;
  if (SELF_URL) {
    const selfPing = async () => {
      try {
        const res = await fetch(`${SELF_URL}/api/status`);
        console.log(`[keep-alive] self ping HTTP ${res.status}`);
      } catch (err) {
        console.error('[keep-alive] self ping failed:', err.message);
      }
    };
    setInterval(selfPing, 5 * 60 * 1000);
    selfPing();
  }
});
