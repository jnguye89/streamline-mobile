/**
 * The "Turn your phone 90°" intro videos, bundled with the app so they start instantly and
 * offline — a different one on every open. 720p re-encodes of the open-flow kit's intros.
 */

import { File, Paths } from 'expo-file-system';

export type Intro = {
  id: string;
  /** The line the video lands on after the turn. */
  line: string;
  video: number;
  /** The video's first frame, shown under it until it plays. */
  poster: number;
  /** Months (0 = January) it may show in; every month when absent. */
  months?: number[];
};

const Intros: Intro[] = [
  {
    id: 'city',
    line: 'Stay in tonight.',
    video: require('@/assets/intros/city.mp4'),
    poster: require('@/assets/intros/city.jpg'),
  },
  {
    id: 'sunflower',
    line: 'Enjoy the view.',
    video: require('@/assets/intros/sunflower.mp4'),
    poster: require('@/assets/intros/sunflower.jpg'),
  },
  {
    id: 'mountain',
    line: 'Sit back and watch.',
    video: require('@/assets/intros/mountain.mp4'),
    poster: require('@/assets/intros/mountain.jpg'),
  },
  {
    id: 'holiday',
    line: 'The show starts now.',
    video: require('@/assets/intros/holiday.mp4'),
    poster: require('@/assets/intros/holiday.jpg'),
    months: [10, 11, 0],
  },
  {
    id: 'sunset',
    line: 'Now you’re watching.',
    video: require('@/assets/intros/sunset.mp4'),
    poster: require('@/assets/intros/sunset.jpg'),
  },
  {
    id: 'palm',
    line: 'Welcome. Get comfy.',
    video: require('@/assets/intros/palm.mp4'),
    poster: require('@/assets/intros/palm.jpg'),
  },
  {
    id: 'dawn',
    line: 'Let’s watch.',
    video: require('@/assets/intros/dawn.mp4'),
    poster: require('@/assets/intros/dawn.jpg'),
  },
  {
    id: 'forest',
    line: 'Take it all in.',
    video: require('@/assets/intros/forest.mp4'),
    poster: require('@/assets/intros/forest.jpg'),
  },
  {
    id: 'fire',
    line: 'Pull up a seat.',
    video: require('@/assets/intros/fire.mp4'),
    poster: require('@/assets/intros/fire.jpg'),
  },
];

// The id of the intro this device played last, so the next open shows a different one. Made on
// first use: constructing it at import throws on web, which breaks the server export.
const lastIntro = () => new File(Paths.document, 'last-intro');

/** A random intro that's in season, never the one this device played last. */
export function pickIntro(now = new Date()): Intro {
  let last: string | null = null;
  try {
    const file = lastIntro();
    last = file.exists ? file.textSync().trim() : null;
  } catch {}

  const inSeason = Intros.filter((intro) => !intro.months || intro.months.includes(now.getMonth()));
  const candidates = inSeason.filter((intro) => intro.id !== last);
  const pool = candidates.length ? candidates : inSeason;
  const intro = pool[Math.floor(Math.random() * pool.length)];

  try {
    lastIntro().writeSync(intro.id);
  } catch {}
  return intro;
}
