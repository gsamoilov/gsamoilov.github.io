// Steam accounts sign in under a placeholder address, <steamid>@steam.samoilov.org. Nothing is ever emailed to it:
// generateLink only creates a token, and that domain has no mail server.
const DOMAIN = '@steam.samoilov.org';
export const steamEmail = (steamid: string) => steamid + DOMAIN;
/** Did this account sign in through Steam? (/study also takes Google and email.) */
export const isSteamEmail = (email?: string | null) => Boolean(email?.endsWith(DOMAIN));

/** Find or create the account of a verified SteamID, with a one-time token to start its session. */
// deno-lint-ignore no-explicit-any
export async function steamUser(admin: any, steamid: string): Promise<{ id: string; token: string }> {
  const email = steamEmail(steamid);
  const create = async () => {
    const { error } = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { provider: 'steam', steamid } });
    if (error && !/already|exists|registered/i.test(error.message)) throw new Error(`createUser: ${error.message}`);
  };
  const link = async () => {
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (error || !data?.user || !data.properties?.hashed_token) throw new Error(`generateLink: ${error?.message ?? 'no token'}`);
    return data;
  };
  await create();
  let l = await link();
  if (!l.user.app_metadata?.steamid) {
    // not made by us: anyone can type this address into an email sign-up, and would keep a password to the account.
    // One with a profile has been used through Steam, so it is never deleted
    const { data: prof, error } = await admin.from('profiles').select('id').eq('id', l.user.id).maybeSingle();
    if (error) throw new Error(`profile check: ${error.message}`);
    if (!prof) {
      const { error: delErr } = await admin.auth.admin.deleteUser(l.user.id);
      if (delErr) throw new Error(`deleteUser: ${delErr.message}`);
      await create();
      l = await link();
    }
  }
  return { id: l.user.id, token: l.properties.hashed_token };
}
