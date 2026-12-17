// The opening animation. It starts on exactly the native splash image (the clock on the
// dome's peak, hands at 12), then the clock glides to the bottom right while its hands sweep
// into a check, landing on the app icon, and fades into the app. Plays once per cold start;
// a tap skips it, and with reduce motion on it just fades.
//
// The layers come from scripts/brand/brand.py (assets/intro/*). Keep the numbers below in step
// with that script: everything is in its 1024-unit icon space.
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';

const NAVY = '#141A20';
const CYAN = '#34C9E8';
const SIZE = 160; // dp: must match imageWidth of expo-splash-screen in app.json
const k = SIZE / 1024;

const SHIFT = -14;
const START = { x: 510.5, y: 659 - 286 + 4 + SHIFT, r: 112 };
const END = { x: 712, y: 568 + SHIFT, r: 96 };
const CTRL = { x: 700, y: 380 + SHIFT };
const FACE = 252; // assets/intro/clock.png covers 2 x ceil(112 x 1.12) units
const SHORT = 0.36, LONG = 0.62, WIDTH = 0.3;
const SHORT_END = 315, LONG_END = 360 + 38;
const PIVOT_END = { x: -0.06, y: 0.16 };

const HOLD = 150, MOVE = 1200, REST = 500, FADE = 350;

const easeIO = (x: number) => x * x * (3 - 2 * x);
const sweep = (p: number) => easeIO(p) + 0.05 * Math.sin(Math.PI * Math.min(Math.max((p - 0.72) / 0.28, 0), 1));
const STEPS = Array.from({ length: 41 }, (_, i) => i / 40);

function track(f: (p: number) => number) {
  return { inputRange: STEPS, outputRange: STEPS.map(f) };
}

export function IntroSplash({ reduceMotion, onDone }: { reduceMotion: boolean; onDone: () => void }) {
  const p = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [loaded, setLoaded] = useState(0);
  const [skipping, setSkipping] = useState(false);
  const started = useRef(false);

  const finish = (ms: number) => {
    setSkipping(true);
    Animated.timing(fade, { toValue: 0, duration: ms, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => onDone());
  };

  // Hand over from the native splash once both layers have drawn (or after a short wait).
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
        if (reduceMotion || systemReduce) return finish(250);
        anim = Animated.sequence([
          Animated.delay(HOLD),
          Animated.timing(p, { toValue: 1, duration: MOVE, easing: Easing.linear, useNativeDriver: true }),
          Animated.delay(REST),
        ]);
        anim.start(({ finished }) => finished && finish(FADE));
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
    const R = START.r;
    return {
      tx: p.interpolate(track((q) => (at(q).x - START.x) * k)),
      ty: p.interpolate(track((q) => (at(q).y - START.y) * k)),
      scale: p.interpolate(track((q) => at(q).r / START.r)),
      px: p.interpolate(track((q) => R * PIVOT_END.x * at(q).m * k)),
      py: p.interpolate(track((q) => R * PIVOT_END.y * at(q).m * k)),
      shortRot: p.interpolate({ ...track((q) => SHORT_END * sweep(q)), outputRange: STEPS.map((q) => `${SHORT_END * sweep(q)}deg`) }),
      longRot: p.interpolate({ ...track((q) => LONG_END * sweep(q)), outputRange: STEPS.map((q) => `${LONG_END * sweep(q)}deg`) }),
    };
  }, [p]);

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
    <Animated.View style={[StyleSheet.absoluteFill, styles.wrap, { opacity: fade }]} pointerEvents={skipping ? 'none' : 'auto'}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => !skipping && finish(200)} accessibilityLabel="Skip intro" />
      <View style={styles.box} pointerEvents="none">
        <Image source={require('../../assets/intro/base.png')} style={styles.base} fadeDuration={0} onLoad={() => setLoaded((n) => n + 1)} />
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
          <Image source={require('../../assets/intro/clock.png')} style={{ width: face, height: face }} fadeDuration={0} onLoad={() => setLoaded((n) => n + 1)} />
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: s.px }, { translateY: s.py }] }]}>
            {hand(SHORT, s.shortRot)}
            {hand(LONG, s.longRot)}
          </Animated.View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center', zIndex: 100, elevation: 100 },
  box: { width: SIZE, height: SIZE },
  base: { position: 'absolute', width: SIZE, height: SIZE },
});
