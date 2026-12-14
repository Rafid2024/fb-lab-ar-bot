import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  addService,
  deleteService,
  getActivityLogs,
  getLeads,
  getServices,
  getSettings,
  resetConversation,
  updateLead,
  updateService,
  updateSettings
} from './store.js';
import { analyzeComment, handleCustomerMessage } from './aiAgent.js';
import { processWebhookPayload, verifyMetaSignature } from './facebook.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

export const app = express();

// Capture raw body for Meta X-Hub-Signature-256 verification
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    }
  })
);

// Optional PIN protection for /api/* when ADMIN_PIN is set
function adminAuth(req, res, next) {
  const pin = process.env.ADMIN_PIN;
  if (!pin) return next();
  const provided = req.headers['x-admin-pin'] || req.query.pin;
  if (provided === pin) return next();
  return res.status(401).json({ error: 'অননুমোদিত অ্যাক্সেস (সঠিক ADMIN_PIN দিন)' });
}

// ---------- Facebook Webhook ----------
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env.FB_VERIFY_TOKEN || 'lab_ar_verify_token_2026';

  if (mode === 'subscribe' && token === expectedToken) {
    console.log('[Webhook] Verified successfully');
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

app.post('/webhook', async (req, res) => {
  const signature = req.headers['x-hub-signature-256'];
  if (!verifyMetaSignature(req.rawBody, signature)) {
    console.warn('[Webhook] Invalid signature');
    return res.sendStatus(403);
  }
  // Meta expects fast 200 OK within seconds
  res.status(200).send('EVENT_RECEIVED');
  try {
    await processWebhookPayload(req.body);
  } catch (err) {
    console.error('[Webhook] Processing error:', err);
  }
});

// ---------- Health & Status ----------
app.get('/api/status', (_req, res) => {
  res.json({
    ok: true,
    company: 'Lab-AR',
    pageId: process.env.FB_PAGE_ID || getSettings().pageId,
    integrations: {
      facebookConnected: Boolean(process.env.FB_PAGE_ACCESS_TOKEN),
      geminiConnected: Boolean(process.env.GEMINI_API_KEY),
      geminiModel: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
      smsConnected: Boolean(process.env.SMS_API_KEY && process.env.SMS_SENDER_ID),
      telegramConnected: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
    }
  });
});

// ---------- Services API ----------
app.get('/api/services', adminAuth, (_req, res) => {
  res.json({ services: getServices() });
});

app.post('/api/services', adminAuth, (req, res) => {
  if (!req.body?.name) {
    return res.status(400).json({ error: 'সার্ভিসের নাম আবশ্যক' });
  }
  const created = addService(req.body);
  res.status(201).json({ service: created });
});

app.patch('/api/services/:id', adminAuth, (req, res) => {
  const updated = updateService(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'সার্ভিস পাওয়া যায়নি' });
  res.json({ service: updated });
});

app.delete('/api/services/:id', adminAuth, (req, res) => {
  const ok = deleteService(req.params.id);
  if (!ok) return res.status(404).json({ error: 'সার্ভিস পাওয়া যায়নি' });
  res.json({ deleted: true });
});

// ---------- Leads API ----------
app.get('/api/leads', adminAuth, (_req, res) => {
  res.json({ leads: getLeads() });
});

app.patch('/api/leads/:id', adminAuth, (req, res) => {
  const allowed = ['status', 'note'];
  const patch = {};
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) patch[key] = req.body[key];
  }
  const updated = updateLead(req.params.id, patch);
  if (!updated) return res.status(404).json({ error: 'লিড পাওয়া যায়নি' });
  res.json({ lead: updated });
});

// ---------- Settings & Logs API ----------
app.get('/api/settings', adminAuth, (_req, res) => {
  res.json({ settings: getSettings() });
});

app.patch('/api/settings', adminAuth, (req, res) => {
  const patch = { ...(req.body || {}) };
  const settings = updateSettings(patch);
  res.json({ settings });
});

app.get('/api/logs', adminAuth, (_req, res) => {
  res.json({ logs: getActivityLogs() });
});

// ---------- Simulator API (Test Bot Locally Without Meta Tokens) ----------
app.post('/api/simulate/message', adminAuth, async (req, res) => {
  const senderId = String(req.body?.senderId || 'sim-client-1');
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'মেসেজ লিখুন' });
  const result = await handleCustomerMessage(senderId, text, 'simulator');
  res.json(result);
});

app.post('/api/simulate/reset', adminAuth, (req, res) => {
  const senderId = String(req.body?.senderId || 'sim-client-1');
  resetConversation(senderId);
  res.json({ ok: true });
});

app.post('/api/simulate/comment', adminAuth, async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const commenterName = String(req.body?.commenterName || 'তানভীর ভাই').trim();
  if (!text) return res.status(400).json({ error: 'কমেন্ট লিখুন' });
  const result = await analyzeComment(text, commenterName);
  res.json(result);
});

// ---------- Privacy Policy & Data Deletion (Required for Meta Live Mode & App Review) ----------
app.get('/privacy', (_req, res) => {
  const settings = getSettings();
  const pageName = 'Lab-AR';
  const pageUrl = settings.pageUrl || 'https://www.facebook.com/profile.php?id=61558233501299';
  const email = settings.contactEmail || 'contact@lab-ar.xyz';
  res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Privacy Policy — ${pageName}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #1f2937; }
    h1, h2 { color: #111827; }
    .card { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 10px; padding: 20px; margin-top: 20px; }
  </style>
</head>
<body>
  <h1>Privacy Policy — ${pageName}</h1>
  <p><strong>Last Updated:</strong> December 14, 2026</p>
  <p>${pageName} ("we", "our", "us") operates an automated Facebook Page Messenger and Comment assistant to help prospective clients explore our Augmented Reality (AR), Virtual Reality (VR/XR), Game Development, Web, and Mobile App services, and schedule project consultations.</p>

  <h2>1. Information We Collect</h2>
  <ul>
    <li>Facebook Page-Scoped User ID (PSID) and public profile name when you message or comment on our Facebook Page.</li>
    <li>Project inquiry and consultation details you voluntarily provide in Messenger chat, such as your name, mobile phone number, email address, project requirements, estimated budget, and preferred meeting time.</li>
  </ul>

  <h2>2. How We Use Information</h2>
  <ul>
    <li>To respond to your Messenger inquiries and Facebook Page comments.</li>
    <li>To schedule project consultations, prepare custom proposals, and follow up on software/XR service inquiries.</li>
    <li>To send consultation confirmation updates via Messenger or SMS.</li>
  </ul>

  <h2>3. Data Sharing &amp; Retention</h2>
  <p>We do not sell or rent your personal information to third parties. Message text may be processed by our AI response provider (Google Gemini API) strictly to generate client support replies. Consultation lead records are retained only as long as necessary to handle client communication and project onboarding.</p>

  <h2>4. Data Deletion</h2>
  <p>You can request deletion of your conversation history or inquiry data at any time. See our <a href="/data-deletion">User Data Deletion Instructions</a>.</p>

  <div class="card">
    <strong>Contact Us:</strong> Message our Facebook Page (<a href="${pageUrl}">${pageName}</a>) or email <a href="mailto:${email}">${email}</a> for any privacy questions or data removal requests.
  </div>
</body>
</html>`);
});

app.get('/data-deletion', (_req, res) => {
  const settings = getSettings();
  const pageName = 'Lab-AR';
  const pageUrl = settings.pageUrl || 'https://www.facebook.com/profile.php?id=61558233501299';
  const email = settings.contactEmail || 'contact@lab-ar.xyz';
  res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>User Data Deletion — ${pageName}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #1f2937; }
    h1, h2 { color: #111827; }
  </style>
</head>
<body>
  <h1>User Data Deletion Instructions — ${pageName}</h1>
  <p>If you have interacted with the ${pageName} Facebook Page via Messenger or comments and wish to delete your data from our system, please follow either option below:</p>
  <ol>
    <li>Send a message on our <a href="${pageUrl}">Facebook Page</a> or email <a href="mailto:${email}">${email}</a> with the text <strong>"Delete my data"</strong> along with the phone number used for your inquiry (if any).</li>
    <li>We will permanently remove your conversation logs and consultation inquiry details from our system within 48 hours and confirm completion.</li>
  </ol>
</body>
</html>`);
});

// Serve Admin Panel
app.use(express.static(PUBLIC_DIR));
app.get('*', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

const PORT = Number(process.env.PORT) || 3000;
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  app.listen(PORT, () => {
    console.log(`\n✅ Lab-AR Facebook AI Bot running at http://localhost:${PORT}`);
    console.log(`📌 Facebook Page ID: ${process.env.FB_PAGE_ID || getSettings().pageId}`);
    console.log(`🔗 Webhook URL: http://localhost:${PORT}/webhook\n`);
  });
}

