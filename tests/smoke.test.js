import assert from 'node:assert/strict';
import { app } from '../src/server.js';

const server = await new Promise((resolve) => {
  const s = app.listen(0, () => resolve(s));
});
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

try {
  // 1. Health check
  const statusRes = await fetch(`${base}/api/status`);
  assert.equal(statusRes.status, 200);
  const statusJson = await statusRes.json();
  assert.equal(statusJson.ok, true);
  assert.equal(statusJson.company, 'Lab-AR');

  // 2. Webhook GET verification
  const badVerify = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345`);
  assert.equal(badVerify.status, 403);

  const okVerify = await fetch(
    `${base}/webhook?hub.mode=subscribe&hub.verify_token=lab_ar_verify_token_2026&hub.challenge=CHALLENGE_OK`
  );
  assert.equal(okVerify.status, 200);
  assert.equal(await okVerify.text(), 'CHALLENGE_OK');

  // 3. Privacy & Data Deletion pages
  const privacyRes = await fetch(`${base}/privacy`);
  assert.equal(privacyRes.status, 200);
  assert.match(await privacyRes.text(), /Lab-AR/);

  const deletionRes = await fetch(`${base}/data-deletion`);
  assert.equal(deletionRes.status, 200);
  assert.match(await deletionRes.text(), /Lab-AR/);

  // 4. Paused service alternative suggestion in Messenger simulator
  const simPaused = await fetch(`${base}/api/simulate/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      senderId: 'test-client-1',
      text: 'IoT হার্ডওয়্যার প্রোটোটাইপিং করেন?'
    })
  });
  const simPausedJson = await simPaused.json();
  assert.match(simPausedJson.reply, /IoT|Hardware/);
  assert.match(simPausedJson.reply, /Virtual Reality|Augmented Reality|AI Automation/);

  // 5. Client asks about AR app & books consultation lead
  await fetch(`${base}/api/simulate/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      senderId: 'test-client-1',
      text: 'আমাদের জন্য একটি AR অ্যাপ বানাতে চাই'
    })
  });

  const confirmRes = await fetch(`${base}/api/simulate/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      senderId: 'test-client-1',
      text: 'তানভীর আহমেদ, 01712345678, ফার্নিচার AR Try-On অ্যাপ, বাজেট ১ লাখ, আগামীকাল বিকাল ৪টা'
    })
  });
  const confirmJson = await confirmRes.json();
  assert.ok(confirmJson.lead, 'Consultation lead should be created');
  assert.equal(confirmJson.lead.phone, '01712345678');

  // 6. Comment analysis (VR inquiry + hiring + abusive hide)
  const commentRes = await fetch(`${base}/api/simulate/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commenterName: 'তানভীর ভাই', text: 'VR ট্যুর বানাতে কত লাগবে?' })
  });
  const commentJson = await commentRes.json();
  assert.equal(commentJson.shouldReply, true);
  assert.match(commentJson.publicReply, /Virtual Reality|VR/);

  const hireRes = await fetch(`${base}/api/simulate/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commenterName: 'Rahim', text: 'Do you guys hire concept artists?' })
  });
  const hireJson = await hireRes.json();
  assert.equal(hireJson.shouldReply, true);
  assert.match(hireJson.publicReply, /contact@lab-ar\.xyz/);

  const abusiveRes = await fetch(`${base}/api/simulate/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commenterName: 'Fake', text: 'এরা একদম scam প্রতারক' })
  });
  const abusiveJson = await abusiveRes.json();
  assert.equal(abusiveJson.shouldHide, true);

  // 7. Company info queries (phone, website, email, office location)
  const phoneRes = await fetch(`${base}/api/simulate/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senderId: 'test-info-1', text: 'Phone number' })
  });
  assert.match((await phoneRes.json()).reply, /01834-219770/);

  const webRes = await fetch(`${base}/api/simulate/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senderId: 'test-info-1', text: 'Website link deo' })
  });
  assert.match((await webRes.json()).reply, /lab-ar\.xyz/);

  const emailRes = await fetch(`${base}/api/simulate/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senderId: 'test-info-1', text: 'Email address deo' })
  });
  assert.match((await emailRes.json()).reply, /contact@lab-ar\.xyz/);

  const officeRes = await fetch(`${base}/api/simulate/message`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senderId: 'test-info-1', text: 'Office location kothae' })
  });
  assert.match((await officeRes.json()).reply, /ICT Tower/);

  console.log('✅ All 7 Lab-AR end-to-end smoke tests passed!');
} finally {
  server.close();
}

