/**
 * Links into the app. A shared video link (https://skriin.com/watch/42, which iOS hands over
 * through Universal Links, or streamlinemobile://watch/42) opens the watch feed starting on
 * that video. A link to the plain watch page (what live streams share) opens the feed.
 * Everything else goes through untouched.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const video = path.match(/(?:^|\/)watch\/(\d+)\/?(?:[?#]|$)/);
    if (video) return `/?video=${video[1]}`;
    if (/(?:^|\/)watch\/?(?:[?#]|$)/.test(path)) return '/';
  } catch {}
  return path;
}
