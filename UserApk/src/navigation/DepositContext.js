import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';
import { navigationRef } from './ref';
import { getDeposit } from '../api/deposit';
import { setOnDepositRequired } from '../api/client';

const Ctx = createContext({ deposit: null, reload: async () => {}, setDeposit: () => {} });
const SEEN = 'deposit.asked.';

const openDeposit = () => {
  if (navigationRef.isReady() && navigationRef.getCurrentRoute()?.name !== 'Deposit') navigationRef.navigate('Deposit');
};

/**
 * The customer's Application Support Deposit (null when there is nothing to show). A new customer who owes it is shown the page once after
 * signing up; after that they can browse freely, and the page opens again when the server refuses an order, ride or booking for it.
 */
export function DepositProvider({ children }) {
  const { user } = useAuth();
  const uid = user ? String(user.id ?? user._id ?? 'u') : '';
  const [deposit, setDeposit] = useState(null);
  const current = useRef('');
  current.current = uid;

  const reload = useCallback(async () => {
    if (!uid) return null;
    const d = await getDeposit();
    if (current.current === uid) setDeposit(d?.visible ? d : null);
    return d;
  }, [uid]);

  useEffect(() => {
    setDeposit(null);
    if (!uid) return undefined;
    const quiet = () => reload().catch(() => { /* keep the last answer; an old server has no such page */ });
    quiet();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') quiet(); });
    return () => sub.remove();
  }, [uid, reload]);

  useEffect(() => {
    setOnDepositRequired(() => { reload().catch(() => {}); openDeposit(); });
    return () => setOnDepositRequired(null);
  }, [reload]);

  const required = !!deposit?.required;
  useEffect(() => {
    if (!required || !uid) return undefined;
    let timer = null;
    let off = false;
    AsyncStorage.getItem(SEEN + uid).then(seen => {
      if (seen || off) return;
      // after the sign-in screens have closed
      timer = setTimeout(() => { AsyncStorage.setItem(SEEN + uid, '1').catch(() => {}); openDeposit(); }, 1200);
    }).catch(() => {});
    return () => { off = true; clearTimeout(timer); };
  }, [required, uid]);

  const value = useMemo(() => ({ deposit, reload, setDeposit }), [deposit, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useDeposit = () => useContext(Ctx);
