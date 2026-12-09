import React, { useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { Store, Bike, Clock, MapPin, Award, Star, Zap, Apple, Milk, Cookie, CupSoda, SprayCan, Wheat, Carrot, ShoppingBasket } from 'lucide-react-native';
import { radius, shadow, useTheme, useThemedStyles, useVertical } from '../theme';
import Press from './Pressable';
import NetImage from './NetImage';
import ImageCarousel from './ImageCarousel';
import { SharedPhoto, openWithPhoto } from './SharedPhoto';
import HomeAdd, { HomeHeart, sellerWishItem } from './HomeAdd';
import { Badge, Reveal } from './Premium';
import { Skeleton } from './Kit';
import { formatMoney } from '../utils/money';
import { prefetchQcSeller } from '../api/commerce';
import { SkLine } from './FoodCards';

/** The big "delivery in N minutes" badge at the top of the grocery tab. `time` is the store's own; without one nothing is shown. */
export function DeliveryBadge({ time, open = true }) {
  const s = useThemedStyles(makeStyles);
  const v = useVertical('grocery');
  if (!time) return null;
  return (
    <View style={[s.timeBadge, { backgroundColor: v.color }]} accessibilityLabel={`Delivery in ${time}`}>
      <Zap size={22} color={v.onColor} fill={v.onColor} />
      <View style={{ flex: 1 }}>
        <Text style={[s.timeBig, { color: v.onColor }]}>{time}</Text>
        <Text style={[s.timeSmall, { color: v.onColor }]}>{open ? 'Delivery from your store' : 'The store is closed right now'}</Text>
      </View>
    </View>
  );
}

// the icon follows the category's name; a name that says nothing gets the basket
const iconFor = name => {
  const n = String(name || '').toLowerCase();
  if (/fruit/.test(n)) return Apple;
  if (/veg/.test(n)) return Carrot;
  if (/dairy|milk|egg|bread/.test(n)) return Milk;
  if (/snack|biscuit|cookie|sweet|chocolate/.test(n)) return Cookie;
  if (/drink|beverage|juice|cold|tea|coffee/.test(n)) return CupSoda;
  if (/clean|personal|care|home|house|soap/.test(n)) return SprayCan;
  if (/atta|rice|dal|grain|oil|ghee|masala|spice/.test(n)) return Wheat;
  return ShoppingBasket;
};

/** Category tiles: rounded, a light green wash, three to a row. `cats` are the real product categories. */
export function CategoryGrid({ cats, active, onPick }) {
  const s = useThemedStyles(makeStyles);
  const v = useVertical('grocery');
  if (!cats.length) return null;
  return (
    <View style={s.catGrid} accessibilityRole="radiogroup">
      {cats.map((c, i) => {
        const Icon = iconFor(c);
        const on = active === c;
        return (
          <Reveal key={c} index={i} style={s.catCell}>
            <Press
              feel
              onPress={() => onPick(on ? null : c)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[s.catTile, { backgroundColor: on ? v.color : v.tint, borderColor: on ? v.color : v.dark + '33' }]}
            >
              <Icon size={26} color={on ? v.onColor : v.ink} />
              <Text style={[s.catLabel, { color: on ? v.onColor : v.ink }]} numberOfLines={2}>
                {c}
              </Text>
            </Press>
          </Reveal>
        );
      })}
    </View>
  );
}

/**
 * The Dailyneeds card language (after the OrangeBasket reference): a white card with a hairline edge (no shadow: elevation level 0), the photo
 * drawn whole ("contain") on the card itself, a discount tag in the photo's top-left corner shaped like a speech bubble, the name in
 * bold over its pack size, and a footer with the price on the left and the lime ADD pill on the right.
 * `width` is the card's outer width; the photo is square inside the card's padding.
 */
const PAD = 8;
const photoSize = width => Math.max(width - PAD * 2, 40);

/** The card's loading shape: built from the same styles as ProductCard (card, photo, name, unit, footer), so it is exactly the same size. */
export function ProductCardSkeleton({ width }) {
  const s = useThemedStyles(makeStyles);
  const size = photoSize(width);
  const wide = width >= 140;
  return (
    // the same wrapper the real card has (Reveal gives it its width), so a grid lays the placeholders out like the cards
    <View style={{ width }}>
      <View style={[s.card, { width }]} accessibilityRole="progressbar" accessibilityLabel="Loading product">
        <Skeleton width={size} height={size} rounded={radius.md} />
        <View style={s.body}>
          <View style={[s.nameBox, wide && s.nameBoxWide]}>
            <SkLine textStyle={StyleSheet.flatten([s.name, wide && s.nameWide])} width="90%" />
            <SkLine textStyle={StyleSheet.flatten([s.name, wide && s.nameWide])} width="60%" />
          </View>
          <SkLine textStyle={s.unit} width="40%" />
        </View>
        <View style={s.foot}>
          <SkLine textStyle={StyleSheet.flatten([s.price, wide && s.priceWide])} width={44} />
          <Skeleton width={64} height={32} rounded={16} />
        </View>
      </View>
    </View>
  );
}

/** The loading shape of a seller card in the Top Sellers rail: the same styles as SellerRailCard (cover, logo, name, place, chips). */
export function SellerRailCardSkeleton({ width }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={{ width }}>
      <View style={[s.sellerCard, { width }]} accessibilityRole="progressbar" accessibilityLabel="Loading store">
        <Skeleton width={width - 12} height={s.sellerCover.height} rounded={radius.md} />
        <View style={s.sellerBody}>
          <Skeleton width={48} height={48} rounded={radius.sm} style={s.sellerLogoSkel} />
          <Skeleton width="70%" height={16} rounded={8} />
          <Skeleton width="50%" height={12} rounded={6} />
          <View style={s.sellerChips}>
            <Skeleton width={64} height={24} rounded={radius.pill} />
            <Skeleton width={52} height={24} rounded={radius.pill} />
          </View>
        </View>
      </View>
    </View>
  );
}

/** Under a product's name: the seller's average rating and the delivery time the seller set. Each is left out when the store has none. */
function CardMeta({ store, wide }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const v = useVertical('grocery');
  if (!store) return null;
  const mt = wide ? s.metaTextWide : null;
  const rating = store.rating; // the seller's average; "New" until the seller's first rating
  const time = store.time;
  return (
    <View style={s.meta} accessibilityLabel={`${rating ? `Rated ${rating}. ` : 'New seller. '}${time ? `Delivery in ${time}` : ''}`}>
      {time ? (
        <View style={[s.metaTime, { backgroundColor: v.tint }]}>
          <Zap size={wide ? 11 : 10} color={v.ink} fill={v.ink} />
          <Text style={[s.metaText, mt, { color: v.ink }]} numberOfLines={1}>{time}</Text>
        </View>
      ) : null}
      <View style={s.metaItem}>
        <Star size={wide ? 11 : 10} color={colors.gold} fill={colors.gold} />
        <Text style={[s.metaText, mt]}>{rating || 'New'}</Text>
      </View>
    </View>
  );
}

/** The discount tag in the photo's corner: a speech bubble (its bottom-left corner square), the share off in bold. */
function OffTag({ off, style }) {
  const s = useThemedStyles(makeStyles);
  const v = useVertical('grocery');
  if (!(off > 0)) return null;
  return (
    <View style={[s.offTag, { backgroundColor: v.color }, style]} pointerEvents="none">
      <Text style={[s.offTagText, { color: v.onColor }]} numberOfLines={1}>{`${off}% OFF`}</Text>
    </View>
  );
}

/** One tag per card (two cards of the same product never share it) + the tap that flies the photo to the product page. */
const useFlyOpen = (p, onOpen) => {
  const tag = useRef(`prod-${p.id}-${Math.random().toString(36).slice(2, 7)}`).current;
  return { tag, open: () => openWithPhoto(p.id, tag, p.image, () => onOpen?.()) };
};

const wishOf = (p, store) => ({
  id: p.id,
  name: p.name,
  price: p.price,
  oldPrice: p.mrp || undefined,
  image: p.image,
  shop: store.name,
  type: 'grocery',
  vertical: 'qc',
  storeId: store.id,
  veg: p.veg,
  choose: p.variants?.length > 0 || p.addonIds?.length > 0,
});

/** The price block of a card's footer: "From" on its own line for a product sold by sizes, the price, then the list price struck through. */
function PriceBlock({ p, wide }) {
  const s = useThemedStyles(makeStyles);
  const sized = p.variants?.length > 0;
  return (
    <View style={s.priceCol}>
      {sized ? <Text style={s.from}>From</Text> : null}
      <Text style={[s.price, wide && s.priceWide]} numberOfLines={1}>{`₹${formatMoney(p.variants?.[0]?.price ?? p.price)}`}</Text>
      {p.mrp > p.price && !sized ? <Text style={[s.mrp, wide && s.mrpWide]} numberOfLines={1}>{`₹${formatMoney(p.mrp)}`}</Text> : null}
    </View>
  );
}

/** A product: photo (with the discount tag and the heart), name, pack size, rating / delivery time, then price and the ADD pill. */
export function ProductCard({ p, store, width, onOpen, onChoose, closed, index = 0 }) {
  const s = useThemedStyles(makeStyles);
  const off = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
  const fly = useFlyOpen(p, onOpen);
  // a rail card (about 132 wide) keeps the compact type; a grid card (about half the screen) gets larger text
  const wide = width >= 140;
  const size = photoSize(width);
  return (
    <Reveal index={index} style={{ width }}>
      <View style={[s.card, { width }]}>
        <View>
          <Press feel onPress={fly.open} accessibilityLabel={`${p.name}, details`}>
            <SharedPhoto tag={fly.tag}>
              <ImageCarousel images={p.images?.length ? p.images : [p.image]} style={[s.img, { width: size, height: size }]} resizeMode="contain" dotsBottom={4} />
            </SharedPhoto>
          </Press>
          <OffTag off={off} />
          <HomeHeart style={s.heart} item={wishOf(p, store)} />
          {closed ? <Badge text="Store closed" tone="dark" compact style={s.bl} /> : p.available === false ? <Badge text="Unavailable" tone="dark" compact style={s.bl} /> : null}
        </View>
        <Press feel onPress={fly.open} accessibilityLabel={`${p.name}, details`} style={s.body}>
          <View style={[s.nameBox, wide && s.nameBoxWide]}>
            <Text style={[s.name, wide && s.nameWide]} numberOfLines={2}>
              {p.name}
            </Text>
          </View>
          <Text style={[s.unit, wide && s.unitWide]} numberOfLines={1}>{p.unit || ' '}</Text>
          <CardMeta store={store} wide={wide} />
        </Press>
        <View style={s.foot}>
          <PriceBlock p={p} wide={wide} />
          {closed ? null : <HomeAdd dish={p} store={store} variant="pill" service="grocery" onChoose={onChoose} />}
        </View>
      </View>
    </Reveal>
  );
}

/**
 * A Best Seller: a wider card than the normal product card, with a rank tag (#1, #2 ...) and how many the store really sold lately.
 * `rank` is 1-based, `sold` is the delivered quantity (hidden when unknown).
 */
export function BestSellerCard({ p, store, width, rank, sold, onOpen, onChoose, closed, index = 0 }) {
  const s = useThemedStyles(makeStyles);
  const v = useVertical('grocery');
  const fly = useFlyOpen(p, onOpen);
  const size = photoSize(width);
  return (
    <Reveal index={index} style={{ width }}>
      <View style={[s.card, { width }]}>
        <View>
          <Press feel onPress={fly.open} accessibilityLabel={`${p.name}, best seller number ${rank}`}>
            <SharedPhoto tag={fly.tag}>
              <NetImage uri={p.image} style={[s.img, { width: size, height: Math.round(size * 0.8) }]} resizeMode="contain" />
            </SharedPhoto>
          </Press>
          <View style={[s.offTag, { backgroundColor: v.color }]} pointerEvents="none">
            <Award size={11} color={v.onColor} />
            <Text style={[s.offTagText, { color: v.onColor }]}>{`#${rank}`}</Text>
          </View>
          <HomeHeart style={s.heart} item={wishOf(p, store)} />
        </View>
        <Press feel onPress={fly.open} accessibilityLabel={`${p.name}, details`} style={s.body}>
          <View style={s.nameBox}>
            <Text style={s.name} numberOfLines={2}>{p.name}</Text>
          </View>
          {sold ? <Text style={[s.soldText, { color: v.ink }]}>{`${sold} sold this month`}</Text> : <Text style={s.unit} numberOfLines={1}>{p.unit || ' '}</Text>}
          <CardMeta store={store} />
        </Press>
        <View style={s.foot}>
          <PriceBlock p={p} />
          {closed ? <Badge text="Closed" tone="dark" compact /> : <HomeAdd dish={p} store={store} variant="pill" service="grocery" onChoose={onChoose} />}
        </View>
      </View>
    </Reveal>
  );
}

/**
 * A seller (store) on Home under "Top Sellers": a rounded cover inset in the card with the open / closed tag and the rating, a logo
 * tile over its edge, name, area and distance, delivery time and hours as soft chips, and the seller's own offer. Tapping opens the seller.
 */
export function SellerRailCard({ store, width, onOpen, index = 0 }) {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const v = useVertical('grocery');
  const open = store.open;
  const tag = useRef(`seller-${store.id}-${Math.random().toString(36).slice(2, 7)}`).current;
  const cover = store.image || store.logo;
  const where = [store.area, store.distanceKm != null ? `${store.distanceKm < 10 ? store.distanceKm.toFixed(1) : Math.round(store.distanceKm)} km` : ''].filter(Boolean).join(' · ');
  const coverW = width - 12;
  return (
    <View style={{ width }}>
      <View style={[s.sellerCard, { width }]}>
        <Press feel onPressIn={() => prefetchQcSeller(store.id)} onPress={() => openWithPhoto(store.id, tag, cover, () => onOpen?.(), { shade: true })} accessibilityRole="button" accessibilityLabel={`${store.name}, ${open ? 'open' : 'closed'}, see products`}>
          <View style={s.sellerCoverWrap}>
            {cover ? <SharedPhoto tag={tag}><NetImage uri={cover} style={[s.sellerCover, { width: coverW }]} resizeMode="cover" /></SharedPhoto> : <View style={[s.sellerCover, s.sellerEmpty, { width: coverW }]}><Store size={34} color={colors.textSecondary} /></View>}
            <LinearGradient colors={['transparent', 'rgba(0,0,0,0.5)']} style={s.sellerShade} pointerEvents="none" />
            <View style={[s.sellerTag, { backgroundColor: open ? v.color : colors.text }]}>
              <Text style={[s.sellerTagText, { color: open ? v.onColor : colors.bg }]}>{open ? 'Open now' : store.opensAt ? `Opens ${store.opensAt}` : 'Closed'}</Text>
            </View>
            <View style={s.sellerRatingPill}>
              <Star size={12} color={colors.gold} fill={colors.gold} />
              <Text style={s.sellerRatingText}>{store.rating ? `${store.rating}${store.count ? ` (${store.count})` : ''}` : 'New'}</Text>
            </View>
          </View>
          <View style={s.sellerBody}>
            <View style={s.sellerLogo}>
              {store.logo || store.image ? <NetImage uri={store.logo || store.image} style={s.sellerLogoImg} resizeMode="cover" /> : <View style={[s.sellerLogoImg, s.sellerEmpty]}><Store size={20} color={colors.textSecondary} /></View>}
            </View>
            <Text style={s.sellerName} numberOfLines={1}>{store.name}</Text>
            {where ? (
              <View style={s.sellerMeta}>
                <MapPin size={12} color={colors.textSecondary} />
                <Text style={[s.sellerMetaText, s.flex1]} numberOfLines={1}>{where}</Text>
              </View>
            ) : null}
            <View style={s.sellerChips}>
              {store.time ? (
                <View style={[s.sellerChip, { backgroundColor: v.tint }]}>
                  <Bike size={12} color={v.ink} />
                  <Text style={[s.sellerChipText, { color: v.ink }]}>{store.time}</Text>
                </View>
              ) : null}
              {store.hours ? (
                <View style={s.sellerChip}>
                  <Clock size={12} color={colors.textSecondary} />
                  <Text style={s.sellerChipText}>{store.hours}</Text>
                </View>
              ) : null}
            </View>
            {store.offer ? <Text style={[s.sellerOffer, { color: v.ink }]} numberOfLines={1}>{store.offer}</Text> : null}
          </View>
        </Press>
        <HomeHeart style={s.sellerHeart} item={sellerWishItem(store)} />
      </View>
    </View>
  );
}

const makeStyles = colors =>
  StyleSheet.create({
    // the card: hairline edge, a faint shadow (the reference's "shadow-2xs"), rounded 18
    card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: PAD, borderWidth: 1, borderColor: colors.borderLight, flex: 1 },
    img: { borderRadius: radius.sm, backgroundColor: colors.surface },
    offTag: { position: 'absolute', top: 0, left: 0, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 4, borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm, borderBottomLeftRadius: 2 },
    offTagText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.1 },
    heart: { top: 0, right: 0 },
    bl: { position: 'absolute', bottom: 4, left: 0 },
    body: { paddingTop: 8, gap: 3 },
    nameBox: { minHeight: 32, justifyContent: 'flex-start' },
    nameBoxWide: { minHeight: 38 },
    name: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: colors.text },
    nameWide: { fontSize: 14, lineHeight: 19 },
    unit: { fontSize: 11, fontWeight: '600', color: colors.muted },
    unitWide: { fontSize: 12 },
    meta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
    metaTime: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, height: 18, borderRadius: radius.pill, flexShrink: 1 },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    metaText: { fontSize: 10, fontWeight: '700', color: colors.textSecondary },
    metaTextWide: { fontSize: 11 },
    soldText: { fontSize: 11, fontWeight: '700' },
    // the footer sits at the bottom of the card, so in a row every price and every ADD pill line up
    foot: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, marginTop: 'auto', paddingTop: 8 },
    priceCol: { flexShrink: 1 },
    from: { fontSize: 9, fontWeight: '700', color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.3 },
    price: { fontSize: 14, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
    priceWide: { fontSize: 16 },
    mrp: { fontSize: 11, fontWeight: '600', color: colors.muted, textDecorationLine: 'line-through', fontVariant: ['tabular-nums'] },
    mrpWide: { fontSize: 12 },

    // seller card: the cover is inset in the card with rounded corners, the logo tile rides over its bottom edge
    sellerCard: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 6, borderWidth: 1, borderColor: colors.borderLight },
    sellerCoverWrap: { borderRadius: radius.sm, overflow: 'hidden' },
    sellerCover: { height: 96, backgroundColor: colors.borderLight },
    sellerEmpty: { alignItems: 'center', justifyContent: 'center' },
    sellerShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 56 },
    sellerTag: { position: 'absolute', top: 8, left: 8, paddingHorizontal: 9, paddingVertical: 4, borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm, borderBottomLeftRadius: 2 },
    sellerTagText: { fontSize: 11, fontWeight: '700' },
    sellerHeart: { top: 14, right: 14 },
    sellerRatingPill: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.6)' },
    sellerRatingText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
    sellerBody: { paddingHorizontal: 6, paddingTop: 26, paddingBottom: 6, gap: 6 },
    sellerLogo: { position: 'absolute', top: -28, left: 10, width: 48, height: 48, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.surface, overflow: 'hidden', ...shadow },
    sellerLogoImg: { width: '100%', height: '100%' },
    sellerLogoSkel: { position: 'absolute', top: -28, left: 10 },
    sellerName: { fontSize: 16, fontWeight: '700', color: colors.text, letterSpacing: -0.2 },
    sellerMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    flex1: { flex: 1 },
    sellerMetaText: { fontSize: 12, fontWeight: '500', color: colors.textSecondary },
    sellerChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    sellerChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 24, borderRadius: radius.pill, backgroundColor: colors.chipBg },
    sellerChipText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
    sellerOffer: { fontSize: 12, fontWeight: '700' },

    // the older pieces (the delivery badge and the 3-across category tiles), kept for any screen that still uses them
    timeBadge: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 14, ...shadow },
    timeBig: { fontSize: 22, fontWeight: '700' },
    timeSmall: { fontSize: 12, fontWeight: '600', opacity: 0.9 },
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
    catCell: { width: '30.8%' },
    catTile: { minHeight: 96, borderWidth: 1, borderRadius: radius.lg, padding: 12, alignItems: 'flex-start', justifyContent: 'space-between' },
    catLabel: { fontSize: 13, fontWeight: '600' },
  });
