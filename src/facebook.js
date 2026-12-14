import crypto from 'node:crypto';
import { analyzeComment, handleCustomerMessage } from './aiAgent.js';
import { addActivityLog, getSettings } from './store.js';
import { notifyOwner } from './notifications.js';

const GRAPH_VERSION = process.env.FB_GRAPH_VERSION || 'v22.0';

// Prevent duplicate replies if Meta retries or delivers the same webhook event twice
const seenEvents = new Map();
function isDuplicateEvent(key, ttlMs = 60_000) {
  if (!key) return false;
  const now = Date.now();
  const prev = seenEvents.get(key);
  if (prev && now - prev < ttlMs) return true;
  seenEvents.set(key, now);
  if (seenEvents.size > 500) {
    for (const [k, ts] of seenEvents) {
      if (now - ts > ttlMs) seenEvents.delete(k);
    }
  }
  return false;
}

function getPageToken() {
  return process.env.FB_PAGE_ACCESS_TOKEN || '';
}

function getPageId() {
  return process.env.FB_PAGE_ID || getSettings().pageId || '61558233501299';
}

/**
 * Verify Meta webhook X-Hub-Signature-256 header when FB_APP_SECRET is set
 */
export function verifyMetaSignature(rawBody, signatureHeader) {
  const appSecret = process.env.FB_APP_SECRET;
  if (!appSecret) return true; // Skip in local dev if secret not configured
  if (!signatureHeader || !rawBody) return false;
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureHeader));
  } catch {
    return false;
  }
}

async function graphPost(endpoint, payload) {
  const token = getPageToken();
  if (!token) {
    addActivityLog('fb_dry_run', `Facebook API (টেস্ট মোড): POST ${endpoint}`, payload);
    return { ok: false, simulated: true };
  }
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${endpoint}?access_token=${encodeURIComponent(token)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    console.error('[FB Graph API Error]', endpoint, data);
    addActivityLog('fb_error', `Graph API এরর (${endpoint})`, data);
  }
  return { ok: resp.ok, data };
}

export async function sendMessengerText(recipientId, text) {
  return graphPost(`me/messages`, {
    messaging_type: 'RESPONSE',
    recipient: { id: recipientId },
    message: { text }
  });
}

export async function replyToComment(commentId, message) {
  return graphPost(`${commentId}/comments`, { message });
}

export async function sendPrivateReplyForComment(commentId, text) {
  return graphPost(`me/messages`, {
    recipient: { comment_id: commentId },
    message: { text }
  });
}

export async function hideComment(commentId) {
  return graphPost(`${commentId}`, { is_hidden: true });
}

/**
 * Process incoming Facebook Webhook payload (Comments + Messenger)
 */
export async function processWebhookPayload(body) {
  if (!body || body.object !== 'page') return;
  const settings = getSettings();
  const pageId = getPageId();

  for (const entry of body.entry || []) {
    // 1. Feed Comments
    for (const change of entry.changes || []) {
      if (change.field !== 'feed') continue;
      const val = change.value || {};
      if (val.item !== 'comment' || val.verb !== 'add') continue;
      if (!val.comment_id || !val.message) continue;

      // CRITICAL: Ignore comments made by the Page itself to prevent infinite loops
      if (String(val.from?.id || '') === String(pageId)) continue;
      if (isDuplicateEvent(`comment:${val.comment_id}`)) continue;

      const commenterName = val.from?.name || 'ভাই/আপু';
      const analysis = await analyzeComment(val.message, commenterName);

      if (analysis.shouldHide) {
        await hideComment(val.comment_id);
        await notifyOwner('নেগেটিভ/স্প্যাম কমেন্ট হাইড করা হয়েছে', `${commenterName}: ${val.message}`);
        addActivityLog('comment_hidden', `নেগেটিভ কমেন্ট হাইড: ${commenterName}`, {
          commentId: val.comment_id,
          message: val.message
        });
        continue;
      }

      if (analysis.shouldReply && settings.autoReplyComments) {
        if (analysis.publicReply) {
          await replyToComment(val.comment_id, analysis.publicReply);
        }
        if (analysis.privateReply && settings.autoPrivateReply) {
          await sendPrivateReplyForComment(val.comment_id, analysis.privateReply);
        }
        addActivityLog('comment_replied', `কমেন্টে উত্তর দেওয়া হয়েছে (${commenterName})`, {
          commentId: val.comment_id,
          comment: val.message,
          publicReply: analysis.publicReply
        });
      }
    }

    // 2. Messenger Inbox Messages
    for (const event of entry.messaging || []) {
      const senderId = event.sender?.id;
      const msg = event.message;
      if (!senderId || !msg || msg.is_echo) continue;
      if (String(senderId) === String(pageId)) continue;
      if (msg.mid && isDuplicateEvent(`mid:${msg.mid}`)) continue;
      if (msg.text && isDuplicateEvent(`msg:${senderId}:${msg.text.trim().toLowerCase()}`, 8_000)) continue;

      const text = msg.text;
      if (!text) {
        await sendMessengerText(
          senderId,
          'আপনার ফাইল/ছবিটি পেয়েছি! অনুগ্রহ করে আপনার প্রজেক্টের ধরন (AR/VR, Game, Web বা Mobile App) সংক্ষেপে লিখে দিলে আমি সাথে সাথে সহায়তা করতে পারব।'
        );
        continue;
      }

      const result = await handleCustomerMessage(senderId, text, 'messenger');
      if (result.reply) {
        await sendMessengerText(senderId, result.reply);
      }
    }
  }
}

