import { Linking } from 'react-native';

import { SkriinIcon } from '@/components/skriin-icon';
import { BarButton, BarIconSize } from '@/components/watch/side-bars';
import { StoreUrl } from '@/constants/legal';

/** "Get a TV", second down the right bar on Watch and Yap. Opens the store. */
export function StoreButton() {
  return (
    <BarButton
      side="right"
      row={2}
      icon={<SkriinIcon name="store" size={BarIconSize} />}
      label="Get a TV"
      accessibilityRole="link"
      accessibilityLabel="Get a TV"
      onPress={() => Linking.openURL(StoreUrl)}
    />
  );
}
