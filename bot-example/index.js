// Contoh pemakaian API Dravnth Temp Mail dari bot Node.js.
// Jalankan: TEMPMAIL_API_URL=https://dravnth.my.id TEMPMAIL_API_KEY=xxx node index.js
const BASE = process.env.TEMPMAIL_API_URL || "https://dravnth.my.id";
const KEY = process.env.TEMPMAIL_API_KEY;
if (!KEY) throw new Error("Isi TEMPMAIL_API_KEY dulu");

const headers = { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

async function createRandom() {
  const res = await fetch(`${BASE}/api/accounts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  return res.json();
}

async function createBulk(count) {
  const res = await fetch(`${BASE}/api/accounts/bulk`, { method: "POST", headers, body: JSON.stringify({ count }) });
  return res.json();
}

async function getInbox(id, token) {
  const res = await fetch(`${BASE}/api/accounts/${id}/inbox`, { headers: { Authorization: `Bearer ${token}` } });
  return res.json();
}

async function main() {
  const acc = await createRandom();
  console.log("Email baru:", acc.address);
  const bulk = await createBulk(3);
  console.log(`Bulk: ${bulk.succeeded}/${bulk.requested} berhasil`);
  const inbox = await getInbox(acc.id, acc.token);
  console.log("Inbox:", inbox.emails?.length ?? 0, "email");
}

main().catch(console.error);
