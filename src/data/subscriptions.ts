import { apiFetch } from '@/data/api-client';

/**
 * Subscribing to another creator, paid through Stripe Checkout. Paying happens on Stripe's
 * page; the subscription itself appears a few seconds later, once Stripe tells the API.
 */
export type CreatorSubscription = {
  /** Their monthly price now, in US cents. */
  priceCents: number;
  /** Whether Stripe can pay them yet: until it can, nobody can subscribe. */
  available: boolean;
  subscribed: boolean;
  /** What you pay, which stays at the price you signed up at. Null when not subscribed. */
  subscribedPriceCents: number | null;
  /** When the current month ends (ISO), or null. */
  currentPeriodEnd: string | null;
  /** Cancelled: it stops at currentPeriodEnd instead of renewing. */
  cancelAtPeriodEnd: boolean;
};

/** Where Stripe Checkout sends the phone back to (via the API, as Stripe needs a web address). */
export const SubscribeReturnUrl = 'streamlinemobile://subscribe-return';

/** Why checkout can't open, in words for the person. */
export class SubscribeError extends Error {}

/** The API has no such creator: the account was deleted, so asking again won't help. */
export class CreatorGoneError extends Error {}

export async function getCreatorSubscription(creatorId: string): Promise<CreatorSubscription> {
  const path = `/subscriptions/${encodeURIComponent(creatorId)}`;
  const res = await apiFetch(path);
  if (res.status === 404) throw new CreatorGoneError(`GET ${path}: no such creator`);
  if (!res.ok) throw new Error(`GET ${path} failed (${res.status}): ${await res.text()}`);
  const body: Partial<CreatorSubscription> = await res.json();
  return {
    priceCents: typeof body.priceCents === 'number' ? body.priceCents : 0,
    available: body.available === true,
    subscribed: body.subscribed === true,
    subscribedPriceCents: typeof body.subscribedPriceCents === 'number' ? body.subscribedPriceCents : null,
    currentPeriodEnd: typeof body.currentPeriodEnd === 'string' ? body.currentPeriodEnd : null,
    cancelAtPeriodEnd: body.cancelAtPeriodEnd === true,
  };
}

/** Stripe's checkout page for subscribing to them. Each link works once and expires. */
export async function startSubscribeCheckout(creatorId: string): Promise<string> {
  const path = `/subscriptions/${encodeURIComponent(creatorId)}/checkout`;
  const res = await apiFetch(path, { method: 'POST' });
  if (res.status === 409) {
    const { code }: { code?: string } = await res.json().catch(() => ({}));
    throw new SubscribeError(
      code === 'already_subscribed'
        ? 'You’re already subscribed.'
        : 'They can’t take subscribers yet.'
    );
  }
  if (res.status === 503) throw new SubscribeError('Subscribing isn’t switched on yet.');
  if (!res.ok) throw new Error(`POST ${path} failed (${res.status}): ${await res.text()}`);
  const { url }: { url: string } = await res.json();
  return url;
}

/** Where Stripe's billing page sends the phone back to (via the API). */
export const ManageReturnUrl = 'streamlinemobile://manage-return';

/**
 * Stripe's billing page for everything you subscribe to: cancel, renew, change card,
 * receipts. Each link works once and expires.
 */
export async function startManageSubscriptions(): Promise<string> {
  const res = await apiFetch('/subscriptions/manage', { method: 'POST' });
  if (res.status === 404) {
    throw new SubscribeError('You haven’t subscribed to anyone yet.');
  }
  if (res.status === 503) throw new SubscribeError('Subscribing isn’t switched on yet.');
  if (!res.ok) throw new Error(`POST /subscriptions/manage failed (${res.status}): ${await res.text()}`);
  const { url }: { url: string } = await res.json();
  return url;
}

/** How a return link from Stripe went: paid, or backed out. Null if it isn't one. */
export function subscribeReturnStatus(url: string): 'success' | 'cancel' | null {
  if (!url.startsWith(SubscribeReturnUrl)) return null;
  return /[?&]status=success(?:&|$)/.test(url) ? 'success' : 'cancel';
}
