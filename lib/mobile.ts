// Mobile numbers (driver mobile, party contact): digits only, exactly 10 digits when filled.
export const mobileDigits = (v: unknown) => String(v ?? '').replace(/\D/g, '');
export const isMobile10 = (s: string) => /^\d{10}$/.test(s);
