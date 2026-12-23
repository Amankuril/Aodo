import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { fetchLicence } from '../api/rider';
import { useAuth } from './AuthContext';

const Ctx = createContext({ licence: null, blocked: false, reload: async () => {}, setLicence: () => {} });
const BLOCKED_POLL_MS = 30000;
const POLL_MS = 10 * 60000;

/**
 * The driver's driving licence as the server sees it: { state 'ok' | 'expired' | 'bypassed', canWork, expiryDate, number, photo, renewal }.
 * `blocked` = the licence has expired and the admin has not let the driver through, so no new rides or orders. Until the first answer
 * (and on an old server that has no such route) nothing is blocked here; the server refuses the work itself either way.
 */
export function LicenceProvider({ children }) {
  const { stage } = useAuth();
  const [licence, setLicence] = useState(null);
  const live = useRef(false);

  const reload = useCallback(async () => {
    const d = await fetchLicence();
    if (live.current) setLicence(d || null);
    return d;
  }, []);

  const blocked = Boolean(licence && licence.canWork === false);
  useEffect(() => {
    if (stage !== 'in') { live.current = false; setLicence(null); return undefined; }
    live.current = true;
    const quiet = () => { reload().catch(() => { /* keep the last answer */ }); };
    quiet();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') quiet(); });
    return () => { live.current = false; sub.remove(); };
  }, [stage, reload]);
  useEffect(() => {
    if (stage !== 'in') return undefined;
    // Looked at more often while blocked, so the page goes away soon after the admin approves or unbans.
    const t = setInterval(() => { if (AppState.currentState === 'active') reload().catch(() => {}); }, blocked ? BLOCKED_POLL_MS : POLL_MS);
    return () => clearInterval(t);
  }, [stage, blocked, reload]);

  const value = useMemo(() => ({ licence, blocked, reload, setLicence }), [licence, blocked, reload]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLicence = () => useContext(Ctx);
