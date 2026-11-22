import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Width of each black side bar in the phone layout (see side-bars). */
export const SideBarWidth = 80;

/**
 * A window whose shorter side is this wide is bigger than any phone held upright (the widest,
 * the iPhone Duo folded shut, is 466pt).
 */
export const LargeScreenMinSide = 500;

/**
 * The widest a regular iPhone gets (the Pro Max models, 440pt). The landscape lock and the
 * "turn your phone" intro are only for windows this narrow; the iPhone Duo's outer screen
 * (466pt) and anything bigger turn freely.
 */
export const PhoneMaxSide = 440;

/**
 * How the watch screen is laid out, from the window's shape:
 * - `bars`: a phone-sized window in landscape. The video sits between two black side bars.
 * - `theater`: a big window in landscape, such as the iPhone Duo opened flat. The video runs
 *   edge to edge with a bar of controls across the top and its stats along the bottom.
 * - `stacked`: an upright window, such as the Duo opened flat and held upright, or skriin
 *   beside another app. The video sits on top, with the four functions and "Up next" under it.
 */
export type WatchLayout = 'bars' | 'theater' | 'stacked';

export function layoutFor(width: number, height: number): WatchLayout {
  if (height > width) return 'stacked';
  return Math.min(width, height) >= LargeScreenMinSide ? 'theater' : 'bars';
}

/**
 * The watch screen's layout and its stage, the area the video pages fill: the whole window,
 * except in `stacked`, where it's a 16:9 strip across the top. `side` is how far the picture
 * keeps in from each edge (the side bars, or nothing).
 */
export function useWatchStage() {
  const { width, height } = useWindowDimensions();
  const layout = layoutFor(width, height);
  return {
    layout,
    width,
    height: layout === 'stacked' ? Math.round((width * 9) / 16) : height,
    side: layout === 'bars' ? SideBarWidth : 0,
  };
}

/** Height of the views / creator / likes row along the bottom of the stage (no side bars). */
export const StatsRowHeight = 44;

/**
 * How far the stats row sits from the bottom of the stage: clear of the home indicator when
 * the stage reaches the bottom of the screen (theater), flush when "Up next" is below it.
 */
export function useStatsRowBottom() {
  const insets = useSafeAreaInsets();
  const { layout } = useWatchStage();
  return layout === 'theater' ? insets.bottom : 0;
}

/**
 * Set by the watch screen when its layout has no side bars, so every side-bar button on it
 * (go live, profile, share, the stats) stays out of the way. Other screens keep their bars.
 */
export const BarsHiddenContext = createContext(false);

export function useBarsHidden() {
  return useContext(BarsHiddenContext);
}
