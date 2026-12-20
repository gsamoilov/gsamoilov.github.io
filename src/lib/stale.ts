/**
 * After a deploy, an open tab's old code files are gone from the server, so loading one (a page, a theme's
 * scene) fails until the page is refreshed. Refresh it once ourselves; a second failure is a real error.
 */
export function reloadOnce<T>(e: unknown): Promise<T> {
  if (sessionStorage.getItem('samoilov:reloaded')) return Promise.reject(e);
  sessionStorage.setItem('samoilov:reloaded', '1');
  location.reload();
  return new Promise<T>(() => {});
}
if (typeof window !== 'undefined') addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('samoilov:reloaded'), 10_000));
