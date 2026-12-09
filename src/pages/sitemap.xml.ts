// Public events only (drafts stay unlisted). Linked from robots.txt.
import type { APIRoute } from 'astro';
import { db } from '../lib/server';

export const GET: APIRoute = async () => {
  const rows = (await db().prepare("SELECT slug FROM events WHERE status != 'draft' ORDER BY created_at DESC LIMIT 500").all<{ slug: string }>()).results;
  const base = 'https://events.aeronregion.net';
  const urls = ['/', '/sheets/', ...rows.flatMap((r) => [`/e/${r.slug}`, `/e/${r.slug}/players`, `/e/${r.slug}/bracket`])];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${base}${u}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'public, max-age=3600' } });
};
