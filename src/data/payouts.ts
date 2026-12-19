import { apiFetch } from '@/data/api-client';

/**
 * Getting paid as a creator, through Stripe: before anyone can subscribe to you, Stripe signs
 * you up (identity, bank, tax details) on its own pages.
 * - not_started: not begun;
 * - pending: begun, but Stripe still needs something before it can pay you;
 * - ready: Stripe can pay you.
 */
export type PayoutStatus = 'not_started' | 'pending' | 'ready';

/** Where Stripe's signup sends the phone back to (via the API, as Stripe needs a web address). */
export const StripeReturnUrl = 'streamlinemobile://stripe-return';

/** Why signup can't start, in words for the person. */
export class PayoutSignupError extends Error {}

export async function getPayoutStatus(): Promise<PayoutStatus> {
  const res = await apiFetch('/creator/stripe/status');
  if (!res.ok) throw new Error(`GET /creator/stripe/status failed (${res.status}): ${await res.text()}`);
  const { status }: { status?: string } = await res.json();
  return status === 'ready' || status === 'pending' ? status : 'not_started';
}

/** Stripe's signup page for you. Each link works once and expires within minutes. */
export async function startPayoutSignup(): Promise<string> {
  const res = await apiFetch('/creator/stripe/onboard', { method: 'POST' });
  if (res.status === 403) {
    const { code }: { code?: string } = await res.json().catch(() => ({}));
    throw new PayoutSignupError(
      code === 'too_young_to_get_paid'
        ? 'You need to be 18 or older to get paid.'
        : 'Add your date of birth first, then try again.'
    );
  }
  if (res.status === 503) throw new PayoutSignupError('Getting paid isn’t switched on yet.');
  if (!res.ok) throw new Error(`POST /creator/stripe/onboard failed (${res.status}): ${await res.text()}`);
  const { url }: { url: string } = await res.json();
  return url;
}
