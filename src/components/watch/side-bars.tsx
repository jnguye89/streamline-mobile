import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { OnVideoShadow } from '@/components/user-mark';
import { SideBarWidth, useBarsHidden } from '@/components/watch/watch-layout';

/**
 * The watch screen is a black bar on each side with the video between them. Horizontal video
 * keeps its shape in the space left over (about 16:9 on an iPhone in landscape), so nothing
 * is cropped. Every button sits centred across its bar.
 */
export { SideBarWidth };

/**
 * The four spots each bar has (layout D2), as the distance from the screen edge to the spot's
 * centre. Rows 1 and 2 are measured from the top, rows 3 and 4 from the bottom, so the middle
 * of the bar (the camera cut-out) stays clear on every iPhone.
 */
export const BarPosition = {
  /** Go live (left), You (right). From the top. */
  first: 53,
  /** Yap or Watch (left), Get a TV (right). From the top. */
  second: 107,
  /** Likes (left), Share (right). From the bottom. */
  thirdFromBottom: 107,
  /** Views or LIVE (left), the creator (right). From the bottom. */
  fourthFromBottom: 53,
} as const;

/** Rows 1 and 4 sit by the rounded screen corners, so their words get less room. */
export type BarRow = 1 | 2 | 3 | 4;

// One spot: a 76 x 54 tap area holding a 42 pt stack (28 icon row, 3 gap, 11 text line).
const SLOT_WIDTH = 76;
const SLOT_HEIGHT = 54;
const ICON_ROW = 28;
const GAP = 3;
const TEXT_LINE = 11;

export const BarIconSize = 26;
export const BarPhotoSize = 28;
export const BarFont = 'SpaceGrotesk_600SemiBold';

type BarSlotProps = {
  side: 'left' | 'right';
  row: BarRow;
  children: ReactNode;
};

/**
 * Centres its child across one of the side bars, in one of the four rows. Nothing, where the
 * watch screen's layout has no side bars (see watch-layout).
 */
export function BarSlot({ side, row, children }: BarSlotProps) {
  const hidden = useBarsHidden();
  if (hidden) return null;
  const fromTop = row === 1 ? BarPosition.first : row === 2 ? BarPosition.second : undefined;
  const fromBottom =
    row === 3 ? BarPosition.thirdFromBottom : row === 4 ? BarPosition.fourthFromBottom : undefined;
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.slot,
        side === 'left' ? { left: 0 } : { right: 0 },
        fromTop !== undefined && { top: fromTop - SLOT_HEIGHT / 2 },
        fromBottom !== undefined && { bottom: fromBottom - SLOT_HEIGHT / 2 },
      ]}>
      {children}
    </View>
  );
}

type BarButtonProps = {
  side: 'left' | 'right';
  row: BarRow;
  /** What sits in the 28 pt icon row: an icon, a photo or the LIVE mark. */
  icon: ReactNode;
  /** The line under it. */
  label: ReactNode;
  accessibilityLabel: string;
  accessibilityRole?: 'button' | 'link' | 'text';
  onPress?: () => void;
  disabled?: boolean;
};

/** One spot in a side bar: an icon with one line of text under it. */
export function BarButton({
  side,
  row,
  icon,
  label,
  accessibilityLabel,
  accessibilityRole = 'button',
  onPress,
  disabled,
}: BarButtonProps) {
  return (
    <BarSlot side={side} row={row}>
      <Pressable
        accessibilityRole={onPress ? accessibilityRole : 'text'}
        accessibilityLabel={accessibilityLabel}
        disabled={disabled || !onPress}
        onPress={onPress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <View style={styles.iconRow}>{icon}</View>
        <View style={[styles.textLine, { maxWidth: row === 1 || row === 4 ? 64 : 74 }]}>
          {typeof label === 'string' ? <BarLabel>{label}</BarLabel> : label}
        </View>
      </Pressable>
    </BarSlot>
  );
}

/** The word or number under a bar icon: one line, cut with "…" when it doesn't fit. */
export function BarLabel({ children }: { children: ReactNode }) {
  return (
    <Text numberOfLines={1} ellipsizeMode="tail" style={styles.label}>
      {children}
    </Text>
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
  button: {
    width: SLOT_WIDTH,
    height: SLOT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: GAP,
    ...OnVideoShadow,
  },
  iconRow: {
    height: ICON_ROW,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textLine: {
    height: TEXT_LINE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: BarFont,
    fontSize: 10.5,
    lineHeight: TEXT_LINE,
    color: '#ffffff',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  pressed: {
    opacity: 0.7,
  },
});
