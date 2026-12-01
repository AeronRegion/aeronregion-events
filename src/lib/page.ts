// Small helpers for pages: form values and redirects with a message.
export const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
/** Only http(s) links or paths on this site; anything else (javascript:, data:…) becomes '' so it can't run as a link */
export const safeUrl = (v: string) => { v = v.trim(); if (!v) return ''; if (v.startsWith('/') && !v.startsWith('//')) return v.slice(0, 500); try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href.slice(0, 500) : ''; } catch { return ''; } };
export const num = (f: FormData, k: string, d = 0) => { const v = Number(f.get(k)); return Number.isFinite(v) ? v : d; };
export const bool = (f: FormData, k: string) => f.get(k) === 'on' || f.get(k) === '1';
export const lines = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
/** "2026-12-05T13:00" in a given UTC offset (minutes, like getTimezoneOffset) -> ISO UTC */
export const localToIso = (v: string, tzOffsetMin: number) => { if (!v) return null; const t = Date.parse(v + 'Z'); return Number.isFinite(t) ? new Date(t + tzOffsetMin * 6e4).toISOString() : null; };
export const isoToLocalInput = (iso: string | null) => (iso ? iso.slice(0, 16) : '');
export const msg = (url: URL, text: string, kind: 'ok' | 'bad' = 'ok') => { const u = new URL(url); u.search = ''; u.searchParams.set(kind, text); return u.pathname + u.search; };
