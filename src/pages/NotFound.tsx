import { useTitle } from '../lib/useAsync';
export function NotFound() {
  useTitle('Not found');
  return (
    <div class="wrap empty-page">
      <p class="eyebrow">404</p>
      <h1>Nothing here.</h1>
      <p class="muted">This page went missing like a save file without cloud sync.</p>
      <a class="btn btn-primary" href="/">Back home</a>
    </div>
  );
}
