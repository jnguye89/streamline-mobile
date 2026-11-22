import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Share } from 'react-native';
import { useAuth0 } from 'react-native-auth0';

import { SkriinIcon } from '@/components/skriin-icon';
import { BarButton, BarIconSize } from '@/components/watch/side-bars';
import { HintPill } from '@/components/watch/swipe-hint';
import { blockUser, report, ReportReasons, type ReportTarget } from '@/data/moderation';
import { useAuthActions } from '@/hooks/use-auth-actions';
import { useUsername } from '@/hooks/use-user-profile';

export type ShareButtonProps = {
  target: ReportTarget;
  /** The web address that's shared. */
  url: string;
  /** Whose video or stream it is. */
  ownerId: string | null;
  /** "video" or "live stream", for the wording. */
  noun: string;
  /** Reported: this one item should leave the feed. */
  onReported: () => void;
  /** Blocked: everything of theirs should leave the feed. */
  onBlocked: (userId: string) => void;
};

/**
 * Share, third down the right bar. It opens a sheet: share or copy the link, and on other people's
 * content report it or block whoever posted it — what the App Store requires of apps with user
 * content (Guideline 1.2). Reporting and blocking need an account, so signed out they ask you
 * to log in first.
 */
export function ShareButton(props: ShareButtonProps) {
  const { open, copied } = useShareMenu(props);

  return (
    <>
      <BarButton
        side="right"
        row={3}
        icon={<SkriinIcon name="share" size={BarIconSize} />}
        label="Share"
        accessibilityLabel={`Share this ${props.noun}`}
        onPress={() => open()}
      />
      {copied && <HintPill text="Link copied" />}
    </>
  );
}

/**
 * The share / report / block sheet behind Share, for any button that opens it. `open` takes
 * extra choices to list first (the "…" menu adds Get a TV); `copied` is true for a moment
 * after the link is copied, for a "Link copied" pill.
 */
export function useShareMenu({
  target,
  url,
  ownerId,
  noun,
  onReported,
  onBlocked,
}: ShareButtonProps) {
  const { user } = useAuth0();
  const { signIn } = useAuthActions();
  const ownerName = useUsername(ownerId) ?? 'this user';
  const isOwn = !!ownerId && ownerId === user?.sub;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const fail = (what: string, e: unknown) => {
    console.warn(`${what} failed:`, e);
    Alert.alert(`Couldn’t ${what.toLowerCase()}`, 'Please check your connection and try again.');
  };

  const needAccount = (then: () => void) => () => {
    if (user) return then();
    Alert.alert('Log in to report or block', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log in', onPress: signIn },
    ]);
  };

  const shareLink = () => {
    Share.share(Platform.OS === 'ios' ? { url } : { message: url }).catch((e) => fail('Share', e));
  };

  const copyLink = () => {
    Clipboard.setStringAsync(url)
      .then(() => setCopied(true))
      .catch((e) => fail('Copy the link', e));
  };

  const chooseReason = () =>
    Alert.alert(`Why are you reporting this ${noun}?`, undefined, [
      ...ReportReasons.map((reason) => ({
        text: reason.label,
        onPress: async () => {
          try {
            await report(target, reason.value);
          } catch (e) {
            fail('Report', e);
            return;
          }
          onReported();
          Alert.alert(
            'Thanks for letting us know',
            `We’ll review this ${noun} within 24 hours. You won’t see it again.`,
          );
        },
      })),
      { text: 'Cancel', style: 'cancel' },
    ]);

  const confirmBlock = (blockedId: string) =>
    Alert.alert(
      `Block ${ownerName}?`,
      'You won’t see their videos or live streams. You can unblock them from your profile.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await blockUser(blockedId);
            } catch (e) {
              fail('Block', e);
              return;
            }
            onBlocked(blockedId);
          },
        },
      ],
    );

  const open = (extra: MenuOption[] = []) =>
    showMenu([
      ...extra,
      { label: `Share this ${noun}…`, onPress: shareLink },
      { label: 'Copy link', onPress: copyLink },
      ...(isOwn
        ? []
        : [
            { label: `Report ${noun}`, onPress: needAccount(chooseReason) },
            ...(ownerId
              ? [
                  {
                    label: `Block ${ownerName}`,
                    destructive: true,
                    onPress: needAccount(() => confirmBlock(ownerId)),
                  },
                ]
              : []),
          ]),
    ]);

  return { open, copied };
}

export type MenuOption = { label: string; destructive?: boolean; onPress: () => void };

/** An action sheet on iOS; Android has none built in, so a dialog with the same choices. */
function showMenu(options: MenuOption[]) {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [...options.map((o) => o.label), 'Cancel'],
        cancelButtonIndex: options.length,
        destructiveButtonIndex: options.flatMap((o, i) => (o.destructive ? [i] : [])),
      },
      (index) => options[index]?.onPress(),
    );
    return;
  }
  Alert.alert('Share', undefined, [
    ...options.map((o) => ({
      text: o.label,
      style: o.destructive ? ('destructive' as const) : undefined,
      onPress: o.onPress,
    })),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
}
