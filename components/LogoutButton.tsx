'use client';
export default function LogoutButton({ user }: { user: string }) {
 return <span className="row" style={{ gap: 8, alignItems: 'center' }}><span className="mute">👤 {user}</span>
 <button className="btn ghost sm" onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/login'; }}>Logout</button></span>;
}
