import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * The watch screen is a black bar on each side with the video between them. Horizontal video
 * keeps its shape in the space left over (about 16:9 on an iPhone in landscape), so nothing
 * is cropped. Every icon sits centred across its bar.
 */
export const SideBarWidth = 80;

/** Where things sit, as the distance from the screen edge to the item's centre. */
export const BarPosition = {
  /** Go live on the left; your profile on the right. */
  first: 28,
  /** The ⋯ menu on the right. */
  second: 72,
  /** "Get a TV", right bar, under the ⋯. */
  third: 112,
  /** The video owner, right bar, measured from the bottom. */
  ownerFromBottom: 112,
  /** Views (left) and likes (right), measured from the bottom. */
  statFromBottom: 54,
} as const;

// Tall enough for the stacked icon-over-count stats and a 44 pt tap area.
const SLOT_HEIGHT = 64;

type BarSlotProps = {
  side: 'left' | 'right';
  /** Centre of the item, from the top of the screen. */
  top?: number;
  /** Centre of the item, from the bottom of the screen. */
  bottom?: number;
  children: ReactNode;
};

/** Centres its child across one of the side bars at the given height. */
export function BarSlot({ side, top, bottom, children }: BarSlotProps) {
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.slot,
        side === 'left' ? { left: 0 } : { right: 0 },
        top !== undefined && { top: top - SLOT_HEIGHT / 2 },
        bottom !== undefined && { bottom: bottom - SLOT_HEIGHT / 2 },
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: 'absolute',
    width: SideBarWidth,
    height: SLOT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
