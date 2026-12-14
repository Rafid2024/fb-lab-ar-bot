import { addActivityLog, getSettings } from './store.js';

/**
 * Normalize Bangladeshi phone numbers (01XXXXXXXXX -> 8801XXXXXXXXX)
 */
export function normalizeBdPhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (/^01[3-9]\d{8}$/.test(digits)) {
    return `88${digits}`;
  }
  if (/^8801[3-9]\d{8}$/.test(digits)) {
    return digits;
  }
  return null;
}

export function isValidBdPhone(rawPhone) {
  return Boolean(normalizeBdPhone(rawPhone));
}

/**
 * Send consultation/lead confirmation SMS via Bangladesh Bulk SMS Gateway (e.g., BulkSMSBD)
 */
export async function sendLeadConfirmationSms(lead) {
  const settings = getSettings();
  if (!settings.autoSendSms) {
    return { sent: false, status: 'disabled' };
  }

  const normalizedPhone = normalizeBdPhone(lead.phone);
  if (!normalizedPhone) {
    return { sent: false, status: 'invalid_phone' };
  }

  const smsText = `Lab-AR: ধন্যবাদ ${lead.clientName}! আপনার প্রজেক্ট ইনকোয়ারি #${lead.leadNumber} (${lead.serviceSummary}) রিসিভ হয়েছে। আমাদের টিম শীঘ্রই কল করবে (${lead.preferredMeetingTime})। যোগাযোগ: ${settings.contactPhone}`;

  const apiUrl = process.env.SMS_API_URL || 'http://bulksmsbd.net/api/smsapi';
  const apiKey = process.env.SMS_API_KEY;
  const senderId = process.env.SMS_SENDER_ID;

  if (!apiKey || !senderId) {
    addActivityLog('sms_dry_run', `অটো SMS (টেস্ট মোড): ${lead.phone}`, {
      leadId: lead.id,
      phone: normalizedPhone,
      message: smsText
    });
    return { sent: false, status: 'simulated (SMS_API_KEY নেই)', preview: smsText };
  }

  try {
    const params = new URLSearchParams({
      api_key: apiKey,
      type: 'text',
      number: normalizedPhone,
      senderid: senderId,
      message: smsText
    });

    const resp = await fetch(`${apiUrl}?${params.toString()}`, { method: 'GET' });
    const body = await resp.text();
    const ok = resp.ok && !/error|invalid|100[2-9]|101\d/i.test(body);

    addActivityLog(
      ok ? 'sms_sent' : 'sms_failed',
      ok
        ? `লিড #${lead.leadNumber} কনফার্মেশন SMS পাঠানো হয়েছে (${lead.phone})`
        : `SMS ব্যর্থ (${lead.phone})`,
      { leadId: lead.id, response: body.slice(0, 200) }
    );

    return { sent: ok, status: ok ? 'sent' : `failed: ${body.slice(0, 80)}`, preview: smsText };
  } catch (err) {
    addActivityLog('sms_failed', `SMS পাঠাতে এরর (${lead.phone})`, {
      leadId: lead.id,
      error: err.message
    });
    return { sent: false, status: `error: ${err.message}` };
  }
}

/**
 * Notify owner via Telegram (optional) on new lead or human handoff
 */
export async function notifyOwner(title, message) {
  addActivityLog('owner_alert', title, { message });

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!botToken || !chatId) {
    return { sent: false, status: 'logged_only' };
  }

  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `🔔 ${title}\n\n${message}`
      })
    });
    return { sent: resp.ok, status: resp.ok ? 'sent' : `http_${resp.status}` };
  } catch (err) {
    return { sent: false, status: err.message };
  }
}

