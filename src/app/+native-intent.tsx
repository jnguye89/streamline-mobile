/**
 * Links into the app. A shared video link (https://skriin.com/watch/42, which iOS hands over
 * through Universal Links, or streamlinemobile://watch/42) opens the watch feed starting on
 * that video. A link to the plain watch page (what live streams share) opens the feed.
 * Coming back from Stripe's signup (streamlinemobile://stripe-return) lands on your profile,
 * where it started; on iOS the browser session takes that link itself and it never gets here.
 * Coming back from Stripe's checkout (streamlinemobile://subscribe-return?creator=…) lands on
 * that creator's profile, which checks the subscription again; same iOS note.
 * Everything else goes through untouched.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const video = path.match(/(?:^|\/)watch\/(\d+)\/?(?:[?#]|$)/);
    if (video) return `/?video=${video[1]}`;
    if (/(?:^|\/)watch\/?(?:[?#]|$)/.test(path)) return '/';
    if (/(?:^|\/)stripe-return\/?(?:[?#]|$)/.test(path)) return '/profile';
    // Back from Stripe's billing page: opened from a profile, so that's where it lands.
    if (/(?:^|\/)manage-return\/?(?:[?#]|$)/.test(path)) return '/profile';
    if (/(?:^|\/)subscribe-return\/?(?:[?#]|$)/.test(path)) {
      const creator = new URLSearchParams(path.split('?')[1] ?? '').get('creator');
      return creator ? `/profile/${encodeURIComponent(creator)}` : '/';
    }
  } catch {}
  return path;
}
