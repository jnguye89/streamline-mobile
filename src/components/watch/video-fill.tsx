import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { usePinchGesture } from 'react-native-gesture-handler';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useWatchStage } from '@/components/watch/watch-layout';

// How far the fingers have to spread or close before the picture changes.
const PINCH_OUT = 1.08;
const PINCH_IN = 0.92;
// The zoom between the two.
const ZOOM_MS = 280;
// Most videos (and every live stream, whose size isn't known here) are 16:9.
const DEFAULT_ASPECT = 16 / 9;

type VideoFill = { fill: boolean; setFill: (fill: boolean) => void };

const VideoFillContext = createContext<VideoFill>({ fill: false, setFill: () => {} });

/**
 * Whether videos fill the stage (pinched out) or keep their own shape (pinched in). Between
 * the side bars they keep their shape until pinched out; with no side bars (theater and
 * stacked) they fill until pinched in. One setting for the whole feed, so it carries over as
 * videos swipe by, kept apart for the two so a choice on one screen of the Duo doesn't
 * follow you to the other.
 */
export function VideoFillProvider({ children }: { children: ReactNode }) {
  const { layout } = useWatchStage();
  const bars = layout === 'bars';
  const [choice, setChoice] = useState<{ bars?: boolean; open?: boolean }>({});
  const fill = (bars ? choice.bars : choice.open) ?? !bars;
  const setFill = (value: boolean) =>
    setChoice((current) => ({ ...current, [bars ? 'bars' : 'open']: value }));
  return (
    <VideoFillContext.Provider value={{ fill, setFill }}>{children}</VideoFillContext.Provider>
  );
}

export function useVideoFill() {
  return useContext(VideoFillContext);
}

/** Pinch out to fill the screen, pinch in to go back to the video's own shape. */
export function usePinchToFill(enabled: boolean) {
  const { setFill } = useVideoFill();
  return usePinchGesture({
    enabled,
    runOnJS: true,
    onUpdate: ({ scale }) => {
      if (scale > PINCH_OUT) setFill(true);
      else if (scale < PINCH_IN) setFill(false);
    },
  });
}

/**
 * The zoom between the two shapes, for the box that holds the picture between the side bars.
 * The picture always keeps its shape inside that box; filling just scales the box up until the
 * picture covers the whole screen, so the change can animate smoothly. The page around it has to
 * clip what spills over.
 *
 * @param aspect the picture's width / height, when known.
 */
export function useFillZoom(aspect: number | null | undefined) {
  const { fill } = useVideoFill();
  // The stage the page fills: the screen, or the strip across the top when stacked.
  const { width, height, side } = useWatchStage();

  // Where the picture sits inside the box between the bars (if any), keeping its shape.
  const boxWidth = width - 2 * side;
  const ratio = aspect && aspect > 0 ? aspect : DEFAULT_ASPECT;
  const shownWidth = Math.min(boxWidth, height * ratio);
  const shownHeight = shownWidth / ratio;
  // How much bigger it has to get to cover the screen, cropping what doesn't fit.
  const cover = Math.max(width / shownWidth, height / shownHeight);

  const scale = useSharedValue(fill ? cover : 1);
  useEffect(() => {
    scale.set(
      withTiming(fill ? cover : 1, { duration: ZOOM_MS, easing: Easing.out(Easing.cubic) }),
    );
  }, [fill, cover, scale]);

  return useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
}
