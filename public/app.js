const CATEGORY_LABELS = {
  ar_vr: '🥽 AR / VR ও XR',
  game: '🎮 গেম ডেভেলপমেন্ট',
  web_app: '💻 ওয়েব ও মোবাইল অ্যাপ',
  ai_custom: '🤖 AI ও কাস্টম সফটওয়্যার'
};

let state = {
  services: [],
  leads: [],
  settings: null
};

const $ = (sel) => document.querySelector(sel);

function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    el.hidden = true;
  }, 2600);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

// ---------- Tabs ----------
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(`#tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'leads') loadLeads();
    if (btn.dataset.tab === 'settings') loadLogs();
  });
});

// ---------- Status ----------
async function loadStatus() {
  try {
    const data = await api('/api/status');
    const i = data.integrations;
    $('#statusPills').innerHTML = `
      <span class="pill ${i.facebookConnected ? 'ok' : ''}">Facebook: ${i.facebookConnected ? 'যুক্ত' : 'টেস্ট মোড'}</span>
      <span class="pill ${i.geminiConnected ? 'ok' : ''}">AI: ${i.geminiConnected ? i.geminiModel : 'লোকাল ইঞ্জিন'}</span>
      <span class="pill ${i.smsConnected ? 'ok' : ''}">SMS: ${i.smsConnected ? 'চালু' : 'টেস্ট মোড'}</span>
    `;
  } catch (err) {
    console.error(err);
  }
}

// ---------- Services ----------
async function loadServices() {
  const data = await api('/api/services');
  state.services = data.services;
  renderServices();
}

function getServiceName(id) {
  return state.services.find((s) => s.id === id)?.name || id;
}

function renderServices() {
  const filter = $('#categoryFilter').value;
  const list = filter === 'all' ? state.services : state.services.filter((s) => s.category === filter);
  const grid = $('#serviceGrid');

  if (!list.length) {
    grid.innerHTML = '<p class="muted">এই ক্যাটাগরিতে কোনো সার্ভিস নেই।</p>';
    return;
  }

  grid.innerHTML = list
    .map((s) => {
      const altNames = (s.alternatives || []).map(getServiceName).join(', ') || 'স্বয়ংক্রিয় (একই ক্যাটাগরি)';
      return `
        <article class="product-card ${s.isActive ? '' : 'out'}">
          <div class="product-top">
            <div>
              <span class="badge">${CATEGORY_LABELS[s.category] || s.category}</span>
              <h3 class="product-name">${s.name}</h3>
              <p class="muted">${s.pricingModel}${s.note ? ` • ${s.note}` : ''}</p>
            </div>
            <button class="stock-toggle ${s.isActive ? 'in' : 'out'}" data-toggle="${s.id}">
              ${s.isActive ? '✅ চালু' : '⏸️ বন্ধ'}
            </button>
          </div>
          <div class="price-row">
            <span>স্টার্টিং:</span>
            <input class="price-input" type="number" min="0" step="1000" value="${s.startingPrice}" data-price="${s.id}" />
            <span>টাকা</span>
            <button class="btn small ghost" data-save-price="${s.id}">আপডেট</button>
          </div>
          <div class="alt-box">
            <strong>বন্ধ থাকলে বিকল্প:</strong> ${altNames}
          </div>
          <div class="card-actions">
            <button class="btn small ghost" data-edit="${s.id}">এডিট</button>
            <button class="btn small danger" data-delete="${s.id}">মুছুন</button>
          </div>
        </article>
      `;
    })
    .join('');
}

$('#categoryFilter').addEventListener('change', renderServices);

$('#serviceGrid').addEventListener('click', async (e) => {
  const toggleId = e.target.dataset.toggle;
  if (toggleId) {
    const s = state.services.find((x) => x.id === toggleId);
    if (!s) return;
    await api(`/api/services/${toggleId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !s.isActive })
    });
    showToast(`${s.name}: ${!s.isActive ? 'চালু ✅' : 'বন্ধ ⏸️'}`);
    loadServices();
    return;
  }

  const priceId = e.target.dataset.savePrice;
  if (priceId) {
    const input = document.querySelector(`[data-price="${priceId}"]`);
    const startingPrice = Number(input.value) || 0;
    await api(`/api/services/${priceId}`, {
      method: 'PATCH',
      body: JSON.stringify({ startingPrice })
    });
    showToast(`নতুন স্টার্টিং বাজেট ৳${startingPrice.toLocaleString('en-US')} সেভ হয়েছে`);
    loadServices();
    return;
  }

  const editId = e.target.dataset.edit;
  if (editId) {
    openServiceModal(state.services.find((x) => x.id === editId));
    return;
  }

  const delId = e.target.dataset.delete;
  if (delId) {
    if (!confirm('এই সার্ভিসটি মুছে ফেলবেন?')) return;
    await api(`/api/services/${delId}`, { method: 'DELETE' });
    showToast('সার্ভিস মুছে ফেলা হয়েছে');
    loadServices();
  }
});

// ---------- Add / Edit Modal ----------
const dialog = $('#serviceDialog');
const serviceForm = $('#serviceForm');

function openServiceModal(service = null) {
  $('#modalTitle').textContent = service ? 'সার্ভিস এডিট করুন' : 'নতুন সার্ভিস যোগ করুন';
  serviceForm.reset();
  serviceForm.elements.id.value = service?.id || '';
  serviceForm.elements.name.value = service?.name || '';
  serviceForm.elements.category.value = service?.category || 'ar_vr';
  serviceForm.elements.pricingModel.value = service?.pricingModel || 'স্টার্টিং বাজেট';
  serviceForm.elements.startingPrice.value = service?.startingPrice ?? 50000;
  serviceForm.elements.isActive.checked = service ? service.isActive : true;
  serviceForm.elements.aliases.value = (service?.aliases || []).join(', ');
  serviceForm.elements.note.value = service?.note || '';

  const selectedAlts = new Set(service?.alternatives || []);
  $('#altCheckboxes').innerHTML = state.services
    .filter((s) => !service || s.id !== service.id)
    .map(
      (s) => `
      <label class="alt-option">
        <input type="checkbox" name="alt" value="${s.id}" ${selectedAlts.has(s.id) ? 'checked' : ''} />
        <span>${s.name}</span>
      </label>
    `
    )
    .join('');

  dialog.showModal();
}

$('#openAddModalBtn').addEventListener('click', () => openServiceModal(null));
$('#closeModalBtn').addEventListener('click', () => dialog.close());

serviceForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(serviceForm);
  const id = fd.get('id');
  const payload = {
    name: fd.get('name'),
    category: fd.get('category'),
    pricingModel: fd.get('pricingModel'),
    startingPrice: Number(fd.get('startingPrice')) || 0,
    isActive: serviceForm.elements.isActive.checked,
    aliases: fd.get('aliases'),
    note: fd.get('note'),
    alternatives: fd.getAll('alt')
  };

  if (id) {
    await api(`/api/services/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
    showToast('সার্ভিস আপডেট হয়েছে');
  } else {
    await api('/api/services', { method: 'POST', body: JSON.stringify(payload) });
    showToast('নতুন সার্ভিস যোগ হয়েছে');
  }
  dialog.close();
  loadServices();
});

// ---------- Simulator ----------
function addChatBubble(role, text, meta = '') {
  const box = $('#chatBox');
  const div = document.createElement('div');
  div.className = `bubble ${role}`;
  div.textContent = text;
  if (meta) {
    const m = document.createElement('div');
    m.className = 'bubble-meta';
    m.textContent = meta;
    div.appendChild(m);
  }
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

async function sendSimMessage(text) {
  if (!text.trim()) return;
  addChatBubble('user', text);
  $('#chatInput').value = '';
  try {
    const res = await api('/api/simulate/message', {
      method: 'POST',
      body: JSON.stringify({ senderId: 'sim-client-1', text })
    });
    const meta = [
      `ইঞ্জিন: ${res.engine}`,
      res.lead ? `লিড #${res.lead.leadNumber} সেভ হয়েছে` : '',
      res.smsResult ? `SMS: ${res.smsResult.status}` : ''
    ]
      .filter(Boolean)
      .join(' • ');
    addChatBubble('bot', res.reply, meta);
    if (res.lead) {
      loadLeads();
      showToast(`নতুন প্রজেক্ট লিড #${res.lead.leadNumber} সেভ হয়েছে!`);
    }
  } catch (err) {
    addChatBubble('bot', `এরর: ${err.message}`);
  }
}

$('#chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  sendSimMessage($('#chatInput').value);
});

document.querySelectorAll('.chip').forEach((btn) => {
  btn.addEventListener('click', () => sendSimMessage(btn.dataset.prompt));
});

$('#resetChatBtn').addEventListener('click', async () => {
  await api('/api/simulate/reset', {
    method: 'POST',
    body: JSON.stringify({ senderId: 'sim-client-1' })
  });
  $('#chatBox').innerHTML = '';
  addChatBubble('bot', 'চ্যাট রিসেট হয়েছে। নতুন করে ক্লায়েন্টের মতো মেসেজ লিখে টেস্ট করুন!');
});

$('#commentForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const commenterName = $('#commenterName').value;
  const text = $('#commentInput').value;
  const res = await api('/api/simulate/comment', {
    method: 'POST',
    body: JSON.stringify({ commenterName, text })
  });

  if (res.shouldHide) {
    $('#commentResult').innerHTML = `<div class="result-box">🚫 নেগেটিভ/স্প্যাম কমেন্ট শনাক্ত হয়েছে — বট এটি হাইড করবে এবং আপনাকে নোটিফিকেশন পাঠাবে।</div>`;
  } else if (!res.shouldReply) {
    $('#commentResult').innerHTML = `<div class="result-box">🤫 এই কমেন্টে উত্তর দেওয়ার দরকার নেই (স্প্যাম এড়াতে বট চুপ থাকবে)।</div>`;
  } else {
    $('#commentResult').innerHTML = `
      <div class="result-box"><strong>পাবলিক কমেন্ট রিপ্লাই:</strong>\n${res.publicReply}</div>
      <div class="result-box"><strong>ইনবক্সে (Private Reply):</strong>\n${res.privateReply}</div>
    `;
  }
});

// ---------- Leads ----------
async function loadLeads() {
  const data = await api('/api/leads');
  state.leads = data.leads;
  $('#leadCount').textContent = state.leads.length;

  const container = $('#leadsList');
  if (!state.leads.length) {
    container.innerHTML =
      '<div class="card"><p class="muted">এখনো কোনো প্রজেক্ট লিড আসেনি। "বট টেস্টার" ট্যাবে গিয়ে একটি টেস্ট কনসালটেশন বুক করে দেখুন!</p></div>';
    return;
  }

  container.innerHTML = state.leads
    .map((l) => {
      return `
        <div class="order-card">
          <div>
            <strong>লিড #${l.leadNumber}</strong> • <span class="badge">${l.source}</span>
            <p style="margin:6px 0 4px"><strong>${l.clientName}</strong> — 📞 ${l.phone}${l.email ? ` • ✉️ ${l.email}` : ''}</p>
            <p style="margin:4px 0"><strong>🛠️ সার্ভিস:</strong> ${l.serviceSummary}</p>
            <p class="muted">📝 ${l.projectBrief}</p>
            <p style="margin:6px 0 0"><strong>💰 বাজেট:</strong> ${l.estimatedBudget} • ⏰ ${l.preferredMeetingTime} • <span class="muted">SMS: ${l.smsStatus}</span></p>
          </div>
          <div>
            <select data-lead-status="${l.id}">
              <option value="new" ${l.status === 'new' ? 'selected' : ''}>🆕 নতুন লিড</option>
              <option value="contacted" ${l.status === 'contacted' ? 'selected' : ''}>📞 যোগাযোগ হয়েছে</option>
              <option value="proposal_sent" ${l.status === 'proposal_sent' ? 'selected' : ''}>📑 প্রপোজাল পাঠানো</option>
              <option value="won" ${l.status === 'won' ? 'selected' : ''}>✅ প্রজেক্ট কনফার্মড</option>
              <option value="closed" ${l.status === 'closed' ? 'selected' : ''}>❌ বাতিল / ক্লোজড</option>
            </select>
          </div>
        </div>
      `;
    })
    .join('');
}

$('#leadsList').addEventListener('change', async (e) => {
  const leadId = e.target.dataset.leadStatus;
  if (!leadId) return;
  await api(`/api/leads/${leadId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: e.target.value })
  });
  showToast('লিড স্ট্যাটাস আপডেট হয়েছে');
});

$('#refreshLeadsBtn').addEventListener('click', loadLeads);

// ---------- Settings & Logs ----------
async function loadSettings() {
  const data = await api('/api/settings');
  const s = data.settings;
  state.settings = s;
  $('#companyTitle').textContent = s.companyName;
  $('#pageLink').textContent = s.pageId;
  $('#pageLink').href = s.pageUrl || `https://www.facebook.com/profile.php?id=${s.pageId}`;

  const form = $('#settingsForm');
  form.elements.companyName.value = s.companyName || '';
  form.elements.pageId.value = s.pageId || '';
  form.elements.contactPhone.value = s.contactPhone || '';
  form.elements.contactEmail.value = s.contactEmail || '';
  form.elements.website.value = s.website || '';
  form.elements.officeAddress.value = s.officeAddress || '';
  form.elements.workingHours.value = s.workingHours || '';
  form.elements.autoReplyComments.checked = Boolean(s.autoReplyComments);
  form.elements.autoPrivateReply.checked = Boolean(s.autoPrivateReply);
  form.elements.autoSendSms.checked = Boolean(s.autoSendSms);
}

$('#settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  await api('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify({
      companyName: form.elements.companyName.value,
      pageId: form.elements.pageId.value,
      contactPhone: form.elements.contactPhone.value,
      contactEmail: form.elements.contactEmail.value,
      website: form.elements.website.value,
      officeAddress: form.elements.officeAddress.value,
      workingHours: form.elements.workingHours.value,
      autoReplyComments: form.elements.autoReplyComments.checked,
      autoPrivateReply: form.elements.autoPrivateReply.checked,
      autoSendSms: form.elements.autoSendSms.checked
    })
  });
  showToast('সেটিংস সেভ হয়েছে');
  loadSettings();
});

async function loadLogs() {
  const data = await api('/api/logs');
  const list = $('#logList');
  if (!data.logs.length) {
    list.innerHTML = '<p class="muted">কোনো অ্যাক্টিভিটি লগ নেই।</p>';
    return;
  }
  list.innerHTML = data.logs
    .slice(0, 20)
    .map(
      (l) =>
        `<div class="log-item"><strong>[${l.type}]</strong> ${l.summary} <span class="muted">(${new Date(l.at).toLocaleTimeString('bn-BD')})</span></div>`
    )
    .join('');
}

// ---------- Init ----------
(async function init() {
  await Promise.all([loadStatus(), loadServices(), loadLeads(), loadSettings()]);
  addChatBubble(
    'bot',
    'আসসালামু আলাইকুম! আমি Lab-AR ফেসবুক পেজের ২৪/৭ AI প্রজেক্ট কনসালট্যান্ট। উপরের বাটনগুলোতে ক্লিক করে অথবা নিজে মেসেজ লিখে টেস্ট করুন!'
  );
})();

