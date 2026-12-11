'use client';
import { useState } from 'react';
export default function Login() {
 const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [forgot, setForgot] = useState(false);
 async function go(e: React.FormEvent) {
 e.preventDefault(); if (busy) return; setBusy(true); setErr('');
 const r = await fetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ user_id: u, password: p }) });
 if (r.ok) { location.href = '/'; return; }
 setBusy(false); setErr((await r.json().catch(() => ({}))).error ?? 'Login failed');
 }
 return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
 <form className="card" onSubmit={go} style={{ width: 340 }}>
 <h2 style={{ marginTop: 0 }}>Agrawal Transport Agency</h2>
 <p className="mute" style={{ marginTop: -8 }}>Rack &amp; Dispatch Management — please log in</p>
 <label>User ID</label><input value={u} autoFocus autoComplete="username" onChange={e => setU(e.target.value)} required />
 <label style={{ marginTop: 10 }}>Password</label><input type="password" value={p} autoComplete="current-password" onChange={e => setP(e.target.value)} required />
 {err && <p className="bad">{err}</p>}
 <div className="row" style={{ marginTop: 14, justifyContent: 'space-between', alignItems: 'center' }}>
 <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Login'}</button>
 <a href="#" onClick={e => { e.preventDefault(); setForgot(true); }}>Forgot password?</a>
 </div>
 </form>
 {forgot && <div onClick={() => setForgot(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'grid', placeItems: 'center' }}>
 <div className="card" onClick={e => e.stopPropagation()} style={{ maxWidth: 360, textAlign: 'center' }}>
 <div style={{ fontSize: 40 }}>🤦</div>
 <h3>Forgot your password?</h3>
 <p>Wow. Truly a bold strategy: run a whole transport empire and misplace the one thing that opens it.</p>
 <p>Please contact the <b>developer</b>. They will sigh deeply, roll their eyes, and fix it. Maybe.</p>
 <button className="btn" onClick={() => setForgot(false)}>Fine, I'll behave</button>
 </div></div>}
 </div>;
}
