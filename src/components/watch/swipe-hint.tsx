import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { SkriinIcon, type SkriinIconName } from '@/components/skriin-icon';
import { BarFont } from '@/components/watch/side-bars';

// Made on first use: constructing a File at import throws on web, which breaks the server export.
const swipedFlag = () => new File(Paths.document, 'swiped-once');

function hasSwipedBefore(): boolean {
  try {
    return swipedFlag().exists;
  } catch {
    return false;
  }
}

/**
 * Whether to teach the swipe: true until the first swipe to another video on this device,
 * then never again. `markSwiped` records that swipe.
 */
export function useSwipeHint() {
  const [show, setShow] = useState(() => !hasSwipedBefore());

  const markSwiped = useCallback(() => {
    setShow((showing) => {
      if (showing) {
        try {
          swipedFlag().writeSync('1');
        } catch {}
      }
      return false;
    });
  }, []);

  return { show, markSwiped };
}

// The pill's centre sits 58 pt above the bottom edge (344 pt from the top on an iPhone 17).
const PILL_CENTRE_FROM_BOTTOM = 58;
const PILL_HEIGHT = 32;

/** A short message over the picture, centred across the screen: the first-visit hints, "Link copied". */
export function HintPill({ icon, text }: { icon?: SkriinIconName; text: string }) {
  return (
    <View pointerEvents="none" style={styles.layer}>
      <Animated.View
        entering={FadeIn.duration(250)}
        exiting={FadeOut.duration(200)}
        style={styles.pill}>
        {icon && <SkriinIcon name={icon} size={17} />}
        <Text style={styles.text}>{text}</Text>
      </Animated.View>
    </View>
  );
}

/** "Swipe for the next video", until the first swipe. */
export function SwipeHintPill() {
  return <HintPill icon="swipe_hint" text="Swipe for the next video" />;
}

/**
 * Calls `nudge` about a second after `active` turns on, then every 3.4 s while it stays on.
 */
export function useNudgeTimer(active: boolean, nudge: () => void) {
  useEffect(() => {
    if (!active) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      nudge();
      interval = setInterval(nudge, 3400);
    }, 1000);
    return () => {
      clearTimeout(first);
      if (interval) clearInterval(interval);
    };
  }, [active, nudge]);
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: PILL_CENTRE_FROM_BOTTOM - PILL_HEIGHT / 2,
    alignItems: 'center',
  },
  pill: {
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    paddingLeft: 11,
    paddingRight: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  text: {
    fontFamily: BarFont,
    fontSize: 12.5,
    lineHeight: 16,
    color: '#ffffff',
  },
});
