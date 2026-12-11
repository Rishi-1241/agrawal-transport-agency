export const fmtN = (v: any) => (v == null || v === '' ? '' : String(+(+v).toFixed(3)));
export const fmtMoney = (v: any) => (v == null || v === '' ? '' : '₹ ' + (+v).toLocaleString('en-IN', { maximumFractionDigits: 2 }));
