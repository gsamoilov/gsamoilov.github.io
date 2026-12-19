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
export function SignInPreview({ text, small, children, onExplore, label = 'Example' }: { text: string; small?: boolean; children: ComponentChildren; onExplore?: () => void; label?: string }) {
  return (
    <div class="signin-preview">
      <div class="sp-demo" aria-hidden="true" inert>{children}</div>
      <div class="sp-over">
        <span class="pill">{label}</span>
        <p>{text}</p>
        <span class="sp-acts">
          <SteamButton small={small} />
          {onExplore && <button type="button" class="btn btn-ghost btn-sm" onClick={onExplore}>Explore the example</button>}
        </span>
      </div>
    </div>
  );
}
