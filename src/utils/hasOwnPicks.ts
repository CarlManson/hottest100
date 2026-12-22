import { supabase } from '../lib/supabase';

/**
 * Does any mate the signed-in login added have a pick yet? Asks the database rather than the loaded
 * mates, because straight after logging in those can still be missing the login's hidden parties.
 * False if the check fails, so logging in carries on as if there were no picks.
 */
export async function hasOwnPicks(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return false;
    const { data: rows, error } = await supabase
      .from('votes')
      .select('id, family_members!inner(owner_id)')
      .eq('family_members.owner_id', userId)
      .limit(1);
    return !error && (rows?.length ?? 0) > 0;
  } catch {
    return false;
  }
}
