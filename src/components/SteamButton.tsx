import type { ComponentChildren } from 'preact';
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

/** What you'd get, shown blurred with an "Example" tag and the sign-in button over it, so people can see the point
 *  of signing in before they do. The example is decoration only: hidden from screen readers and not clickable. */
export function SignInPreview({ text, small, children }: { text: string; small?: boolean; children: ComponentChildren }) {
  return (
    <div class="signin-preview">
      <div class="sp-demo" aria-hidden="true" inert>{children}</div>
      <div class="sp-over">
        <span class="pill">Example</span>
        <p>{text}</p>
        <SteamButton small={small} />
      </div>
    </div>
  );
}
