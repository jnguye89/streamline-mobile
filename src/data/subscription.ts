import { apiFetch } from '@/data/api-client';

/**
 * Your one monthly subscription price, in US cents (499 is $4.99): what subscribers pay for your
 * Subscribers videos, Subscribers lives and Subscribers-only channel. Saved with your account.
 */
export type SubscriptionSettings = { priceCents: number };

export const DefaultSubscriptionPriceCents = 499;
/**
 * The range the API accepts: $2.99 to $999.99. Below $2.99, card and payout fees eat most of
 * each payment.
 */
export const MinSubscriptionPriceCents = 299;
export const MaxSubscriptionPriceCents = 99_999;
/** The prices offered a tap away; any other is typed. */
export const PresetSubscriptionPricesCents = [299, 499, 999, 1499] as const;

function readSettings(body: Partial<SubscriptionSettings>): SubscriptionSettings {
  const cents = body.priceCents;
  return {
    priceCents:
      typeof cents === 'number' && Number.isInteger(cents) ? cents : DefaultSubscriptionPriceCents,
  };
}

/** "$4.99" */
export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** A typed price ("7", "7.5", "$7.50") in cents, or null if it isn't one the API takes. */
export function parsePrice(text: string): number | null {
  const cleaned = text.trim().replace(/^\$/, '').replace(',', '.');
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents >= MinSubscriptionPriceCents && cents <= MaxSubscriptionPriceCents ? cents : null;
}

export async function getSubscriptionSettings(): Promise<SubscriptionSettings> {
  const res = await apiFetch('/user/me/subscription');
  if (!res.ok) {
    throw new Error(`GET /user/me/subscription failed (${res.status}): ${await res.text()}`);
  }
  return readSettings(await res.json());
}

export async function updateSubscriptionSettings(
  settings: SubscriptionSettings
): Promise<SubscriptionSettings> {
  const res = await apiFetch('/user/me/subscription', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  if (!res.ok) {
    throw new Error(`PUT /user/me/subscription failed (${res.status}): ${await res.text()}`);
  }
  return readSettings(await res.json());
}
