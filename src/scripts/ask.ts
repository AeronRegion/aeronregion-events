// In-site confirm / message / question box (Grant, 19 DEC 2026: "remove literally all of these browser prompted ones").
// Never use the browser's confirm(), alert() or prompt() (they make him wait ~5 s before he can click) or beforeunload warnings.
//   Forms: <form data-confirm="Remove this player?" data-ok="Remove" data-danger> (or the same attributes on the submit button).
//          data-ask-input="why" adds a text box to the box; its text goes into the form's field named "why".
//   Scripts: if (!(await ask('Kick Sam?', { ok: 'Kick', danger: true }))) return;   await tell('Could not save');
export type AskOpts = { ok?: string; cancel?: string | null; danger?: boolean; input?: string; placeholder?: string };

let box: HTMLDialogElement | null = null;
function build(): HTMLDialogElement {
  if (box) return box;
  box = document.createElement('dialog');
  box.className = 'askd';
  box.innerHTML = '<form method="dialog"><p class="askm"></p><input class="field aski" maxlength="300" hidden><div class="askb"><button type="button" class="btn askn">Cancel</button><button value="ok" class="btn primary asky">OK</button></div></form>';
  document.body.append(box);
  box.addEventListener('click', (e) => { // click outside the box = cancel (padding inside it doesn't count)
    const r = box!.getBoundingClientRect();
    if (e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) box!.close('');
  });
  box.querySelector('.askn')!.addEventListener('click', () => box!.close(''));
  return box;
}

/** Shows the box; resolves true/false, or the typed text (null = cancelled) when opts.input is set. */
export function ask(msg: string, o: AskOpts = {}): Promise<boolean | string | null> {
  const d = build();
  const m = d.querySelector<HTMLElement>('.askm')!, inp = d.querySelector<HTMLInputElement>('.aski')!, y = d.querySelector<HTMLButtonElement>('.asky')!, n = d.querySelector<HTMLButtonElement>('.askn')!;
  m.textContent = msg;
  y.textContent = o.ok ?? 'OK';
  y.classList.toggle('danger', !!o.danger); y.classList.toggle('primary', !o.danger);
  n.hidden = o.cancel === null; n.textContent = o.cancel ?? 'Cancel';
  inp.hidden = o.input === undefined; inp.value = ''; inp.placeholder = o.placeholder ?? '';
  if (o.input !== undefined) inp.setAttribute('aria-label', o.input);
  d.returnValue = '';
  d.showModal();
  (o.input !== undefined ? inp : y).focus();
  return new Promise((res) => d.addEventListener('close', () => {
    const ok = d.returnValue === 'ok';
    res(o.input !== undefined ? (ok ? inp.value.trim() : null) : ok);
  }, { once: true }));
}
/** A message with one OK button (in place of alert()). */
export const tell = (msg: string) => ask(msg, { cancel: null }).then(() => undefined);

// Forms and submit buttons with data-confirm ask first; once approved the form submits as usual (same submit button).
const approved = new WeakSet<HTMLFormElement>();
document.addEventListener('submit', async (e) => {
  const f = e.target as HTMLFormElement, sub = (e as SubmitEvent).submitter as HTMLButtonElement | null;
  const el = sub?.dataset.confirm ? sub : f.dataset.confirm ? f : null;
  if (!el || f.method === 'dialog') return;
  if (approved.has(f)) { approved.delete(f); return; }
  e.preventDefault(); e.stopImmediatePropagation();
  const field = el.dataset.askInput;
  const r = await ask(el.dataset.confirm!, { ok: el.dataset.ok, danger: el.dataset.danger !== undefined, input: field ? el.dataset.askLabel ?? '' : undefined, placeholder: el.dataset.askPlaceholder });
  if (r === false || r === null) return;
  if (field && typeof r === 'string') { const i = f.elements.namedItem(field) as HTMLInputElement | null; if (i) i.value = r; }
  approved.add(f);
  f.requestSubmit(sub ?? undefined);
}, true);

declare global { interface Window { ask: typeof ask; tell: typeof tell } }
window.ask = ask; window.tell = tell;
