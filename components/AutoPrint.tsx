'use client';
import { useEffect } from 'react';
// Opens the print dialog once when a bill is opened with ?print=1 (Save & Print from Data Entry).
export default function AutoPrint({ on }: { on: boolean }) {
  useEffect(() => { if (on) { const t = setTimeout(() => window.print(), 500); return () => clearTimeout(t); } }, [on]);
  return null;
}
