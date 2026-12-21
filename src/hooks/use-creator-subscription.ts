import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  CreatorGoneError,
  getCreatorSubscription,
  ManageReturnUrl,
  startManageSubscriptions,
  startSubscribeCheckout,
  SubscribeError,
  subscribeReturnStatus,
  SubscribeReturnUrl,
  type CreatorSubscription,
} from '@/data/subscriptions';

/**
 * Where subscribing to a creator stands for you:
 * - loading / failed: asking the API, or that failed (tap to ask again);
 * - gone: the account no longer exists, so there's nothing to subscribe to;
 * - ready: what the API says (subscribed or not, their price, whether they take subscribers);
 * - opening: fetching the checkout page;
 * - confirming: paid on Stripe, waiting for Stripe to tell the API (usually seconds).
 */
export type CreatorSubscriptionState =
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'gone' }
  | { kind: 'ready'; subscription: CreatorSubscription }
  | { kind: 'opening'; subscription: CreatorSubscription }
  | { kind: 'confirming'; subscription: CreatorSubscription }
  /** Back from Stripe's billing page: looking for what was changed there. */
  | { kind: 'updating'; subscription: CreatorSubscription };

/**
 * Opens Stripe's billing page, where you cancel, renew or change your card; resolves once
 * you've come back. Says what went wrong itself. False if it couldn't open.
 */
export async function openManageSubscriptions(): Promise<boolean> {
  try {
    const url = await startManageSubscriptions();
    // Private, like checkout: no iOS "Sign In" prompt first.
    await WebBrowser.openAuthSessionAsync(url, ManageReturnUrl, { preferEphemeralSession: true });
    return true;
  } catch (e) {
    if (e instanceof SubscribeError) Alert.alert('Can’t manage subscriptions', e.message);
    else {
      console.warn('Opening Stripe’s billing page failed:', e);
      Alert.alert('Couldn’t open Stripe', 'Check your connection and try again.');
    }
    return false;
  }
}

/** Whether what you'd see about a subscription has changed. */
function changed(a: CreatorSubscription, b: CreatorSubscription): boolean {
  return a.subscribed !== b.subscribed || a.cancelAtPeriodEnd !== b.cancelAtPeriodEnd;
}

/** How often, and how many times, to look for the subscription after paying. */
const ConfirmEveryMs = 2000;
const ConfirmTries = 15;
/** After the billing page nothing may have changed, so it looks only briefly. */
const UpdateTries = 4;

/**
 * Your subscription to `creatorId`, and subscribe() to pay for one on Stripe's checkout page.
 * Signed out (`enabled` false) it asks nothing: subscribing needs an account. `onSubscribed`
 * runs once a new subscription is confirmed, to load what it unlocked.
 */
export function useCreatorSubscription(
  creatorId: string,
  enabled: boolean,
  onSubscribed?: () => void
) {
  const [state, setState] = useState<CreatorSubscriptionState>({ kind: 'loading' });
  const subscribedRef = useRef(onSubscribed);
  useEffect(() => {
    subscribedRef.current = onSubscribed;
  });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /** Asks the API; the state should already say loading. */
  const load = useCallback(() => {
    getCreatorSubscription(creatorId)
      .then((subscription) => alive.current && setState({ kind: 'ready', subscription }))
      .catch((e) => {
        if (e instanceof CreatorGoneError) {
          if (alive.current) setState({ kind: 'gone' });
          return;
        }
        console.warn('Couldn’t load subscription:', e);
        if (alive.current) setState({ kind: 'failed' });
      });
  }, [creatorId]);

  const reload = useCallback(() => {
    setState({ kind: 'loading' });
    load();
  }, [load]);

  // The first state is already loading. The screen is keyed by creator, so creatorId stays put.
  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  /** After paying: look until Stripe's word reaches the API, then show what it says. */
  const confirm = useCallback(
    async (subscription: CreatorSubscription) => {
      setState({ kind: 'confirming', subscription });
      let latest = subscription;
      for (let i = 0; i < ConfirmTries && alive.current; i++) {
        await new Promise((resolve) => setTimeout(resolve, ConfirmEveryMs));
        try {
          latest = await getCreatorSubscription(creatorId);
          if (latest.subscribed) break;
        } catch (e) {
          console.warn('Checking for the new subscription failed:', e);
        }
      }
      if (!alive.current) return;
      setState({ kind: 'ready', subscription: latest });
      if (latest.subscribed) subscribedRef.current?.();
      else {
        Alert.alert(
          'Still confirming',
          'Stripe hasn’t confirmed your subscription yet. It can take a minute: check back soon.'
        );
      }
    },
    [creatorId]
  );

  const subscribe = useCallback(async () => {
    if (state.kind !== 'ready') return;
    const { subscription } = state;
    setState({ kind: 'opening', subscription });
    try {
      const url = await startSubscribeCheckout(creatorId);
      // Private, so iOS doesn't first ask to let the app "Sign In" with checkout.stripe.com:
      // paying needs no cookies shared with Safari.
      const result = await WebBrowser.openAuthSessionAsync(url, SubscribeReturnUrl, {
        preferEphemeralSession: true,
      });
      if (!alive.current) return;
      // On iOS the session hands back the return link; elsewhere it may not, so look anyway
      // unless Stripe said they backed out.
      const status = result.type === 'success' ? subscribeReturnStatus(result.url) : null;
      if (status === 'cancel') setState({ kind: 'ready', subscription });
      else if (status === 'success') await confirm(subscription);
      else reload();
    } catch (e) {
      if (!alive.current) return;
      setState({ kind: 'ready', subscription });
      if (e instanceof SubscribeError) Alert.alert('Can’t subscribe', e.message);
      else {
        console.warn('Opening Stripe checkout failed:', e);
        Alert.alert('Couldn’t open Stripe', 'Check your connection and try again.');
      }
    }
  }, [state, creatorId, confirm, reload]);

  /**
   * Stripe's billing page, to cancel or renew. A change reaches the API a few seconds after
   * it's made there, so it looks a few times before settling on what it finds.
   */
  const manage = useCallback(async () => {
    if (state.kind !== 'ready') return;
    const before = state.subscription;
    setState({ kind: 'opening', subscription: before });
    if (!(await openManageSubscriptions())) {
      if (alive.current) setState({ kind: 'ready', subscription: before });
      return;
    }
    if (!alive.current) return;
    setState({ kind: 'updating', subscription: before });
    let latest = before;
    for (let i = 0; i < UpdateTries && alive.current; i++) {
      try {
        latest = await getCreatorSubscription(creatorId);
        if (changed(before, latest)) break;
      } catch (e) {
        console.warn('Checking the subscription failed:', e);
      }
      await new Promise((resolve) => setTimeout(resolve, ConfirmEveryMs));
    }
    if (alive.current) setState({ kind: 'ready', subscription: latest });
  }, [state, creatorId]);

  return { state, reload, subscribe, manage };
}
