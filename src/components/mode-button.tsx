import { router } from 'expo-router';

import { SkriinIcon } from '@/components/skriin-icon';
import { BarButton, BarIconSize } from '@/components/watch/side-bars';

type ModeButtonProps = {
  /** Where it goes: the sound wave goes to Yap, the TV back to Watch. */
  to: 'watch' | 'yap';
  /** Which spot in the left bar; defaults to the second. */
  row?: 1 | 2;
  /** Replaces the default navigation, e.g. to confirm leaving a live stream first. */
  onPress?: () => void;
};

/**
 * Switches between Watch and Yap from the left bar. On Watch it's the sound wave (to Yap); on
 * Yap it's a TV (back to Watch); the camera screen shows both.
 */
export function ModeButton({ to, row = 2, onPress }: ModeButtonProps) {
  const go = () => {
    if (to === 'yap') router.push('/yap');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const label = to === 'yap' ? 'Yap' : 'Watch';

  return (
    <BarButton
      side="left"
      row={row}
      icon={<SkriinIcon name={to} size={BarIconSize} />}
      label={label}
      accessibilityLabel={label}
      onPress={onPress ?? go}
    />
  );
}
