import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Height of the tab row of the docked tab bar (RootNavigator); the bar itself reaches down to the screen edge. */
export const TAB_BAR_H = 54;

/**
 * Bottom spacing that respects the system navigation bar (the app draws edge to edge).
 * - `inset`: the system bar height, for screens without the tab bar.
 * - `tabTop`: distance from the screen bottom to the top of the tab bar.
 */
export function useBottomSpace() {
  const { bottom } = useSafeAreaInsets();
  return { inset: bottom, tabTop: Math.max(bottom, 8) + 4 + TAB_BAR_H };
}
