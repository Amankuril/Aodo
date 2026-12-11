import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Dimensions, StatusBar, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  Extrapolation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Motorbike, MapPin, Pizza, Apple, Milk, Car, ShoppingBag, Croissant } from 'lucide-react-native';
import { onHomeReady } from '../utils/startup';
import { startBootLoad } from '../utils/bootLoad';
import { haptic } from '../utils/haptics';

/*
 * The opening: about two seconds, then Home.
 *  1. black with the logo at the native splash's size, so the hand-off from the system splash is seamless
 *  2. the logo's yellow bursts out of it to fill the screen while the logo pops, and the things you can order fly out of it
 *  3. a rider drives a curved road under the logo, leaving a dotted trail, to a pin that pops when it arrives
 *  4. fades out once Home has its data
 * A tap anywhere makes the logo jump (with a light tick and a ripple where the finger was) and, once Home is ready, skips the rest.
 * Drawn before the theme exists, so the brand colours from the logo are written here.
 */

const { width: W, height: H } = Dimensions.get('window');
const YELLOW = '#FDFC04'; // the logo's background
const NAVY = '#0B2A8F'; // the logo's blue
const RED = '#E53935'; // the logo's pin
const GREEN = '#2E9D3A'; // the logo's green

const NATIVE_LOGO_SIZE = 220; // splash_background.xml
const LOGO_SIZE = 260;
const CX = W / 2;
const CY = H / 2 - 40;
const BURST_D = Math.ceil(Math.hypot(W, H) * 2) + 40; // a circle this wide, centred on the logo, covers every corner

// The road: a quadratic curve under the logo, from off the left edge to the pin.
const ROAD_Y = CY + LOGO_SIZE / 2 + 70;
const P0 = { x: -40, y: ROAD_Y + 10 };
const P1 = { x: W * 0.42, y: ROAD_Y + 90 };
const P2 = { x: W * 0.78, y: ROAD_Y };
const RIDER = 44;
const DOTS = 9;

// Timeline (ms)
const HOLD = 150;
const BURST_MS = 450;
const BURST_END = HOLD + BURST_MS;
const ICONS_AT = HOLD + 120;
const ICONS_MS = 750;
const RIDE_AT = 650;
const RIDE_MS = 850;
const ARRIVE_AT = RIDE_AT + RIDE_MS;
// Home mounts once the ride is over (mounting it mid-animation starves the UI thread and the motion stutters)
const MOUNT_AT = ARRIVE_AT + 80;
const MIN_EXIT_AT = 2000;
const TAP_EXIT_AT = 1100; // a tap may skip ahead from here, if Home is ready
const EXIT_AT = MIN_EXIT_AT + 3000; // the latest: fades even if Home is not ready
const EXIT_MS = 300;

const BURST_ICONS = [
  { Icon: Pizza, angle: -150, color: RED },
  { Icon: Apple, angle: -105, color: GREEN },
  { Icon: Milk, angle: -60, color: NAVY },
  { Icon: Croissant, angle: -20, color: RED },
  { Icon: ShoppingBag, angle: 25, color: GREEN },
  { Icon: Car, angle: 160, color: NAVY },
];

function roadPoint(t) {
  'worklet';
  const u = 1 - t;
  return {
    x: u * u * P0.x + 2 * u * t * P1.x + t * t * P2.x,
    y: u * u * P0.y + 2 * u * t * P1.y + t * t * P2.y,
  };
}

function roadAngle(t) {
  'worklet';
  const dx = 2 * (1 - t) * (P1.x - P0.x) + 2 * t * (P2.x - P1.x);
  const dy = 2 * (1 - t) * (P1.y - P0.y) + 2 * t * (P2.y - P1.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** One of the things you can order, thrown out of the logo as it pops. */
function BurstIcon({ Icon, angle, color, progress }) {
  const rad = (angle * Math.PI) / 180;
  const reach = LOGO_SIZE / 2 + 56;
  const a = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: interpolate(p, [0, 0.15, 0.7, 1], [0, 1, 1, 0], Extrapolation.CLAMP),
      transform: [
        { translateX: Math.cos(rad) * reach * p },
        { translateY: Math.sin(rad) * reach * p },
        { scale: interpolate(p, [0, 0.3, 1], [0.3, 1.15, 0.8], Extrapolation.CLAMP) },
        { rotate: `${angle / 6 * p}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[s.burstIcon, a]}>
      <Icon size={22} color={color} strokeWidth={2.4} />
    </Animated.View>
  );
}

/** A trail dot that appears as the rider passes it. */
function TrailDot({ at, ride }) {
  const pt = roadPoint(at);
  const a = useAnimatedStyle(() => {
    const on = interpolate(ride.value, [at - 0.02, at + 0.06], [0, 1], Extrapolation.CLAMP);
    return { opacity: on * 0.55, transform: [{ scale: 0.4 + on * 0.6 }] };
  });
  return <Animated.View style={[s.dot, { left: pt.x - 4, top: pt.y - 4 }, a]} />;
}

export default function SplashScreen({ onReveal, onDone }) {
  const reduced = useReducedMotion();
  const [darkIcons, setDarkIcons] = useState(!!reduced);
  const burst = useSharedValue(reduced ? 1 : 0);
  const bg = useSharedValue(reduced ? 1 : 0); // 0 black, 1 yellow (flipped once the burst covers the screen)
  const logoScale = useSharedValue(reduced ? 1 : NATIVE_LOGO_SIZE / LOGO_SIZE);
  const logoTilt = useSharedValue(0);
  const icons = useSharedValue(0);
  const ride = useSharedValue(0);
  const riderOut = useSharedValue(0);
  const pin = useSharedValue(0); // with reduced motion there is no ride, so no pin either
  const ring = useSharedValue(0);
  const tap = useSharedValue(0);
  const tapAt = useSharedValue({ x: CX, y: CY });
  const exit = useSharedValue(0);
  // callbacks change identity when the parent re-renders; keep the timeline from restarting
  const cb = useRef({ onReveal, onDone });
  cb.current = { onReveal, onDone };
  const state = useRef({ started: 0, homeReady: false, leaving: false, leave: null });

  useEffect(() => {
    // the location and the Food lists start now, while the splash plays (Home is drawn only at MOUNT_AT)
    startBootLoad();
    const st = state.current;
    st.started = Date.now();
    const timers = [];

    if (!reduced) {
      burst.value = withDelay(HOLD, withTiming(1, { duration: BURST_MS, easing: Easing.out(Easing.cubic) }));
      bg.value = withDelay(BURST_END, withTiming(1, { duration: 1 }));
      // squash a little as the yellow leaves it, then spring up to full size
      logoScale.value = withDelay(
        HOLD,
        withSequence(
          withTiming(0.74, { duration: 140, easing: Easing.out(Easing.quad) }),
          withSpring(1, { damping: 9, stiffness: 180, mass: 0.8 }),
        ),
      );
      logoTilt.value = withDelay(
        HOLD + 140,
        withSequence(withTiming(-4, { duration: 120 }), withTiming(3, { duration: 140 }), withSpring(0, { damping: 8 })),
      );
      icons.value = withDelay(ICONS_AT, withTiming(1, { duration: ICONS_MS, easing: Easing.out(Easing.quad) }));
      ride.value = withDelay(RIDE_AT, withTiming(1, { duration: RIDE_MS, easing: Easing.inOut(Easing.cubic) }));
      riderOut.value = withDelay(ARRIVE_AT, withTiming(1, { duration: 180 }));
      pin.value = withDelay(ARRIVE_AT - 60, withSpring(1, { damping: 7, stiffness: 220 }));
      // the pin's ring keeps pulsing while Home is still loading
      ring.value = withDelay(ARRIVE_AT, withRepeat(withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }), -1, false));
      timers.push(setTimeout(() => setDarkIcons(true), BURST_END - 120));
    }
    timers.push(setTimeout(() => cb.current.onReveal && cb.current.onReveal(), reduced ? 0 : MOUNT_AT));

    const leave = () => {
      if (st.leaving) return;
      st.leaving = true;
      exit.value = withTiming(1, { duration: EXIT_MS, easing: Easing.inOut(Easing.quad) });
      timers.push(setTimeout(() => cb.current.onDone && cb.current.onDone(), EXIT_MS + 60));
    };
    st.leave = leave;
    timers.push(setTimeout(leave, EXIT_AT));
    const off = onHomeReady(() => {
      st.homeReady = true;
      const minAt = reduced ? 300 : MIN_EXIT_AT;
      timers.push(setTimeout(leave, Math.max(0, minAt - (Date.now() - st.started))));
    });
    return () => {
      off();
      timers.forEach(clearTimeout);
    };
  }, [reduced, burst, bg, logoScale, logoTilt, icons, ride, riderOut, pin, ring, exit]);

  const onTap = e => {
    const st = state.current;
    if (st.leaving) return;
    haptic('light');
    const { pageX, pageY } = e.nativeEvent;
    tapAt.value = { x: pageX, y: pageY };
    tap.value = 0;
    tap.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.quad) });
    // the logo jumps and wobbles
    logoScale.value = withSequence(withTiming(0.86, { duration: 90 }), withSpring(1, { damping: 6, stiffness: 260 }));
    logoTilt.value = withSequence(withTiming(-6, { duration: 80 }), withTiming(5, { duration: 100 }), withSpring(0, { damping: 6 }));
    // once Home is in, a tap means "let me in" (but not before Home has been mounted under the splash)
    if (st.homeReady && Date.now() - st.started >= Math.max(TAP_EXIT_AT, reduced ? 0 : MOUNT_AT)) st.leave && st.leave();
  };

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: 1 - exit.value,
    backgroundColor: bg.value > 0.5 ? YELLOW : '#000000',
  }));
  const burstStyle = useAnimatedStyle(() => ({
    opacity: bg.value > 0.5 ? 0 : 1, // the background is yellow by then: one opaque layer fades more evenly than two
    transform: [{ scale: burst.value }],
  }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }, { rotate: `${logoTilt.value}deg` }],
  }));
  const riderStyle = useAnimatedStyle(() => {
    const p = roadPoint(ride.value);
    return {
      opacity: (ride.value > 0.001 ? 1 : 0) * (1 - riderOut.value),
      transform: [
        { translateX: p.x - RIDER / 2 },
        { translateY: p.y - RIDER / 2 - 8 },
        { rotate: `${roadAngle(ride.value) * 0.6}deg` },
        { scale: 1 - riderOut.value * 0.5 },
      ],
    };
  });
  const pinStyle = useAnimatedStyle(() => ({
    opacity: pin.value > 0.01 ? 1 : 0,
    transform: [{ translateY: (1 - pin.value) * -24 }, { scale: pin.value }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: (1 - ring.value) * 0.6 * (pin.value > 0.5 ? 1 : 0),
    transform: [{ scaleX: 0.6 + ring.value * 1.6 }, { scaleY: 0.25 + ring.value * 0.55 }],
  }));
  const rippleStyle = useAnimatedStyle(() => ({
    opacity: tap.value > 0 && tap.value < 1 ? (1 - tap.value) * 0.5 : 0,
    transform: [
      { translateX: tapAt.value.x - 60 },
      { translateY: tapAt.value.y - 60 },
      { scale: 0.2 + tap.value * 1.4 },
    ],
  }));

  return (
    <Animated.View style={[s.wrap, wrapStyle]}>
      <StatusBar
        barStyle={darkIcons ? 'dark-content' : 'light-content'}
        backgroundColor={darkIcons ? YELLOW : '#000000'}
      />
      <Pressable style={StyleSheet.absoluteFill} onPress={onTap} accessibilityLabel="Aodo is opening" accessibilityRole="image">
        <Animated.View pointerEvents="none" style={[s.burst, burstStyle]} />

        {!reduced && Array.from({ length: DOTS }, (_, i) => <TrailDot key={i} at={(i + 1) / (DOTS + 1)} ride={ride} />)}

        <View pointerEvents="none" style={[s.pinWrap, { left: P2.x - 22, top: P2.y - 46 }]}>
          <Animated.View style={[s.ring, ringStyle]} />
          <Animated.View style={pinStyle}>
            <MapPin size={44} color={RED} fill={RED} strokeWidth={1.6} />
            <View style={s.pinDot} />
          </Animated.View>
        </View>

        {!reduced && (
          <Animated.View pointerEvents="none" style={[s.rider, riderStyle]}>
            <Motorbike size={26} color={YELLOW} strokeWidth={2.4} />
          </Animated.View>
        )}

        {!reduced && BURST_ICONS.map(b => <BurstIcon key={b.angle} {...b} progress={icons} />)}

        <Animated.Image
          source={require('../assets/logo.png')}
          style={[s.logo, logoStyle]}
          resizeMode="contain"
          fadeDuration={0}
        />

        <Animated.View pointerEvents="none" style={[s.ripple, rippleStyle]} />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: W,
    height: H,
  },
  burst: {
    position: 'absolute',
    left: CX - BURST_D / 2,
    top: CY - BURST_D / 2,
    width: BURST_D,
    height: BURST_D,
    borderRadius: BURST_D / 2,
    backgroundColor: YELLOW,
  },
  logo: {
    position: 'absolute',
    left: CX - LOGO_SIZE / 2,
    top: CY - LOGO_SIZE / 2,
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  burstIcon: {
    position: 'absolute',
    left: CX - 22,
    top: CY - 22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  dot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: NAVY,
  },
  rider: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: RIDER,
    height: RIDER,
    borderRadius: RIDER / 2,
    backgroundColor: NAVY,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinWrap: {
    position: 'absolute',
    width: 44,
    height: 52,
    alignItems: 'center',
  },
  ring: {
    position: 'absolute',
    bottom: -6,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: RED,
  },
  pinDot: {
    position: 'absolute',
    left: 16,
    top: 12,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
  ripple: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: NAVY,
  },
});
