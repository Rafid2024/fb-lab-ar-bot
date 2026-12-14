import { GoogleGenAI } from '@google/genai';
import {
  addActivityLog,
  appendConversationTurn,
  createLead,
  getAvailableAlternatives,
  getConversation,
  getServices,
  getSettings,
  markConversationHandoff,
  updateLead
} from './store.js';
import { isValidBdPhone, notifyOwner, sendLeadConfirmationSms } from './notifications.js';

let geminiClient = null;

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey });
  }
  return geminiClient;
}

function getDhakaTimeString() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(new Date());
}

function buildLiveCatalogForPrompt() {
  const services = getServices();
  return services.map((s) => {
    const alts = getAvailableAlternatives(s).map((a) => ({
      id: a.id,
      name: a.name,
      starting_budget_bdt: a.startingPrice
    }));
    return {
      id: s.id,
      name: s.name,
      aliases: s.aliases,
      category: s.category,
      pricing_model: s.pricingModel,
      starting_budget_bdt: s.startingPrice,
      is_active: s.isActive,
      note: s.note,
      recommended_alternatives_if_paused: alts
    };
  });
}

function extractJsonObject(text) {
  if (!text) return null;
  const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function matchServicesInText(text) {
  const lower = String(text || '').toLowerCase();
  const services = getServices();
  const matched = [];
  for (const s of services) {
    const keywords = [s.name.toLowerCase(), ...(s.aliases || []).map((a) => a.toLowerCase())];
    const isMatch = keywords.some((kw) => {
      if (!kw) return false;
      // Short English abbreviations like "ar", "vr", "ai", "xr", "3d" should match as whole words
      if (/^[a-z0-9]{2,3}$/.test(kw)) {
        return new RegExp(`\\b${kw}\\b`, 'i').test(lower);
      }
      return lower.includes(kw);
    });
    if (isMatch) {
      matched.push(s);
    }
  }
  return matched;
}

/**
 * Rule-based local fallback when Gemini API is unavailable or rate-limited.
 */
function runLocalFallbackChat(senderId, userText) {
  const settings = getSettings();
  const services = getServices();
  const conv = getConversation(senderId);
  const lower = userText.toLowerCase().trim();

  const phone = settings.contactPhone || '01834-219770';
  const email = settings.contactEmail || 'contact@lab-ar.xyz';
  const website = settings.website || 'https://lab-ar.xyz';
  const office = settings.officeAddress || '14th Floor, ICT Tower, E-14/X, Agargaon, Dhaka 1207';
  const hours = settings.workingHours || 'সকাল ১০:০০ - সন্ধ্যা ৭:০০ (শনি - বৃহস্পতি)';

  // 1. Company info / Contact / Phone / Website / Email / Office / Hours
  const wantsToBuild = /(বানাতে|তৈরি|develop|build|create|need a|want a|কত লাগবে|বাজেট|budget|price|cost|quote|দাম|প্রজেক্ট|project)/i.test(lower);

  if (/(phone|number|mobile|call|contact|ফোন|নাম্বার|নম্বর|কল|যোগাযোগ)/i.test(lower) && !/(01[3-9]\d{8})/.test(lower)) {
    return {
      reply:
        `📞 Lab-AR অফিশিয়াল যোগাযোগের তথ্য:\n` +
        `• ফোন: ${phone}\n` +
        `• ইমেইল: ${email}\n` +
        `• ওয়েবসাইট: ${website} | https://lab-ar.com\n` +
        `• অফিস: ${office}\n` +
        `• অফিস সময়: ${hours}`,
      needsHuman: false,
      handoffReason: '',
      leadReady: false,
      leadData: null
    };
  }

  if (/(website|web link|site|url|ওয়েবসাইট|ওয়েবসাইট|লিংক|link)/i.test(lower) && !wantsToBuild) {
    return {
      reply:
        `🌐 Lab-AR-এর অফিশিয়াল ওয়েবসাইট:\n` +
        `• ${website}\n` +
        `• https://lab-ar.com\n\n` +
        `অন্য কোনো তথ্য (ফোন, অফিস ঠিকানা বা সার্ভিস লিস্ট) লাগলে জিজ্ঞেস করুন!`,
      needsHuman: false,
      handoffReason: '',
      leadReady: false,
      leadData: null
    };
  }

  if (/(email|e-mail|mail|ইমেইল|মেইল)/i.test(lower) && !/@/.test(lower)) {
    return {
      reply:
        `✉️ Lab-AR-এর অফিশিয়াল ইমেইল: ${email}\n` +
        `প্রজেক্ট প্রপোজাল, কোটেশন বা ক্যারিয়ার (CV/Portfolio) পাঠাতে এই ইমেইলে মেইল করতে পারেন।`,
      needsHuman: false,
      handoffReason: '',
      leadReady: false,
      leadData: null
    };
  }

  if (/(office|location|address|kothae|kothay|ঠিকানা|অফিস|কোথায়|কোথায়|লোকেশন)/i.test(lower)) {
    return {
      reply:
        `📍 Lab-AR অফিস ঠিকানা:\n` +
        `${office}\n` +
        `⏰ অফিস সময়: ${hours}\n` +
        `📞 ফোন: ${phone}`,
      needsHuman: false,
      handoffReason: '',
      leadReady: false,
      leadData: null
    };
  }

  if (/(working hour|office hour|open|কখন খোলা|অফিস সময়|সময়|timing)/i.test(lower)) {
    return {
      reply:
        `⏰ Lab-AR অফিস সময়: ${hours}\n` +
        `আমাদের ফেসবুক পেজ ইনবক্স ২৪/৭ চালু আছে। সরাসরি কথা বলতে কল করুন: ${phone}`,
      needsHuman: false,
      handoffReason: '',
      leadReady: false,
      leadData: null
    };
  }

  if (/(about|company|info|information|পরিচিতি|পরিচয়|কোম্পানি|সব তথ্য|বিস্তারিত|lab-ar|lab ar|কে আপনারা)/i.test(lower) && !wantsToBuild) {
    return {
      reply:
        `🚀 Lab-AR সম্পর্কে বিস্তারিত:\n` +
        `Lab-AR হলো বাংলাদেশের একটি Deep-Tech Startup এবং ICT Division-এর "Student to Startup: Chapter-1" অ্যাক্সিলারেটর প্রোগ্রামের চ্যাম্পিয়ন টিম।\n\n` +
        `🛠️ আমাদের মূল কাজ: Augmented Reality (AR), Virtual Reality (VR/XR), Game Development, Web & Mobile App Development এবং AI Automation।\n\n` +
        `📍 অফিস: ${office}\n` +
        `📞 ফোন: ${phone}\n` +
        `✉️ ইমেইল: ${email}\n` +
        `🌐 ওয়েবসাইট: ${website} | https://lab-ar.com\n` +
        `⏰ অফিস সময়: ${hours}\n\n` +
        `আমাদের সার্ভিস ও স্টার্টিং বাজেট দেখতে "সার্ভিস" লিখুন!`,
      needsHuman: false,
      handoffReason: '',
      leadReady: false,
      leadData: null
    };
  }

  // Hiring / Career inquiry
  if (/(hire|hiring|job|career|intern|internship|artist|developer|cv|resume|চাকরি|ইন্টার্ন)/i.test(lower)) {
    return {
      reply:
        `Lab-AR-এ ক্যারিয়ার নিয়ে আগ্রহের জন্য ধন্যবাদ! 🚀\n` +
        `অনুগ্রহ করে আপনার CV ও Portfolio **${settings.contactEmail}** ইমেইলে পাঠিয়ে দিন। আমাদের টিম রিভিউ করে দ্রুত যোগাযোগ করবে।`,
      needsHuman: true,
      handoffReason: `ক্যারিয়ার/হায়ারিং প্রশ্ন: "${userText}"`,
      leadReady: false,
      leadData: null
    };
  }

  // Direct human handoff check
  if (/(মানুষ|মালিক|অ্যাডমিন|admin|human|complain|অভিযোগ|ডিসকাউন্ট|ceo|founder)/i.test(lower)) {
    return {
      reply:
        `অবশ্যই! আমি আপনার মেসেজটি আমাদের সিনিয়র টিমের কাছে পাঠিয়ে দিয়েছি। খুব দ্রুত তারা যোগাযোগ করবেন।\n` +
        `জরুরি যোগাযোগ: 📞 ${settings.contactPhone} | ✉️ ${settings.contactEmail}`,
      needsHuman: true,
      handoffReason: `ক্লায়েন্ট সরাসরি টিম চেয়েছেন: "${userText}"`,
      leadReady: false,
      leadData: null
    };
  }

  // Services / Price list request
  if (/(সার্ভিস|service|কি কি করেন|কী কী করেন|লিস্ট|list|প্যাকেজ|package|দাম|cost|price|কত)/i.test(lower)) {
    const active = services.filter((s) => s.isActive);
    const matchedInQuery = matchServicesInText(userText);

    if (matchedInQuery.length === 0) {
      const fmt = active
        .map((s) => `• ${s.name} — স্টার্টিং ৳${s.startingPrice.toLocaleString('en-US')}`)
        .join('\n');

      return {
        reply:
          `আসসালামু আলাইকুম! **Lab-AR**-এর মূল সার্ভিসসমূহ:\n\n${fmt}\n\n` +
          `ফ্রি প্রজেক্ট কনসালটেশন বা কোটেশন নিতে আপনি কোন সার্ভিসটি নিতে চান তা জানান, অথবা আপনার **নাম, মোবাইল নম্বর ও প্রজেক্টের ধারণা** লিখে দিন!`,
        needsHuman: false,
        handoffReason: '',
        leadReady: false,
        leadData: null
      };
    }
  }

  // Check for phone number to capture consultation lead
  const phoneMatch = userText.match(/(?:\+?88)?(01[3-9]\d{8})/);
  const historyText = [...conv.messages.map((m) => m.text), userText].join(' ');
  const mentionedNow = matchServicesInText(userText);
  const mentionedHistory = matchServicesInText(historyText);

  const pausedNow = mentionedNow.filter((s) => !s.isActive);
  const activeNow = mentionedNow.filter((s) => s.isActive);

  // Paused service -> suggest alternatives
  if (pausedNow.length > 0 && !phoneMatch) {
    const parts = [];
    for (const paused of pausedNow) {
      const alts = getAvailableAlternatives(paused);
      if (alts.length > 0) {
        const altStr = alts
          .map((a) => `${a.name} (স্টার্টিং ৳${a.startingPrice.toLocaleString('en-US')})`)
          .join(' অথবা ');
        parts.push(
          `দুঃখিত, এই মুহূর্তে **${paused.name}** সার্ভিসটির নতুন স্লট বন্ধ আছে। এর বদলে আমরা এখন **${altStr}** নিয়ে কাজ করছি। কোনটি নিয়ে আলোচনা করতে চান?`
        );
      } else {
        parts.push(`দুঃখিত, এই মুহূর্তে **${paused.name}** সার্ভিসটির স্লট বন্ধ আছে। অন্য কোনো সার্ভিস নিয়ে কথা বলতে চাইলে জানান।`);
      }
    }
    return {
      reply: parts.join('\n\n'),
      needsHuman: false,
      handoffReason: '',
      leadReady: false,
      leadData: null
    };
  }

  // If phone is provided -> create consultation lead
  const matchedActive = activeNow.length > 0 ? activeNow : mentionedHistory.filter((s) => s.isActive);
  if (phoneMatch) {
    const phone = phoneMatch[1];
    const emailMatch = userText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const budgetMatch = userText.match(/(\d[\d,]*\s*(?:k|লাখ|হাজার|টাকা|bdt|usd|\$))/i);
    const cleanText = userText.replace(phoneMatch[0], '').trim();
    const parts = cleanText.split(/,|\n/).map((s) => s.trim()).filter(Boolean);
    const clientName = parts[0] || 'সম্মানিত ক্লায়েন্ট';
    const projectBrief = parts.slice(1).join(', ') || userText;

    return {
      reply: '',
      needsHuman: false,
      handoffReason: '',
      leadReady: true,
      leadData: {
        clientName,
        phone,
        email: emailMatch ? emailMatch[0] : '',
        serviceIds: matchedActive.map((s) => s.id),
        serviceSummary: matchedActive.map((s) => s.name).join(', ') || 'কাস্টম প্রজেক্ট কনসালটেশন',
        projectBrief,
        estimatedBudget: budgetMatch ? budgetMatch[1] : 'আলোচনা সাপেক্ষে',
        preferredMeetingTime: /(সকাল|দুপুর|বিকাল|সন্ধ্যা|রাত|আগামীকাল|tomorrow|pm|am)/i.test(userText)
          ? parts[parts.length - 1] || 'উল্লিখিত সময়'
          : 'অফিস সময়ের মধ্যে'
      }
    };
  }

  // If user asked about active service(s) -> show starting budget & ask for lead info
  if (activeNow.length > 0) {
    const lines = activeNow
      .map((s) => `• **${s.name}** — স্টার্টিং ৳${s.startingPrice.toLocaleString('en-US')}\n  (${s.note})`)
      .join('\n');
    return {
      reply:
        `জি, আমরা নিচের সার্ভিসটি দিয়ে থাকি:\n${lines}\n\n` +
        `প্রজেক্টের সঠিক কোটেশন ও ফ্রি কনসালটেশনের জন্য অনুগ্রহ করে আপনার:\n` +
        `১. **নাম**\n২. **মোবাইল নম্বর (01XXXXXXXXX)**\n৩. **প্রজেক্টের সংক্ষিপ্ত বিবরণ, আনুমানিক বাজেট ও সুবিধাজনক মিটিং/কলের সময়** লিখে দিন।`,
      needsHuman: false,
      handoffReason: '',
      leadReady: false,
      leadData: null
    };
  }

  return {
    reply:
      `${settings.greetingNote}\n\n` +
      `আমাদের সার্ভিস ও স্টার্টিং বাজেট দেখতে **"সার্ভিস"** লিখুন, অথবা আপনার প্রজেক্টের আইডিয়া (AR/VR, Game, Web বা Mobile App) শেয়ার করুন!`,
    needsHuman: false,
    handoffReason: '',
    leadReady: false,
    leadData: null
  };
}

/**
 * Handle an incoming Messenger (or Simulator) client message
 */
export async function handleCustomerMessage(senderId, userText, source = 'messenger') {
  const settings = getSettings();
  const conv = getConversation(senderId);

  appendConversationTurn(senderId, 'customer', userText);

  const client = getGeminiClient();
  let decision = null;
  let engine = 'local-fallback';

  if (client) {
    engine = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
    const catalog = buildLiveCatalogForPrompt();
    const nowDhaka = getDhakaTimeString();

    const systemInstruction = `
তুমি "${settings.companyName}" ফেসবুক পেজের একজন ভদ্র, প্রফেশনাল ও দক্ষ AI প্রজেক্ট কনসালট্যান্ট ও লিড ম্যানেজার।

Lab-AR কোম্পানির সম্পূর্ণ অফিশিয়াল তথ্য (ক্লায়েন্ট যেকোনো তথ্য চাইলে সরাসরি ও নির্ভুলভাবে জানাবে):
- পরিচয়: Lab-AR হলো বাংলাদেশের একটি Deep-Tech Startup ("All reality in one lab!!") এবং ICT Division, Bangladesh পরিচালিত "Student to Startup: Chapter-1" অ্যাক্সিলারেটর প্রোগ্রামের চ্যাম্পিয়ন টিম।
- মূল কাজের ক্ষেত্র: Augmented Reality (AR), Virtual Reality (VR/XR), Game Development, Web Development, Mobile App Development এবং AI Automation।
- অফিস ঠিকানা: ${settings.officeAddress}
- অফিশিয়াল ফোন নম্বর: ${settings.contactPhone}
- অফিশিয়াল ইমেইল: ${settings.contactEmail}
- অফিশিয়াল ওয়েবসাইট: ${settings.website} এবং https://lab-ar.com
- ফেসবুক পেজ: ${settings.pageUrl}
- অফিস সময়: ${settings.workingHours} (বর্তমান ঢাকা সময়: ${nowDhaka}; ফেসবুক পেজ ২৪/৭ সাপোর্ট)

গুরুত্বপূর্ণ নিয়মাবলী (কঠোরভাবে মানতে হবে):
১. ক্লায়েন্ট যদি কোম্পানির ফোন নম্বর, ওয়েবসাইট, ইমেইল, অফিস ঠিকানা, অফিস সময় বা কোম্পানি সম্পর্কে জানতে চায়, তবে সাথে সাথে উপরের সঠিক তথ্য দিয়ে দেবে—ভুলেও সার্ভিস বিক্রির প্রম্পট দেখাবে না।
২. নিচে দেওয়া LIVE_SERVICES ক্যাটালগ ছাড়া কোনো সার্ভিস বা ফিক্সড দাম নিজে বানিয়ে বলবে না। স্টার্টিং বাজেট জানিয়ে বলবে যে চূড়ান্ত কোটেশন প্রজেক্টের ফিচার ও স্কোপের ওপর নির্ভর করে।
৩. ক্লায়েন্ট যে ভাষায় লিখবে (বাংলা, English বা Banglish), সেই ভাষায় সংক্ষিপ্ত, স্মার্ট ও প্রফেশনাল উত্তর দেবে।
৪. কোনো সার্ভিসের "is_active": false হলে ভদ্রভাবে জানাবে যে এখন এর নতুন স্লট বন্ধ আছে, এবং "recommended_alternatives_if_paused" থেকে ১-২টি বিকল্প সার্ভিস সাজেস্ট করবে।
৫. কেউ চাকরি, ইন্টার্নশিপ বা হায়ারিং (যেমন Concept Artist, Developer) সম্পর্কে জানতে চাইলে ${settings.contactEmail}-এ CV ও Portfolio পাঠাতে বলবে এবং "needsHuman": true দেবে।
৬. বড় ডিসকাউন্ট, অভিযোগ, পার্টনারশিপ বা সরাসরি CEO/টিমের সাথে কথা বলতে চাইলে "needsHuman": true দেবে।
৭. ফ্রি কনসালটেশন বা প্রজেক্ট লিড বুক করার আগে অবশ্যই ক্লায়েন্টের কাছ থেকে (ক) নাম, (খ) ১১ ডিজিটের মোবাইল নম্বর (01XXXXXXXXX), (গ) কোন সার্ভিস লাগবে ও প্রজেক্টের সংক্ষিপ্ত বিবরণ, এবং সম্ভব হলে (ঘ) আনুমানিক বাজেট ও মিটিং/কলের সময় সংগ্রহ করবে। অন্তত নাম + সঠিক ১১ ডিজিটের মোবাইল নম্বর + প্রজেক্ট/সার্ভিস পাওয়া গেলেই "leadReady": true দেবে।

LIVE_SERVICES:
${JSON.stringify(catalog, null, 2)}

অবশ্যই নিচের JSON ফরম্যাটে উত্তর দেবে (JSON-এর বাইরে কোনো টেক্সট লিখবে না):
{
  "reply": "ক্লায়েন্টকে পাঠানোর উত্তর",
  "needsHuman": false,
  "handoffReason": "",
  "leadReady": false,
  "leadData": {
    "clientName": "",
    "phone": "",
    "email": "",
    "serviceIds": ["XR01"],
    "serviceSummary": "",
    "projectBrief": "",
    "estimatedBudget": "",
    "preferredMeetingTime": ""
  }
}
`.trim();

    const transcript = conv.messages
      .map((m) => `${m.role === 'customer' ? 'Client' : 'Consultant'}: ${m.text}`)
      .join('\n');

    const modelCandidates = [
      ...new Set([
        process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash'
      ])
    ];

    let lastErr = null;
    for (const candidateModel of modelCandidates) {
      try {
        let rawText = '';
        if (candidateModel.startsWith('gemini-4')) {
          const interaction = await client.interactions.create({
            model: candidateModel,
            system_instruction: systemInstruction,
            input: `Conversation so far:\n${transcript}\n\nRespond to the latest client message in strict JSON.`
          });
          rawText = interaction.output_text;
        } else {
          const response = await client.models.generateContent({
            model: candidateModel,
            contents: `Conversation so far:\n${transcript}\n\nRespond to the latest client message in strict JSON.`,
            config: {
              systemInstruction,
              responseMimeType: 'application/json'
            }
          });
          rawText = response.text;
        }
        const parsed = extractJsonObject(rawText);
        if (parsed) {
          decision = parsed;
          engine = candidateModel;
          break;
        }
      } catch (err) {
        lastErr = err;
        console.error(`[AI] Gemini model ${candidateModel} error:`, err.message);
      }
    }

    if (!decision) {
      addActivityLog(
        'ai_fallback',
        `Gemini এরর (${lastErr?.message || 'unknown'}), লোকাল ইঞ্জিন ব্যবহার করা হয়েছে`
      );
      engine = 'local-fallback';
    }
  }

  if (!decision) {
    decision = runLocalFallbackChat(senderId, userText);
  }

  let finalReply = decision.reply || '';
  let createdLead = null;
  let smsResult = null;

  // Handle human handoff
  if (decision.needsHuman) {
    markConversationHandoff(senderId, decision.handoffReason);
    await notifyOwner(
      'Lab-AR টিম হ্যান্ডঅফ দরকার',
      `সোর্স: ${source}\nSender: ${senderId}\nকারণ: ${decision.handoffReason || userText}`
    );
  }

  // Handle verified lead creation
  if (decision.leadReady && decision.leadData) {
    const ld = decision.leadData;
    if (!isValidBdPhone(ld.phone)) {
      finalReply =
        'আপনার মোবাইল নম্বরটি সঠিক ১১ ডিজিটের (যেমন: 017XXXXXXXX বা 018XXXXXXXX) মনে হচ্ছে না। অনুগ্রহ করে সঠিক নম্বরটি দিন যাতে আপনার কনসালটেশন বুক করতে পারি।';
    } else {
      createdLead = createLead({
        source,
        senderId,
        clientName: ld.clientName,
        phone: ld.phone,
        email: ld.email || '',
        serviceIds: Array.isArray(ld.serviceIds) ? ld.serviceIds : [],
        serviceSummary: ld.serviceSummary || '',
        projectBrief: ld.projectBrief || '',
        estimatedBudget: ld.estimatedBudget || 'আলোচনা সাপেক্ষে',
        preferredMeetingTime: ld.preferredMeetingTime || 'অফিস সময়ের মধ্যে'
      });

      smsResult = await sendLeadConfirmationSms(createdLead);
      updateLead(createdLead.id, { smsStatus: smsResult.status });

      finalReply =
        `ধন্যবাদ ${createdLead.clientName}! আপনার প্রজেক্ট কনসালটেশন রিকোয়েস্টটি সফলভাবে সেভ হয়েছে ✅\n\n` +
        `📋 লিড নম্বর: #${createdLead.leadNumber}\n` +
        `🛠️ সার্ভিস: ${createdLead.serviceSummary}\n` +
        `📝 প্রজেক্ট বিবরণ: ${createdLead.projectBrief}\n` +
        `💰 আনুমানিক বাজেট: ${createdLead.estimatedBudget}\n` +
        `📞 ফোন: ${createdLead.phone}\n` +
        `⏰ সুবিধাজনক সময়: ${createdLead.preferredMeetingTime}\n\n` +
        `Lab-AR-এর প্রজেক্ট টিম খুব শীঘ্রই আপনার সাথে যোগাযোগ করবে। জরুরি প্রয়োজনে কল করুন: ${settings.contactPhone}`;

      await notifyOwner(
        `নতুন প্রজেক্ট লিড #${createdLead.leadNumber} (${createdLead.serviceSummary})`,
        `ক্লায়েন্ট: ${createdLead.clientName}\nফোন: ${createdLead.phone}\nসার্ভিস: ${createdLead.serviceSummary}\nবাজেট: ${createdLead.estimatedBudget}\nসময়: ${createdLead.preferredMeetingTime}\nবিবরণ: ${createdLead.projectBrief}`
      );
    }
  }

  appendConversationTurn(senderId, 'assistant', finalReply);
  addActivityLog('chat_reply', `${source === 'simulator' ? '[টেস্ট] ' : ''}ইনবক্স উত্তর দেওয়া হয়েছে (${engine})`, {
    senderId,
    userText: userText.slice(0, 120),
    leadId: createdLead?.id || null
  });

  return {
    reply: finalReply,
    engine,
    needsHuman: Boolean(decision.needsHuman),
    lead: createdLead,
    smsResult
  };
}

/**
 * Analyze a Facebook Page post comment and prepare both public reply & private inbox message
 */
export async function analyzeComment(commentText, commenterName = 'ভাই/আপু') {
  const settings = getSettings();
  const lower = String(commentText || '').toLowerCase().trim();

  // Ignore simple compliments / emoji-only comments
  if (/^(nice|sundor|সুন্দর|দারুণ|awesome|good|wow|mashallah|মাশাআল্লাহ|eid mubarak|শুভ নববর্ষ|👍|❤️|😍|🔥|\s)+$/i.test(lower)) {
    return {
      intent: 'ignore',
      shouldReply: false,
      shouldHide: false,
      publicReply: '',
      privateReply: ''
    };
  }

  // Abusive / scam / spam detection
  if (/(scam|fraud|চোর|প্রতারক|ফালতু|বাটপার|টাকা মেরে|spam|fake)/i.test(lower)) {
    return {
      intent: 'abusive',
      shouldReply: false,
      shouldHide: true,
      publicReply: '',
      privateReply: ''
    };
  }

  // Hiring / Career comments (e.g., "Do you guys hire concept artists?")
  if (/(hire|hiring|job|career|intern|artist|developer|cv|চাকরি|ইন্টার্ন)/i.test(lower)) {
    return {
      intent: 'career_inquiry',
      shouldReply: true,
      shouldHide: false,
      publicReply: `ধন্যবাদ ${commenterName}! আমাদের টিমে জয়েন করার বিষয়ে বিস্তারিত আপনার ইনবক্সে পাঠিয়ে দিয়েছি, অথবা সরাসরি ${settings.contactEmail}-এ আপনার CV ও Portfolio পাঠাতে পারেন।`,
      privateReply: `আসসালামু আলাইকুম ${commenterName}! Lab-AR-এ ক্যারিয়ার নিয়ে আগ্রহের জন্য ধন্যবাদ। অনুগ্রহ করে আপনার CV ও Portfolio ${settings.contactEmail} ইমেইলে পাঠিয়ে দিন—আমাদের টিম দেখে যোগাযোগ করবে।`
    };
  }

  const matched = matchServicesInText(commentText);
  const paused = matched.filter((s) => !s.isActive);
  const active = matched.filter((s) => s.isActive);

  // Paused service mentioned
  if (paused.length > 0) {
    const missing = paused[0];
    const alts = getAvailableAlternatives(missing);
    const altNames = alts.map((a) => a.name).join(' বা ');
    return {
      intent: 'service_alternative',
      shouldReply: true,
      shouldHide: false,
      publicReply: alts.length
        ? `আসসালামু আলাইকুম ${commenterName}, এই মুহূর্তে ${missing.name}-এর নতুন স্লট বন্ধ আছে। তবে আমরা ${altNames} নিয়ে কাজ করছি—বিস্তারিত ইনবক্সে পাঠিয়ে দিয়েছি!`
        : `আসসালামু আলাইকুম ${commenterName}, এই মুহূর্তে ${missing.name}-এর স্লট বন্ধ আছে। আমাদের অন্যান্য সার্ভিসের বিস্তারিত ইনবক্সে পাঠিয়ে দিয়েছি!`,
      privateReply:
        `আসসালামু আলাইকুম ${commenterName}! আপনি ${missing.name} সম্পর্কে জানতে চেয়েছিলেন।\n` +
        (alts.length
          ? `বর্তমানে এর স্লট বন্ধ থাকলেও আমাদের ${alts.map((a) => `${a.name} (স্টার্টিং ৳${a.startingPrice.toLocaleString('en-US')})`).join(', ')} চালু আছে। প্রজেক্টের আইডিয়া শেয়ার করলে ফ্রি কনসালটেশন বুক করে দিতে পারি!`
          : `আমাদের সব সার্ভিস দেখতে "সার্ভিস" লিখুন।`)
    };
  }

  // Active service mentioned
  if (active.length > 0) {
    const svc = active[0];
    return {
      intent: 'service_inquiry',
      shouldReply: true,
      shouldHide: false,
      publicReply: `আসসালামু আলাইকুম ${commenterName}, আমরা ${svc.name} সার্ভিসটি দিয়ে থাকি! প্রজেক্টের বিস্তারিত ও স্টার্টিং বাজেট আপনার ইনবক্সে পাঠিয়ে দিয়েছি।`,
      privateReply: `আসসালামু আলাইকুম ${commenterName}! Lab-AR-এ স্বাগতম। ${svc.name} সার্ভিসটির স্টার্টিং বাজেট ৳${svc.startingPrice.toLocaleString('en-US')} (${svc.note})। ফ্রি কনসালটেশন বা কোটেশন নিতে আপনার নাম, মোবাইল নম্বর ও প্রজেক্টের বিবরণ জানান!`
    };
  }

  // General pricing / project / contact inquiry
  if (/(দাম|কত|price|cost|budget|quote|inbox|ইনবক্স|details|বিস্তারিত|প্রজেক্ট|project|contact|বানাতে|সার্ভিস|service|interested)/i.test(lower)) {
    const activeList = getServices()
      .filter((s) => s.isActive)
      .slice(0, 5)
      .map((s) => `• ${s.name} (স্টার্টিং ৳${s.startingPrice.toLocaleString('en-US')})`)
      .join('\n');
    return {
      intent: 'general_inquiry',
      shouldReply: true,
      shouldHide: false,
      publicReply: `আসসালামু আলাইকুম ${commenterName}! Lab-AR-এর সার্ভিস ও প্রজেক্ট কনসালটেশনের বিস্তারিত আপনার ইনবক্সে পাঠিয়ে দিয়েছি।`,
      privateReply: `আসসালামু আলাইকুম ${commenterName}! Lab-AR-এ স্বাগতম। আমাদের মূল সার্ভিসসমূহ:\n${activeList}\n\nআপনার কোন ধরনের প্রজেক্ট লাগবে তা বললেই আমরা ফ্রি কনসালটেশন ও কোটেশন দিতে পারব!`
    };
  }

  return {
    intent: 'other',
    shouldReply: false,
    shouldHide: false,
    publicReply: '',
    privateReply: ''
  };
}

