import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

export const DEFAULT_STORE = {
  settings: {
    companyName: 'Lab-AR — AR/VR, Game & Software Solutions',
    pageId: process.env.FB_PAGE_ID || '61558233501299',
    pageUrl: 'https://www.facebook.com/profile.php?id=61558233501299',
    officeAddress: '14th Floor, ICT Tower, E-14/X, Agargaon, Dhaka 1207',
    contactPhone: '01834-219770',
    contactEmail: 'contact@lab-ar.xyz',
    website: 'https://lab-ar.xyz',
    workingHours: 'সকাল ১০:০০ - সন্ধ্যা ৭:০০ (শনি - বৃহস্পতি)',
    autoReplyComments: true,
    autoPrivateReply: true,
    autoSendSms: true,
    ownerPhone: '01834-219770',
    greetingNote:
      'আসসালামু আলাইকুম! Lab-AR-এ স্বাগতম। আমরা Augmented Reality (AR), Virtual Reality (VR/XR), Game Development এবং Web/Mobile App ডেভেলপমেন্ট নিয়ে কাজ করি।'
  },
  services: [
    {
      id: 'XR01',
      name: 'Augmented Reality (AR) App / Filter',
      aliases: ['ar', 'augmented reality', 'এআর', 'ar app', 'ar filter', 'try-on', 'product ar', 'xr'],
      category: 'ar_vr',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 80000,
      isActive: true,
      alternatives: ['XR02', 'XR03', 'WA02'],
      note: 'ই-কমার্স AR Try-On, মার্কেটিং AR, এডুকেশনাল ও ইন্ডাস্ট্রিয়াল AR অ্যাপ'
    },
    {
      id: 'XR02',
      name: 'Virtual Reality (VR) Simulation & Experience',
      aliases: ['vr', 'virtual reality', 'ভিআর', 'simulation', 'vr training', 'vr experience', '360'],
      category: 'ar_vr',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 150000,
      isActive: true,
      alternatives: ['XR03', 'XR01', 'GM01'],
      note: 'VR ট্রেনিং সিমুলেশন, এডুকেশন ও ইন্টার‍্যাক্টিভ এক্সপেরিয়েন্স'
    },
    {
      id: 'XR03',
      name: '3D Virtual Showroom / Real Estate Tour',
      aliases: ['virtual tour', '3d tour', 'showroom', 'real estate', 'ভার্চুয়াল ট্যুর', '3d'],
      category: 'ar_vr',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 100000,
      isActive: true,
      alternatives: ['XR02', 'XR01', 'WA01'],
      note: 'রিয়েল এস্টেট, শোরুম বা প্রপার্টির ইন্টার‍্যাক্টিভ 3D/VR ট্যুর'
    },
    {
      id: 'GM01',
      name: '2D / 3D Game Development (Mobile & PC)',
      aliases: ['game', 'গেম', 'game development', 'unity', 'unreal', 'mobile game', '3d game', 'pc game'],
      category: 'game',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 120000,
      isActive: true,
      alternatives: ['GM02', 'XR01', 'XR02'],
      note: 'Unity / Unreal Engine দিয়ে Android, iOS ও PC গেম ডেভেলপমেন্ট'
    },
    {
      id: 'GM02',
      name: 'Gamification & Educational Interactive App',
      aliases: ['gamification', 'educational game', 'training game', 'এডুকেশনাল গেম', 'কুইজ গেম'],
      category: 'game',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 90000,
      isActive: true,
      alternatives: ['GM01', 'WA02'],
      note: 'স্কুল, কর্পোরেট ট্রেনিং ও ব্র্যান্ড এনগেজমেন্টের জন্য গেমিফায়েড সলিউশন'
    },
    {
      id: 'WA01',
      name: 'Custom Web Application & Business Website',
      aliases: ['web', 'website', 'ওয়েবসাইট', 'ওয়েব', 'web development', 'web app', 'ecommerce', 'landing page'],
      category: 'web_app',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 35000,
      isActive: true,
      alternatives: ['WA02', 'AI01'],
      note: 'মডার্ন কোম্পানি ওয়েবসাইট, ই-কমার্স, SaaS ও কাস্টম ওয়েব অ্যাপ্লিকেশন'
    },
    {
      id: 'WA02',
      name: 'Android & iOS Mobile App Development',
      aliases: ['app', 'apps', 'mobile app', 'android', 'ios', 'flutter', 'অ্যাপ', 'মোবাইল অ্যাপ'],
      category: 'web_app',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 75000,
      isActive: true,
      alternatives: ['WA01', 'XR01'],
      note: 'ক্রস-প্ল্যাটফর্ম (Flutter/React Native) ও নেটিভ মোবাইল অ্যাপ'
    },
    {
      id: 'AI01',
      name: 'AI Automation & Smart Chatbot Integration',
      aliases: ['ai', 'chatbot', 'bot', 'automation', 'চ্যাটবট', 'এআই', 'অটোমেশন'],
      category: 'ai_custom',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 25000,
      isActive: true,
      alternatives: ['WA01', 'WA02'],
      note: 'ফেসবুক/ওয়েবসাইট AI চ্যাটবট, লিড অটোমেশন ও কাস্টম AI ইন্টিগ্রেশন'
    },
    {
      id: 'AI02',
      name: 'Custom Hardware / IoT Prototyping',
      aliases: ['iot', 'hardware', 'robotics', 'হার্ডওয়্যার', 'রোবোটিক্স'],
      category: 'ai_custom',
      pricingModel: 'স্টার্টিং বাজেট',
      startingPrice: 120000,
      isActive: false,
      alternatives: ['XR02', 'XR01', 'AI01'],
      note: 'বর্তমানে নতুন স্লট বন্ধ আছে — বিকল্প হিসেবে AR/VR বা AI সলিউশন নেওয়া যাবে'
    }
  ],
  leads: [],
  conversations: {},
  activityLogs: [],
  lastLeadNumber: 100
};

let cache = null;

function ensureStoreLoaded() {
  if (cache) return cache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    cache = structuredClone(DEFAULT_STORE);
    saveStore();
    return cache;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    cache = {
      ...structuredClone(DEFAULT_STORE),
      ...parsed,
      settings: {
        ...DEFAULT_STORE.settings,
        ...(parsed.settings || {})
      }
    };
  } catch (err) {
    console.error('[Store] Failed to parse store.json, using defaults:', err.message);
    cache = structuredClone(DEFAULT_STORE);
  }
  return cache;
}

export function saveStore() {
  if (!cache) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cache, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function getStore() {
  return ensureStoreLoaded();
}

export function getSettings() {
  return ensureStoreLoaded().settings;
}

export function updateSettings(patch) {
  const store = ensureStoreLoaded();
  store.settings = { ...store.settings, ...patch };
  saveStore();
  return store.settings;
}

export function getServices() {
  return ensureStoreLoaded().services;
}

export function getServiceById(id) {
  return ensureStoreLoaded().services.find((s) => s.id === id) || null;
}

export function addService(input) {
  const store = ensureStoreLoaded();
  const prefixMap = {
    ar_vr: 'XR',
    game: 'GM',
    web_app: 'WA',
    ai_custom: 'AI'
  };
  const prefix = prefixMap[input.category] || 'SV';
  const existingNums = store.services
    .filter((s) => s.id.startsWith(prefix))
    .map((s) => Number.parseInt(s.id.slice(prefix.length), 10) || 0);
  const nextNum = (existingNums.length ? Math.max(...existingNums) : 0) + 1;
  const id = `${prefix}${String(nextNum).padStart(2, '0')}`;

  const service = {
    id,
    name: String(input.name || '').trim(),
    aliases: Array.isArray(input.aliases)
      ? input.aliases
      : String(input.aliases || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    category: input.category || 'ar_vr',
    pricingModel: String(input.pricingModel || 'স্টার্টিং বাজেট').trim(),
    startingPrice: Math.max(0, Number(input.startingPrice) || 0),
    isActive: input.isActive !== false,
    alternatives: Array.isArray(input.alternatives) ? input.alternatives : [],
    note: String(input.note || '').trim()
  };

  store.services.push(service);
  saveStore();
  return service;
}

export function updateService(id, patch) {
  const store = ensureStoreLoaded();
  const idx = store.services.findIndex((s) => s.id === id);
  if (idx === -1) return null;

  const current = store.services[idx];
  const updated = {
    ...current,
    ...(patch.name !== undefined ? { name: String(patch.name).trim() } : {}),
    ...(patch.category !== undefined ? { category: patch.category } : {}),
    ...(patch.pricingModel !== undefined ? { pricingModel: String(patch.pricingModel).trim() } : {}),
    ...(patch.startingPrice !== undefined
      ? { startingPrice: Math.max(0, Number(patch.startingPrice) || 0) }
      : {}),
    ...(patch.isActive !== undefined ? { isActive: Boolean(patch.isActive) } : {}),
    ...(patch.alternatives !== undefined ? { alternatives: patch.alternatives } : {}),
    ...(patch.aliases !== undefined
      ? {
          aliases: Array.isArray(patch.aliases)
            ? patch.aliases
            : String(patch.aliases)
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
        }
      : {}),
    ...(patch.note !== undefined ? { note: String(patch.note).trim() } : {})
  };

  store.services[idx] = updated;
  saveStore();
  return updated;
}

export function deleteService(id) {
  const store = ensureStoreLoaded();
  const before = store.services.length;
  store.services = store.services.filter((s) => s.id !== id);
  if (store.services.length === before) return false;
  for (const s of store.services) {
    s.alternatives = (s.alternatives || []).filter((altId) => altId !== id);
  }
  saveStore();
  return true;
}

export function getAvailableAlternatives(service) {
  if (!service) return [];
  const all = ensureStoreLoaded().services;
  const direct = (service.alternatives || [])
    .map((altId) => all.find((s) => s.id === altId && s.isActive))
    .filter(Boolean);
  if (direct.length > 0) return direct;
  return all
    .filter((s) => s.id !== service.id && s.category === service.category && s.isActive)
    .slice(0, 3);
}

export function getLeads() {
  return ensureStoreLoaded().leads;
}

export function createLead({
  source = 'messenger',
  senderId = '',
  clientName,
  phone,
  email = '',
  serviceIds = [],
  serviceSummary = '',
  projectBrief = '',
  estimatedBudget = 'আলোচনা সাপেক্ষে',
  preferredMeetingTime = 'যেকোনো সুবিধাজনক সময়',
  note = ''
}) {
  const store = ensureStoreLoaded();

  const resolvedServices = [];
  for (const sid of serviceIds) {
    const svc = store.services.find((s) => s.id === sid);
    if (svc) {
      resolvedServices.push({
        serviceId: svc.id,
        name: svc.name,
        startingPrice: svc.startingPrice
      });
    }
  }

  store.lastLeadNumber = (store.lastLeadNumber || 100) + 1;
  const lead = {
    id: `LEAD-${store.lastLeadNumber}`,
    leadNumber: store.lastLeadNumber,
    createdAt: new Date().toISOString(),
    source,
    senderId,
    clientName: String(clientName || 'সম্মানিত ক্লায়েন্ট').trim(),
    phone: String(phone || '').trim(),
    email: String(email || '').trim(),
    services: resolvedServices,
    serviceSummary:
      String(serviceSummary || '').trim() ||
      resolvedServices.map((s) => s.name).join(', ') ||
      'কাস্টম সফটওয়্যার / XR প্রজেক্ট',
    projectBrief: String(projectBrief || 'প্রজেক্ট নিয়ে বিস্তারিত আলোচনা করতে আগ্রহী').trim(),
    estimatedBudget: String(estimatedBudget || 'আলোচনা সাপেক্ষে').trim(),
    preferredMeetingTime: String(preferredMeetingTime || 'যেকোনো সুবিধাজনক সময়').trim(),
    status: 'new',
    smsStatus: 'pending',
    note
  };

  store.leads.unshift(lead);
  saveStore();
  return lead;
}

export function updateLead(id, patch) {
  const store = ensureStoreLoaded();
  const lead = store.leads.find((l) => l.id === id);
  if (!lead) return null;
  Object.assign(lead, patch);
  saveStore();
  return lead;
}

export function getConversation(senderId) {
  const store = ensureStoreLoaded();
  if (!store.conversations[senderId]) {
    store.conversations[senderId] = {
      senderId,
      messages: [],
      needsHuman: false,
      handoffReason: '',
      updatedAt: new Date().toISOString()
    };
  }
  return store.conversations[senderId];
}

export function appendConversationTurn(senderId, role, text) {
  const conv = getConversation(senderId);
  conv.messages.push({
    role,
    text: String(text || ''),
    at: new Date().toISOString()
  });
  if (conv.messages.length > 16) {
    conv.messages = conv.messages.slice(-16);
  }
  conv.updatedAt = new Date().toISOString();
  saveStore();
  return conv;
}

export function resetConversation(senderId) {
  const store = ensureStoreLoaded();
  delete store.conversations[senderId];
  saveStore();
}

export function markConversationHandoff(senderId, reason) {
  const conv = getConversation(senderId);
  conv.needsHuman = true;
  conv.handoffReason = reason || 'ক্লায়েন্ট সরাসরি টিমের সাথে কথা বলতে চান';
  conv.updatedAt = new Date().toISOString();
  saveStore();
  return conv;
}

export function addActivityLog(type, summary, details = {}) {
  const store = ensureStoreLoaded();
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    type,
    summary,
    details
  };
  store.activityLogs.unshift(entry);
  if (store.activityLogs.length > 100) {
    store.activityLogs = store.activityLogs.slice(0, 100);
  }
  saveStore();
  return entry;
}

export function getActivityLogs() {
  return ensureStoreLoaded().activityLogs;
}

