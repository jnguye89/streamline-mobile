/**
 * Age rules from the terms: an account needs 13+, going live needs 18+. People give their
 * date of birth once after signing in; the API enforces both rules, this just shows the
 * right screens.
 */

import { apiFetch } from '@/data/api-client';

export const MinGoLiveAge = 18;

export type Me = { birthDate: string | null; termsAcceptedAt: string | null };

/** The signed-in user's own record (birth date and terms acceptance). */
export async function getMe(): Promise<Me> {
  const res = await apiFetch('/user/me');
  if (!res.ok) throw new Error(`GET /user/me failed (${res.status}): ${await res.text()}`);
  const me: Partial<Me> = await res.json();
  return { birthDate: me.birthDate ?? null, termsAcceptedAt: me.termsAcceptedAt ?? null };
}

/**
 * Saves their date of birth (YYYY-MM-DD). "underage" means they're under 13: the API has
 * already deleted the account.
 */
export async function setBirthDate(birthDate: string): Promise<'saved' | 'underage'> {
  const res = await apiFetch('/user/me/birthdate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ birthDate }),
  });
  if (res.ok) return 'saved';
  // The only refusal this endpoint gives (403, code "underage"): the account is gone. Checked
  // by status alone, so a missing code can't turn it into a generic error.
  if (res.status === 403) return 'underage';
  throw new Error(`Saving the birth date failed (${res.status}): ${await res.text()}`);
}

/** Whole years old today, for a YYYY-MM-DD birth date. */
export function ageOf(birthDate: string, today = new Date()): number {
  const [y, m, d] = birthDate.split('-').map(Number);
  let age = today.getFullYear() - y;
  const month = today.getMonth() + 1;
  if (month < m || (month === m && today.getDate() < d)) age -= 1;
  return age;
}
