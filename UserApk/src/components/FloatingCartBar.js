import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withSpring,
  withTiming,
  interpolate,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import { onCartLand, setCartTarget } from '../utils/cartFly';
import { ShoppingBag, ChevronRight } from 'lucide-react-native';
import { useCart } from '../navigation/CartContext';
import { useFreeDelivery, freeDeliveryProgress } from '../hooks/useFreeDelivery';
import Press from './Pressable';
import NetImage from './NetImage';
import { useThemedStyles, useVertical } from '../theme';

// The cart bar is green for a Food cart, light or dark. A Dailyneeds cart wears its module's night blue with a lime "View cart" pill
// (the logo's pairing, as on the site's Quick module), so the customer can tell at a glance which cart is open.
const GREEN = ['#16A34A', '#047857'];

export default function FloatingCartBar({ bottomOffset = 80, visible = true }) {
  const nav = useNavigation();
  const s = useThemedStyles(makeStyles);
  const { count, total, shop, items, vertical } = useCart();
  const qv = useVertical('grocery');
  const qc = vertical === 'qc' && !!qv.deep;
  const freeRule = useFreeDelivery(count > 0 ? vertical : null);
  const free = freeDeliveryProgress(freeRule, Number(total) || 0);
  const focused = useIsFocused() && visible;
  const hit = useSharedValue(1); // 0..1 ripple after an item lands
  const bump = useSharedValue(1);
  const pop = useSharedValue(1);
  const roll = useSharedValue(1); // the "N items . total" line slides in when it changes
  const bag = useSharedValue(1);

  // the add-to-cart orb flies to whichever bar is on the focused screen
  useEffect(
    () => (focused ? setCartTarget({ bottomOffset }) : undefined),
    [focused, bottomOffset],
  );
  useEffect(() => {
    if (!focused) return undefined;
    return onCartLand(() => {
      hit.value = 0;
      hit.value = withTiming(1, { duration: 520 });
      bump.value = withSequence(
        withTiming(1.025, { duration: 90 }),
        withSpring(1, { damping: 8, stiffness: 300 }),
      );
      roll.value = 0;
      roll.value = withTiming(1, { duration: 300 });
      bag.value = withSequence(
        withTiming(1.25, { duration: 110 }),
        withSpring(1, { damping: 5, stiffness: 260 }),
      );
      pop.value = withSequence(
        withTiming(1.7, { duration: 100 }),
        withSpring(1, { damping: 4, stiffness: 280 }),
      );
    });
  }, [focused, hit, bump, pop, roll, bag]);
  const barAnim = useAnimatedStyle(() => ({
    transform: [{ scale: bump.value }],
  }));
  const rollAnim = useAnimatedStyle(() => ({
    opacity: interpolate(roll.value, [0, 1], [0.15, 1]),
    transform: [{ translateY: interpolate(roll.value, [0, 1], [9, 0]) }],
  }));
  const bagAnim = useAnimatedStyle(() => ({
    transform: [{ scale: bag.value }],
  }));
  const badgeAnim = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }],
  }));
  const rippleAnim = useAnimatedStyle(() => ({
    opacity: interpolate(hit.value, [0, 1], [0.8, 0]),
    transform: [{ scale: interpolate(hit.value, [0, 1], [0.8, 2.2]) }],
  }));

  if (count === 0) return null;
  const amount = Number(Number(total).toFixed(2));
  const label = `${count} ${count === 1 ? 'item' : 'items'}`;
  // the bar names what is in the cart (item names with quantity), not the restaurant
  const names = (items || []).filter(i => i?.name).map(i => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)).join(', ');
  const thumb = (items || []).find(i => i?.image)?.image || '';

  return (
    <Animated.View
      style={[s.container, { bottom: bottomOffset }, !visible && { display: 'none' }]}
      pointerEvents={visible ? 'box-none' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      <Animated.View style={barAnim}>
        <Press
          onPress={() => nav.navigate('Cart')}
          style={s.barShell}
          accessibilityRole="button"
          accessibilityLabel={`View cart, ${label}, total ${amount} rupees`}
        >
          <LinearGradient colors={qc ? qv.deep : GREEN} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.bar}>
          <View style={s.left}>
            <View style={s.iconWrap}>
              <Animated.View
                pointerEvents="none"
                style={[s.ripple, rippleAnim]}
              />
              <Animated.View style={[s.thumbWrap, bagAnim]}>
                {thumb ? <NetImage uri={thumb} style={s.thumb} /> : <ShoppingBag size={20} color="#FFFFFF" strokeWidth={2.2} />}
              </Animated.View>
              <Animated.View style={[s.badge, qc && { borderColor: qv.color }, badgeAnim]}>
                <Text style={s.badgeText}>{count > 99 ? '99+' : count}</Text>
              </Animated.View>
            </View>
            <View style={s.textCol}>
              <Text style={s.title} numberOfLines={1}>
                {names || shop || 'Your cart'}
              </Text>
              <Animated.Text style={[s.sub, rollAnim]} numberOfLines={1}>
                {label} • ₹{amount}
              </Animated.Text>
              {free ? (
                <View style={s.freeWrap} accessibilityLabel={free.reached ? 'Free delivery' : `Add ₹${free.left} more for free delivery`}>
                  <View style={s.freeTrack}>
                    <View style={[s.freeFill, qc && { backgroundColor: qv.color }, { width: `${Math.round(free.pct * 100)}%` }]} />
                  </View>
                  <Text style={s.freeText} numberOfLines={1}>
                    {free.reached ? 'Free delivery unlocked' : `Add ₹${free.left} more for free delivery`}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={[s.right, qc && { backgroundColor: qv.color }]}>
            <Text style={[s.ctaText, qc && { color: qv.onColor }]}>View cart</Text>
            <ChevronRight size={16} color={qc ? qv.onColor : s.ctaText.color} strokeWidth={2.8} />
          </View>
          </LinearGradient>
        </Press>
      </Animated.View>
    </Animated.View>
  );
}

const makeStyles = colors =>
  StyleSheet.create({
    container: { position: 'absolute', left: 12, right: 12, zIndex: 999 },
    barShell: { borderRadius: 22 },
    bar: {
      borderRadius: 22,
      paddingVertical: 8,
      paddingLeft: 8,
      paddingRight: 8,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      shadowColor: '#000',
      shadowOpacity: 0.22,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 8,
    },
    left: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 8,
    },
    iconWrap: {
      width: 46,
      height: 46,
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumbWrap: {
      width: 46,
      height: 46,
      borderRadius: 14,
      backgroundColor: colors.onDarkSoft,
      borderWidth: 2,
      borderColor: 'rgba(255,255,255,0.9)',
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    thumb: { width: 46, height: 46 },
    ripple: {
      position: 'absolute',
      width: 46,
      height: 46,
      borderRadius: 14,
      borderWidth: 2,
      borderColor: colors.onDarkSoft,
    },
    badge: {
      position: 'absolute',
      top: -6,
      right: -7,
      backgroundColor: '#FFFFFF',
      borderRadius: 9,
      minWidth: 18,
      height: 18,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
      borderWidth: 1.5,
      borderColor: GREEN[1],
    },
    badgeText: { color: '#111827', fontSize: 10, fontWeight: '600' },
    textCol: { marginLeft: 12, flex: 1 },
    freeWrap: { marginTop: 5 },
    freeTrack: { height: 4, borderRadius: 2, backgroundColor: colors.onDarkSoft, overflow: 'hidden' },
    freeFill: { height: 4, borderRadius: 2, backgroundColor: colors.onPrimary },
    freeText: { color: colors.onPrimary, fontSize: 11, fontWeight: '600', marginTop: 3 },
    title: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '600',
    },
    titleDim: {
      color: 'rgba(255,255,255,0.7)',
      fontSize: 13,
      fontWeight: '500',
    },
    sub: {
      color: 'rgba(255,255,255,0.85)',
      fontSize: 12,
      fontWeight: '500',
      marginTop: 2,
    },
    right: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#FFFFFF',
      minHeight: 40,
      paddingLeft: 16,
      paddingRight: 10,
      borderRadius: 999,
      gap: 2,
      overflow: 'hidden',
    },
    ctaText: { color: GREEN[1], fontSize: 14, fontWeight: '600' },
  });
