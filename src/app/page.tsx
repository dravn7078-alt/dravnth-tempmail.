"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Account = { id: string; address: string; token: string; expiresAt: string };
type EmailItem = { id: string; sender: string | null; subject: string | null; receivedAt: string };
type EmailDetail = { id: string; sender: string | null; subject: string | null; receivedAt: string; html: string; text: string };

const STORAGE_KEY = "dravnth_accounts_v1";
const REFRESH_SECONDS = 15;
const BULK_MAX = 5;
const OWNER_KEY = "dravnth_owner_v1";
function getOwnerKey() { let key = localStorage.getItem(OWNER_KEY); if (!key) { key = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "") : `${Date.now()}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`; localStorage.setItem(OWNER_KEY, key); } return key; }

// Ikon ditulis sendiri (SVG sederhana).
const Icon = {
  bolt: (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="#000" aria-hidden="true">
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
    </svg>
  ),
  refresh: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-2.6-6.3" />
      <path d="M21 3v6h-6" />
    </svg>
  ),
  copy: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  ),
  shuffle: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
    </svg>
  ),
  pencil: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
    </svg>
  ),
  check: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  ),
  inbox: (
    <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1Z" />
    </svg>
  ),
};

export default function Home() {
  const [showCustom, setShowCustom] = useState(false);
  const [username, setUsername] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [emails, setEmails] = useState<EmailItem[]>([]);
  const [detail, setDetail] = useState<EmailDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [secondsLeft, setSecondsLeft] = useState(REFRESH_SECONDS);
  const [bulkCount, setBulkCount] = useState(5);
  const [bulkResult, setBulkResult] = useState("");
  // hydrated = false sampai localStorage selesai dibaca. Tanpa ini, penyimpanan
  // berjalan dengan array kosong dan menimpa akun yang sudah tersimpan.
  const [hydrated, setHydrated] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminLogged, setAdminLogged] = useState(false);
  const [adminUser, setAdminUser] = useState("");
  const [adminPass, setAdminPass] = useState("");
  const [adminError, setAdminError] = useState("");
  const [adminRows, setAdminRows] = useState<any[]>([]);
  const [adminTotal, setAdminTotal] = useState(0);
  const [adminOffset, setAdminOffset] = useState(0);
  const [adminBusy, setAdminBusy] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function ownerHeaders(): Record<string, string> { return { "x-dravnth-owner": getOwnerKey() }; }
  function hiddenTap(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("button, input, textarea, select, a, iframe, [role=button]")) return;
    setTapCount((previous) => { const next = previous + 1; if (tapTimer.current) clearTimeout(tapTimer.current); tapTimer.current = setTimeout(() => setTapCount(0), 1800); if (next >= 10) { setAdminOpen(true); return 0; } return next; });
  }
  async function adminLogout() {
    try {
      await fetch("/api/admin/login", { method: "DELETE" });
    } finally {
      setAdminLogged(false);
      setAdminRows([]);
      setAdminTotal(0);
      setAdminOffset(0);
      setAdminUser("");
      setAdminPass("");
      setAdminError("");
    }
  }

  async function adminLogin() {
    setAdminBusy(true); setAdminError("");
    try { const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: adminUser, password: adminPass }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || "Login gagal"); setAdminLogged(true); setAdminPass(""); await loadAdminRows(); } catch (e) { setAdminError(e instanceof Error ? e.message : "Login gagal"); } finally { setAdminBusy(false); }
  }
  async function loadAdminRows(offset = 0, append = false) { const r = await fetch(`/api/admin/inboxes?offset=${offset}&limit=100`, { cache: "no-store" }); const d = await r.json(); if (!r.ok) throw new Error(d.error || "Gagal memuat log"); setAdminRows((prev) => append ? [...prev, ...(d.inboxes || [])] : (d.inboxes || [])); setAdminTotal(d.total || 0); setAdminOffset(offset + (d.inboxes || []).length); }
  async function adminDeleteAll() { if (!confirm("Yakin menghapus SEMUA inbox dan seluruh pesan di dalamnya?")) return; setAdminBusy(true); try { const r=await fetch("/api/admin/inboxes",{method:"DELETE"}); const d=await r.json(); if(!r.ok) throw new Error(d.error||"Gagal menghapus"); setAdminRows([]); setAdminTotal(0); setAdminOffset(0); alert(`${d.deleted} alamat berhasil dihapus.`); } catch(e) { setAdminError(e instanceof Error?e.message:"Gagal menghapus"); } finally { setAdminBusy(false); }
  }

  // Pulihkan status login dari cookie HttpOnly saat dialog admin dibuka.
  useEffect(() => {
    if (!adminOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/admin/login", { cache: "no-store" });
        const data = await response.json();
        if (cancelled) return;
        if (response.ok && data.authenticated) {
          setAdminLogged(true);
          await loadAdminRows(0, false);
        } else {
          setAdminLogged(false);
        }
      } catch {
        if (!cancelled) setAdminError("Tidak dapat memeriksa sesi admin.");
      }
    })();
    return () => { cancelled = true; };
  }, [adminOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = useMemo(() => accounts.find((a) => a.id === activeId) ?? null, [accounts, activeId]);

  // Muat akun dari localStorage sekali saat halaman dibuka.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as Account[];
      const valid = Array.isArray(saved)
        ? saved.filter((a) => a && a.id && a.token && new Date(a.expiresAt).getTime() > Date.now())
        : [];
      setAccounts(valid);
      if (valid[0]) setActiveId(valid[0].id);
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    } finally {
      setHydrated(true);
    }
  }, []);

  // Simpan hanya setelah hydrated.
  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
  }, [accounts, hydrated]);

  // Jam untuk countdown masa aktif.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const fetchInbox = useCallback(async () => {
    if (!active) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/accounts/${active.id}/inbox`, {
        headers: { Authorization: `Bearer ${active.token}` },
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat inbox");
      setEmails(data.emails);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat inbox");
    } finally {
      setLoading(false);
    }
  }, [active]);

  // Simpan fungsi terbaru agar timer tidak memakai closure lama.
  const fetchRef = useRef(fetchInbox);
  useEffect(() => {
    fetchRef.current = fetchInbox;
  }, [fetchInbox]);

  // Ganti akun: kosongkan inbox lama lalu muat yang baru.
  useEffect(() => {
    setEmails([]);
    setDetail(null);
    setSecondsLeft(REFRESH_SECONDS);
    if (active) fetchRef.current();
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto refresh setiap 15 detik: hitung mundur, lalu muat ulang di efek terpisah.
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (secondsLeft > 0) return;
    fetchRef.current();
    setSecondsLeft(REFRESH_SECONDS);
  }, [secondsLeft]);

  async function createAccount(kind: "random" | "custom") {
    setError("");
    setLoading(true);
    try {
      const body = kind === "custom" ? { username: username.trim() } : {};
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...ownerHeaders() },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat email");
      const acc: Account = { id: data.id, address: data.address, token: data.token, expiresAt: data.expiresAt };
      setAccounts((prev) => [acc, ...prev]);
      setActiveId(acc.id);
      setUsername("");
      setShowCustom(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat email");
    } finally {
      setLoading(false);
    }
  }

  async function bulkCreate() {
    setError("");
    setLoading(true);
    setBulkResult("");
    try {
      const res = await fetch("/api/accounts/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...ownerHeaders() },
        body: JSON.stringify({ count: bulkCount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bulk gagal");
      const created: Account[] = data.results
        .filter((r: { status: string }) => r.status === "created")
        .map((r: Account) => ({ id: r.id, address: r.address, token: r.token, expiresAt: r.expiresAt }));
      setAccounts((prev) => [...created, ...prev]);
      if (created[0]) setActiveId(created[0].id);
      setBulkResult(`Berhasil ${data.succeeded} dari ${data.requested} akun. Gagal: ${data.failed}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Bulk gagal");
    } finally {
      setLoading(false);
    }
  }

  async function openEmail(id: string) {
    if (!active) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/emails/${id}`, { headers: { Authorization: `Bearer ${active.token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuka email");
      setDetail(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuka email");
    } finally {
      setLoading(false);
    }
  }

  async function deleteEmail(id: string) {
    if (!active) return;
    await fetch(`/api/emails/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${active.token}` } });
    setDetail(null);
    fetchRef.current();
  }

  async function removeAccount(acc: Account) {
    if (!confirm(`Hapus alamat ${acc.address}?`)) return;
    await fetch(`/api/accounts/${acc.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${acc.token}` } });
    setAccounts((prev) => prev.filter((a) => a.id !== acc.id));
    if (activeId === acc.id) setActiveId(null);
  }

  async function removeAllOwned() {
    if (!confirm("Hapus semua alamat yang dibuat dari browser ini beserta seluruh pesannya?")) return;
    setLoading(true); try { const r=await fetch("/api/accounts/owned",{method:"DELETE",headers:ownerHeaders()}); const d=await r.json(); if(!r.ok) throw new Error(d.error||"Gagal menghapus"); setAccounts([]); setActiveId(null); setEmails([]); setDetail(null); alert(`${d.deleted} alamat berhasil dihapus.`); } catch(e) { setError(e instanceof Error?e.message:"Gagal menghapus"); } finally { setLoading(false); }
  }

  function copyAddress() {
    if (!active) return;
    navigator.clipboard.writeText(active.address).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  const remaining = active ? Math.max(0, new Date(active.expiresAt).getTime() - now) : 0;
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  const customValid = username.trim().length >= 3;

  return (
    <div className="wrap" onClick={hiddenTap}>
      {/* Header */}
      <header className="box header">
        <div className="brand">
          <div className="logo">{Icon.bolt}</div>
          <span className="brand-title">Dravnth Temp Mail</span>
        </div>
        <button className="icon-btn" onClick={fetchRef.current} aria-label="Refresh inbox" disabled={!active}>
          {Icon.refresh}
        </button>
      </header>

      {/* Kartu utama: generate */}
      <section className="box main">
        <h1 className="hero-title">Dravnth Temp Mail</h1>
        <p className="hero-sub">
          Gunakan untuk daftar akun dan verifikasi.
          <br />
          Tanpa daftar, tanpa data pribadi.
        </p>

        <div className="addr-box" aria-live="polite">
          {active ? active.address : "Belum ada alamat"}
        </div>
        {active && <p className="hint" style={{textAlign:"center",wordBreak:"break-all"}}>Link inbox: <a href={`/${encodeURIComponent(active.address)}`} target="_blank" rel="noreferrer">{`https://dravnth.my.id/${active.address}`}</a></p>}

        <div className="stack" style={{ marginTop: 18 }}>
          <button className="btn btn-cyan" onClick={copyAddress} disabled={!active}>
            {Icon.copy}
            {copied ? "Tersalin" : "Salin alamat"}
          </button>

          <button
            className="btn btn-pink"
            onClick={() => {
              setShowCustom(false);
              createAccount("random");
            }}
            disabled={loading}
          >
            {Icon.shuffle}
            {loading ? "Memproses..." : "Buat email random"}
          </button>

          <div className="grid2">
            <button className="btn btn-white btn-sm" onClick={() => setShowCustom((v) => !v)}>
              {Icon.pencil}
              Custom nama
            </button>
            <button className="btn btn-white btn-sm" onClick={fetchRef.current} disabled={!active}>
              {Icon.refresh}
              Refresh
            </button>
          </div>

          {showCustom && (
            <div className="stack">
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="nama-kamu"
                maxLength={32}
                aria-label="Username custom"
              />
              <button
                className="btn btn-cyan btn-sm"
                disabled={loading || !customValid}
                onClick={() => createAccount("custom")}
              >
                {loading ? "Memproses..." : "Buat dengan nama ini"}
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="error" style={{ marginTop: 18 }} role="alert">
            {error}
          </div>
        )}

        <div className="divider" />

        <div className="live">
          <div className="live-label">
            Otomatis perbarui:
            <span className="chip">{active ? `${secondsLeft} detik` : "-"}</span>
          </div>
          <div className="badge-ok">
            {Icon.check}
            {active ? "Email aktif" : "Belum aktif"}
          </div>
          <p className="hint">
            {active
              ? `Siap menerima pesan masuk. Tersisa ${mins}:${String(secs).padStart(2, "0")}.`
              : "Buat email untuk mulai menerima pesan."}
          </p>
        </div>
      </section>

      {/* Inbox */}
      {active && !detail && (
        <section className="box">
          <div className="inbox-head">
            <span className="inbox-addr">{active.address}</span>
            <span className="count-pill">{emails.length} pesan</span>
          </div>

          {emails.length === 0 ? (
            <div className="empty">
              {Icon.inbox}
              <h3>{loading ? "Memuat..." : "Belum ada pesan"}</h3>
              <p>Kirim email ke alamat di atas dan pesan akan otomatis muncul di sini.</p>
            </div>
          ) : (
            <ul className="mail-list">
              {emails.map((m) => (
                <li key={m.id}>
                  <button className="mail-item" onClick={() => openEmail(m.id)}>
                    <div className="mail-subj">{m.subject || "(tanpa subjek)"}</div>
                    <div className="mail-from">{m.sender}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Detail email */}
      {detail && (
        <section className="box" style={{ padding: 20 }}>
          <button className="back" onClick={() => setDetail(null)}>
            ← Kembali ke inbox
          </button>
          <h2 className="detail-title">{detail.subject || "(tanpa subjek)"}</h2>
          <p className="detail-meta">
            Dari: {detail.sender} · {new Date(detail.receivedAt).toLocaleString("id-ID")}
          </p>
          {detail.html ? (
            <iframe className="frame" title="isi email" sandbox="" srcDoc={detail.html} />
          ) : (
            <pre className="plain">{detail.text || "Isi email belum tersedia."}</pre>
          )}
          <div className="stack" style={{ marginTop: 18 }}>
            <button className="btn btn-danger btn-sm" onClick={() => deleteEmail(detail.id)}>
              Hapus email
            </button>
          </div>
        </section>
      )}

      {/* Akun tersimpan */}
      {accounts.length > 1 && (
        <section className="stack">
          <p className="section-label">Akun tersimpan</p>
          <div className="acc-list">
            {accounts.map((a) => (
              <button
                key={a.id}
                className={`acc-item${a.id === activeId ? " active" : ""}`}
                onClick={() => setActiveId(a.id)}
              >
                {a.address}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Tombol kelola akun aktif */}
      {active && (
        <button className="btn btn-white btn-sm" onClick={() => removeAccount(active)}>
          Hapus alamat ini
        </button>
      )}

      {active && (
        <button className="btn btn-danger btn-sm" style={{ width: "100%", marginTop: 10 }} onClick={removeAllOwned} disabled={loading}>Hapus Semua Alamat</button>
      )}

      {/* Bulk creation */}
      <section className="box" style={{ padding: 20 }}>
        <p className="section-label" style={{ marginBottom: 14 }}>
          Bulk account creation
        </p>
        <div className="bulk-row">
          <input
            className="input"
            type="number"
            min={1}
            max={BULK_MAX}
            value={bulkCount}
            onChange={(e) => setBulkCount(Math.min(BULK_MAX, Math.max(1, Number(e.target.value) || 1)))}
            aria-label="Jumlah akun"
          />
          <button className="btn btn-cyan btn-sm" onClick={bulkCreate} disabled={loading}>
            Buat {bulkCount} akun
          </button>
        </div>
        <p className="hint" style={{ marginTop: 12, fontSize: 12 }}>
          Maksimal {BULK_MAX} akun dari website.
        </p>
        {bulkResult && <p className="bulk-result">{bulkResult}</p>}
      </section>

      {adminOpen && (
        <div role="dialog" aria-modal="true" aria-label="Admin Dravnth" style={{ position:"fixed", inset:0, zIndex:1000, background:"rgba(0,0,0,.82)", display:"grid", placeItems:"center", padding:16 }}>
          <section className="box" style={{ width:"min(760px, 100%)", maxHeight:"90vh", overflow:"auto", padding:22 }}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><h2 className="detail-title">Dravnth Admin</h2><button className="btn btn-white btn-sm" onClick={()=>{setAdminOpen(false);setAdminLogged(false);}}>Tutup</button></div>
            {!adminLogged ? <div className="stack"><p className="hint">Login administrator</p><input className="input" autoComplete="username" placeholder="Username" value={adminUser} onChange={e=>setAdminUser(e.target.value)}/><input className="input" type="password" autoComplete="current-password" placeholder="Password" value={adminPass} onChange={e=>setAdminPass(e.target.value)}/><button className="btn btn-cyan" onClick={adminLogin} disabled={adminBusy}>{adminBusy?"Memeriksa...":"Login"}</button></div> : <div className="stack"><div className="inbox-head"><b>Log pembuatan alamat</b><span className="count-pill">{adminRows.length} / {adminTotal} alamat</span></div><div className="grid2" style={{gridTemplateColumns:"repeat(3,minmax(0,1fr))"}}><button className="btn btn-white btn-sm" onClick={()=>loadAdminRows(0,false).catch(e=>setAdminError(e.message))}>Muat ulang</button><button className="btn btn-danger btn-sm" onClick={adminDeleteAll} disabled={adminBusy}>Hapus semua inbox</button><button className="btn btn-white btn-sm" onClick={adminLogout}>Keluar</button></div><div style={{overflowX:"auto"}}><table style={{width:"100%",fontSize:12,borderCollapse:"collapse"}}><thead><tr><th align="left">Alamat / Waktu</th><th align="left">IP</th><th align="left">Perangkat</th><th align="left">Sumber</th></tr></thead><tbody>{adminRows.map(row=><tr key={row.id} style={{borderTop:"1px solid #444"}}><td style={{padding:"9px 5px"}}>{row.address}<br/><span className="hint">{new Date(row.created_at).toLocaleString("id-ID")}</span></td><td style={{padding:"9px 5px"}}>{row.created_ip||"-"}</td><td style={{padding:"9px 5px",maxWidth:190,wordBreak:"break-word"}}>{row.device_info||"-"}</td><td style={{padding:"9px 5px"}}>{row.source}</td></tr>)}</tbody></table></div>{adminRows.length < adminTotal && <button className="btn btn-white btn-sm" onClick={()=>loadAdminRows(adminOffset,true).catch(e=>setAdminError(e.message))} disabled={adminBusy}>Muat log berikutnya</button>}</div>}
            {adminError && <p className="error" role="alert">{adminError}</p>}
          </section>
        </div>
      )}
      <p className="footer-note">Dravnth · dravnth.my.id</p>
    </div>
  );
}
