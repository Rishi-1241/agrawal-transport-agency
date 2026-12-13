export const fmtN = (v: any) => (v == null || v === '' ? '' : String(+(+v).toFixed(3)));
// Qty in MT always shows 3 decimals (27.000)
export const fmtMT = (v: any) => (v == null || v === '' || isNaN(+v) ? '' : (+v).toFixed(3));
export const fmtMoney = (v: any) => (v == null || v === '' ? '' : '₹ ' + (+v).toLocaleString('en-IN', { maximumFractionDigits: 2 }));
