import { IconSteam } from './Icons';
import { authEnabled } from '../config';
import { signInWithSteam, useAuth } from '../lib/auth';

export function SteamButton({ small }: { small?: boolean }) {
  const enabled = authEnabled();
  const { session } = useAuth();
  if (session) return null; // already signed in
  return (
    <button
      type="button"
      class={`btn btn-steam ${small ? 'btn-sm' : ''}`}
      aria-disabled={!enabled}
      onClick={() => enabled && signInWithSteam()}
    >
      <IconSteam />
      {small ? 'Sign in' : 'Sign in through Steam'}
    </button>
  );
}
