// PokéPaste support: a team box can hold a pokepast.es link instead of the Showdown text.

const LINK = /^\s*(?:https?:\/\/)?(?:www\.)?pokepast\.es\/([a-f0-9]{8,32})(?:\/[a-z]*)?\s*$/i;

/** The paste id if the text is just a PokéPaste link, else null. */
export const pasteId = (text: string) => text.match(LINK)?.[1] ?? null;

/**
 * Returns the team text: the input itself, or the paste fetched from pokepast.es when the input is a link.
 * Throws a readable error if the paste can't be loaded.
 */
export async function resolveTeamText(text: string, fetcher: typeof fetch = fetch): Promise<{ text: string; source: string | null }> {
  const id = pasteId(text);
  if (!id) return { text, source: null };
  let res: Response;
  try {
    res = await fetcher(`https://pokepast.es/${id}/json`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error("Couldn't reach pokepast.es. Try again, or paste the team text instead.");
  }
  if (!res.ok) throw new Error(res.status === 404 ? "That PokéPaste link doesn't exist." : `pokepast.es answered ${res.status}. Paste the team text instead.`);
  const data = (await res.json().catch(() => null)) as { paste?: string } | null;
  const paste = data?.paste?.replace(/\r/g, '').trim();
  if (!paste) throw new Error('That PokéPaste is empty.');
  return { text: paste.slice(0, 8000), source: `https://pokepast.es/${id}` };
}
