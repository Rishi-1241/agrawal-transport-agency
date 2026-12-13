'use client';
import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
// Opens the print dialog as soon as the billty is painted when opened with ?print=1 (Print from the entry form).
// After printing, ?print=1 is dropped from the URL so a refresh / Back does not print again.
export default function AutoPrint({ on }: { on: boolean }) {
  const router = useRouter(); const path = usePathname();
  useEffect(() => {
    if (!on) return;
    let raf = 0; const done = () => router.replace(path);
    window.addEventListener('afterprint', done, { once: true });
    // after first paint; also wait (max ~4s) for the Hindi names to be converted
    const t0 = Date.now(); const go = () => { if (document.querySelector('[data-hindi-pending]') && Date.now() - t0 < 4000) raf = requestAnimationFrame(go); else window.print(); };
    raf = requestAnimationFrame(() => { raf = requestAnimationFrame(go); });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('afterprint', done); };
  }, [on]);
  return null;
}
