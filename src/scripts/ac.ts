// Themed autocomplete instead of the browser's <datalist> popup. Ported from ARdex (aeronregion-dex/src/lib/ac.ts),
// plus a small icon per row (box icon / item sprite). Keep the two in step when one changes.
export type AcItem = { label: string; sub?: string; type?: string; icon?: string; fb?: string; value?: string };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export function autocomplete(input: HTMLInputElement, getItems: () => AcItem[], onPick: (item: AcItem) => void, max = 12) {
  input.removeAttribute('list');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('role', 'combobox');
  const box = document.createElement('div');
  box.className = 'ac'; box.hidden = true; box.setAttribute('role', 'listbox');
  input.parentElement!.style.position ||= 'relative';
  input.insertAdjacentElement('afterend', box);
  let shown: AcItem[] = [], active = -1;
  const place = () => {
    box.style.left = input.offsetLeft + 'px'; box.style.top = input.offsetTop + input.offsetHeight + 'px';
    const room = document.documentElement.clientWidth - input.getBoundingClientRect().left - 8;
    box.style.width = Math.min(Math.max(input.offsetWidth, 300), Math.max(room, input.offsetWidth)) + 'px';
  };
  const render = () => {
    box.innerHTML = shown.map((it, i) => `<div class="ac-row${i === active ? ' on' : ''}" role="option" data-i="${i}">` +
      (it.icon !== undefined ? `<span class="ac-i">${it.icon ? `<img src="${esc(it.icon)}" alt="" loading="lazy"${it.fb ? ` onerror="this.onerror=null;this.src='${esc(it.fb)}';this.classList.add('art')"` : ` onerror="this.style.visibility='hidden'"`}>` : ''}</span>` : '') +
      `<span class="ac-l">${esc(it.label)}</span>` +
      (it.sub ? `<span class="ac-s">${esc(it.sub)}</span>` : '') +
      (it.type ? (it.type.includes('/')
        ? `<span class="ac-ts">${it.type.split('/').map((t) => `<span class="ac-t sym" data-type="${t}" title="${t}">${t}</span>`).join('')}</span>`
        : `<span class="ac-ts"><span class="ac-t" data-type="${it.type}">${it.type}</span></span>`) : '') +
      `</div>`).join('');
    box.hidden = shown.length === 0; place();
    box.querySelector('.ac-row.on')?.scrollIntoView({ block: 'nearest' });
  };
  const update = () => {
    const items = getItems();
    const q = input.value.trim().toLowerCase();
    if (!q) { shown = []; active = -1; render(); return; }
    const starts = items.filter((it) => it.label.toLowerCase().startsWith(q));
    const has = items.filter((it) => !it.label.toLowerCase().startsWith(q) && it.label.toLowerCase().includes(q));
    shown = [...starts, ...has].slice(0, max); active = shown.length ? 0 : -1; render();
  };
  const pick = (i: number) => { const it = shown[i]; if (!it) return; input.value = ''; shown = []; render(); onPick(it); };
  input.addEventListener('input', update);
  input.addEventListener('focus', () => { if (input.value) update(); });
  input.addEventListener('keydown', (e) => {
    if (box.hidden) { if (e.key === 'Enter') e.preventDefault(); return; }
    if (e.key === 'ArrowDown') { active = (active + 1) % shown.length; render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = (active - 1 + shown.length) % shown.length; render(); e.preventDefault(); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') { shown = []; render(); }
  });
  box.addEventListener('mousedown', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ac-row'); if (!row) return;
    e.preventDefault();
    if (e.button === 0) pick(+row.dataset.i!);
  });
  input.addEventListener('blur', () => setTimeout(() => { shown = []; render(); }, 120));
}
