import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore, useState, useMemo } from 'react';
import { loadPref, savePref } from '../utils/storage';
import { HEX, alpha, inkOn, mix, readableOn } from './colorMath';

const MODE_KEY = 'pref.themeMode';

/**
 * The app's colours: one brand colour (everything outside a module) and one per module. The admin sets them in Master > Platform settings >
 * Customer app (they arrive with /app-config, see AppConfigContext); a colour the admin left empty is the built-in one below.
 * The customer only chooses light or dark.
 */
export const BUILT_IN_COLORS = { brand: '#FF6B00', food: '#DC2626', taxi: '#FACC15', grocery: '#9EE03A', services: '#7C3AED' };

let themeColors = BUILT_IN_COLORS;
const colorListeners = new Set();
const subscribeColors = cb => {
  colorListeners.add(cb);
  return () => colorListeners.delete(cb);
};
const readColors = () => themeColors;

/** Takes the admin's colours (/app-config `theme`: { brand, food, rides, dailyneeds, services }, '' = built-in) and repaints the app if they changed. */
export const applyThemeColors = theme => {
  const t = theme || {};
  const pick = (v, def) => (HEX.test(v || '') ? v.toUpperCase() : def);
  const next = {
    brand: pick(t.brand, BUILT_IN_COLORS.brand),
    food: pick(t.food, BUILT_IN_COLORS.food),
    taxi: pick(t.rides, BUILT_IN_COLORS.taxi),
    grocery: pick(t.dailyneeds, BUILT_IN_COLORS.grocery),
    services: pick(t.services, BUILT_IN_COLORS.services),
  };
  if (Object.keys(next).every(k => next[k] === themeColors[k])) return;
  themeColors = next;
  colorListeners.forEach(cb => cb());
};

/**
 * Everything a screen needs from one picked colour. `color` is the fill, `onColor` the text on it (dark on light colours), `ink` the colour
 * as text on the page (>= 4.5:1, light and dark), `tint` a pale wash of it, `deep` a dark gradient that carries it, `gradient` a button fill.
 */
const shades = (hex, isDark) => {
  const onColor = readableOn(hex);
  return {
    color: hex,
    dark: mix(hex, '#000000', 0.15),
    tint: isDark ? alpha(hex, 0.16) : mix(hex, '#FFFFFF', 0.92),
    onColor,
    onColorSoft: alpha(onColor, 0.12),
    ink: isDark ? inkOn(hex, '#1E293B', '#080A11') : inkOn(hex, '#F8F9FA', '#FFFFFF'),
    deep: [mix(hex, '#0E1736', 0.8), mix(hex, '#0E1736', 0.9)],
    gradient: [mix(hex, '#FFFFFF', 0.12), mix(hex, '#000000', 0.1)],
    glow: alpha(hex, 0.25),
  };
};

/** The brand colours (primary, primaryDark ...) for one picked colour: used for the app's own brand, and inside a module for that module. */
const primaryFrom = v => ({
  primary: v.color,
  primaryDark: v.dark,
  primaryLight: v.tint,
  primaryGradient: v.gradient,
  primaryGlow: v.glow,
  orange: v.color,
  onPrimary: v.onColor,
  // the colour as text on the page (>= 4.5:1): prices, links, an outlined button's label
  primaryInk: v.ink,
  // a dark gradient that carries the colour; white (onDark) text reads on it
  primaryDeep: v.deep,
});

export const userLightPalette = {
  bg: '#F8F9FA',
  surface: '#FFFFFF',
  cardBg: '#FFFFFF',
  text: '#111827',
  textSecondary: '#4B5563',
  muted: '#9CA3AF',
  border: '#E5E7EB',
  borderLight: '#F3F4F6',
  gold: '#F59E0B',
  dark: '#111827',
  darkGlass: 'rgba(18, 18, 22, 0.75)',
  navy: '#1E293B',
  blue: '#2563EB',
  blueBright: '#1F6BFF',
  green: '#059669',
  greenLight: '#ECFDF5',
  purple: '#7C3AED',
  purpleLight: '#F5F3FF',
  danger: '#EF4444',
  dangerLight: '#FEF2F2',
  onPrimary: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.5)',
  floatingPill: 'rgba(17, 24, 39, 0.72)', // see-through button floating over content
  floatingShadow: '0px 4px 12px rgba(0, 0, 0, 0.18)', // drawn outside the shape, so it does not show through a see-through fill
  inputBg: '#FFFFFF',
  chipBg: '#F3F4F6',
  success: '#059669',
  // the bottom tab bar is the same on every tab: neutral, never tinted by an accent
  navPill: 'rgba(17, 24, 39, 0.08)',
  onDark: '#FFFFFF', // text on a dark fill that stays dark in both modes (the cart bar, the deep module gradient)
  onDarkSoft: 'rgba(255, 255, 255, 0.16)', // a soft light disc on the dark cart bar
};

export const userDarkPalette = {
  bg: '#080A11',
  surface: '#1E293B',
  cardBg: '#1E293B',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  muted: '#64748B',
  border: '#334155',
  borderLight: '#1E293B',
  gold: '#F59E0B',
  dark: '#080A11',
  darkGlass: 'rgba(8, 10, 17, 0.85)',
  navy: '#080A11',
  blue: '#3B82F6',
  blueBright: '#60A5FA',
  green: '#10B981',
  greenLight: 'rgba(16, 185, 129, 0.15)',
  purple: '#A855F7',
  purpleLight: 'rgba(168, 85, 247, 0.15)',
  danger: '#F87171',
  dangerLight: 'rgba(248, 113, 113, 0.15)',
  onPrimary: '#FFFFFF',
  overlay: 'rgba(0,0,0,0.65)',
  floatingPill: 'rgba(2, 6, 23, 0.72)',
  floatingShadow: '0px 4px 12px rgba(0, 0, 0, 0.35)',
  inputBg: '#080A11',
  chipBg: '#334155',
  success: '#10B981',
  navPill: 'rgba(248, 250, 252, 0.12)',
  onDark: '#FFFFFF',
  onDarkSoft: 'rgba(255, 255, 255, 0.16)',
};

// How the theme reaches components. Not through a context VALUE (React walked every mounted page when it changed, even hidden ones that
// were meant to keep the old colours: ~1,000 needless re-renders per switch). Each part of the app reads a tiny store instead: the store of
// its "zone". A zone's context value never changes, so a switch re-renders only the components that subscribed to a store that changed.
const createStore = (initial) => {
  let value = initial;
  const subs = new Set();
  return {
    get: () => value,
    subscribe: (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    set: (v) => {
      if (v === value) return;
      value = v;
      subs.forEach((cb) => cb());
    },
  };
};
const ZoneContext = createContext(null);
const noSubscribe = () => () => {};

// One colours object per (mode, colour set), built once and reused. A new object on every toggle would miss the style cache in
// useThemedStyles and rebuild every StyleSheet of every mounted screen; with a stable object, flipping back is a cache hit.
const colorsCache = new Map();
export function buildColors(isDark, set) {
  const key = `${isDark ? 'd' : 'l'}:${set.brand}:${set.food}:${set.taxi}:${set.grocery}:${set.services}`;
  let c = colorsCache.get(key);
  if (!c) {
    const base = isDark ? userDarkPalette : userLightPalette;
    // one colour per service; every screen of a module wears it (see ModuleTheme)
    const verticals = {
      food: shades(set.food, isDark),
      taxi: shades(set.taxi, isDark),
      grocery: shades(set.grocery, isDark),
      services: shades(set.services, isDark),
    };
    c = { ...base, ...primaryFrom(shades(set.brand, isDark)), brand: set.brand, verticals };
    colorsCache.set(key, c);
  }
  return c;
}

export const ThemeProvider = ({ children }) => {
  const [isDark, setIsDark] = useState(false);
  // the customer's light / dark choice is kept on the phone; the colours come from the admin
  useEffect(() => {
    loadPref(MODE_KEY, 'light').then(m => setIsDark(m === 'dark'));
  }, []);
  const set = useSyncExternalStore(subscribeColors, readColors, readColors);
  const colors = useMemo(() => buildColors(isDark, set), [isDark, set]);

  // stable functions and a memoized value: nearly every component reads this context, so a new object on each render would re-render them all
  // the flip itself is the only thing done before the repaint; saving the choice waits until the new colours are on screen
  const darkRef = useRef(false);
  darkRef.current = isDark;
  const toggleTheme = useCallback(() => {
    const next = !darkRef.current;
    darkRef.current = next;
    setIsDark(next);
    setTimeout(() => savePref(MODE_KEY, next ? 'dark' : 'light'), 0);
  }, []);
  const setThemeMode = useCallback((mode) => {
    setIsDark(mode === 'dark');
    savePref(MODE_KEY, mode === 'dark' ? 'dark' : 'light');
  }, []);
  const themeValue = useMemo(
    () => ({ isDark, mode: isDark ? 'dark' : 'light', toggleTheme, setThemeMode, colors }),
    [isDark, toggleTheme, setThemeMode, colors],
  );

  // the root zone: its store holds the live theme, and is told after the commit so the open page repaints first
  const liveStore = useRef(null);
  if (!liveStore.current) liveStore.current = createStore(themeValue);
  useLayoutEffect(() => {
    liveStore.current.set(themeValue);
  }, [themeValue]);

  return <ZoneContext.Provider value={liveStore.current}>{children}</ZoneContext.Provider>;
};

/**
 * Re-colours the brand inside one part of the app. `brand` is { primary, dark, light, gradient: [from, to], glow } (the log in and sign
 * up screens use the admin's log in colours); anything missing keeps the colour above. Light/dark mode is untouched.
 */
export const ThemeOverride = ({ brand, children }) => {
  const parent = useContext(ZoneContext);
  const store = useMemo(() => {
    if (!parent || !brand) return parent;
    let lastIn = null;
    let lastOut = null;
    const derive = (p) => {
      if (p === lastIn) return lastOut;
      const c = { ...p.colors };
      if (brand.primary) { c.primary = brand.primary; c.orange = brand.primary; c.onPrimary = readableOn(brand.primary); }
      if (brand.dark) c.primaryDark = brand.dark;
      if (brand.light) c.primaryLight = p.isDark ? brand.glow || c.primaryLight : brand.light;
      if (brand.gradient) c.primaryGradient = brand.gradient;
      if (brand.glow) c.primaryGlow = brand.glow;
      lastIn = p;
      lastOut = { ...p, colors: c };
      return lastOut;
    };
    return { get: () => derive(parent.get()), subscribe: parent.subscribe };
  }, [parent, brand]);
  return <ZoneContext.Provider value={store}>{children}</ZoneContext.Provider>;
};

// one colours object per (palette, module), so every screen of a module shares one style cache entry
const moduleCache = new WeakMap();
const moduleColors = (colors, key) => {
  let byKey = moduleCache.get(colors);
  if (!byKey) {
    byKey = {};
    moduleCache.set(colors, byKey);
  }
  if (!byKey[key]) {
    const v = colors.verticals[key];
    byKey[key] = v ? { ...colors, ...primaryFrom(v), module: key } : colors;
  }
  return byKey[key];
};

/** The module keys: 'food' | 'taxi' | 'grocery' | 'services'. Other names the screens use for the same modules map onto them. */
const MODULE_NAMES = { food: 'food', restaurant: 'food', taxi: 'taxi', rides: 'taxi', ride: 'taxi', parcel: 'taxi', grocery: 'grocery', qc: 'grocery', dailyneeds: 'grocery', services: 'services', service: 'services' };
export const moduleKey = k => MODULE_NAMES[String(k || '').toLowerCase()] || null;

/**
 * Everything inside wears this module's colour as its brand colour: `colors.primary` (and primaryDark, primaryLight, primaryGradient,
 * primaryGlow, onPrimary) become the module's, so every button, price, tag and highlight of a Food screen is the Food colour the admin
 * picked. `module` may be any name moduleKey knows; an unknown or empty one keeps the colours above.
 */
export const ModuleTheme = ({ module, children }) => {
  const parent = useContext(ZoneContext);
  const key = moduleKey(module);
  const store = useMemo(() => {
    if (!parent || !key) return parent;
    let lastIn = null;
    let lastOut = null;
    const derive = (p) => {
      if (p === lastIn) return lastOut;
      lastIn = p;
      lastOut = { ...p, colors: moduleColors(p.colors, key) };
      return lastOut;
    };
    return { get: () => derive(parent.get()), subscribe: parent.subscribe };
  }, [parent, key]);
  return <ZoneContext.Provider value={store}>{children}</ZoneContext.Provider>;
};

/**
 * A screen that wears one module's colour. `module` is a module name, or a hook `(route) => name` for a screen several modules share
 * (the cart, checkout and order pages pick it from the cart or the order). No module = the brand colour.
 */
export const inModule = (module, Screen) => {
  const useModule = typeof module === 'function' ? module : () => module;
  const Wrapped = (props) => {
    const key = useModule(props.route);
    return (
      <ModuleTheme module={key}>
        <Screen {...props} />
      </ModuleTheme>
    );
  };
  Wrapped.displayName = `InModule(${Screen.displayName || Screen.name || 'Screen'})`;
  return Wrapped;
};

/**
 * Wraps a part of the app that is not in front (a hidden Home tab, another bottom tab, the sections below the fold). Its own zone store
 * follows the zone above it: at once while `active` (this part is in front), a moment later while it is not, so the part in front repaints
 * first and the rest catches up in the background. Each hidden zone waits a little longer than the one before, so they do not all
 * re-render in one block.
 */
const CATCH_UP_MS = 350;
let zoneCount = 0;
export const DeferredTheme = ({ active, lag, children }) => {
  const parent = useContext(ZoneContext);
  const mine = useRef(null);
  if (!mine.current) mine.current = { store: createStore(parent ? parent.get() : null), n: (zoneCount += 1) };
  const activeRef = useRef(active);
  activeRef.current = active;
  const lagRef = useRef(lag);
  lagRef.current = lag;
  // re-render together with the store (one pass with the components inside), and keep the children of the last up-to-date render while
  // this part still waits for the colours: a parent that re-renders during the wait must not drag everything below it through a render
  // with the old colours (it would be done again when they arrive)
  useSyncExternalStore(mine.current.store.subscribe, mine.current.store.get);
  const frozen = useRef(children);
  const waiting = !!parent && mine.current.store.get() !== parent.get();
  if (!waiting) frozen.current = children;
  useEffect(() => {
    if (!parent) return undefined;
    const { store, n } = mine.current;
    let timer;
    const follow = () => {
      clearTimeout(timer);
      // `lag` (ms) marks a part of the page in front that may follow a moment after the rest (the cards under the header): it waits only that
      // long, and the sections inside it keep their own, longer wait instead of joining it
      store.hidden = (!activeRef.current && lagRef.current == null) || !!parent.hidden;
      // a part that is in front, or sits inside a part that is already waiting, updates in the same moment as the zone above it, so a hidden
      // page re-renders once (not once for the page and again for each section inside it)
      if (activeRef.current || parent.hidden) store.set(parent.get());
      else timer = setTimeout(() => store.set(parent.get()), lagRef.current != null ? lagRef.current : CATCH_UP_MS + (n % 6) * 120);
    };
    follow();
    const off = parent.subscribe(follow);
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [parent]);
  // coming to the front: take the live colours at once
  useEffect(() => {
    if (!parent) return;
    mine.current.store.hidden = (!active && lag == null) || !!parent.hidden;
    if (active) mine.current.store.set(parent.get());
  }, [active, parent]);
  return <ZoneContext.Provider value={parent ? mine.current.store : null}>{frozen.current}</ZoneContext.Provider>;
};

export const FALLBACK_COLORS = buildColors(false, BUILT_IN_COLORS);
const FALLBACK = {
  isDark: false,
  mode: 'light',
  toggleTheme: () => {},
  setThemeMode: () => {},
  colors: FALLBACK_COLORS,
};
const getFallback = () => FALLBACK;

export const useTheme = () => {
  const store = useContext(ZoneContext);
  const ctx = useSyncExternalStore(store ? store.subscribe : noSubscribe, store ? store.get : getFallback);
  return ctx || FALLBACK;
};

/**
 * Styles that follow the theme: `const s = useThemedStyles(makeStyles)` where `const makeStyles = colors => StyleSheet.create({...})`.
 * The styles are built again only when the light/dark mode or the colours change.
 */
// one StyleSheet per (style factory, palette), shared by every instance: thirty cards on a list build their styles once, not thirty times
const styleCache = new WeakMap();
export const useThemedStyles = (makeStyles) => {
  const { colors } = useTheme();
  return useMemo(() => {
    let byColors = styleCache.get(makeStyles);
    if (!byColors) {
      byColors = new WeakMap();
      styleCache.set(makeStyles, byColors);
    }
    let styles = byColors.get(colors);
    if (!styles) {
      styles = makeStyles(colors);
      byColors.set(colors, styles);
    }
    return styles;
  }, [makeStyles, colors]);
};

/** The colours of one service ('food' | 'taxi' | 'grocery'): { color, dark, tint, onColor, ink }. */
export const useVertical = (key) => {
  const { colors } = useTheme();
  return colors.verticals[key] || colors.verticals.food;
};
