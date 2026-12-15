import './globals.css';
import Link from 'next/link';
import type { Metadata } from 'next';
import Toaster from '@/components/Toaster';
import CompanySwitch from '@/components/CompanySwitch';
import LogoutButton from '@/components/LogoutButton';
import { currentCompanyCode } from '@/lib/queries';
import { currentUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Agrawal Transport Agency' };
export const dynamic = 'force-dynamic';
const NAV = [['/', 'Dashboard'], ['/racks', 'Rack Management'], ['/entry', 'Rake Data Entry'], ['/records', 'Truck Chit'], ['/bills', 'Bill Generation'], ['/builties', 'Billty (LR)'], ['/godown', 'P/G Godown Entry'], ['/reconcile', 'Invoice Reconciliation'], ['/reports', 'Reports'], ['/settings', 'Master Data']];

export default async function Root({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) return <html lang="en"><body>{children}</body></html>; // login page: no menu
  const code = await currentCompanyCode();
  return (
    <html lang="en"><body>
      <div className="shell">
        <nav className="side">
          <div className="brand">AGRAWAL TRANSPORT AGENCY<small>Rack &amp; Dispatch Management</small></div>
          {NAV.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}
        </nav>
        <div className="main">
          <div className="top"><h1>Agrawal Transport Agency</h1><CompanySwitch code={code} /><LogoutButton user={user} /></div>
          <div className="page">{children}</div>
        </div>
      </div>
    <Toaster />
    </body></html>
  );
}
