import React from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import { Phone, Mail, Pencil, ChevronRight, Palette, Sun, Moon, Gift, User as UserIcon, Plus, Wallet as WalletGlyph, LifeBuoy } from 'lucide-react-native';
import { radius, shadow, useTheme, useThemedStyles } from '../theme';
import Press from './Pressable';
import NetImage from './NetImage';

/**
 * Pieces of the Profile screen. Every colour, radius and shadow comes from the theme, so light, dark and the admin's colours all apply.
 * The cover band is decoration only (no text on it): text sits on the white card, where it keeps its contrast.
 */

const COVER_H = 112;
const AVATAR = 80;

/**
 * A page-coloured strip behind the status bar. The app draws edge to edge, so scrolled text would otherwise run under the clock.
 * Clear at the top of the page (the accent band shows through), solid once the page has moved by the bar's height.
 */
export function StatusScrim({ scrollY }) {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const opacity = scrollY.interpolate({ inputRange: [0, top || 1], outputRange: [0, 1], extrapolate: 'clamp' });
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top, backgroundColor: colors.bg, opacity }} />;
}

function Cover() {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <View style={[s.cover, { backgroundColor: colors.primary }]} />
  );
}

/** The signed-in customer: cover band, avatar that overlaps it, name, phone, email and Edit. */
export function ProfileHero({ user, name, onEdit, stats = [] }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  const initial = (user.name || user.phone || 'U').slice(0, 1).toUpperCase();
  return (
    <View style={s.heroCard}>
      <Cover />
      <View style={s.heroBody}>
        <View style={s.avatarRing}>
          <LinearGradient colors={colors.primaryGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.avatar}>
            <Text style={s.avatarText}>{initial}</Text>
          </LinearGradient>
        </View>
        <Press
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
          style={s.editBtn}
        >
          <Pencil size={14} color={colors.primaryDark} />
          <Text style={s.editText}>Edit</Text>
        </Press>
        <Text style={s.name} numberOfLines={1}>{name}</Text>
        <View style={s.infoRow}>
          <Phone size={14} color={colors.muted} />
          <Text style={s.info}>+91 {user.phone}</Text>
        </View>
        {user.email ? (
          <View style={s.infoRow}>
            <Mail size={14} color={colors.muted} />
            <Text style={s.info} numberOfLines={1}>{user.email}</Text>
          </View>
        ) : null}
        {stats.length ? (
          <View style={s.stats}>
            {stats.map((st, i) => (
              <Press
                key={st.label}
                onPress={st.onPress}
                accessibilityRole="button"
                accessibilityLabel={`${st.label}: ${st.value}`}
                style={[s.stat, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.borderLight }]}
              >
                <Text style={s.statValue} numberOfLines={1}>{st.value}</Text>
                <Text style={s.statLabel} numberOfLines={1}>{st.label}</Text>
              </Press>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The guest: same card, an invitation instead of a name. */
export function GuestHero({ text, onLogin }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <View style={s.heroCard}>
      <Cover />
      <View style={s.heroBody}>
        <View style={s.avatarRing}>
          <View style={[s.avatar, { backgroundColor: colors.chipBg }]}>
            <UserIcon size={34} color={colors.muted} />
          </View>
        </View>
        <Text style={[s.name, { marginTop: 40 }]}>Welcome, Guest</Text>
        <Text style={[s.info, { marginTop: 4 }]}>{text}</Text>
        <Press onPress={onLogin} accessibilityRole="button" style={s.loginBtn}>
          <Text style={s.loginText}>Log in / Sign up</Text>
        </Press>
      </View>
    </View>
  );
}

/** A raised card that floats over the bottom of the hero: Orders, Addresses, Wallet. `sub` is real data (the balance), or omitted. */
export function QuickTile({ Icon, label, sub, onPress }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={sub ? `${label}, ${sub}` : label} style={s.tile}>
      <View style={s.bubble}>
        <Icon size={20} color={colors.primary} />
      </View>
      <Text style={s.tileLabel} numberOfLines={1}>{label}</Text>
      {sub ? <Text style={s.tileSub} numberOfLines={1}>{sub}</Text> : null}
    </Press>
  );
}

/** Small uppercase heading with an icon, above a card. */
function SectionHead({ title, Icon }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, marginLeft: 4 }}>
      {Icon ? <Icon size={14} color={colors.textSecondary} /> : null}
      <Text style={[s.sectionTitle, { marginBottom: 0, marginLeft: 0 }]}>{title}</Text>
    </View>
  );
}

/** A titled group of rows in one card. */
export function Section({ title, children }) {
  const s = useThemedStyles(makeStyles);
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      <View style={s.group}>{children}</View>
    </View>
  );
}

/** One row of a Section: a plain icon in the secondary text colour, label, optional hint, chevron. */
export function SettingsRow({ Icon, label, hint, onPress, first, badge, actionLabel, onAction, danger }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[s.rowItem, !first && { borderTopWidth: 1, borderTopColor: colors.borderLight }]}
    >
      <View style={s.rowIcon}>
        <Icon size={20} strokeWidth={1.8} color={danger ? colors.danger : colors.textSecondary} />
      </View>
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={[s.rowLabel, danger && { color: colors.danger }]}>{label}</Text>
        {hint ? <Text style={s.rowHint} numberOfLines={1}>{hint}</Text> : null}
      </View>
      {actionLabel ? (
        <Press feel onPress={onAction} accessibilityRole="button" accessibilityLabel={actionLabel} style={s.actionPill}>
          <Text style={s.actionPillText}>{actionLabel}</Text>
        </Press>
      ) : null}
      {badge ? (
        <View style={s.badge}>
          <Text style={s.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <ChevronRight size={18} color={colors.muted} />
    </Press>
  );
}

/** Light or dark: the only look the customer chooses (the colours come from the admin). */
export function AppearanceCard({ isDark, setThemeMode }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  const modes = [
    { id: 'light', label: 'Light', Icon: Sun, on: !isDark },
    { id: 'dark', label: 'Dark', Icon: Moon, on: isDark },
  ];
  return (
    <View>
      <SectionHead title="Appearance" Icon={Palette} />
      <View style={[s.group, { padding: 16 }]}>
        <View style={s.segment}>
          {modes.map(({ id, label, Icon, on }) => (
            <Press
              key={id}
              onPress={() => setThemeMode(id)}
              accessibilityRole="radio"
              accessibilityLabel={`${label} theme`}
              accessibilityState={{ selected: on }}
              style={[s.segBtn, on && s.segOn]}
            >
              <Icon size={16} color={on ? colors.primary : colors.muted} />
              <Text style={[s.segText, { color: on ? colors.primary : colors.muted, fontWeight: on ? '700' : '500' }]}>{label}</Text>
            </Press>
          ))}
        </View>
      </View>
    </View>
  );
}

/** Refer & Earn as a banner: the accent gradient with the Gift on it. The text is on the card below the band so it stays readable. */
export function ReferBanner({ onPress }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel="Refer and earn" style={s.refer}>
      <LinearGradient colors={colors.primaryGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.referIcon}>
        <Gift size={24} color={colors.onPrimary} />
      </LinearGradient>
      <View style={{ flex: 1, marginLeft: 14 }}>
        <Text style={s.rowLabel}>Refer & Earn</Text>
        <Text style={s.rowHint}>Invite friends with your personal code</Text>
      </View>
      <ChevronRight size={18} color={colors.muted} />
    </Press>
  );
}

/**
 * The signed-in top of Profile: a full-width accent band (it runs under the status bar) with the avatar, the name and the phone on it,
 * and the bell and Edit as round buttons. White text sits on the accent gradient, like the buttons of the rest of the app.
 */
export function ProfileTop({ name, phone, email, customerCode, initial, photo, onEdit }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.top, { paddingTop: insets.top + 16, backgroundColor: colors.primary }]}>
      <View style={s.topRow}>
        <View style={s.topRing}>
          <View style={s.topAvatar}>
            {photo ? <NetImage uri={photo} style={s.topPhoto} /> : <Text style={[s.topInitial, { color: colors.primaryDark }]}>{initial}</Text>}
          </View>
        </View>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={s.topName} numberOfLines={1}>{name}</Text>
          <Text style={s.topInfo} numberOfLines={1}>+91 {phone}</Text>
          {email ? <Text style={s.topInfo} numberOfLines={1}>{email}</Text> : null}
          {customerCode ? (
            <View style={s.topCode} accessibilityLabel={`Customer ID ${customerCode}`}>
              <Text style={s.topCodeText} numberOfLines={1} selectable>ID {customerCode}</Text>
            </View>
          ) : null}
        </View>
        <Press feel onPress={onEdit} accessibilityRole="button" accessibilityLabel="Edit profile" style={[s.topBtn, { marginLeft: 10 }]}>
          <Pencil size={18} color={colors.onPrimary} />
        </Press>
      </View>
    </View>
  );
}

/** A card that floats over the bottom of the top band: real numbers, each opens its screen (or only shows). */
export function StatsCard({ stats }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <View style={s.statsCard}>
      {stats.map((st, i) => (
        <Press
          key={st.label}
          onPress={st.onPress}
          disabled={!st.onPress}
          accessibilityRole={st.onPress ? 'button' : 'text'}
          accessibilityLabel={`${st.label}: ${st.value}`}
          style={[s.statCell, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.borderLight }]}
        >
          <Text style={s.statVal} numberOfLines={1}>{st.value}</Text>
          <Text style={s.statLab} numberOfLines={1}>{st.label}</Text>
        </Press>
      ))}
    </View>
  );
}

/** The light / dark switch in one compact row (the colours come from the admin). */
export function PrefsCard({ isDark, setThemeMode }) {
  const { colors } = useTheme();
  const s = useThemedStyles(makeStyles);
  const modes = [
    { id: 'light', label: 'Light', Icon: Sun, on: !isDark },
    { id: 'dark', label: 'Dark', Icon: Moon, on: isDark },
  ];
  return (
    <View style={s.group}>
      <View style={s.prefRow}>
        <View style={s.rowIcon}>
          {isDark ? <Moon size={20} strokeWidth={1.8} color={colors.textSecondary} /> : <Sun size={20} strokeWidth={1.8} color={colors.textSecondary} />}
        </View>
        <Text style={[s.rowLabel, { flex: 1, marginLeft: 14 }]}>Theme</Text>
        <View style={s.miniSeg}>
          {modes.map(({ id, label, on }) => (
            <Press
              key={id}
              onPress={() => setThemeMode(id)}
              accessibilityRole="radio"
              accessibilityLabel={`${label} theme`}
              accessibilityState={{ selected: on }}
              style={[s.miniSegBtn, on && s.miniSegOn]}
            >
              <Text style={[s.miniSegText, { color: on ? colors.text : colors.textSecondary }]}>{label}</Text>
            </Press>
          ))}
        </View>
      </View>
    </View>
  );
}

const makeStyles = colors => StyleSheet.create({
  top: { paddingHorizontal: 20, paddingBottom: 64, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  topBlobA: { width: 190, height: 190, right: -50, top: -70 },
  topBlobB: { width: 110, height: 110, left: -30, bottom: -40 },
  topBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.onDarkSoft },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  topRing: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.onDarkSoft, alignItems: 'center', justifyContent: 'center' },
  topAvatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  topPhoto: { width: 72, height: 72, borderRadius: 36 },
  topInitial: { fontSize: 30, fontWeight: '700' },
  topName: { fontSize: 20, fontWeight: '700', color: colors.onPrimary },
  topInfo: { fontSize: 13, color: colors.onPrimary, opacity: 0.9, marginTop: 3 },
  topCode: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.onDarkSoft },
  topCodeText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: colors.onPrimary },
  statsCard: { flexDirection: 'row', marginHorizontal: 16, marginTop: -36, borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  statCell: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16, paddingHorizontal: 4, minHeight: 72 },
  statIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statVal: { fontSize: 18, fontWeight: '700', color: colors.text },
  statLab: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  prefRow: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingHorizontal: 16, paddingVertical: 10 },
  miniSeg: { flexDirection: 'row', padding: 4, borderRadius: radius.pill, backgroundColor: colors.chipBg },
  miniSegBtn: { minWidth: 58, minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  miniSegText: { fontSize: 13, fontWeight: '600' },
  miniSegOn: { backgroundColor: colors.surface, ...shadow },
  actionPill: { minHeight: 32, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  actionPillText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  hdr: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  hello: { fontSize: 14, color: colors.text },
  helloName: { fontSize: 22, fontWeight: '700', color: colors.text, marginTop: 2 },
  phoneChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingHorizontal: 14, minHeight: 36, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight },
  phoneText: { fontSize: 12, fontWeight: '600', color: colors.text },
  hdrBtns: { flexDirection: 'row', gap: 10 },
  roundBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  pcard: { flexDirection: 'row', alignItems: 'center', marginTop: 20, padding: 16, borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  pavatar: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  pstats: { flex: 1, flexDirection: 'row', marginLeft: 12 },
  pstat: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 72, gap: 4, paddingHorizontal: 2 },
  wbanner: { flexDirection: 'row', alignItems: 'center', marginTop: 16, padding: 16, borderRadius: radius.xl, overflow: 'hidden', minHeight: 92 },
  wblob: { position: 'absolute', right: -30, top: -40, width: 130, height: 130, borderRadius: 65, backgroundColor: colors.onDarkSoft },
  wIcon: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.onDarkSoft },
  wLabel: { fontSize: 12, color: colors.onPrimary, opacity: 0.9 },
  wValue: { fontSize: 22, fontWeight: '700', color: colors.onPrimary, marginTop: 2 },
  wAdd: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surface },
  wAddText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  shead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 28, marginBottom: 12 },
  sbar: { width: 4, height: 22, borderRadius: 2, backgroundColor: colors.primary },
  shTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gtile: { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', minHeight: 72, padding: 10, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  gbubble: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  gLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  gSub: { fontSize: 10, color: colors.textSecondary, marginTop: 2 },
  heroCard: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  cover: { height: COVER_H, overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 999 },
  blobA: { width: 160, height: 160, right: -40, top: -64 },
  blobB: { width: 96, height: 96, left: -24, bottom: -48 },
  heroBody: { paddingHorizontal: 20, paddingBottom: 20 },
  avatarRing: { marginTop: -AVATAR / 2, width: AVATAR + 8, height: AVATAR + 8, borderRadius: (AVATAR + 8) / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.onPrimary, fontSize: 32, fontWeight: '700' },
  editBtn: { position: 'absolute', right: 20, top: 12, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.primaryLight },
  editText: { fontSize: 14, fontWeight: '700', color: colors.primaryDark },
  name: { fontSize: 22, fontWeight: '700', color: colors.text, marginTop: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  info: { fontSize: 14, color: colors.textSecondary },
  stats: { flexDirection: 'row', marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.borderLight },
  stat: { flex: 1, alignItems: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  statValue: { fontSize: 15, fontWeight: '700', color: colors.text },
  statLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  badge: { minWidth: 28, paddingHorizontal: 8, height: 24, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginRight: 8, backgroundColor: colors.chipBg },
  badgeText: { fontSize: 12, fontWeight: '600', color: colors.text },
  loginBtn: { marginTop: 20, minHeight: 48, borderRadius: radius.pill, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  loginText: { fontSize: 16, fontWeight: '700', color: colors.onPrimary },

  tile: { flex: 1, minHeight: 96, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 16, paddingHorizontal: 8, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  bubble: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight },
  tileLabel: { fontSize: 13, fontWeight: '700', color: colors.text, marginTop: 4 },
  tileSub: { fontSize: 12, color: colors.textSecondary },

  section: { marginTop: 24 },
  sectionTitle: { fontSize: 14, fontWeight: '600', color: colors.textSecondary, marginBottom: 8, marginLeft: 4 },
  rowIcon: { width: 24, alignItems: 'center', justifyContent: 'center' },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight, overflow: 'hidden', ...shadow },
  rowItem: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 },
  bubbleSm: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight },
  rowLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  rowHint: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },

  segment: { flexDirection: 'row', backgroundColor: colors.bg, borderRadius: radius.md, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.sm },
  segOn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary },
  segText: { fontSize: 13 },

  refer: { marginTop: 24, flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, ...shadow },
  referIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
