import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Dimensions, StatusBar } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { onHomeReady } from '../utils/startup';
import { startBootLoad } from '../utils/bootLoad';

const { width, height } = Dimensions.get('window');
// Logo matches the native splash (splash_background.xml, 220dp) while on black for a seamless
// hand-off, then grows to its final size at the moment it is invisible (blob pop-in).
const NATIVE_LOGO_SIZE = 220;
const LOGO_SIZE = 280;

// Organic blob, traced from the reference splash on a 720x1604 canvas.
// Smallest radius is ~226 units, so scaling by BLOB_COVER fully covers the screen corners.
const BLOB_PATH =
  'M621 842C630 853 644 865 654 879C663 893 673 908 679 924C685 939 687 956 688 972C688 988 686 1005 681 1020C677 1035 670 1050 661 1063C653 1076 641 1088 629 1098C617 1108 603 1115 589 1123C575 1130 561 1136 547 1143C534 1150 521 1157 508 1165C494 1174 482 1184 467 1192C453 1201 439 1211 423 1218C407 1224 390 1230 374 1231C357 1231 339 1228 324 1220C309 1213 294 1199 282 1185C270 1171 260 1152 252 1136C244 1120 238 1102 231 1089C224 1075 220 1062 211 1053C203 1045 193 1040 180 1035C167 1031 148 1032 132 1027C117 1023 98 1017 85 1009C72 1000 63 987 55 974C48 961 44 946 41 931C38 917 37 901 38 886C38 871 40 856 44 842C47 828 53 814 59 801C65 788 73 775 81 764C88 752 96 741 102 730C108 718 113 707 117 694C120 680 121 666 123 650C125 634 125 615 129 598C133 581 138 561 148 548C158 535 173 525 188 521C204 517 224 521 242 525C260 529 279 541 294 546C310 550 322 555 335 552C349 548 359 537 374 526C388 515 403 497 421 486C438 475 458 463 476 459C495 455 515 456 531 461C548 467 563 479 575 493C587 507 596 525 603 543C610 561 614 581 615 601C617 620 615 640 613 659C610 677 605 695 602 710C599 725 595 739 593 751C592 763 591 773 591 784C592 794 594 803 599 812C604 822 612 831 621 842Z';
const BLOB_COVER = 4.2;

// Timeline (ms)
const BLOB_START = 150; // black + logo hold before the blob pops in
// Timed from the reference app's splash (slow pop, slow settle, then the cover: 300/750/650/450 ms, 2.15 s in all), then shortened to
// 1.2 s on 1 Dec at the owner's request, every step in the same proportion so the motion keeps its feel.
const POP_MS = 420;
const SETTLE_MS = 360;
const EXPAND_MS = 270;
const BLOB_END = BLOB_START + POP_MS + SETTLE_MS + EXPAND_MS;
const LOGO_IN_AT = 170; // the logo starts to appear this long after the blob starts to pop (it was after the whole pop, which felt late)
const LOGO_FADE_MS = 340; // the logo fades in after the blob has popped, while it settles
const DARK_ICONS_AT = BLOB_END - 150; // status bar flips to dark once the blob has covered the top
// The navigator mounts only once the blob has covered the screen (like the reference app): mounting Home during the animation starves the UI
// thread and the blob stutters (a frame every ~0.2 s). The white screen with the logo then holds while Home loads.
const MOUNT_AT = BLOB_END + 40;
const FILL_AT = BLOB_END - 80; // solid white layer so the exit fades through white, not black
const FILL_MS = 120;
const MIN_EXIT_AT = BLOB_END + 100; // the soonest the white screen may fade, even if Home is ready earlier
const EXIT_AT = BLOB_END + 3500; // the latest: if Home is not ready by now it fades anyway
const EXIT_MS = 300;

export default function SplashScreen({ onReveal, onDone }) {
  const [darkIcons, setDarkIcons] = useState(false);
  const blobScale = useSharedValue(0.02);
  const logoOpacity = useSharedValue(1);
  const logoScale = useSharedValue(NATIVE_LOGO_SIZE / LOGO_SIZE);
  const fill = useSharedValue(0);
  const exit = useSharedValue(0);
  // callbacks change identity when the parent re-renders; keep the timeline from restarting
  const cb = useRef({ onReveal, onDone });
  cb.current = { onReveal, onDone };

  useEffect(() => {
    // the location and the Food lists start now, while the splash plays (Home is drawn only at MOUNT_AT)
    startBootLoad();
    // pop in, settle back a little, then expand to cover the whole screen
    blobScale.value = withDelay(
      BLOB_START,
      withSequence(
        withTiming(1.04, { duration: POP_MS, easing: Easing.out(Easing.cubic) }),
        withTiming(0.9, { duration: SETTLE_MS, easing: Easing.inOut(Easing.quad) }),
        withTiming(BLOB_COVER, { duration: EXPAND_MS, easing: Easing.in(Easing.cubic) }),
      ),
    );
    // logo vanishes as the blob pops, then fades back in on top of it
    logoOpacity.value = withDelay(
      BLOB_START,
      withSequence(
        withTiming(0, { duration: 1 }),
        withDelay(LOGO_IN_AT, withTiming(1, { duration: LOGO_FADE_MS, easing: Easing.linear })),
      ),
    );
    logoScale.value = withDelay(BLOB_START, withTiming(1, { duration: 1 }));
    fill.value = withDelay(FILL_AT, withTiming(1, { duration: FILL_MS }));
    const started = Date.now();
    const timers = [
      setTimeout(() => setDarkIcons(true), DARK_ICONS_AT),
      setTimeout(() => cb.current.onReveal && cb.current.onReveal(), MOUNT_AT),
    ];
    // fade out when Home has its data (but not before the blob has covered the screen), or at the latest at EXIT_AT
    let leaving = false;
    const leave = () => {
      if (leaving) return;
      leaving = true;
      // make sure the white layer fully covers first, so the fade never passes through a grey frame (black fading over Home)
      fill.value = withTiming(1, { duration: 80 });
      exit.value = withDelay(100, withTiming(1, { duration: EXIT_MS, easing: Easing.inOut(Easing.quad) }));
      timers.push(setTimeout(() => cb.current.onDone && cb.current.onDone(), EXIT_MS + 150));
    };
    timers.push(setTimeout(leave, EXIT_AT));
    const off = onHomeReady(() => timers.push(setTimeout(leave, Math.max(0, MIN_EXIT_AT - (Date.now() - started)))));
    return () => {
      off();
      timers.forEach(clearTimeout);
    };
  }, [blobScale, logoOpacity, logoScale, fill, exit]);

  const wrapStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  const blobStyle = useAnimatedStyle(() => ({ transform: [{ scale: blobScale.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  return (
    <Animated.View style={[s.wrap, wrapStyle]} pointerEvents="none">
      <StatusBar
        barStyle={darkIcons ? 'dark-content' : 'light-content'}
        backgroundColor={darkIcons ? '#FFFFFF' : '#000000'}
      />
      <Animated.View style={[s.blob, blobStyle]} pointerEvents="none">
        <Svg
          width={width}
          height={height}
          viewBox="0 0 720 1604"
          preserveAspectRatio="xMidYMid slice"
        >
          <Path d={BLOB_PATH} fill="#FFFFFF" />
        </Svg>
      </Animated.View>
      <Animated.View style={[s.fill, fillStyle]} pointerEvents="none" />
      <Animated.Image
        source={require('../assets/logo.png')}
        style={[s.logo, logoStyle]}
        resizeMode="contain"
        fadeDuration={0}
      />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width,
    height,
    backgroundColor: '#000000',
  },
  blob: {
    position: 'absolute',
    top: 0,
    left: 0,
    width,
    height,
  },
  fill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#FFFFFF',
  },
  logo: {
    position: 'absolute',
    left: (width - LOGO_SIZE) / 2,
    top: (height - LOGO_SIZE) / 2,
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
});
