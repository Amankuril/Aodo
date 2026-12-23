import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Clock, Headset, IdCard } from 'lucide-react-native';
import { space, useTheme } from '../../theme';
import { useAuth } from '../../context/AuthContext';
import { useLicence } from '../../context/LicenceContext';
import { submitLicence } from '../../api/rider';
import { dateRules, isoDay, parseDmy, toDmy } from '../../utils/inputRules';
import { errorText } from '../../utils/errorText';
import AppText from '../../components/AppText';
import Button from '../../components/Button';
import Card from '../../components/Card';
import DateField, { todayUtcDate } from '../../components/DateField';
import Field from '../../components/Field';
import Screen from '../../components/Screen';
import { ErrorBanner } from '../auth/authKit';
import PhotoField from '../auth/PhotoField';
import ReturnPickupsCard from '../home/ReturnPickupsCard';

const clean = v => String(v || '').toUpperCase().replace(/[\s-]/g, '');
const numberError = v => (/^[A-Z0-9]{8,20}$/.test(clean(v)) ? '' : 'Licence number is 8 to 20 letters and digits');

/**
 * The driving licence: what is on file and the form to send a renewed one. Opened from Documents before the licence runs out, and it
 * takes the place of Home while the licence is expired: work opens again when the admin approves the new one (or unbans the driver).
 * Wallet, History and Profile stay reachable from the tabs.
 */
export default function LicenceExpiredScreen({ navigation, route }) {
  const { colors } = useTheme();
  const { taxiOnly, verticals } = useAuth();
  const { licence, blocked, reload, setLicence } = useLicence();
  const opened = route?.name === 'LicenceRenewal';
  const expired = Boolean(licence) && licence.state !== 'ok';
  const renewal = licence?.renewal;
  const waiting = renewal?.status === 'pending';
  const rejected = renewal?.status === 'rejected';

  const [editing, setEditing] = useState(false); // sending again while one is still waiting
  const [number, setNumber] = useState(String(licence?.number || ''));
  const [expiry, setExpiry] = useState('');
  const [photo, setPhoto] = useState(null);
  const [showErr, setShowErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  const numErr = numberError(number);
  const expErr = expiry ? dateRules.licenceExpiry(expiry).replace('Renew it to register', 'Send your renewed licence') : 'Enter the new expiry date';

  const refresh = async () => {
    setRefreshing(true);
    try { await reload(); setError(''); } catch (e) { setError(errorText(e, 'Could not refresh. Please try again.')); } finally { setRefreshing(false); }
  };

  const submit = async () => {
    if (lock.current) return;
    setShowErr(true);
    if (numErr || expErr || !photo) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const fd = new FormData();
      fd.append('number', clean(number));
      fd.append('expiryDate', isoDay(parseDmy(expiry)));
      fd.append('photo', { uri: photo.uri, name: photo.name || 'licence.jpg', type: photo.type || 'image/jpeg' });
      const next = await submitLicence(fd);
      setEditing(false); setPhoto(null); setExpiry(''); setShowErr(false);
      setLicence(next);
    } catch (e) {
      setError(errorText(e, 'Could not send your licence. Please try again.'));
    } finally { lock.current = false; setBusy(false); }
  };

  const form = !waiting || editing;
  const Icon = form ? IdCard : Clock;
  const tone = !form ? 'warning' : expired ? 'danger' : 'info';
  return (
    <Screen
      title="Driving licence"
      onBack={opened ? () => navigation.goBack() : undefined}
      refreshing={refreshing}
      onRefresh={refresh}
      bottom={form
        ? <Button title="Send for approval" onPress={submit} loading={busy} loadingTitle="Sending…" />
        : <Button title="Check again" onPress={refresh} loading={refreshing} loadingTitle="Checking…" />}
    >
      <Card flat tone={tone} style={{ alignItems: 'center', marginBottom: space.lg }}>
        <Icon size={40} color={colors[tone]} strokeWidth={1.8} />
        <AppText variant="h2" style={{ marginTop: space.md, textAlign: 'center' }}>{!form ? 'Licence under review' : expired ? 'Your licence has expired' : 'Renew your licence'}</AppText>
        <AppText variant="body" color="textSecondary" style={{ marginTop: space.xs, textAlign: 'center' }}>
          {blocked
            ? (form ? 'You cannot take rides or orders until you update your licence and our team approves it.' : 'We have your new licence. You can take rides and orders again as soon as our team approves it.')
            : (form ? 'Send your new licence before the old one runs out. You can keep working while our team checks it.' : 'We have your new licence. You can keep working while our team checks it.')}
        </AppText>
        {form && licence?.expiryDate ? <AppText variant="smallStrong" color={tone} style={{ marginTop: space.sm }}>{expired ? 'Expired on' : 'Valid until'} {toDmy(licence.expiryDate)}</AppText> : null}
      </Card>

      {rejected ? (
        <Card flat tone="danger" style={{ marginBottom: space.lg }}>
          <AppText variant="smallStrong" color="danger">The licence you sent was not accepted</AppText>
          {renewal.reason ? <AppText variant="small" style={{ marginTop: space.xxs }}>{renewal.reason}</AppText> : null}
        </Card>
      ) : null}
      <ErrorBanner message={error} />

      {form ? (
        <View>
          <Field label="Licence number" value={number} onChangeText={setNumber} kind="licence" required editable={!busy} error={showErr ? numErr || undefined : undefined} />
          <DateField label="New expiry date" value={expiry} onChange={setExpiry} required minDate={todayUtcDate()} error={showErr ? expErr || undefined : undefined} />
          <PhotoField label="Photo of the new licence" hint="Front side, text readable" value={photo} onChange={v => { setPhoto(v); setError(''); }} disabled={busy} error={showErr && !photo ? 'Add a photo of your new licence' : undefined} />
          {editing ? <Button title="Cancel" variant="ghost" disabled={busy} onPress={() => { setEditing(false); setError(''); }} /> : null}
        </View>
      ) : (
        <Card flat style={{ marginBottom: space.md }}>
          <AppText variant="small" color="textSecondary">Licence number</AppText>
          <AppText variant="bodyStrong">{renewal.number}</AppText>
          <AppText variant="small" color="textSecondary" style={{ marginTop: space.md }}>Valid until</AppText>
          <AppText variant="bodyStrong">{toDmy(renewal.expiryDate)}</AppText>
          <Button title="Send different details" variant="ghost" style={{ marginTop: space.md }} onPress={() => { setNumber(renewal.number || number); setEditing(true); }} />
        </Card>
      )}

      {/* A return already collected can still be dropped at the store. */}
      {verticals.includes('qc') ? <ReturnPickupsCard navigation={navigation} /> : null}
      <Button title="Contact support" icon={Headset} variant="outline" style={{ marginTop: space.lg }} onPress={() => navigation.navigate(taxiOnly ? 'TaxiSupport' : 'Support')} />
    </Screen>
  );
}
