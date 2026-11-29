"use client";
import {useCallback,useEffect,useState} from "react";
import {useParams} from "next/navigation";
type Mail={id:string;sender:string|null;subject:string|null;received_at:string};
export default function SharedInbox(){
 const params=useParams<{address:string}>(); const address=decodeURIComponent(params.address||"");
 const [rows,setRows]=useState<Mail[]>([]); const [selected,setSelected]=useState<any>(null); const [error,setError]=useState("");
 const load=useCallback(async()=>{try{const r=await fetch(`/api/public-inbox/${encodeURIComponent(address)}`,{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error);setRows(d.emails||[]);setError("");}catch(e){setError(e instanceof Error?e.message:"Gagal memuat inbox");}},[address]);
 useEffect(()=>{load();const t=setInterval(load,15000);return()=>clearInterval(t);},[load]);
 async function open(id:string){const r=await fetch(`/api/public-inbox/message/${id}?address=${encodeURIComponent(address)}`,{cache:"no-store"});const d=await r.json();if(r.ok)setSelected(d);else setError(d.error||"Gagal membuka pesan");}
 return <main className="wrap"><header className="box header"><strong className="brand-title">Dravnth Temp Mail</strong><a href="/" className="btn btn-white btn-sm">Buat email</a></header><section className="box main"><h1 className="hero-title">Inbox publik</h1><p className="addr-box">{address}</p><button className="btn btn-cyan" onClick={load}>Refresh inbox</button>{error&&<p className="error">{error}</p>}{selected?<><button className="back" onClick={()=>setSelected(null)}>← Kembali</button><h2 className="detail-title">{selected.subject||"(tanpa subjek)"}</h2><p className="detail-meta">{selected.sender} · {new Date(selected.receivedAt).toLocaleString("id-ID")}</p>{selected.html?<iframe className="frame" title="Isi email" sandbox="" srcDoc={selected.html}/>:<pre className="plain">{selected.text}</pre>}</>:<ul className="mail-list">{rows.map(m=><li key={m.id}><button className="mail-item" onClick={()=>open(m.id)}><div className="mail-subj">{m.subject||"(tanpa subjek)"}</div><div className="mail-from">{m.sender} · {new Date(m.received_at).toLocaleString("id-ID")}</div></button></li>)}</ul>}{rows.length===0&&!error&&<p className="hint">Belum ada pesan masuk.</p>}</section><p className="footer-note">Dravnth · dravnth.my.id</p></main>;
}
