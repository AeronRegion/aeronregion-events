// Small helpers for pages: form values and redirects with a message.
export const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
/** Only http(s) links or paths on this site; anything else (javascript:, data:…) becomes '' so it can't run as a link */
export const safeUrl = (v: string) => { v = v.trim(); if (!v) return ''; if (v.startsWith('/') && !v.startsWith('//')) return v.slice(0, 500); try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href.slice(0, 500) : ''; } catch { return ''; } };
export const num = (f: FormData, k: string, d = 0) => { const v = Number(f.get(k)); return Number.isFinite(v) ? v : d; };
/** A whole number clamped into [min, max]; anything else (NaN, text, decimals, huge) falls back to d. */
export const int = (f: FormData, k: string, d: number, min: number, max: number) => { const raw = f.get(k); const v = raw == null || raw === '' ? NaN : Number(raw); return Number.isFinite(v) ? Math.max(min, Math.min(max, Math.trunc(v))) : d; };
/** Server-side length caps for free text and lists (the browser's maxlength can be skipped). */
export const cap = (s: string, n: number) => s.slice(0, n);
export const capLines = (l: string[], items = 300, each = 60) => l.slice(0, items).map((x) => x.slice(0, each));
export const bool = (f: FormData, k: string) => f.get(k) === 'on' || f.get(k) === '1';
export const lines = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
/** "2026-12-05T13:00" in a given UTC offset (minutes, like getTimezoneOffset) -> ISO UTC */
export const localToIso = (v: string, tzOffsetMin: number) => { if (!v) return null; const t = Date.parse(v + 'Z'); return Number.isFinite(t) ? new Date(t + tzOffsetMin * 6e4).toISOString() : null; };
export const isoToLocalInput = (iso: string | null) => (iso ? iso.slice(0, 16) : '');
export const msg = (url: URL, text: string, kind: 'ok' | 'bad' = 'ok') => { const u = new URL(url); const as = u.searchParams.get('as'); u.search = ''; if (as) u.searchParams.set('as', as); u.searchParams.set(kind, text); return u.pathname + u.search; }; // keeps a host's stand-in (?as=)
