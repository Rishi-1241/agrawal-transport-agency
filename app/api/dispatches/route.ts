import { NextResponse } from 'next/server';
import { saveDispatch } from '../../../lib/dispatch';
import { currentCompany } from '../../../lib/queries';
import { POST as saveBuilty } from '../builties/route';
import { mobileDigits, isMobile10 } from '../../../lib/mobile';
export async function POST(req: Request) {
 const { id: co, code } = await currentCompany();
 const body = await req.json();
 const godown = body.section === 'GODOWN';
 if ((!godown && !body.rack_id) || !body.dispatch_date) return NextResponse.json({ error: godown ? 'Date is required' : 'Rack and date are required' }, { status: 400 });
 if (body.values) {
 body.values.party_contact_number = mobileDigits(body.values.party_contact_number);
 if (body.values.party_contact_number && !isMobile10(body.values.party_contact_number)) return NextResponse.json({ error: 'Party contact number must be exactly 10 digits (or leave it empty)' }, { status: 400 });
 }
 try {
 const id = await saveDispatch(co, code, body);
 // P/G Godown has no truck chit: the billty (with its own LR number) is created in the same step
 if (godown) {
 const r = await saveBuilty(new Request(req.url, { method: 'POST', body: JSON.stringify({ dispatch_id: id, fields: {}, changed: [] }) }));
 if (!r.ok) return NextResponse.json({ error: ((await r.json()).error ?? 'Billty could not be created') + ' (entry saved; open it from Billty (LR) → P/G Godown)', id }, { status: 500 });
 }
 return NextResponse.json({ id });
 }
 catch (e: any) { console.error('POST /api/dispatches', e); return NextResponse.json({ error: e?.message ?? 'Save failed' }, { status: 500 }); }
}
