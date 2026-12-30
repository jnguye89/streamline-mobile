import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ProfileAvatar } from '@/components/profile/profile-avatar';
import { ProfileColors } from '@/components/profile/profile-colors';
import { ProfileButton } from '@/components/profile/profile-grid';
import { PanelScroll } from '@/components/profile/visibility-panel';
import { SkriinIcon, type SkriinIconName } from '@/components/skriin-icon';
import { formatPrice } from '@/data/subscription';
import type { FollowState } from '@/hooks/use-follow';
import type { CreatorSubscriptionState } from '@/hooks/use-creator-subscription';
import { formatCount } from '@/lib/format-count';

type VisitorPanelProps = {
  userId: string;
  name: string | null;
  photo: string | null;
  videoCount: number;
  /** Null when you can't block them (signed out), or while that's not known yet. */
  blocked: boolean | null;
  onToggleBlock: () => void;
  signedIn: boolean;
  follow: FollowState;
  onToggleFollow: () => void;
  onReloadFollow: () => void;
  /** Null signed out: subscribing needs an account. */
  subscription: CreatorSubscriptionState | null;
  onSubscribe: () => void;
  /** Stripe's billing page: cancel, renew, change card. */
  onManageSubscription: () => void;
  onReloadSubscription: () => void;
};

/** Whose profile you're visiting, and what you can do about them. */
export function VisitorPanel(props: VisitorPanelProps) {
  const { userId, name, photo, videoCount, blocked, onToggleBlock } = props;
  const follow = followTile(props.follow, props.signedIn, !!blocked);
  const subscribe = subscribeTile(props.subscription, !!blocked);
  return (
    <PanelScroll>
      <View style={styles.header}>
        <ProfileAvatar userId={userId} name={name} photo={photo} size={44} />
        <View style={styles.text}>
          <Text numberOfLines={1} style={styles.name}>
            {name ?? 'Profile'}
          </Text>
          <Text style={styles.sub}>
            {blocked ? 'Blocked' : `${videoCount} ${videoCount === 1 ? 'video' : 'videos'}`}
          </Text>
        </View>
      </View>
      {/* Channel and Live don't do anything yet: they're shown, but they don't open. */}
      <View style={styles.pair}>
        <Tile
          icon="person_add"
          label={follow.label}
          sub={follow.sub}
          busy={follow.busy}
          done={follow.done}
          onPress={
            follow.action === 'toggle'
              ? props.onToggleFollow
              : follow.action === 'reload'
                ? props.onReloadFollow
                : undefined
          }
        />
        <Tile
          icon="star"
          label={subscribe.label}
          sub={subscribe.sub}
          busy={subscribe.busy}
          done={subscribe.done}
          onPress={
            subscribe.action === 'subscribe'
              ? props.onSubscribe
              : subscribe.action === 'manage'
                ? props.onManageSubscription
                : subscribe.action === 'reload'
                  ? props.onReloadSubscription
                  : undefined
          }
        />
      </View>
      <View style={styles.pair}>
        <Tile icon="loop" label="Channel" sub="Nothing playing" />
        <Tile icon="go_live" label="Live" sub="Nothing planned" />
      </View>
      <View style={styles.grow} />
      {!blocked && videoCount > 0 && <Text style={styles.sub}>Tap a video to play it.</Text>}
      {blocked !== null && <ProfileButton label={blocked ? 'Unblock' : 'Block'} onPress={onToggleBlock} />}
    </PanelScroll>
  );
}

type FollowTile = {
  label: string;
  sub: string;
  busy?: boolean;
  done?: boolean;
  /** What a tap does; none leaves the tile dimmed. */
  action?: 'toggle' | 'reload';
};

/** What the Follow tile says and does. Tapping Following unfollows. */
function followTile(state: FollowState, signedIn: boolean, blocked: boolean): FollowTile {
  switch (state.kind) {
    case 'loading':
      return { label: 'Follow', sub: 'Loading…', busy: true };
    case 'failed':
      return { label: 'Follow', sub: 'Tap to retry', action: 'reload' };
    case 'gone':
      return { label: 'Follow', sub: 'Not available' };
  }
  if (!signedIn) return { label: 'Follow', sub: 'Sign in to follow' };
  if (blocked) return { label: 'Follow', sub: 'Blocked' };
  const { following, followers } = state.status;
  return {
    label: following ? 'Following' : 'Follow',
    sub: `${formatCount(followers)} ${followers === 1 ? 'follower' : 'followers'}`,
    busy: state.saving,
    done: following,
    action: 'toggle',
  };
}

type SubscribeTile = {
  label: string;
  sub: string;
  busy?: boolean;
  done?: boolean;
  /** What a tap does; none leaves the tile dimmed. */
  action?: 'subscribe' | 'manage' | 'reload';
};

/** What the Subscribe tile says and does, from where your subscription to them stands. */
function subscribeTile(state: CreatorSubscriptionState | null, blocked: boolean): SubscribeTile {
  if (!state) return { label: 'Subscribe', sub: 'Sign in to subscribe' };
  switch (state.kind) {
    case 'loading':
      return { label: 'Subscribe', sub: 'Loading…', busy: true };
    case 'failed':
      return { label: 'Subscribe', sub: 'Tap to retry', action: 'reload' };
    case 'gone':
      // The account was deleted; its leftover videos can still lead here.
      return { label: 'Subscribe', sub: 'Not available' };
    case 'opening':
      // Also opens Stripe's billing page for someone already subscribed.
      return {
        label: state.subscription.subscribed ? 'Subscribed' : 'Subscribe',
        sub: 'Opening Stripe…',
        busy: true,
      };
    case 'confirming':
      return { label: 'Subscribe', sub: 'Confirming…', busy: true };
    case 'updating':
      return { label: 'Subscribed', sub: 'Updating…', busy: true };
  }
  const { subscription } = state;
  if (subscription.subscribed) {
    // Tapping opens Stripe's billing page, to cancel or renew.
    const end = subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd) : null;
    return {
      label: 'Subscribed',
      sub:
        subscription.cancelAtPeriodEnd && end
          ? `Ends ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
          : `${formatPrice(subscription.subscribedPriceCents ?? subscription.priceCents)}/mo`,
      done: true,
      action: 'manage',
    };
  }
  if (!subscription.available) return { label: 'Subscribe', sub: 'Not available yet' };
  if (blocked) return { label: 'Subscribe', sub: `${formatPrice(subscription.priceCents)}/mo` };
  return {
    label: 'Subscribe',
    sub: `${formatPrice(subscription.priceCents)}/mo`,
    action: 'subscribe',
  };
}

function Tile({
  icon,
  label,
  sub,
  onPress,
  busy,
  done,
}: {
  icon: SkriinIconName;
  label: string;
  sub: string;
  /** None: nothing to do here (yet), so it's dimmed. */
  onPress?: () => void;
  busy?: boolean;
  /** Done: a check, and not dimmed. */
  done?: boolean;
}) {
  const enabled = !!onPress && !busy;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ disabled: !enabled, busy }}
      accessibilityLabel={`${label}, ${sub}`}
      disabled={!enabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        !onPress && !busy && !done && styles.tileOff,
        pressed && styles.tilePressed,
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={ProfileColors.secondary} />
      ) : (
        <SkriinIcon name={done ? 'check' : icon} size={17} />
      )}
      <View style={styles.text}>
        <Text numberOfLines={1} style={styles.label}>
          {label}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={styles.sub}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 4,
  },
  text: {
    flex: 1,
  },
  name: {
    color: ProfileColors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  label: {
    color: ProfileColors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  sub: {
    color: ProfileColors.secondary,
    fontSize: 11.5,
    fontWeight: '500',
  },
  pair: {
    flexDirection: 'row',
    gap: 6,
  },
  tile: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: ProfileColors.tile,
  },
  tileOff: {
    opacity: 0.45,
  },
  tilePressed: {
    opacity: 0.7,
  },
  grow: {
    flexGrow: 1,
  },
});
