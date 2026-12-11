'use client';
import { useRouter, usePathname } from 'next/navigation';
import { COMPANY_LIST } from '@/lib/config';
export default function CompanySwitch({ code }: { code: string }) {
  const r = useRouter(); const path = usePathname();
  // Records/racks/bills belong to one company, so after switching go to that section's list page.
  const set = async (c: string) => {
    await fetch('/api/company', { method: 'POST', body: JSON.stringify({ code: c }) });
    const section = '/' + (path.split('/')[1] ?? '');
    if (path !== section && path.split('/').length > 2) r.push(section); else r.refresh();
  };
  return <div className="seg">{COMPANY_LIST.map(c => <button key={c.code} className={c.code === code ? 'on' : ''} onClick={() => set(c.code)}>{c.name}</button>)}</div>;
}
