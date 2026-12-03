import { SymbolView } from 'expo-symbols';

import { SkriinIcon, type SkriinIconName } from '@/components/skriin-icon';
import type { LiveAudience, StreamAudience } from '@/data/live-settings';

export type AudienceOption<T extends StreamAudience = StreamAudience> = {
  value: T;
  label: string;
  /** Under the label on the profile's Live tab. */
  sub: string;
  /** Beside the label on the camera screen's chip. */
  price?: string;
  /** Over the camera screen's chips once it's chosen: bold lead, then the rest. */
  caption: [string, string];
  /** One of skriin's own icons, or an SF Symbol where there isn't one yet. */
  icon: SkriinIconName | { symbol: 'ticket' };
};

const Free: AudienceOption<'free'> = {
  value: 'free',
  label: 'Free',
  sub: 'Everyone',
  caption: ['Public.', 'Everyone can watch this live.'],
  icon: 'globe',
};
const FreeAds: AudienceOption<'free_ads'> = {
  value: 'free_ads',
  label: 'Free with ads',
  sub: 'You earn',
  caption: ['Free with ads.', 'Everyone can watch. Ads aren’t running yet.'],
  icon: 'ads',
};
const Subscribers: AudienceOption<'subscribers'> = {
  value: 'subscribers',
  label: 'Subscribers',
  sub: '$4.99/mo',
  price: '$4.99/mo',
  caption: ['Subscribers.', 'Until people can subscribe, everyone can watch.'],
  icon: 'star',
};
const Ticket: AudienceOption<'ticket'> = {
  value: 'ticket',
  label: 'Ticket',
  sub: 'Pay once to get in',
  price: '$4.99',
  caption: ['Ticket.', 'Until tickets can be sold, everyone can watch. Saved as Private.'],
  icon: { symbol: 'ticket' },
};
const Private: AudienceOption<'private'> = {
  value: 'private',
  label: 'Private',
  sub: 'Only you',
  caption: ['Private.', 'Only you. Not listed or restreamed, and saved as Private.'],
  icon: 'lock',
};

/** The choices on the profile's Live tab, saved with your account. */
export const LiveAudienceOptions: readonly AudienceOption<LiveAudience>[] = [
  Free,
  FreeAds,
  Subscribers,
  Ticket,
];

/** The choices on the camera screen, for one live: the same, and Private. */
export const StreamAudienceOptions: readonly AudienceOption[] = [...LiveAudienceOptions, Private];

export function AudienceIcon({
  option,
  color,
  size = 20,
}: {
  option: AudienceOption;
  color: string;
  size?: number;
}) {
  return typeof option.icon === 'string' ? (
    <SkriinIcon name={option.icon} size={size} color={color} />
  ) : (
    <SymbolView
      name={{ ios: 'ticket', android: 'confirmation_number', web: 'confirmation_number' }}
      tintColor={color}
      size={size - 2}
    />
  );
}
