// The opening animation, in the app's light or dark look. The native splash is plain (navy or cream) (Android crops its image to a small
// circle, which would cut the plate off at this size), so the logo fades in here: the clock on
// the dome's peak with its hands at 12. The clock then glides to the bottom right while its
// hands sweep into a check, landing on the app icon. Then the logo lifts away and the app
// settles in underneath. Plays once per cold start; a tap skips it, and with reduce motion on
// it just fades.
//
// The layers come from scripts/brand/brand.py (assets/intro/*). Keep the numbers below in step
// with that script: everything is in its 1024-unit icon space.
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

const CYAN = '#34C9E8';
// Dark mode: navy, a lighter slate glow behind the logo falling to deeper navy at the edges.
// Light mode: cream, a white glow falling to a deeper cream, with the logo in navy.
const LOOK = {
  dark: { bg: '#141A20', glowIn: '#242E3A', glowOut: '#0C1014',
    base: require('../../assets/intro/base.png'), clock: require('../../assets/intro/clock.png') },
  light: { bg: '#F6F3EE', glowIn: '#FFFFFF', glowOut: '#E8E1D6',
    base: require('../../assets/intro/base-light.png'), clock: require('../../assets/intro/clock-light.png') },
};
const SIZE = 300; // dp
const k = SIZE / 1024;

const SHIFT = -14;
const START = { x: 510.5, y: 659 - 286 + 4 + SHIFT, r: 112 };
const END = { x: 712, y: 568 + SHIFT, r: 96 };
const CTRL = { x: 700, y: 380 + SHIFT };
const FACE = 252; // assets/intro/clock.png covers 2 x ceil(112 x 1.12) units
const SHORT = 0.36, LONG = 0.62, WIDTH = 0.3;
const SHORT_END = 315, LONG_END = 360 + 38;
const PIVOT_END = { x: -0.06, y: 0.16 };

const ENTER = 200, HOLD = 150, MOVE = 1200, REST = 450, EXIT = 650;

const easeIO = (x: number) => x * x * (3 - 2 * x);
const sweep = (p: number) => easeIO(p) + 0.05 * Math.sin(Math.PI * Math.min(Math.max((p - 0.72) / 0.28, 0), 1));
const STEPS = Array.from({ length: 41 }, (_, i) => i / 40);
const track = (f: (p: number) => number) => ({ inputRange: STEPS, outputRange: STEPS.map(f) });
const turn = (f: (p: number) => number) => ({ inputRange: STEPS, outputRange: STEPS.map((q) => `${f(q)}deg`) });

// The exit runs on one 0..1 value: the logo lifts and fades first (to 0.4), then the navy clears
// while the app underneath settles from slightly small to full size.
export const exitStyle = (exit: Animated.Value) => ({
  opacity: exit.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.35, 1] }),
  transform: [{ scale: exit.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.96, 0.96, 1] }) }],
});

type Props = { dark: boolean; reduceMotion: boolean; exit: Animated.Value; onDone: () => void };

export function IntroSplash({ dark, reduceMotion, exit, onDone }: Props) {
  const look = dark ? LOOK.dark : LOOK.light;
  const p = useRef(new Animated.Value(0)).current;
  const enter = useRef(new Animated.Value(0)).current;
  const [loaded, setLoaded] = useState(0);
  const [skipping, setSkipping] = useState(false);
  const started = useRef(false);
  const { width, height } = useWindowDimensions();

  const finish = (ms: number) => {
    setSkipping(true);
    Animated.timing(exit, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => onDone());
  };

  // Start once both layers have drawn (or after a short wait), hiding the native splash.
  useEffect(() => {
    const t = setTimeout(() => setLoaded(2), 700);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (loaded < 2 || started.current) return;
    started.current = true;
    SplashScreen.hideAsync().catch(() => {});
    let anim: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((systemReduce) => {
        if (reduceMotion || systemReduce) {
          enter.setValue(1);
          return finish(350);
        }
        anim = Animated.sequence([
          Animated.timing(enter, { toValue: 1, duration: ENTER, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.delay(HOLD),
          Animated.timing(p, { toValue: 1, duration: MOVE, easing: Easing.linear, useNativeDriver: true }),
          Animated.delay(REST),
        ]);
        anim.start(({ finished }) => finished && finish(EXIT));
      });
    return () => anim?.stop();
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once, when the layers are ready

  const s = useMemo(() => {
    const at = (q: number) => {
      const m = easeIO(q);
      return {
        x: (1 - m) ** 2 * START.x + 2 * (1 - m) * m * CTRL.x + m * m * END.x,
        y: (1 - m) ** 2 * START.y + 2 * (1 - m) * m * CTRL.y + m * m * END.y,
        r: START.r + (END.r - START.r) * m,
        m,
      };
    };
    const lift = { inputRange: [0, 0.4], extrapolate: 'clamp' as const };
    return {
      tx: p.interpolate(track((q) => (at(q).x - START.x) * k)),
      ty: p.interpolate(track((q) => (at(q).y - START.y) * k)),
      scale: p.interpolate(track((q) => at(q).r / START.r)),
      px: p.interpolate(track((q) => START.r * PIVOT_END.x * at(q).m * k)),
      py: p.interpolate(track((q) => START.r * PIVOT_END.y * at(q).m * k)),
      shortRot: p.interpolate(turn((q) => SHORT_END * sweep(q))),
      longRot: p.interpolate(turn((q) => LONG_END * sweep(q))),
      logoOpacity: Animated.multiply(enter, exit.interpolate({ ...lift, outputRange: [1, 0] })),
      logoScale: exit.interpolate({ ...lift, outputRange: [1, 1.08] }),
      logoLift: exit.interpolate({ ...lift, outputRange: [0, -10] }),
      navy: exit.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 1, 0] }),
    };
  }, [p, enter, exit]);

  const face = FACE * k;
  const R = START.r * k;
  const w = WIDTH * R;
  const hand = (len: number, rot: Animated.AnimatedInterpolation<string>) => {
    const L = len * R;
    return (
      <Animated.View
        style={{
          position: 'absolute',
          left: face / 2 - w / 2,
          top: face / 2 - L - w / 2,
          width: w,
          height: L + w,
          borderRadius: w / 2,
          backgroundColor: CYAN,
          transformOrigin: [w / 2, L + w / 2, 0],
          transform: [{ rotate: rot }],
        }}
      />
    );
  };

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: look.bg, opacity: s.navy }]} pointerEvents={skipping ? 'none' : 'auto'}>
      {/* The glow fades in with the logo over the flat navy of the native splash. */}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: enter }]} pointerEvents="none">
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="glow" cx={width / 2} cy={height / 2} rx={width * 0.75} ry={width * 0.94} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={look.glowIn} />
              <Stop offset="1" stopColor={look.glowOut} />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} fill="url(#glow)" />
        </Svg>
      </Animated.View>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => !skipping && finish(350)} accessibilityLabel="Skip intro" />
      <Animated.View
        style={[styles.box, { opacity: s.logoOpacity, transform: [{ translateY: s.logoLift }, { scale: s.logoScale }] }]}
        pointerEvents="none"
      >
        <Image source={look.base} style={styles.base} fadeDuration={0} onLoad={() => setLoaded((n) => n + 1)} />
        <Animated.View
          style={{
            position: 'absolute',
            left: (START.x - FACE / 2) * k,
            top: (START.y - FACE / 2) * k,
            width: face,
            height: face,
            transform: [{ translateX: s.tx }, { translateY: s.ty }, { scale: s.scale }],
          }}
        >
          <Image source={look.clock} style={{ width: face, height: face }} fadeDuration={0} onLoad={() => setLoaded((n) => n + 1)} />
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: s.px }, { translateY: s.py }] }]}>
            {hand(SHORT, s.shortRot)}
            {hand(LONG, s.longRot)}
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', zIndex: 100, elevation: 100 },
  box: { width: SIZE, height: SIZE },
  base: { position: 'absolute', width: SIZE, height: SIZE },
});
