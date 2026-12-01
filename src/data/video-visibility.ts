import type { SkriinIconName } from '@/components/skriin-icon';

/**
 * Who can watch a video — mirrors streamline-ui's video-visibility.model. The API enforces
 * private; the others are labels for now.
 */
export type VideoVisibility = 'private' | 'free' | 'free_ads' | 'subscribers' | 'rent_buy';

export type VideoVisibilityState = {
  visibility: VideoVisibility;
  /** US cents; null means not for rent / not for sale. */
  rentPriceCents: number | null;
  buyPriceCents: number | null;
};

export type VideoVisibilityOption = {
  value: VideoVisibility;
  label: string;
  /** Shorter wording for the chip on a card. */
  chip?: string;
  /** Under the label on the video panel. */
  sub: string;
  /** Beside the label in the list of how many videos are each type. */
  summary: string;
  /** Under the choices, once it's the one chosen. */
  hint: string;
  icon: SkriinIconName;
};

export const VisibilityOptions: readonly VideoVisibilityOption[] = [
  {
    value: 'private',
    label: 'Private',
    sub: 'Only you',
    summary: 'waiting for you',
    hint: 'Only you can see it. Pick one of the four above to publish.',
    icon: 'lock',
  },
  {
    value: 'free',
    label: 'Free',
    sub: 'Everyone',
    summary: 'Everyone',
    hint: 'Everyone can watch it.',
    icon: 'globe',
  },
  {
    value: 'free_ads',
    label: 'Free with ads',
    chip: 'Free · ads',
    sub: 'You earn',
    summary: 'you earn from ads',
    hint: 'Saved as Free with ads. There are no ads yet: everyone can watch it.',
    icon: 'ads',
  },
  {
    value: 'subscribers',
    label: 'Subscribers',
    sub: 'Your subscribers',
    summary: 'your subscribers',
    hint: 'Saved as Subscribers. Until people can subscribe, everyone can watch it.',
    icon: 'star',
  },
  {
    value: 'rent_buy',
    label: 'Rent or buy',
    sub: 'You set the price',
    summary: 'you set the price',
    hint: 'Until people can pay, everyone can watch it.',
    icon: 'tag',
  },
];

export const RentPrices = [99, 199, 299, 499] as const;
export const BuyPrices = [499, 999, 1499, 1999] as const;
const DEFAULT_RENT_CENTS = 299;
const DEFAULT_BUY_CENTS = 999;

export type PriceKind = 'rentPriceCents' | 'buyPriceCents';

export function visibilityOption(value: VideoVisibility): VideoVisibilityOption {
  return VisibilityOptions.find((o) => o.value === value) ?? VisibilityOptions[1];
}

export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** "$2.99 · $9.99", or just the one that is set; empty when neither is. */
export function formatPrices(state: VideoVisibilityState): string {
  return [state.rentPriceCents, state.buyPriceCents]
    .filter((cents): cents is number => cents !== null)
    .map(formatPrice)
    .join(' · ');
}

/** What a card's chip says: the prices for rent or buy, else the type. */
export function chipLabel(state: VideoVisibilityState): string {
  const option = visibilityOption(state.visibility);
  return (state.visibility === 'rent_buy' && formatPrices(state)) || option.chip || option.label;
}

/** What to save when switching to a type: rent/buy starts from the last prices, else the defaults. */
export function visibilityChange(
  { rentPriceCents, buyPriceCents }: VideoVisibilityState,
  visibility: VideoVisibility
): VideoVisibilityState {
  if (visibility === 'rent_buy' && rentPriceCents === null && buyPriceCents === null) {
    return { visibility, rentPriceCents: DEFAULT_RENT_CENTS, buyPriceCents: DEFAULT_BUY_CENTS };
  }
  return { visibility, rentPriceCents, buyPriceCents };
}

/** Sets a price, or with null turns it off; null back when that would leave no price at all. */
export function priceChange(
  state: VideoVisibilityState,
  kind: PriceKind,
  cents: number | null
): VideoVisibilityState | null {
  const next: VideoVisibilityState = {
    visibility: 'rent_buy',
    rentPriceCents: state.rentPriceCents,
    buyPriceCents: state.buyPriceCents,
    [kind]: cents,
  };
  return next.rentPriceCents === null && next.buyPriceCents === null ? null : next;
}
