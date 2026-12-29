import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTeam, usable } from '../src/lib/team.ts';
import { defaultRules, describe } from '../src/lib/rules.ts';
import { regById, applyReg } from '../src/lib/regs.ts';
import { findMon, MEGA_STONES } from '../src/lib/dex.ts';
const usableStones = () => MEGA_STONES.slice(0, 80);

const rules = (id: string) => applyReg(defaultRules(), regById(id)!);
const set = (name: string, item: string, ability: string, moves = ['Protect']) => `${name} @ ${item}\nAbility: ${ability}\n- ${moves.join('\n- ')}`;
const six = (sets: string[]) => sets.join('\n\n');

test('Little Cup: unevolved Pokémon only, its own bans, Level 5', () => {
  const r = rules('sm-lc');
  assert.equal(r.team.level, 5);
  assert.equal(r.style, 'singles');
  assert.ok(usable(findMon('Mudbray')!, r.team));
  assert.ok(!usable(findMon('Mudsdale')!, r.team), 'evolved Pokémon are out');
  assert.ok(!usable(findMon('Dunsparce')!, r.team), 'Dunsparce is banned in LC');
  assert.ok(!usable(findMon('Pikachu')!, r.team), 'middle stages are out');
  const team = six([set('Mudbray', 'Eviolite', 'Stamina', ['Earthquake']), set('Gastly', 'Focus Sash', 'Levitate', ['Shadow Ball']), set('Snivy', 'Berry Juice', 'Contrary', ['Leaf Storm']),
    set('Foongus', 'Eviolite', 'Regenerator', ['Spore']), set('Mareanie', 'Choice Scarf', 'Regenerator', ['Toxic']), set('Chinchou', 'Life Orb', 'Volt Absorb', ['Scald'])]);
  const c = checkTeam(team, r, []);
  assert.ok(c.errors.some((e) => /Gastly is banned/.test(e)));
  assert.ok(c.errors.some((e) => /Snivy is banned/.test(e)));
  assert.ok(c.errors.some((e) => /Sticky Web|Mudbray/.test(e)) === false);
});

test('Reg H bans Paradox and Legendary Pokémon, allows the rest', () => {
  const r = rules('reg-h');
  assert.equal(r.bring, '6p4');
  assert.equal(r.team.restrictedMax, -1);
  for (const n of ['Flutter Mane', 'Iron Hands', 'Raging Bolt', 'Chien-Pao', 'Ogerpon', 'Koraidon']) assert.ok(!usable(findMon(n)!, r.team), n);
  for (const n of ['Incineroar', 'Ursaluna-Bloodmoon', 'Archaludon', 'Sinistcha']) assert.ok(usable(findMon(n)!, r.team), n);
});

test('Reg A: Paldea Pokédex only', () => {
  const r = rules('reg-a');
  assert.ok(usable(findMon('Garchomp')!, r.team));
  assert.ok(!usable(findMon('Incineroar')!, r.team), 'not in the Paldea Pokédex');
});

test('Reg G: one restricted Pokémon', () => {
  const r = rules('reg-g');
  assert.equal(r.team.restrictedMax, 1);
  const team = six([set('Miraidon', 'Choice Specs', 'Hadron Engine'), set('Koraidon', 'Life Orb', 'Orichalcum Pulse'), set('Incineroar', 'Sitrus Berry', 'Intimidate'),
    set('Amoonguss', 'Rocky Helmet', 'Regenerator'), set('Farigiraf', 'Throat Spray', 'Armor Tail'), set('Ursaluna', 'Flame Orb', 'Guts')]);
  assert.ok(checkTeam(team, r, []).errors.some((e) => /Only 1 restricted/.test(e)));
  assert.ok(describe(r).some(([k, v]) => k === 'Regulation' && /Regulation G/.test(v)));
});

test('Champions: items that are not in the game, Mega Stones above the tier', () => {
  const ma = rules('reg-m-a');
  const c = checkTeam(set('Incineroar', 'Assault Vest', 'Intimidate'), ma, []);
  assert.ok(c.errors.some((e) => /Assault Vest isn't in Pokémon Champions/.test(e)), 'Assault Vest came later');
  const ou = rules('ch-ou');
  assert.ok(ou.team.banItems.includes('Gengarite'), 'Mega Gengar is Uber in Champions OU');
});

test('removing a ban lets the Pokémon back in (pool stays)', () => {
  const r = rules('reg-h');
  r.team.bans = r.team.bans.filter((b) => b !== 'Flutter Mane');
  assert.ok(usable(findMon('Flutter Mane')!, r.team));
});

test('No regulation (Cobbleverse events): a Mega is usable whenever its base is', () => {
  const t = defaultRules().team;
  assert.ok(usable(findMon('Garchomp-Mega')!, t));
  assert.ok(usable(findMon('Charizard-Mega-X')!, t));
  assert.ok(usable(findMon('Tatsugiri-Curly-Mega')!, t), 'form-named Megas find their base');
  assert.ok(usable(findMon('Garchomp')!, { ...t, bans: ['=Garchomp-Mega'] }) && !usable(findMon('Garchomp-Mega')!, { ...t, bans: ['=Garchomp-Mega'] }), 'an exact Mega ban leaves the base');
  const banned = { ...t, bans: ['Garchomp'] };
  assert.ok(!usable(findMon('Garchomp-Mega')!, banned), 'banning the species bans its Mega');
  assert.ok(!usable(findMon('Kyogre-Primal')!, t), 'Primal forms stay battle-only');
});

test('Megas of allowed Pokémon and their stones pass in a Smogon tier too', () => {
  const r = rules('sm-doublesuu');
  assert.ok(usable(findMon('Venusaur-Mega')!, r.team) === usable(findMon('Venusaur')!, r.team));
  const banned = r.team.bans.find((b) => findMon(b.replace(/^=/, ''))) ?? '';
  const base = findMon(banned.replace(/^=/, ''));
  if (base && !/-/.test(base.n)) assert.ok(!usable(findMon(base.n + '-Mega') ?? base, r.team), 'banned bases keep their Megas out');
});

test('Megas follow their base Pokémon in every regulation (Heatran allowed -> Mega Heatran allowed)', () => {
  const r = rules('reg-g');
  assert.ok(usable(findMon('Heatran')!, r.team));
  assert.ok(usable(findMon('Heatran-Mega')!, r.team));
  assert.ok(!usable(findMon('Mewtwo-Mega-X')!, rules('reg-h').team), 'banned base keeps its Mega out');
  const c = checkTeam(set('Heatran', 'Heatranite', 'Flash Fire', ['Magma Storm']), r, []);
  assert.ok(!c.errors.some((e) => /Heatranite/.test(e)), c.errors.join('; '));
  r.team.banItems.push('Heatranite');
  assert.ok(checkTeam(set('Heatran', 'Heatranite', 'Flash Fire', ['Magma Storm']), r, []).errors.some((e) => /Heatranite is banned/.test(e)));
});

test('UU events refuse only Mega Latios, Mega Latias and Mega Floette; other Megas follow their base', () => {
  for (const id of ['sm-uu', 'sm-doublesuu']) {
    const r = rules(id);
    assert.ok(!usable(findMon('Floette-Mega')!, r.team), id);
    assert.ok(checkTeam(set('Floette-Eternal', 'Floettite', 'Flower Veil', ['Light of Ruin']), r, []).errors.some((e) => /Floettite isn't allowed/.test(e)), id);
  }
  const r = rules('sm-doublesuu');
  assert.ok(!usable(findMon('Latios-Mega')!, r.team), 'Mega Latios refused (Grant, 08 DEC 2026)');
  assert.ok(!usable(findMon('Latias-Mega')!, r.team), 'Mega Latias refused (Grant, 10 DEC 2026)');
  assert.ok(checkTeam(set('Latias', 'Latiasite', 'Levitate', ['Protect']), r, []).errors.some((e) => /Latiasite isn't allowed/.test(e)), 'Latiasite refused');
  assert.ok(checkTeam(set('Latios', 'Latiosite', 'Levitate', ['Protect']), r, []).errors.some((e) => /Latiosite isn't allowed/.test(e)), 'Latiosite refused');
  assert.ok(!checkTeam(set('Latios', 'Sitrus Berry', 'Levitate', ['Protect']), r, []).errors.some((e) => /Latios/.test(e)), 'plain Latios still fine');
  // every other Mega follows its base again (the 07 DEC National Dex rule is gone)
  for (const [mega, base, stone, ab] of [['Scizor-Mega', 'Scizor', 'Scizorite', 'Technician'], ['Charizard-Mega-Y', 'Charizard', 'Charizardite Y', 'Blaze'], ['Metagross-Mega', 'Metagross', 'Metagrossite', 'Clear Body'], ['Garchomp-Mega', 'Garchomp', 'Garchompite', 'Rough Skin']] as const) {
    assert.ok(usable(findMon(mega)!, r.team), `${mega} allowed`);
    const c = checkTeam(set(base, stone, ab, ['Protect']), r, []);
    assert.ok(!c.errors.some((e) => !/exactly 6/.test(e)), `${base} @ ${stone}: ${c.errors.join('; ')}`);
  }
  assert.ok(!usable(findMon('Tyranitar-Mega')!, r.team) && !usable(findMon('Tyranitar')!, r.team), 'banned base keeps its Mega out');
  for (const mega of ['Venusaur-Mega', 'Slowbro-Mega', 'Sableye-Mega', 'Heracross-Mega']) assert.ok(usable(findMon(mega)!, rules('sm-doublesuu').team), `${mega} allowed in UU`);
  assert.ok(usable(findMon('Gengar-Mega')!, rules('sm-ubers').team), 'Gengar-Mega unchanged outside UU (Ubers allows Shadow Tag)');
  assert.ok(!usable(findMon('Gengar-Mega')!, rules('sm-doublesou').team), 'Gengar-Mega out where Shadow Tag, its only ability, is banned (25 DEC 2026)');
  const o = rules('sm-ou');
  assert.ok(!checkTeam(set('Floette', 'Floettite', 'Flower Veil', ['Light of Ruin']), o, []).errors.some((e) => /Floettite isn't allowed/.test(e)), 'other events are untouched');
});

test('Floette is allowed in UU but Eternal Flower Floette is not (illegal in Showdown DUU)', () => {
  for (const id of ['sm-uu', 'sm-doublesuu']) {
    assert.ok(usable(findMon('Floette')!, rules(id).team), id);
    assert.ok(!usable(findMon('Floette-Eternal')!, rules(id).team), id);
  }
  const c = checkTeam(set('Floette-Eternal', 'Sitrus Berry', 'Flower Veil', ['Moonblast']), rules('sm-doublesuu'), []);
  assert.ok(c.errors.some((e) => /Floette-Eternal isn't allowed/.test(e)), c.errors.join('; '));
  assert.ok(!checkTeam(set('Floette', 'Sitrus Berry', 'Flower Veil', ['Moonblast']), rules('sm-doublesuu'), []).errors.some((e) => /Floette/.test(e) && /allowed|banned/.test(e)));
});

test('UU events also allow older Pokémon Smogon rates UU or lower (event rule, not the regulation)', () => {
  for (const id of ['sm-uu', 'sm-doublesuu']) {
    const t = rules(id).team;
    for (const n of ['Pidgeot', 'Machamp', 'Tangela', 'Cubone', 'Pidgeot-Mega', 'Absol-Mega', 'Alakazam-Mega', 'Lopunny-Mega']) assert.ok(usable(findMon(n)!, t), `${n} allowed in ${id}`);
    for (const n of ['Ferrothorn', 'Tapu Koko', 'Kartana', 'Xerneas', 'Genesect', 'Palafin']) assert.ok(!usable(findMon(n)!, t), `${n} still out of ${id}`);
  }
  assert.ok(!usable(findMon('Machamp')!, rules('sm-doublesou').team), 'Doubles OU is unchanged');
  assert.ok(!usable(findMon('Machamp')!, rules('sm-ou').team), 'OU is unchanged');
  assert.ok(!checkTeam(set('Machamp', 'Sitrus Berry', 'Guts', ['Close Combat']), rules('sm-doublesuu'), []).errors.some((e) => /Machamp/.test(e) && /allowed|banned/.test(e)));
  assert.ok(!usable(findMon('Machamp')!, { ...rules('sm-doublesuu').team, bans: ['Machamp'] }), 'hosts can still ban one');
});

test('UU events allow battle and cosmetic forms when their base is, except Palafin and Eternal Flower Floette', () => {
  for (const id of ['sm-uu', 'sm-doublesuu']) {
    const t = rules(id).team;
    for (const n of ['Aegislash-Blade', 'Darmanitan-Zen', 'Wishiwashi-School', 'Minior-Meteor', 'Pikachu-Libre', 'Greninja-Ash']) assert.ok(usable(findMon(n)!, t), `${n} allowed in ${id}`);
    for (const n of ['Palafin', 'Palafin-Hero', 'Floette-Eternal', 'Eternatus-Eternamax']) assert.ok(!usable(findMon(n)!, t), `${n} out of ${id}`);
    assert.ok(!usable(findMon('Aegislash-Blade')!, { ...t, bans: ['Aegislash'] }), 'banning the base bans the form');
  }
  assert.ok(!usable(findMon('Aegislash-Blade')!, rules('sm-doublesou').team), 'other formats unchanged');
});

test('Palafin is refused in UU events at submission too (audit 08 DEC 2026)', () => {
  const r = rules('sm-doublesuu');
  for (const n of ['Palafin', 'Palafin-Hero']) {
    const c = checkTeam(set(n, 'Mystic Water', 'Zero to Hero', ['Jet Punch']), r, []);
    assert.ok(c.errors.some((e) => new RegExp(`${n} isn't allowed`).test(e)), `${n}: ${c.errors.join('; ')}`);
  }
  assert.ok(!checkTeam(set('Palafin', 'Mystic Water', 'Zero to Hero', ['Jet Punch']), rules('sm-doublesou'), []).errors.some((e) => /Palafin isn't allowed/.test(e)), 'other regulations untouched');
});

test('ARdex labels: event bans say Banned, regulation refusals do not', async () => {
  const { hostBans, bannedByEvent } = await import('../src/lib/team.ts');
  const r = rules('sm-doublesuu'); r.team.bans.push('Shuckle', 'Glastrier', 'Spectrier', 'Iron Bundle');
  const hb = hostBans(r.team);
  assert.deepEqual(hb, ['Shuckle', 'Glastrier', 'Spectrier', 'Iron Bundle']);
  for (const n of ['Latios-Mega', 'Latias-Mega', 'Floette-Mega', 'Palafin', 'Iron Bundle', 'Glastrier']) assert.ok(bannedByEvent(findMon(n)!, r.team, hb), n);
  for (const n of ['Incineroar', 'Tyranitar', 'Tyranitar-Mega', 'Floette-Eternal']) assert.ok(!bannedByEvent(findMon(n)!, r.team, hb), n);
});

test('Statmons: every Pokémon must share one base stat over 100 (Grant, 28 DEC 2026)', async () => {
  const { normalizeRules, generalProblems } = await Promise.all([import('../src/lib/rules.ts'), import('../src/lib/team.ts')]).then(([a, b]) => ({ ...a, ...b }));
  const r = rules('sd-gen9statmons'); r.team.require = { item: false, ability: false, moves: false, tera: false };
  assert.equal(r.team.statOver, 100);
  const old: any = structuredClone(r); delete old.team.statOver;
  assert.equal(normalizeRules(old).team.statOver, 100, 'events made before the setting get it');
  old.team.statOver = null; assert.equal(normalizeRules(old).team.statOver, null, 'a host can turn it off');
  assert.equal(normalizeRules({ team: { reg: 'sm-ou' } }).team.statOver, null);
  const stat = (names: string[]) => checkTeam(names.join('\n\n'), r, []).errors.filter((e) => /base stat/.test(e));
  assert.deepEqual(stat(['Slaking', 'Regigigas', 'Haxorus', 'Dragonite', 'Garchomp', 'Tyranitar']), []);
  const bad = stat(['Slaking', 'Regigigas', 'Haxorus', 'Dragonite', 'Garchomp', 'Blissey']);
  assert.deepEqual(bad, ['All Pokémon must share one base stat over 100. Closest is Attack, but Blissey has 10.']);
  assert.deepEqual(generalProblems(bad), ['Base stat rule (not all share a stat)']);
  assert.deepEqual(stat(['Slaking', 'Pikachu']), ['Pikachu has no base stat over 100.']);
  // exactly 100 is not over 100
  assert.ok(!usable(findMon('Mew')!, r.team));
  assert.ok(usable(findMon('Slaking')!, r.team) && !usable(findMon('Pikachu')!, r.team));
  // Megas count before and after: Mawile (85 Atk) stays out although Mega Mawile has 105
  assert.ok(!usable(findMon('Mawile-Mega')!, r.team));
});

test('Base stat rule: a Mega is judged with the exact form that Mega Evolves', () => {
  const r = defaultRules(); r.team.statOver = 100; r.team.require = { item: false, ability: false, moves: false, tera: false };
  const errs = (x: string) => checkTeam(x, r, []).errors.filter((e) => !/exactly/.test(e));
  assert.deepEqual(errs('Floette-Eternal @ Floettite'), []);
  assert.ok(errs('Mawile @ Mawilite').length, 'Mawile itself has no stat over 100');
});

test('Gimmicks: Yes / No on every event (Grant, 29 DEC 2026)', async () => {
  const { normalizeRules, formGimmicks, PRESETS } = await import('../src/lib/rules.ts');
  assert.deepEqual(rules('sm-ou').team.gimmicks, { mega: true, tera: true, dynamax: false });
  assert.equal(rules('nd-ru').team.gimmicks.tera, false, 'Terastal Clause');
  assert.equal(rules('reg-m-d').team.gimmicks.tera, false, 'Champions has no Tera');
  assert.equal(rules('sd-gen8vgc2022').team.gimmicks.dynamax, true);
  assert.equal(rules('sd-gen8ou').team.gimmicks.dynamax, false, 'Dynamax Clause');
  assert.deepEqual(PRESETS.vgc.rules().team.gimmicks, { mega: true, tera: true, dynamax: false });
  // events saved before the setting: from the regulation, else unknown (not listed)
  const old = (team: any) => normalizeRules({ team }).team.gimmicks;
  assert.deepEqual(old({ reg: 'sd-gen9statmons' }), { mega: true, tera: true, dynamax: false });
  assert.deepEqual(old({ bans: [] }), { mega: true, tera: null, dynamax: null });
  const most = usableStones();
  assert.equal(old({ banItems: most }).mega, null, 'stones banned by hand stay a ban list, not an enforced No');
  assert.equal(formGimmicks((k) => (k === 'g_tera' ? 'no' : undefined), { mega: true, tera: true, dynamax: null }).tera, false);
  // Mega No refuses the stone; Tera No drops the Tera line and never asks for one
  const r = rules('sm-ou'); r.team.gimmicks = { mega: false, tera: false, dynamax: false }; r.team.require = { item: false, ability: false, moves: false, tera: true };
  const c = checkTeam('Heatran @ Heatranite\nTera Type: Grass\n\nGarchomp @ Leftovers\nTera Type: Fire', r, []);
  assert.ok(c.errors.some((e) => /Heatranite isn't allowed \(Mega Evolution is off/.test(e)), c.errors.join('; '));
  assert.ok(!c.errors.some((e) => /Tera/.test(e)) && c.sets.every((s) => !s.tera));
  assert.ok(!usable(findMon('Heatran-Mega')!, r.team) && usable(findMon('Heatran')!, r.team));
});
