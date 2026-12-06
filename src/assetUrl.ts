/**
 * Resolve a file from `public/` against the deployment base.
 *
 * `BASE_URL` is "/" in development and for a root deployment, but GitHub Pages
 * serves this project from "/quran-app/", where a plain "/images/x.jpg" would
 * point outside the site.
 */
export function assetUrl(path: string): string {
  return import.meta.env.BASE_URL + path.replace(/^\//, "");
}
