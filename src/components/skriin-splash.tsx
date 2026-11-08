import * as SplashScreen from 'expo-splash-screen';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  type EasingFunction,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

/**
 * The launch splash, from the skriin open-flow kit: the native launch screen (indigo with the
 * white TV glyph, set up in app.json) hands over to this overlay on the same frame, the camera
 * lens blinks red ("on air"), "skriin ai TV" and "Everyone gets a channel." come in, then the TV screen switches on and we fly through it into the app.
 *
 * The app renders underneath from the start, so it loads in parallel. The splash adds no waiting
 * of its own: it reveals once `ready` is true and its short animation has played (≈ 2.1 s, or
 * ≈ 0.8 s for the 'returning' variant without the text), or after `maxWaitMs` regardless.
 *
 * Only Views and two small text PNGs: no video, GIF, fonts or SVG.
 */

SplashScreen.preventAutoHideAsync().catch(() => {});

export type SplashVariant = 'first' | 'returning';

export type SplashDoneInfo = {
  variant: SplashVariant;
  /** ms from the splash first drawing to the app being fully visible */
  ms: number;
  /** whether the reveal had to wait for `ready` after the animation finished */
  waitedForReady: boolean;
  /** whether `maxWaitMs` forced the reveal */
  timedOut: boolean;
};

type Props = {
  /** true once what's underneath can show without a spinner */
  ready: boolean;
  /** 'first' shows the wordmark and tagline; 'returning' is the quick version without them */
  variant?: SplashVariant;
  /** reveal anyway after this long (ms from mount) */
  maxWaitMs?: number;
  /** fires once the app is fully visible */
  onDone?: (info: SplashDoneInfo) => void;
  children: ReactNode;
};

// ── Brand ────────────────────────────────────────────────────────────────────
const Indigo = '#4F46E5';
const Red = '#EF4444';
const White = '#FFFFFF';

// Must equal `imageWidth` of expo-splash-screen in app.json, or the hand-off jumps.
const LOGO_WIDTH = 144;
const U = LOGO_WIDTH / 64; // pt per unit of the 64-unit logo grid

// Geometry, relative to the centre of the TV screen (logo grid point 32,37).
const HOLE_W = 39 * U;
const HOLE_H = 25 * U;
const HOLE_R = 2.5 * U;
const RING_W = 49 * U;
const RING_H = 35 * U;
const RING_R = 7.5 * U;
const RING_BORDER = 5 * U + 0.5; // +0.5 pt overlaps the frame's inner edge: no hairline seam
const PILL_W = 16 * U;
const PILL_H = 8 * U;
const PILL_CY = -22 * U;
const LENS_D = 4.4 * U;
const START_TY = 5 * U; // the TV screen centre sits 5 units below the tile centre (= screen centre)

// Text PNGs (sizes in pt)
const WORDMARK = { w: 181.75, h: 26.67 };
const TAGLINE = { w: 200, h: 16.04 };
const WORDMARK_TOP = 17.5 * U + 30; // 30 pt under the TV
const TAGLINE_TOP = WORDMARK_TOP + WORDMARK.h + 14;
const GROUP_TOP = PILL_CY - PILL_H / 2;
const GROUP_BOTTOM = TAGLINE_TOP + TAGLINE.h;
const LIFTED_TY = -(GROUP_TOP + GROUP_BOTTOM) / 2; // centres glyph + wordmark + tagline on screen

// Zoom-through: scale grows exponentially (feels like constant speed toward the screen)
const ZOOM_END = 20;
const ZOOM_IN = Array.from({ length: 11 }, (_, i) => i / 10);
const ZOOM_OUT = ZOOM_IN.map((p) => Math.pow(ZOOM_END, p));
const GLYPH_FADE_IN = [0, 0.26, 0.46, 1];

// ── Timeline (ms) ────────────────────────────────────────────────────────────
const INTRO = {
  first: {
    lensDelay: 100, lensDur: 300, pulseDelay: 150, pulseDur: 650, liftDelay: 280, liftDur: 480,
    wordDelay: 380, tagDelay: 520, textDur: 420, total: 1200,
  },
  returning: {
    lensDelay: 60, lensDur: 220, pulseDelay: 80, pulseDur: 450, liftDelay: 0, liftDur: 0,
    wordDelay: 0, tagDelay: 0, textDur: 0, total: 300,
  },
} as const;
const REVEAL = {
  first: {
    textOut: 180, crt: 60, crtDur: 200, indigoOff: 260, whiteFade: 280, whiteDur: 200,
    zoom: 360, zoomDur: 560, tyDur: 420, contentDur: 700,
  },
  returning: {
    textOut: 0, crt: 0, crtDur: 160, indigoOff: 160, whiteFade: 180, whiteDur: 160,
    zoom: 220, zoomDur: 480, tyDur: 360, contentDur: 600,
  },
} as const;
const CONTENT_START_SCALE = 1.1;

const outCubic = Easing.out(Easing.cubic);
const timing = (
  value: Animated.Value,
  toValue: number,
  duration: number,
  delay = 0,
  easing: EasingFunction = outCubic
) => Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: true });

export function SkriinSplash({
  ready,
  variant = 'first',
  maxWaitMs = 4000,
  onDone,
  children,
}: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const BORDER = Math.ceil(Math.hypot(W, H)); // indigo around the TV screen: covers the phone at every moment

  const [visible, setVisible] = useState(true);
  const [introDone, setIntroDone] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  const mountedAt = useRef(0);
  const introEndedAt = useRef(0);
  const reduceMotion = useRef(false);
  const started = useRef(false);
  const revealing = useRef(false);
  const breathing = useRef<Animated.CompositeAnimation | null>(null);

  const [v] = useState(() => ({
    ty: new Animated.Value(START_TY),
    zoom: new Animated.Value(0),
    lensScale: new Animated.Value(0),
    lensOpacity: new Animated.Value(0),
    lensBreath: new Animated.Value(1),
    pulse: new Animated.Value(0),
    word: new Animated.Value(0),
    tag: new Animated.Value(0),
    textOut: new Animated.Value(1),
    indigoScreen: new Animated.Value(1),
    white: new Animated.Value(0),
    whiteScaleY: new Animated.Value(0.04),
    overlay: new Animated.Value(1),
    content: new Animated.Value(CONTENT_START_SCALE),
  }));

  // 1) Our first frame is identical to the native launch screen → hide it, then animate.
  const onLayout = useCallback(() => {
    if (started.current) return;
    started.current = true;
    mountedAt.current = Date.now();
    requestAnimationFrame(async () => {
      reduceMotion.current = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      SplashScreen.hide();
      if (reduceMotion.current) {
        v.content.setValue(1);
        setIntroDone(true);
        return;
      }
      const t = INTRO[variant];
      const parts: Animated.CompositeAnimation[] = [
        timing(v.lensOpacity, 1, 80, t.lensDelay, Easing.linear),
        timing(v.lensScale, 1, t.lensDur, t.lensDelay, Easing.out(Easing.back(2))),
        timing(v.pulse, 1, t.pulseDur, t.pulseDelay),
        Animated.delay(t.total),
      ];
      if (variant === 'first') {
        parts.push(
          timing(v.ty, LIFTED_TY, t.liftDur, t.liftDelay, Easing.inOut(Easing.cubic)),
          timing(v.word, 1, t.textDur, t.wordDelay),
          timing(v.tag, 1, t.textDur, t.tagDelay)
        );
      }
      Animated.parallel(parts).start(() => {
        introEndedAt.current = Date.now();
        setIntroDone(true);
      });
    });
  }, [v, variant]);

  // 2) Safety net: never hold anyone longer than maxWaitMs.
  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), maxWaitMs);
    return () => clearTimeout(id);
  }, [maxWaitMs]);

  // 3) Not ready yet when the intro ends → the on-air lens breathes (a branded loading state).
  useEffect(() => {
    if (!introDone || ready || timedOut || reduceMotion.current || revealing.current) return;
    breathing.current = Animated.loop(
      Animated.sequence([
        timing(v.lensBreath, 0.45, 450, 0, Easing.inOut(Easing.sin)),
        timing(v.lensBreath, 1, 450, 0, Easing.inOut(Easing.sin)),
      ])
    );
    breathing.current.start();
    return () => breathing.current?.stop();
  }, [introDone, ready, timedOut, v]);

  // 4) Reveal: the TV screen switches on, then fly through it into the app.
  useEffect(() => {
    if (!introDone || !(ready || timedOut) || revealing.current) return;
    revealing.current = true;
    breathing.current?.stop();
    v.lensBreath.setValue(1);
    const waitedForReady = introEndedAt.current > 0 && Date.now() - introEndedAt.current > 50;

    const finish = () => {
      setVisible(false);
      onDone?.({
        variant,
        ms: Date.now() - mountedAt.current,
        waitedForReady,
        timedOut: !ready && timedOut,
      });
    };

    if (reduceMotion.current) {
      timing(v.overlay, 0, 250, 0, Easing.inOut(Easing.quad)).start(finish);
      return;
    }

    const r = REVEAL[variant];
    Animated.parallel([
      timing(v.textOut, 0, 180, r.textOut),
      Animated.sequence([
        Animated.delay(r.crt),
        timing(v.white, 1, 1, 0, Easing.linear),
        Animated.delay(Math.max(0, r.whiteFade - r.crt - 1)),
        timing(v.white, 0, r.whiteDur, 0, Easing.out(Easing.quad)),
      ]),
      timing(v.whiteScaleY, 1, r.crtDur, r.crt),
      timing(v.indigoScreen, 0, 40, r.indigoOff, Easing.linear),
      timing(v.zoom, 1, r.zoomDur, r.zoom, Easing.in(Easing.cubic)),
      timing(v.ty, 0, r.tyDur, r.zoom, Easing.inOut(Easing.cubic)),
      timing(v.content, 1, r.contentDur, r.zoom),
    ]).start(finish);
  }, [introDone, ready, timedOut, v, variant, onDone]);

  const scale = v.zoom.interpolate({ inputRange: ZOOM_IN, outputRange: ZOOM_OUT });
  // zoom 0.26 ≈ 2.2×, 0.46 ≈ 4× (scale = 20^zoom)
  const glyphOpacity = v.zoom.interpolate({ inputRange: GLYPH_FADE_IN, outputRange: [1, 1, 0, 0] });
  const lensOpacity = Animated.multiply(v.lensOpacity, v.lensBreath);
  const pulseScale = v.pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 3.4] });
  const pulseOpacity = v.pulse.interpolate({ inputRange: [0, 0.02, 1], outputRange: [0, 0.6, 0] });
  const wordOpacity = Animated.multiply(v.word, v.textOut);
  const tagOpacity = Animated.multiply(v.tag, v.textOut);
  const wordY = v.word.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  const tagY = v.tag.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  return (
    <View style={styles.root}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: v.content }] }]}>
        {children}
      </Animated.View>

      {visible && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity: v.overlay }]}
          onLayout={onLayout}>
          <StatusBar barStyle="light-content" />
          {/* 0×0 origin at the screen centre: scaling happens around the TV screen */}
          <Animated.View
            style={[
              styles.origin,
              { left: W / 2, top: H / 2, transform: [{ translateY: v.ty }, { scale }] },
            ]}>
            {/* indigo everywhere except the TV screen (overflow hidden = Core Animation border, stays sharp at 20×) */}
            <View
              style={{
                position: 'absolute',
                left: -HOLE_W / 2 - BORDER,
                top: -HOLE_H / 2 - BORDER,
                width: HOLE_W + 2 * BORDER,
                height: HOLE_H + 2 * BORDER,
                borderWidth: BORDER,
                borderColor: Indigo,
                borderRadius: HOLE_R + BORDER,
                overflow: 'hidden',
              }}
            />
            <Animated.View
              style={[styles.screen, { backgroundColor: Indigo, opacity: v.indigoScreen }]}
            />
            <Animated.View
              style={[
                styles.screen,
                {
                  backgroundColor: White,
                  opacity: v.white,
                  transform: [{ scaleY: v.whiteScaleY }],
                },
              ]}
            />
            {/* white TV glyph: fades as we pass through it, so the indigo opens like a window */}
            <Animated.View style={[styles.origin, { opacity: glyphOpacity }]}>
              <View style={styles.ring} />
              <View style={styles.pill} />
              <View style={[styles.lens, { backgroundColor: Indigo }]} />
              <Animated.View
                style={[
                  styles.lens,
                  {
                    backgroundColor: Red,
                    opacity: lensOpacity,
                    transform: [{ scale: v.lensScale }],
                  },
                ]}
              />
              <Animated.View
                style={[styles.pulse, { opacity: pulseOpacity, transform: [{ scale: pulseScale }] }]}
              />
            </Animated.View>
            {variant === 'first' && (
              <>
                <Animated.Image
                  source={require('@/assets/images/splash-wordmark.png')}
                  accessibilityLabel="skriin ai TV"
                  style={[
                    styles.wordmark,
                    { opacity: wordOpacity, transform: [{ translateY: wordY }] },
                  ]}
                />
                <Animated.Image
                  source={require('@/assets/images/splash-tagline.png')}
                  accessibilityLabel="Everyone gets a channel."
                  style={[styles.tagline, { opacity: tagOpacity, transform: [{ translateY: tagY }] }]}
                />
              </>
            )}
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  origin: { position: 'absolute', width: 0, height: 0 },
  screen: {
    position: 'absolute',
    left: -HOLE_W / 2 - 0.5,
    top: -HOLE_H / 2 - 0.5,
    width: HOLE_W + 1,
    height: HOLE_H + 1,
    borderRadius: HOLE_R,
  },
  ring: {
    position: 'absolute',
    left: -RING_W / 2,
    top: -RING_H / 2,
    width: RING_W,
    height: RING_H,
    borderWidth: RING_BORDER,
    borderColor: White,
    borderRadius: RING_R,
    overflow: 'hidden',
  },
  pill: {
    position: 'absolute',
    left: -PILL_W / 2,
    top: PILL_CY - PILL_H / 2,
    width: PILL_W,
    height: PILL_H,
    borderRadius: PILL_H / 2,
    backgroundColor: White,
  },
  lens: {
    position: 'absolute',
    left: -LENS_D / 2,
    top: PILL_CY - LENS_D / 2,
    width: LENS_D,
    height: LENS_D,
    borderRadius: LENS_D / 2,
  },
  pulse: {
    position: 'absolute',
    left: -LENS_D / 2,
    top: PILL_CY - LENS_D / 2,
    width: LENS_D,
    height: LENS_D,
    borderRadius: LENS_D / 2,
    borderWidth: 0.5 * U,
    borderColor: Red,
    overflow: 'hidden',
  },
  wordmark: {
    position: 'absolute',
    left: -WORDMARK.w / 2,
    top: WORDMARK_TOP,
    width: WORDMARK.w,
    height: WORDMARK.h,
  },
  tagline: {
    position: 'absolute',
    left: -TAGLINE.w / 2,
    top: TAGLINE_TOP,
    width: TAGLINE.w,
    height: TAGLINE.h,
  },
});
