import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchAppConfig } from '../api/appConfig';
import { useTheme } from '../theme';
import { orderAlert } from '../utils/orderAlert';

const KEY = 'partner.appConfig';
const EMPTY = { loginImageUrl: '', verifyImageUrl: '', welcomeImageUrl: '', primaryColor: '', headerColorFrom: '', headerColorTo: '', tagline: '', promo: { title: '', subtitle: '', button: '', imageUrl: '' }, brandName: '', sounds: { orderUrl: '', rideUrl: '' }, mapsApiKey: '', legal: { terms: false, privacy: false, refund: false, cancellation: false, shipping: false }, ready: false };
const Ctx = createContext(EMPTY);

// How long the splash may wait for the admin's settings and pictures. After this the app opens anyway
// (offline, slow network): it then shows the last saved look, and any picture that is still missing falls back to the illustration.
const CONFIG_WAIT_MS = 4000;
const IMAGES_WAIT_MS = 5000;
const within = (promise, ms) => Promise.race([promise, new Promise(resolve => setTimeout(resolve, ms))]);

/** Download the three pictures into the image cache, so each screen shows its picture at once instead of loading it later. */
const preloadImages = cfg =>
  within(
    Promise.all([cfg.welcomeImageUrl, cfg.loginImageUrl, cfg.verifyImageUrl].filter(Boolean).map(u => Image.prefetch(u).catch(() => false))),
    IMAGES_WAIT_MS,
  );

/**
 * The login / welcome / code pictures and theme colour the admin sets in Master settings (served by the API).
 * The last answer is kept on the device and used straight away; a fresh one replaces it.
 * `ready` turns true once the settings are in and the three pictures are downloaded (or the wait ran out), so the
 * splash can stay up until then and the first screen appears complete.
 */
export function AppConfigProvider({ children }) {
  const [config, setConfig] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const { setBrandColor, setAdminHeader } = useTheme();

  useEffect(() => {
    let live = true;
    (async () => {
      let current = EMPTY;
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) current = { ...EMPTY, ...JSON.parse(raw) };
      } catch { /* a bad cache just means the default look */ }
      try {
        const fresh = await within(fetchAppConfig(), CONFIG_WAIT_MS);
        if (fresh) {
          current = { ...EMPTY, ...fresh };
          AsyncStorage.setItem(KEY, JSON.stringify(fresh)).catch(() => {});
        }
      } catch { /* offline: keep what we have */ }
      if (live) setConfig(current);
      try { await preloadImages(current); } catch { /* the illustration is the fallback */ }
      if (live) setReady(true);
    })();
    return () => { live = false; };
  }, []);

  // Only once the real settings are in: an offline start must not wipe the ring the phone already has.
  useEffect(() => { if (ready) orderAlert.setSoundUrl(config.sounds?.orderUrl || ''); }, [ready, config.sounds?.orderUrl]);
  useEffect(() => { setBrandColor(config.primaryColor || ''); }, [config.primaryColor, setBrandColor]);
  useEffect(() => { setAdminHeader([config.headerColorFrom || '', config.headerColorTo || '']); }, [config.headerColorFrom, config.headerColorTo, setAdminHeader]);

  const value = useMemo(() => ({ ...config, ready }), [config, ready]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAppConfig = () => useContext(Ctx);
