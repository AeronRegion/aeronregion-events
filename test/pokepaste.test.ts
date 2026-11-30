import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pasteId, resolveTeamText } from '../src/lib/pokepaste.ts';

test('recognizes PokéPaste links only', () => {
  assert.equal(pasteId('https://pokepast.es/5c46f9ec443664cb'), '5c46f9ec443664cb');
  assert.equal(pasteId('  pokepast.es/5c46f9ec443664cb/raw \n'), '5c46f9ec443664cb');
  assert.equal(pasteId('Pikachu @ Light Ball'), null);
  assert.equal(pasteId('https://example.com/5c46f9ec443664cb'), null);
});

test('fetches the paste JSON for a link, passes text through', async () => {
  const fake = (async (url: string) => {
    assert.equal(url, 'https://pokepast.es/abcdef12/json');
    return new Response(JSON.stringify({ title: 't', paste: 'Pikachu @ Light Ball\r\n- Thunderbolt' }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await resolveTeamText('https://pokepast.es/abcdef12', fake);
  assert.equal(r.text, 'Pikachu @ Light Ball\n- Thunderbolt');
  assert.equal(r.source, 'https://pokepast.es/abcdef12');
  assert.deepEqual(await resolveTeamText('Pikachu', fake), { text: 'Pikachu', source: null });
  const missing = (async () => new Response('nope', { status: 404 })) as unknown as typeof fetch;
  await assert.rejects(resolveTeamText('pokepast.es/abcdef12', missing), /doesn't exist/);
});
