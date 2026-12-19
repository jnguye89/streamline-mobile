import { apiFetch } from '@/data/api-client';

export type EarningKind = 'subscription' | 'refund' | 'payout';

export type Earning = {
  id: string;
  kind: EarningKind;
  /** What the subscriber paid (or was refunded, or was paid out), in cents. */
  amountCents: number;
  /** skriin's share of it. */
  feeCents: number;
  /** What it added to (or took from) your balance. */
  netCents: number;
  createdAt: Date;
  /** When Stripe lets it be paid out; pending until then. */
  availableOn: Date;
  pending: boolean;
};

/** What you've earned from subscriptions. Money is in cents. */
export type Earnings = {
  /** Whether you have a Stripe account to hold earnings yet. */
  connected: boolean;
  subscribers: number;
  /** Next month's renewals after skriin's share. */
  monthlyCents: number;
  feePercent: number;
  /** Paid, but Stripe hasn't released it yet. */
  pendingCents: number;
  /** Released, waiting for the next payout. */
  availableCents: number;
  payoutMinimumCents: number;
  recent: Earning[];
};

type EarningDto = Omit<Earning, 'createdAt' | 'availableOn'> & {
  createdAt: string;
  availableOn: string;
};

export async function getEarnings(): Promise<Earnings> {
  const res = await apiFetch('/creator/stripe/earnings');
  if (!res.ok) throw new Error(`GET /creator/stripe/earnings failed (${res.status}): ${await res.text()}`);
  const body: Omit<Earnings, 'recent'> & { recent: EarningDto[] } = await res.json();
  return {
    ...body,
    recent: body.recent.map((e) => ({
      ...e,
      createdAt: new Date(e.createdAt),
      availableOn: new Date(e.availableOn),
    })),
  };
}

/** A one-time sign-in to your Stripe dashboard (bank, tax forms, every payment). */
export async function getStripeDashboardUrl(): Promise<string> {
  const res = await apiFetch('/creator/stripe/dashboard', { method: 'POST' });
  if (!res.ok) throw new Error(`POST /creator/stripe/dashboard failed (${res.status}): ${await res.text()}`);
  const { url }: { url: string } = await res.json();
  return url;
}

/** Your whole balance: what's released and what's still clearing. */
export function balanceCents(e: Earnings): number {
  return e.availableCents + e.pendingCents;
}
