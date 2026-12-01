const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** "07 NOV 2026" (UTC). Pages show <time data-local> so each viewer sees their own time zone. */
export const fmtDate = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return `${String(d.getUTCDate()).padStart(2, '0')} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
export const fmtDateTime = (iso: string | null) => (iso ? `${fmtDate(iso)} ${new Date(iso).toISOString().slice(11, 16)} UTC` : '');
export const STATUS: Record<string, string> = { draft: 'Draft', open: 'Registration open', closed: 'Registration closed', live: 'In progress', done: 'Finished' };
export const BRACKET_LABEL: Record<string, string> = { single: 'Single elimination', double: 'Double elimination', swiss: 'Swiss', roundrobin: 'Round robin' };
export const DEX = 'https://dex.aeronregion.net';
export const dexPoke = (name: string) => `${DEX}/pokemon/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/`;

/** Minecraft head for an in-game name (mc-heads.net looks the skin up by username). */
export const mcHead = (ign: string | null | undefined, size = 64) => (ign ? `https://mc-heads.net/avatar/${encodeURIComponent(ign.trim())}/${size}` : '');
