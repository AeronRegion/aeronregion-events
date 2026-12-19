// The Showdown replay player for one battle, shown in an iframe on /replays/<id>. Uses Pokemon Showdown's own
// replay-embed.js (MIT, made for third-party embeds); the iframe is sandboxed so Showdown's scripts can't reach this site.
import type { APIRoute } from 'astro';
import { ID_RE, isProtocol, spectatorLog } from '../../../lib/replay';
import { loadReplay } from '../../../lib/replaystore';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const GET: APIRoute = async ({ params }) => {
  const id = params.id ?? '';
  const r = ID_RE.test(id) ? await loadReplay(id) : null;
  if (!r || !isProtocol(r.log)) return new Response('No replay', { status: 404 });
  // replay-embed reads the text and turns "\/" back into "/", so "</script" can't end the block early
  const log = spectatorLog(r.log, r.players).join('\n').replace(/\//g, '\\/');
  const html = `<!DOCTYPE html>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(r.players.map((p) => p.name).join(' vs. '))}</title>
<style>
html,body{margin:0;padding:0;background:transparent;font-family:Verdana,sans-serif;font-size:10pt}
.wrapper{margin:0 auto}
html,body{overflow:hidden}
/* narrow frames (phones): the page shows the turn-by-turn text under the player instead */
@media (max-width:1000px){.battle-log{display:none!important}}
</style>
<div class="wrapper replay-wrapper" style="max-width:1180px;margin:0 auto">
<input type="hidden" name="replayid" value="${esc(id)}">
<div class="battle"></div><div class="battle-log"></div><div class="replay-controls"></div><div class="replay-controls-2"></div>
<script type="text/plain" class="battle-log-data">${log}</script>
</div>
<script src="https://play.pokemonshowdown.com/js/replay-embed.js"></script>
<script>
// the page scales this frame down on phones; it only needs our height
// tell the page how tall the player is (the sandbox stops it reading this itself)
setInterval(function(){var h=0;['.battle','.replay-controls','.replay-controls-2'].forEach(function(q){var e=document.querySelector(q);if(e)h=Math.max(h,e.getBoundingClientRect().bottom);});parent.postMessage({replayHeight:h+8},'*');},500);
</script>
`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=86400', 'X-Robots-Tag': 'noindex' } });
};
