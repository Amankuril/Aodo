import React from 'react';
import { View, Text, TextInput, StyleSheet, useWindowDimensions } from 'react-native';
import { ChevronRight, ShoppingBasket, Search, X } from 'lucide-react-native';
import { radius, useTheme, useThemedStyles, useVertical } from '../theme';
import Press from './Pressable';
import NetImage from './NetImage';
import { Reveal } from './Premium';
import { Pop } from './AnimatedChip';

/**
 * The Dailyneeds look, after the OrangeBasket reference: rounded-square category tiles instead of circles, heavy headings with a soft
 * count pill and a "See all" text link, a 4-across "Shop by category" grid on pale lime tiles, and a search pill with a lime edge.
 * Every colour comes from the theme (the `grocery` vertical), so light and dark mode both work.
 */

/** A section heading: an optional icon in a lime disc, the title in heavy type, an optional count pill, and "See all" on the right. */
export function QuickHeading({ title, icon: Icon, count, onSeeAll, seeAllLabel = 'See all' }) {
  const s = useThemedStyles(makeStyles);
  const v = useVertical('grocery');
  return (
    <View style={s.headRow}>
      <View style={s.headLeft}>
        {Icon ? (
          <View style={[s.headIcon, { backgroundColor: v.tint }]}>
            <Icon size={13} color={v.ink} fill={v.ink} />
          </View>
        ) : null}
        <Text style={s.headTitle} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {count ? (
          <View style={[s.countPill, { backgroundColor: v.tint }]}>
            <Text style={[s.countText, { color: v.ink }]}>{count}</Text>
          </View>
        ) : null}
      </View>
      {onSeeAll ? (
        <Press onPress={onSeeAll} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${seeAllLabel}: ${title}`} style={s.seeAll}>
          <Text style={[s.seeAllText, { color: v.ink }]}>{seeAllLabel}</Text>
          <ChevronRight size={15} color={v.ink} strokeWidth={2.6} />
        </Press>
      ) : null}
    </View>
  );
}

/**
 * One tile of the category rail under the search: a rounded square (photo or icon) and the name under it. The chosen one wears a lime
 * ring and its name turns bold in the deep lime. `cat` is { id, name, image? , icon? }.
 */
export function CategoryTile({ cat, active, onPress }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const v = useVertical('grocery');
  const Icon = cat.icon;
  return (
    <Press onPress={onPress} style={s.tileItem} accessibilityRole="radio" accessibilityState={{ checked: !!active }} accessibilityLabel={cat.name}>
      <Pop active={active}>
        <View style={[s.tileBox, active && [s.tileBoxOn, { borderColor: v.color }]]}>
          {Icon ? (
            <View style={[s.tileIcon, { backgroundColor: active ? v.color : v.tint }]}>
              <Icon size={22} color={active ? v.onColor : v.ink} />
            </View>
          ) : cat.image ? (
            <NetImage uri={cat.image} style={s.tileImg} resizeMode="cover" />
          ) : (
            <View style={[s.tileIcon, { backgroundColor: v.tint }]}>
              <ShoppingBasket size={22} color={v.ink} />
            </View>
          )}
        </View>
      </Pop>
      <Text numberOfLines={2} style={[s.tileLabel, active ? [s.tileLabelOn, { color: v.ink }] : { color: colors.textSecondary }]}>
        {cat.name}
      </Text>
    </Press>
  );
}

/** The size of the category tile (box + label) for its skeleton. */
export const TILE = { box: 60, item: 70 };

/**
 * "Shop by category": the categories as a 4-across grid of tall pale tiles, the photo drawn whole in the middle, the name under it.
 * `cats` is [{ name, image, count }]; at most 8 are shown, the full list is behind `onSeeAll`.
 */
export function ShopByCategory({ cats, onOpen, onSeeAll, title = 'Shop by category' }) {
  const s = useThemedStyles(makeStyles);
  const v = useVertical('grocery');
  const { width } = useWindowDimensions();
  if (!cats || cats.length < 4) return null;
  const shown = cats.slice(0, 8);
  const gap = 10;
  const cell = Math.floor((width - 32 - gap * 3) / 4);
  return (
    <View>
      <QuickHeading title={title} onSeeAll={cats.length > shown.length ? onSeeAll : undefined} />
      <View style={[s.grid, { gap }]}>
        {shown.map((c, i) => (
          <Reveal key={c.name} index={i} style={{ width: cell }}>
            <Press feel onPress={() => onOpen(c)} accessibilityRole="button" accessibilityLabel={`${c.name}${c.count ? `, ${c.count} products` : ''}`} style={s.gridItem}>
              <View style={[s.gridTile, { height: Math.round(cell * 1.2), backgroundColor: v.tint }]}>
                {c.image ? (
                  <NetImage uri={c.image} style={{ width: cell - 12, height: Math.round(cell * 1.2) - 12, borderRadius: radius.sm }} resizeMode="contain" />
                ) : (
                  <ShoppingBasket size={26} color={v.ink} />
                )}
              </View>
              <Text style={s.gridLabel} numberOfLines={2}>{c.name}</Text>
            </Press>
          </Reveal>
        ))}
      </View>
    </View>
  );
}

/** Groups the products by category, in the order the seller lists them: [{ name, image, count }]. */
export const categoriesOf = products => {
  const by = new Map();
  for (const p of products) {
    if (!p.category || p.available === false) continue;
    const c = by.get(p.category) || { name: p.category, image: '', count: 0 };
    if (!c.image && p.image) c.image = p.image;
    c.count += 1;
    by.set(p.category, c);
  }
  return [...by.values()];
};

/** The Dailyneeds search pill on the inner screens (store, categories, sellers): lime edge, the deep-lime glass, a clear button. */
export function QuickSearchBox({ placeholder, value, onChangeText }) {
  const qs = useThemedStyles(makeSearchStyles);
  const { colors } = useTheme();
  const v = useVertical('grocery');
  return (
    <View style={qs.wrap}>
      <Search size={18} color={v.ink} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={qs.input}
        returnKeyType="search"
        autoCorrect={false}
        accessibilityLabel={placeholder || 'Search'}
      />
      {value ? (
        <Press onPress={() => onChangeText('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear search">
          <X size={18} color={colors.textSecondary} />
        </Press>
      ) : null}
    </View>
  );
}

/** Styles for the Dailyneeds search pill (the input itself stays with the screen that owns its state). */
export const useQuickSearchStyles = () => useThemedStyles(makeSearchStyles);

const makeSearchStyles = colors =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 48,
      borderRadius: radius.pill,
      paddingHorizontal: 16,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.verticals.grocery.color, // the lime edge of the reference's search (no glow: DESIGN.md drops coloured glows)
    },
    input: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text, paddingVertical: 0 },
    hintBox: { flex: 1, justifyContent: 'center' },
    hintOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center' },
    hintText: { fontSize: 14, fontWeight: '500' },
    divider: { width: 1, height: 20, backgroundColor: colors.border },
  });

const makeStyles = colors =>
  StyleSheet.create({
    headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, minHeight: 32 },
    headLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
    headIcon: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    headTitle: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: colors.text, letterSpacing: -0.2, flexShrink: 1 },
    countPill: { paddingHorizontal: 8, height: 22, borderRadius: radius.pill, justifyContent: 'center' },
    countText: { fontSize: 11, fontWeight: '700' },
    seeAll: { flexDirection: 'row', alignItems: 'center', gap: 1, minHeight: 32 },
    seeAllText: { fontSize: 13, fontWeight: '700' },

    tileItem: { alignItems: 'center', width: TILE.item },
    tileBox: { width: TILE.box, height: TILE.box, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
    tileBoxOn: { borderWidth: 2 },
    tileLabelOn: { fontWeight: '700' },
    tileImg: { width: '100%', height: '100%' },
    tileIcon: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
    tileLabel: { fontSize: 11, fontWeight: '700', marginTop: 6, textAlign: 'center', lineHeight: 13 },

    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    gridItem: { alignItems: 'center', gap: 6 },
    gridTile: { width: '100%', borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    gridLabel: { fontSize: 11, fontWeight: '700', color: colors.text, textAlign: 'center', lineHeight: 13 },
  });
