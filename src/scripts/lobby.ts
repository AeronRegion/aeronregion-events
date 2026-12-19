import { ask } from './ask';
// Sheet room lobby (teamsheets.app flow): polls /api/room/<slug> (every 4 s, faster during a challenge) and draws players, challenges,
// the 5 s countdown, the reveal (both sheets, timer, Ready), battle (End battle), chat and admin tools.
type Card = { label: string; href: string; art: string; box: string; types: string[]; tera?: string; ability?: string; item?: string; itemIcon?: string; moves: { name: string; type: string | null }[] };
type P = { name: string; status: 'lobby' | 'challenge' | 'battle'; admin: boolean; muted: boolean; away: boolean; count: number; me: boolean; bracket: boolean };
type State = {
  now: number; room: { name: string; slug: string; mode: 'open' | 'closed'; revealSeconds: number; event: { name: string; slug: string } | null };
  me: { name: string; admin: boolean; muted: boolean; count: number; team: Card[] } | null; players: P[];
  match: null | { id: number; phase: 'pending' | 'countdown' | 'reveal' | 'battle' | 'over'; incoming: boolean; opponent: string; revealAt: number; revealUntil: number; readyMe: boolean; readyOpp: boolean; mySheet: Card[] | null; oppSheet: Card[] | null };
  chat: { id: number; name: string | null; text: string; at: number }[]; bans: string[]; error?: string;
};

const root = document.getElementById('lobby');
if (root) {
  const slug = root.dataset.slug!;
  const api = `/api/room/${encodeURIComponent(slug)}`;
  let st: State | null = null, lastSig = '', offset = 0, lastChat = 0, chatLog: State['chat'] = [], viewing: { name: string; team: Card[] } | null = null, flash = '';
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  const now = () => Date.now() + offset;
  const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  const tsym = (t: string | null | undefined, cls = '') => (t ? `<i class="tsym ${cls}" data-type="${esc(t)}" title="${esc(t)}"></i>` : `<i class="tsym none"></i>`);
  const sheet = (title: string, cards: Card[], closed: boolean, extra = '') => `
    <section class="sheet${closed ? ' closed' : ''}"><header><span>${esc(title)}</span>${extra ? `<span class="soft">${extra}</span>` : ''}</header><div class="vgrid">
    ${cards.map((c) => `<article class="vcard">
      <div class="vname"><a class="n" href="${esc(c.href)}" target="_blank" rel="noopener">${esc(c.label)}</a><span class="vt">${c.types.map((t) => tsym(t)).join('')}${!closed && c.tera ? `<b class="vsep"></b>${tsym(c.tera, 'tera')}` : ''}</span></div>
      ${closed ? '' : `<div class="vrow"><span class="vab">${esc(c.ability ?? '—')}</span><span class="vit">${esc(c.item ?? 'No item')}${c.itemIcon ? `<span class="vic"><img src="${esc(c.itemIcon)}" alt="" onerror="this.style.display='none'"></span>` : ''}</span></div>`}
      <div class="vbody">${closed ? '' : `<ul class="vmoves">${[0, 1, 2, 3].map((i) => { const m = c.moves[i]; return `<li class="${m ? '' : 'empty'}">${tsym(m?.type)}<span>${esc(m?.name ?? '')}</span></li>`; }).join('')}</ul>`}
      <img class="vart" src="${esc(c.art)}" alt="${esc(c.label)}" loading="lazy" onerror="this.onerror=null;this.src='${esc(c.box)}'"></div></article>`).join('')}
    </div></section>`;

  async function post(body: object) {
    const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (j.error) { flash = j.error; render(); }
    if ((body as any).action === 'leave' && !j.error) { location.reload(); return; }
    await poll();
  }

  /** Asks the server for the room. false when the ask failed (the caller waits longer before the next one). */
  async function poll(): Promise<boolean> {
    try {
      const r = await fetch(`${api}?since=${lastChat}`, { cache: 'no-store' });
      if (r.status >= 500) return false; // overloaded or cut off: keep the last view
      const j: State = await r.json();
      if (!r.ok) { root!.innerHTML = `<p class="notice bad">${esc(j.error ?? 'Lost the room.')}</p>`; return true; }
      if (!j.me) { location.reload(); return true; } // removed from the lobby
      offset = j.now - Date.now();
      if (j.chat.length) { chatLog = [...chatLog, ...j.chat].slice(-150); lastChat = j.chat[j.chat.length - 1].id; }
      const wasPhase = st?.match?.phase;
      // redraw only when something changed (keeps open sections, hover and typing intact)
      const sig = JSON.stringify({ ...j, now: 0, chat: lastChat });
      st = j;
      if (sig !== lastSig) { lastSig = sig; render(wasPhase !== j.match?.phase); }
      return true;
    } catch { return false; /* keep the last view; try again later */ }
  }

  function stage(s: State): string {
    const m = s.match;
    if (!m) return '';
    const opp = esc(m.opponent);
    if (m.phase === 'pending') return m.incoming
      ? `<div class="stagebox"><h2>Challenge from ${opp}</h2><p>Once the 5-second countdown ends, your submitted team will be revealed to ${opp}. This can't be undone after accepting.</p>
         <div class="row"><button class="btn primary" data-act="accept">Accept</button><button class="btn" data-act="decline">Decline</button></div></div>`
      : `<div class="stagebox"><h2>Waiting for ${opp} to accept…</h2><div class="row"><button class="btn" data-act="cancel">Cancel challenge</button></div></div>`;
    if (m.phase === 'countdown') return `<div class="stagebox"><h2>Matched with ${opp}</h2><p class="bigcount" data-until="${m.revealAt}">${Math.ceil((m.revealAt - now()) / 1000)}</p><p class="soft">Sheets are revealed when the countdown ends.</p></div>`;
    if (m.phase === 'reveal') return `<div class="stagebox revealbox"><div class="row" style="justify-content:space-between;align-items:center">
        <h2 style="margin:0">You vs ${opp}</h2><span class="timer"><b data-until="${m.revealUntil}">${mmss(m.revealUntil - now())}</b> left to pick your four</span>
        ${m.readyMe ? `<span class="soft">Closed. Waiting for ${opp} to close too${m.readyOpp ? '' : '…'}</span>` : `<button class="btn primary" data-act="ready">Close, back to lobby</button>`}</div>
        <div class="vs" style="margin-top:1rem">${m.oppSheet ? sheet(m.opponent, m.oppSheet, s.room.mode === 'closed', 'Opponent') : ''}${m.mySheet ? sheet(`${s.me!.name} (you)`, m.mySheet, s.room.mode === 'closed') : ''}</div></div>`;
    if (m.phase === 'battle') return `<div class="stagebox battle"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">In battle vs ${opp}</h2>
        <button class="btn primary" data-act="end">End battle</button></div><p class="soft" style="margin:.4rem 0 0">Click End battle once it's over so you can take your next match.</p>
        <details style="margin-top:.6rem"><summary style="cursor:pointer;font-weight:600">${opp}'s sheet</summary><div style="margin-top:.6rem">${m.oppSheet ? sheet(m.opponent, m.oppSheet, s.room.mode === 'closed') : ''}</div></details></div>`;
    return '';
  }

  function render(stageChanged = true) {
    const s = st; if (!s || !s.me) return;
    const busy = !!s.match && s.match.phase !== 'over';
    const statusText = (p: P) => (p.me ? 'you' : p.status === 'battle' ? 'in battle' : p.status === 'challenge' ? 'challenging' : p.away ? 'away' : '');
    const players = s.players.map((p) => `<tr class="${p.bracket ? 'bracketopp' : ''}">
      <td><span class="who">${esc(p.name)}${p.admin ? ' <span class="soft">(admin)</span>' : ''}${p.muted ? ' <span class="soft">(muted)</span>' : ''}</span></td>
      <td class="soft">${statusText(p)}</td>
      <td style="text-align:right"><div class="row end">
        ${!p.me && p.status === 'lobby' && !busy && (p.bracket || !s.room.event || s.me?.admin) ? `<button class="btn sm2${p.bracket ? ' primary' : ''}" data-act="challenge" data-name="${esc(p.name)}">Challenge</button>` : ''}
        ${s.me!.admin && !p.me && p.status === 'battle' ? `<button class="btn sm2" data-act="endfor" data-name="${esc(p.name)}">End battle</button>` : ''}${s.me!.admin && !p.me ? `<button class="btn sm2" data-view="${esc(p.name)}">View team</button><button class="btn sm2" data-act="${p.muted ? 'unmute' : 'mute'}" data-name="${esc(p.name)}">${p.muted ? 'Unmute' : 'Mute'}</button><button class="btn sm2" data-act="kick" data-name="${esc(p.name)}">Kick</button><button class="btn sm2 danger" data-act="ban" data-name="${esc(p.name)}">Ban</button>` : ''}
      </div></td></tr>`).join('');
    const chatHtml = chatLog.map((c) => c.name ? `<li><b>${esc(c.name)}:</b> ${esc(c.text)}</li>` : `<li class="sys">${esc(c.text)}</li>`).join('');
    const stg = stage(s);
    const old = root!.querySelector<HTMLElement>('.chatlog');
    const atBottom = !old || old.scrollHeight - old.scrollTop - old.clientHeight < 40;
    const draft = root!.querySelector<HTMLInputElement>('#chatin')?.value ?? '';
    const hadFocus = document.activeElement?.id === 'chatin';
    root!.innerHTML = `
      ${flash ? `<p class="notice bad">${esc(flash)}</p>` : ''}
      <p class="lobbyline">Signed in as <b>${esc(s.me.name)}</b> · ${s.me.count} of 6 listed. ${s.room.mode === 'closed' ? 'Only your Pokémon names are shown at a reveal.' : 'Your full sets are shown at a reveal.'} Your sheet stays hidden until a match starts.</p>
      ${stg ? `<div class="stage">${stg}</div>` : ''}
      <div class="lobbygrid">
        <div class="stack">
          <section><h2>Players in lobby (${s.players.length})</h2>
            <div style="overflow-x:auto"><table class="data"><thead><tr><th>Name</th><th>Status</th><th></th></tr></thead><tbody>${players}</tbody></table></div></section>
          <section><h3>Your team</h3><span class="sprites teamstrip">${s.me.team.map((c) => `<img src="${esc(c.art)}" alt="${esc(c.label)}" title="${esc(c.label)}" loading="lazy">`).join('')}</span>
            <div class="row" style="margin-top:.6rem"><button class="btn sm2" data-act="leave">Leave lobby</button><span class="soft" style="font-size:.85rem">Leaving clears your team so you can join with a different one.</span></div></section>
          ${viewing ? `<section>${sheet(`${viewing.name} (admin view)`, viewing.team, false)}<div class="row" style="margin-top:.5rem"><button class="btn sm2" data-close="1">Close</button></div></section>` : ''}
          ${s.me.admin ? (s.bans.length ? `<section><h3>Banned</h3><div class="row">${s.bans.map((b) => `<span>${esc(b)}</span><button class="btn sm2" data-act="unban" data-name="${esc(b)}">Unban</button>`).join('')}</div></section>` : '')
            : `<section><h3>Admin</h3><p class="soft" style="margin:0 0 .4rem;font-size:.88rem">The room creator is admin. Mods: enter the admin code they gave you.</p>
               <form class="row" id="adminform"><input class="field" id="admincode" placeholder="Admin code" style="width:12rem"><button class="btn sm2">Become admin</button></form></section>`}
        </div>
        <aside class="chatbox"><h3>Chat</h3><ul class="chatlog">${chatHtml}</ul>
          <form id="chatform" class="row" style="flex-wrap:nowrap"><input class="field" id="chatin" maxlength="300" placeholder="${s.me.muted ? 'An admin has muted you' : 'Message'}" ${s.me.muted ? 'disabled' : ''} style="flex:1"><button class="btn sm2" ${s.me.muted ? 'disabled' : ''}>Send</button></form></aside>
      </div>`;
    const log = root!.querySelector<HTMLElement>('.chatlog')!;
    if (atBottom) log.scrollTop = log.scrollHeight;
    const inp = root!.querySelector<HTMLInputElement>('#chatin')!;
    inp.value = draft; if (hadFocus) inp.focus();
    if (stageChanged && stg && s.match && (s.match.phase === 'reveal' || s.match.phase === 'pending' && s.match.incoming)) root!.querySelector('.stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  root.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act],[data-view],[data-close]');
    if (!b) return;
    flash = '';
    if (b.dataset.close) { viewing = null; render(false); return; }
    if (b.dataset.view) {
      const r = await fetch(`${api}?view=${encodeURIComponent(b.dataset.view)}`).then((x) => x.json());
      viewing = r.team ? { name: b.dataset.view, team: r.team } : null; render(false); return;
    }
    const a = b.dataset.act!;
    if ((a === 'ban' || a === 'kick') && !(await ask(`${a === 'ban' ? 'Ban' : 'Kick'} ${b.dataset.name}?`, { ok: a === 'ban' ? 'Ban' : 'Kick', danger: true }))) return;
    if (a === 'endfor' && !(await ask(`End ${b.dataset.name}'s battle for both players?`, { ok: 'End battle' }))) return;
    if (a === 'leave' && !(await ask('Leave the lobby? Your team is cleared.', { ok: 'Leave' }))) return;
    (b as HTMLButtonElement).disabled = true;
    await post({ action: a, name: b.dataset.name });
  });
  root.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    if (f.id === 'chatform') { const i = f.querySelector<HTMLInputElement>('#chatin')!; const text = i.value; i.value = ''; await post({ action: 'chat', text }); }
    if (f.id === 'adminform') await post({ action: 'admincode', code: f.querySelector<HTMLInputElement>('#admincode')!.value });
  });
  // timers tick every second without waiting for the server
  setInterval(() => {
    root.querySelectorAll<HTMLElement>('[data-until]').forEach((el) => {
      const left = Number(el.dataset.until) - now();
      el.textContent = el.classList.contains('bigcount') ? String(Math.max(0, Math.ceil(left / 1000))) : mmss(left);
    });
  }, 250);
  // How often to ask the server (each ask costs Worker CPU; 2 s for everyone hit the free-plan limit at the 05 DEC 2026 draw):
  // 1 s during the 5 s countdown, 2 s while a challenge is open, 4 s otherwise, 15 s when the tab is hidden,
  // and slower after failed asks so a busy server isn't hammered.
  let tick = 0, fails = 0, busy = false;
  const every = () => {
    if (document.hidden) return 15;
    if (fails) return Math.min(15, 4 * 2 ** (fails - 1));
    const ph = st?.match?.phase;
    return ph === 'countdown' ? 1 : ph === 'pending' ? 2 : 4;
  };
  const ask = async () => {
    if (busy) return;
    busy = true; tick = 0;
    const ok = await poll();
    fails = ok ? 0 : fails + 1;
    busy = false;
  };
  setInterval(() => { if (++tick >= every()) ask(); }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });
  ask();
}
