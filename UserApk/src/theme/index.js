export * from './ThemeContext';
import { BUILT_IN_COLORS } from './ThemeContext';

/** The light colours with the built-in brand, for code outside React. Screens use useTheme() / useThemedStyles() so the admin's colours and dark mode apply. */
export { FALLBACK_COLORS as colors } from './ThemeContext';

/** The shadow for cards; dark mode keeps it (it is only visible on light surfaces). */

export const radius = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
};

export const shadow = {
  shadowColor: '#111827',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
};

export const shadowPrimary = {
  shadowColor: BUILT_IN_COLORS.brand,
  shadowOpacity: 0.35,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 5,
};
