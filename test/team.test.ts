import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTeam, parseTeam, exportTeam, usable } from '../src/lib/team.ts';
import { PRESETS, normalizeRules } from '../src/lib/rules.ts';
import { roll, redraw, pick } from '../src/lib/draw.ts';
import { findMon, letterOf } from '../src/lib/dex.ts';

const alpha = PRESETS.alphabet.rules();
const set = (name: string, item: string, ability: string, moves = ['Protect']) => `${name} @ ${item}\nAbility: ${ability}\nLevel: 50\nTera Type: Normal\n- ${moves.join('\n- ')}`;

test('Iron Paradoxes count under their second word', () => {
  assert.equal(letterOf(findMon('Iron Hands')!), 'H');
  assert.equal(letterOf(findMon('Iron Moth')!), 'M');
  assert.equal(letterOf(findMon('Hydreigon')!), 'H');
  assert.equal(letterOf(findMon('Rotom-Wash')!), 'R');
});

test('legal alphabet team (H + M) passes', () => {
  const team = [
    set('Iron Hands', 'Assault Vest', 'Quark Drive', ['Fake Out', 'Drain Punch']),
    set('Hydreigon', 'Choice Specs', 'Levitate', ['Draco Meteor']),
    set('Metagross', 'Life Orb', 'Clear Body', ['Meteor Mash']),
    set('Milotic', 'Leftovers', 'Competitive', ['Scald']),
    set('Hatterene', 'Focus Sash', 'Magic Bounce', ['Trick Room']),
    set('Mimikyu', 'Sitrus Berry', 'Disguise', ['Play Rough']),
  ].join('\n\n');
  const r = checkTeam(team, alpha, ['H', 'M']);
  assert.deepEqual(r.errors, []);
  assert.equal(r.sets[0].species, 'Iron Hands');
});

test('catches wrong letters, bans, clauses and restricted count', () => {
  const team = [
    set('Iron Hands', 'Leftovers', 'Quark Drive'),
    set('Iron Moth', 'Leftovers', 'Quark Drive'),
    set('Mewtwo', 'Life Orb', 'Pressure'),
    set('Hoopa', 'Choice Scarf', 'Magician'),
    set('Hoopa-Unbound', 'Focus Sash', 'Magician'),
    set('Garchomp', 'Life Orb', 'Rough Skin', ['Double Team']),
  ].join('\n\n');
  const e = checkTeam(team, alpha, ['H', 'M']).errors.join('\n');
  assert.match(e, /Garchomp doesn't start with H or M/);
  assert.match(e, /Mewtwo is banned/);
  assert.match(e, /Double Team is banned/);
  assert.match(e, /Item Clause: Leftovers/);
  assert.match(e, /Species Clause: Hoopa and Hoopa-Unbound/);
  assert.match(e, /Only 2 restricted/);
});

test('DLC paradoxes count toward restricted slots (Iron Crown, Iron Boulder)', () => {
  for (const n of ['Iron Crown', 'Iron Boulder', 'Gouging Fire', 'Raging Bolt', 'Walking Wake', 'Iron Leaves']) assert.equal(findMon(n)!.g, 'P', n);
  const team = [
    set('Iron Crown', 'Booster Energy', 'Quark Drive'),
    set('Tornadus', 'Covert Cloak', 'Prankster'),
    set('Ting-Lu', 'Assault Vest', 'Vessel of Ruin'),
    set('Torkoal', 'Charcoal', 'Drought'),
    set('Clefairy', 'Eviolite', 'Friend Guard'),
    set('Typhlosion-Hisui', 'Choice Scarf', 'Blaze'),
  ].join('\n\n');
  assert.match(checkTeam(team, alpha, ['T', 'C']).errors.join('\n'), /Only 2 restricted/);
});

test('problems are tagged with the slot and box they belong to', () => {
  const team = [
    set('Iron Hands', 'Leftovers', 'Quark Drive'),
    set('Iron Moth', 'Leftovers', 'Quark Drive'),
    set('Garchomp', 'Life Orb', 'Rough Skin', ['Double Team']),
  ].join('\n\n');
  const is = checkTeam(team, alpha, ['H', 'M']).issues;
  const has = (slot: number | null, field: string, re: RegExp, value?: string) => assert.ok(is.some((x) => x.slot === slot && x.field === field && re.test(x.msg) && (value === undefined || x.value === value)), `${slot} ${field} ${re}`);
  has(2, 'species', /doesn't start with/);
  has(2, 'move', /Double Team is banned/, 'Double Team');
  has(0, 'item', /Item Clause/); has(1, 'item', /Item Clause/);
  has(null, 'size', /exactly 6/);
});

test('=Landorus bans only Incarnate', () => {
  const t = (n: string) => checkTeam(set(n, 'Life Orb', n === 'Landorus' ? 'Sheer Force' : 'Intimidate'), alpha, ['L']).errors.join();
  assert.match(t('Landorus'), /banned/);
  assert.doesNotMatch(t('Landorus-Therian'), /banned/);
});

test('name list parses (closed sheet)', () => {
  assert.deepEqual(parseTeam('Pikachu\nCharizard, Venusaur').map((s) => s.species), ['Pikachu', 'Charizard', 'Venusaur']);
});

test('draws: 2 different letters, never X/Y; U+Q offers a redraw that lands elsewhere', () => {
  for (let i = 0; i < 2000; i++) {
    const st = roll(alpha.draw, []);
    assert.equal(new Set(st.drawn).size, 2);
    assert.ok(!st.drawn.includes('X') && !st.drawn.includes('Y'));
    if (st.stage === 'redraw') {
      assert.deepEqual([...st.drawn].sort(), ['Q', 'U']);
      const next = redraw(alpha.draw, st, 'Q', []);
      assert.equal(next.stage, 'done');
      assert.ok(next.kept.includes('U') && !next.kept.includes('Q'));
    } else assert.equal(st.stage, 'done');
  }
  const forced = { drawn: ['U', 'Q'], kept: [], at: '', stage: 'redraw' as const };
  assert.deepEqual(redraw(alpha.draw, forced, null, []).kept, ['U', 'Q']);
});

test('monotype draft: draw 2, keep 1, kept types are gone for others', () => {
  const mono = PRESETS.monotype.rules();
  const taken = mono.draw.pool.filter((t) => t !== 'Fire' && t !== 'Water');
  const st = roll(mono.draw, taken);
  assert.deepEqual([...st.drawn].sort(), ['Fire', 'Water']);
  assert.equal(st.stage, 'pick');
  assert.deepEqual(pick(mono.draw, st, ['Fire'], taken).kept, ['Fire']);
  assert.throws(() => pick(mono.draw, st, ['Fire'], [...taken, 'Fire']), /took that one/);
});

test('names with accents and colons are found (site test 01 DEC 2026)', () => {
  assert.equal(findMon('Flabébé')?.n, findMon('Flabebe')?.n);
  assert.ok(findMon('Flabébé'));
  const list = parseTeam('Type: Null\nIncineroar\nAmoonguss\nRillaboom\nTornadus\nFarigiraf');
  assert.equal(list.length, 6);
  assert.equal(list[0].species, 'Type: Null');
  assert.equal(parseTeam('Incineroar @ Sitrus Berry\nAbility: Intimidate\n- Fake Out')[0].ability, 'Intimidate');
});

test('Floette rules apply only to UU regulations (Grant, 07 DEC 2026)', async () => {
  const { usable } = await import('../src/lib/team.ts');
  const base = PRESETS.alphabet.rules().team;
  const uu = { ...base, reg: 'sm-doublesuu', bans: [] as string[] };
  const other = { ...base, reg: 'sm-doublesou', bans: [] as string[] };
  const eternal = findMon('Floette-Eternal')!, mega = findMon('Floette-Mega')!;
  assert.equal(usable(eternal, uu), false);  // Illegal in Showdown DUU (not in the pool)
  assert.equal(usable(mega, uu), false);     // Mega Floette removed in UU
  assert.equal(usable(mega, other), usable(findMon('Floette')!, other)); // elsewhere it follows the base like any Mega
  const rules = (t: typeof uu) => ({ ...PRESETS.alphabet.rules(), team: t });
  const txt = `Floette @ Floettite\nAbility: Flower Veil\n- Protect`;
  assert.ok(checkTeam(txt, rules(uu), []).errors.some((e) => /Floettite/.test(e)));
  assert.ok(!checkTeam(txt, rules(other), []).errors.some((e) => /Floettite/.test(e)));
});

test('UU Mega differences all have a recorded reason', async () => {
  const { usable, UU_EXCEPTIONS } = await import('../src/lib/team.ts');
  const { mons } = await import('../src/lib/dex.ts');
  const t = { ...PRESETS.alphabet.rules().team, reg: 'sm-doublesuu', bans: [] as string[] };
  const known = new Set(UU_EXCEPTIONS.map((e) => e.name));
  for (const m of mons.filter((x) => /-Mega/.test(x.n))) {
    const b = findMon(m.n.split('-Mega')[0]);
    if (b && usable(m, t) !== usable(b, t)) assert.ok(known.has(m.n), `${m.n} differs from ${b.n} with no entry in UU_EXCEPTIONS`);
  }
});

test('Berry Juice is allowed in LC events only (Grant, 08 DEC 2026)', async () => {
  const { itemInGame, regById } = await import('../src/lib/regs.ts');
  assert.equal(itemInGame('Berry Juice', regById('sm-lc')), true);
  assert.equal(itemInGame('Berry Juice', regById('sm-doubleslc')), true);
  assert.equal(itemInGame('Berry Juice', regById('sm-uu')), false);
});

test('"@ No Item" counts as an item when items are required (Grant, 09 DEC 2026)', () => {
  const rules = structuredClone(PRESETS.alphabet.rules());
  rules.team.bans = []; rules.team.require = { item: true, ability: false, moves: false, tera: false };
  const sets = parseTeam('Pikachu @ No Item\n\nEevee');
  assert.equal(sets[0].noItem, true);
  const issues = checkTeam('Pikachu @ No Item\n\nEevee', rules, []).issues.filter((i) => i.field === 'item');
  assert.equal(issues.some((i) => /Pikachu/.test(i.msg)), false);
  assert.equal(issues.some((i) => /Eevee/.test(i.msg) && /add its item/.test(i.msg)), true);
  assert.match(exportTeam(sets), /Pikachu @ No Item/);
});

test('generalProblems hides names and groups problems', async () => {
  const { generalProblems } = await import('../src/lib/team.ts');
  const out = generalProblems(['Flutter Mane is banned.', 'Pikachu: add its item.', 'Eevee: add its item.', 'Gengar: Baton Pass is banned.', 'Item Clause: Leftovers is held twice.'], { banMoves: ['Baton Pass'] });
  assert.deepEqual(out, ['Banned Pokémon', 'Missing item (×2)', 'Banned move', 'Item Clause (same item twice)']);
  assert.ok(!out.join(' ').match(/Flutter|Pikachu|Baton|Leftovers/));
});

test('host "Also allowed" list lets a Pokémon outside the regulation in', async () => {
  const { usable } = await import('../src/lib/team.ts');
  const { findMon } = await import('../src/lib/dex.ts');
  const t: any = structuredClone(PRESETS.alphabet.rules()).team;
  t.reg = 'sm-lc';
  const staryu = findMon('Staryu')!;
  assert.equal(usable(staryu, { ...t, allow: [] }), false);
  assert.equal(usable(staryu, { ...t, allow: ['Staryu'] }), true);
  assert.equal(usable(staryu, { ...t, allow: ['Staryu'], bans: ['Staryu'] }), false);
});

test('color draws: Pokédex color by form, shiny color when the host picks shiny', () => {
  const col = (e: string) => /in the Pokédex|when shiny\), not|when shiny, not/.test(e);
  const r = PRESETS.colors.rules();
  assert.ok(!checkTeam('Charizard', { ...r, team: { ...r.team, size: 1 } }, ['Red']).errors.some(col));
  assert.ok(checkTeam('Charizard', { ...r, team: { ...r.team, size: 1 } }, ['Black']).errors.some(col));
  const s = PRESETS.shinycolors.rules();
  assert.ok(!checkTeam('Charizard', { ...s, team: { ...s.team, size: 1 } }, ['Black']).errors.some(col));
  assert.ok(checkTeam('Charizard', { ...s, team: { ...s.team, size: 1 } }, ['Red']).errors.some((e) => /when shiny/.test(e)));
});

test('Multi Battles: each player submits 4 (8 per side), whatever was saved', () => {
  const r = normalizeRules({ ...PRESETS.vgc.rules(), style: 'multi', bring: '6p4' });
  assert.equal(r.bring, '4e'); assert.equal(r.team.size, 4); assert.match(r.format, /4 each/);
  assert.ok(checkTeam('Pikachu\nCharizard\nVenusaur\nBlastoise\nGengar', r, []).errors.some((e) => /exactly 4/.test(e)));
  const back = normalizeRules({ ...r, style: 'vgc' }); assert.equal(back.bring, '6p4');
});

test('color draws: "either" mode accepts the Pokédex or the shiny color', () => {
  const col = (e: string) => /in the Pokédex|when shiny\), not|when shiny, not/.test(e);
  const b = PRESETS.bothcolors.rules();
  const r1 = { ...b, team: { ...b.team, size: 1 } };
  assert.ok(!checkTeam('Charizard', r1, ['Red']).errors.some(col));   // Pokédex color
  assert.ok(!checkTeam('Charizard', r1, ['Black']).errors.some(col)); // shiny color
  assert.ok(checkTeam('Charizard', r1, ['Blue']).errors.some(col));
});

test('shiny color draws: Pokémon that fit only by their shiny color must be marked shiny', () => {
  const sh = (e: string) => /only when shiny/.test(e);
  const s = PRESETS.shinycolors.rules(); const rs = { ...s, team: { ...s.team, size: 1, require: { item: false, ability: false, moves: false, tera: false } } };
  assert.ok(checkTeam('Charizard', rs, ['Black']).errors.some(sh));
  assert.ok(!checkTeam('Charizard\nShiny: Yes', rs, ['Black']).errors.some(sh));
  const b = PRESETS.bothcolors.rules(); const rb = { ...b, team: { ...b.team, size: 1, require: { item: false, ability: false, moves: false, tera: false } } };
  assert.ok(!checkTeam('Charizard', rb, ['Red']).errors.some(sh));   // fits by its Pokédex color
  assert.ok(checkTeam('Charizard', rb, ['Black']).errors.some(sh));  // fits only when shiny
  assert.ok(!checkTeam('Charizard\nShiny: Yes', rb, ['Black']).errors.some(sh));
});

test('custom colors: the host can change a Pokémon\'s normal or shiny color for the event', () => {
  const col = (e: string) => /in the Pokédex|in this event|when shiny, not/.test(e);
  const r = PRESETS.colors.rules(); r.team.size = 1; r.draw.colorOverrides = { Charizard: { c: 'Blue' } };
  assert.ok(!checkTeam('Charizard', r, ['Blue']).errors.some(col));
  assert.ok(checkTeam('Charizard', r, ['Red']).errors.some(col));
  const s = PRESETS.shinycolors.rules(); s.team.size = 1; s.draw.colorOverrides = { Charizard: { s: 'Green' } };
  assert.ok(!checkTeam('Charizard\nShiny: Yes', s, ['Green']).errors.some(col));
});

test('a Mega whose stone is banned is refused everywhere (ARdex list and submission agree, 23 DEC 2026)', async () => {
  const { applyReg, regById } = await import('../src/lib/regs.ts');
  const { defaultRules } = await import('../src/lib/rules.ts');
  const { findMon } = await import('../src/lib/dex.ts');
  const r = applyReg(defaultRules(), regById('nd-ru')!) as any;
  assert.equal(usable(findMon('Blastoise-Mega')!, r.team), false);
  assert.equal(usable(findMon('Blastoise')!, r.team), true);
  assert.ok(checkTeam('Blastoise @ Blastoisinite', r, []).issues.some((i) => i.field === 'item'));
  const h = applyReg(defaultRules(), regById('nd-ru')!) as any; h.team.bans.push('Beedrill-Mega');
  assert.ok(checkTeam('Beedrill @ Beedrillite', h, []).issues.some((i) => /Beedrill-Mega isn't allowed/.test(i.msg)));
  assert.ok(!checkTeam('Beedrill @ Beedrillite', r, []).issues.some((i) => i.field === 'item' || i.field === 'species'));
});

test('a Pokémon locked out by banned abilities, items or moves is refused in ARdex and on submission (25 DEC 2026)', async () => {
  const { applyReg, regById } = await import('../src/lib/regs.ts');
  const { defaultRules } = await import('../src/lib/rules.ts');
  const r = applyReg(defaultRules(), regById('nd-ru')!) as any; // Shadow Tag banned
  assert.equal(usable(findMon('Gengar-Mega')!, r.team), false);
  assert.ok(checkTeam('Gengar @ Gengarite', r, []).issues.some((i) => i.field === 'item' && /Gengar-Mega/.test(i.msg)));
  const u = applyReg(defaultRules(), regById('sm-ubers')!) as any;
  assert.equal(usable(findMon('Zacian-Crowned')!, u.team), true);
  u.team.banItems.push('Rusted Sword'); u.team.banMoves.push('Secret Sword');
  assert.equal(usable(findMon('Zacian-Crowned')!, u.team), false);
  assert.equal(usable(findMon('Zacian')!, u.team), true);
  assert.ok(checkTeam('Zacian-Crowned', u, []).issues.some((i) => /Rusted Sword is banned/.test(i.msg)));
  if (findMon('Keldeo-Resolute')) assert.equal(usable(findMon('Keldeo-Resolute')!, u.team), false);
});
