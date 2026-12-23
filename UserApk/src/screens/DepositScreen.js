import React, { useCallback, useRef, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Check, ShieldCheck } from 'lucide-react-native';
import { radius, useTheme, useThemedStyles } from '../theme';
import { GoldButton, GuestPrompt, ScreenHeader } from '../components/Common';
import { EmptyState, ErrorState, Skeleton, useToast } from '../components/Kit';
import { TrustNote, TxnRow } from '../components/WalletParts';
import AppRefreshControl from '../components/AppRefreshControl';
import { useAuth } from '../navigation/AuthContext';
import { useDeposit } from '../navigation/DepositContext';
import { useWallet } from '../navigation/WalletContext';
import { startDeposit, verifyDeposit } from '../api/deposit';
import { openRazorpay } from '../utils/payOnline';
import { formatMoney } from '../utils/money';

const NAME = 'Application Support Deposit';
const rs = n => `₹${formatMoney(n)}`;

/** One history row in the shape the wallet's rows use: paying in is a plus, a release to the wallet is a minus from the deposit. */
const rowOf = m => ({
  id: m.id, amt: m.amount, credit: m.kind === 'paid', at: m.createdAt,
  t: m.kind === 'paid' ? 'Deposit paid' : m.kind === 'manual' ? 'Moved to wallet by our team' : 'Moved to your wallet',
});

/** The Application Support Deposit: paying it (a new customer), then what is left, how the next release is earned and the history. */
export default function DepositScreen() {
  const s = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { deposit: d, reload, setDeposit } = useDeposit();
  const { reload: reloadWallet } = useWallet();
  const { show } = useToast();
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [payError, setPayError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await reload();
      setError('');
    } catch (e) {
      setError(e?.message || 'Please try again.');
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [reload]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pay = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setPayError('');
    try {
      const r = await openRazorpay(await startDeposit(), user, NAME);
      setDeposit(await verifyDeposit(r));
      show('Deposit paid. You can order and book rides now.', { tone: 'success' });
      if (nav.canGoBack()) nav.goBack(); // back to what they were ordering
    } catch (e) {
      setPayError(e?.message || 'Payment could not be completed');
      load(); // the payment may have reached the server another way
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (!user) return <View style={s.page}><ScreenHeader title={NAME} /><GuestPrompt title="Log in to see your deposit" body="Your deposit belongs to your account." /></View>;
  if (!d) {
    return (
      <View style={s.page}>
        <ScreenHeader title={NAME} />
        {!loaded ? <View style={{ padding: 16 }}><Skeleton height={170} rounded={radius.lg} /></View>
          : error ? <ErrorState title="Could not load your deposit" body={error} onAction={load} />
          : <EmptyState icon={ShieldCheck} title="No deposit needed" body="There is nothing to pay on your account." actionLabel="Go back" onAction={() => nav.goBack()} />}
      </View>
    );
  }

  const due = d.required;
  const rules = [
    `For every ${rs(d.spendStep)} you spend on completed orders, rides and services, ${rs(d.releaseAmount)} moves to your wallet.`,
    d.maxReleases ? `This happens up to ${d.maxReleases} ${d.maxReleases === 1 ? 'time' : 'times'}. Anything left stays in your deposit.` : 'This goes on until your whole deposit is back in your wallet.',
    'Use the wallet money on anything in the app.',
  ];
  const progress = d.nextReleaseIn === null || !d.spendStep ? 0 : Math.min(1, Math.max(0, 1 - d.nextReleaseIn / d.spendStep));
  return (
    <View style={s.page}>
      <ScreenHeader title={NAME} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }} refreshControl={<AppRefreshControl refreshing={loading && loaded} onRefresh={() => { load(); reloadWallet(); }} />}>
        <LinearGradient colors={[colors.navy, colors.primaryDark || colors.primary]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
          <Text style={s.heroLabel}>{due ? 'One-time deposit' : 'Left in your deposit'}</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{rs(due ? d.amount : d.balance)}</Text>
          <Text style={s.heroSub}>{due ? 'You get it back in your wallet as you spend' : `Paid ${rs(d.amount)}, ${rs(d.released)} moved to your wallet`}</Text>
        </LinearGradient>

        {!due ? (
          <View style={s.card}>
            {d.nextReleaseIn !== null ? (
              <>
                <Text style={s.cardTitle}>Spend {rs(d.nextReleaseIn)} more to get {rs(Math.min(d.releaseAmount, d.balance))}</Text>
                <View style={s.track}><View style={[s.fill, { width: `${Math.round(progress * 100)}%` }]} /></View>
                {d.releasesLeft !== null ? <Text style={s.small}>{d.releasesLeft} of {d.maxReleases} releases left</Text> : null}
              </>
            ) : (
              <Text style={s.cardTitle}>{d.balance > 0 ? `All ${d.maxReleases} releases are done. The rest stays in your deposit.` : 'Your whole deposit is back in your wallet.'}</Text>
            )}
          </View>
        ) : null}

        <View style={s.card}>
          <Text style={s.cardTitle}>How it works</Text>
          {rules.map(r => (
            <View key={r} style={s.rule}>
              <Check size={16} color={colors.green} style={{ marginTop: 2 }} />
              <Text style={s.ruleText}>{r}</Text>
            </View>
          ))}
        </View>

        {due ? <TrustNote text="You pay securely with UPI, card or net banking through Razorpay." /> : null}
        {payError ? <Text style={s.error}>{payError}</Text> : null}

        {d.history?.length ? (
          <View style={{ marginTop: 22, gap: 10 }}>
            <Text style={s.cardTitle}>History</Text>
            {d.history.map(m => <TxnRow key={m.id} t={rowOf(m)} />)}
          </View>
        ) : null}
      </ScrollView>
      {due ? (
        <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
          <GoldButton title={busy ? 'Processing...' : `Pay ${rs(d.amount)}`} disabled={busy} onPress={pay} />
          <Text style={s.footNote}>You can keep browsing. The deposit is needed before your first order or ride.</Text>
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = colors =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: colors.bg },
    hero: { borderRadius: radius.lg, padding: 20 },
    heroLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 13 },
    heroValue: { color: colors.onPrimary, fontSize: 36, fontWeight: '700', marginTop: 4 },
    heroSub: { color: 'rgba(255,255,255,0.78)', fontSize: 13, marginTop: 6 },
    card: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderLight, padding: 16, marginTop: 14 },
    cardTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
    small: { fontSize: 12, color: colors.textSecondary, marginTop: 8 },
    track: { height: 8, borderRadius: 4, backgroundColor: colors.borderLight, overflow: 'hidden', marginTop: 12 },
    fill: { height: 8, borderRadius: 4, backgroundColor: colors.green },
    rule: { flexDirection: 'row', gap: 10, marginTop: 12 },
    ruleText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
    error: { color: colors.danger, fontSize: 13, marginTop: 12 },
    footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.borderLight },
    footNote: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', marginTop: 8 },
  });
