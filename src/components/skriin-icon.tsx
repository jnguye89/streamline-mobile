import { Image } from 'expo-image';

// skriin's own icons ("Light set" v1 + v1.1): thin rounded outlines drawn on a 24 pt grid,
// white on transparent at 32 pt (@2x/@3x alongside). The app tints them; React Native picks
// the right density by itself.
const Icons = {
  ads: require('@/assets/images/icons/ads.png'),
  back: require('@/assets/images/icons/back.png'),
  check: require('@/assets/images/icons/check.png'),
  close: require('@/assets/images/icons/close.png'),
  edit: require('@/assets/images/icons/edit.png'),
  eye: require('@/assets/images/icons/eye.png'),
  eye_small: require('@/assets/images/icons/eye_small.png'),
  flip_camera: require('@/assets/images/icons/flip_camera.png'),
  globe: require('@/assets/images/icons/globe.png'),
  go_live: require('@/assets/images/icons/go_live.png'),
  heart: require('@/assets/images/icons/heart.png'),
  heart_filled: require('@/assets/images/icons/heart_filled.png'),
  lock: require('@/assets/images/icons/lock.png'),
  loop: require('@/assets/images/icons/loop.png'),
  mic: require('@/assets/images/icons/mic.png'),
  mic_off: require('@/assets/images/icons/mic_off.png'),
  more: require('@/assets/images/icons/more.png'),
  person: require('@/assets/images/icons/person.png'),
  person_add: require('@/assets/images/icons/person_add.png'),
  play: require('@/assets/images/icons/play.png'),
  share: require('@/assets/images/icons/share.png'),
  star: require('@/assets/images/icons/star.png'),
  store: require('@/assets/images/icons/store.png'),
  swipe_hint: require('@/assets/images/icons/swipe_hint.png'),
  tag: require('@/assets/images/icons/tag.png'),
  upload: require('@/assets/images/icons/upload.png'),
  watch: require('@/assets/images/icons/watch.png'),
  yap: require('@/assets/images/icons/yap.png'),
} as const;

export type SkriinIconName = keyof typeof Icons;

/**
 * Sizes from the icon spec: 26 pt for side-bar icons and the camera screen's round seats, 21 pt for play, 12 pt for the eye under LIVE, 14 pt on video cards, 9 pt for
 * the edit badge. The line thins and thickens with the size, as drawn.
 */
type SkriinIconProps = {
  name: SkriinIconName;
  size: number;
  /** Defaults to white, the colour of every icon over video. */
  color?: string;
};

export function SkriinIcon({ name, size, color = '#ffffff' }: SkriinIconProps) {
  return (
    <Image
      source={Icons[name]}
      style={{ width: size, height: size }}
      tintColor={color}
      contentFit="contain"
      accessible={false}
    />
  );
}
