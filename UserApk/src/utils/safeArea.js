import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Height of the floating tab bar (RootNavigator). */
export const TAB_BAR_H = 54;

/**
 * Bottom spacing that respects the system navigation bar (the app draws edge to edge).
 * - `inset`: the system bar height, for screens without the tab bar.
 * - `tabTop`: distance from the screen bottom to the top of the floating tab bar.
 */
export function useBottomSpace() {
  const { bottom } = useSafeAreaInsets();
  return { inset: bottom, tabTop: Math.max(bottom, 8) + 4 + TAB_BAR_H };
}
