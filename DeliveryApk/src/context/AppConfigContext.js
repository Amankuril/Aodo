import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchAppConfig } from '../api/rider';
import { useTheme } from '../theme';
import { deliveryAlert } from '../utils/deliveryAlert';

const KEY = 'delivery.appConfig.v1';
const EMPTY = { loginImageUrl: '', verifyImageUrl: '', welcomeImageUrl: '', primaryColor: '', headerColorFrom: '', headerColorTo: '', tagline: '', requestSoundUrl: '', rideSoundUrl: '', mapsApiKey: '', welcomeTitle: '', welcomeSubtitle: '', welcomePerks: [], brandName: '', legal: {}, ready: false };
const Ctx = createContext(EMPTY);

// How long the splash may wait for the admin's settings and pictures. After that the app opens anyway (offline, slow network)
// with the last saved look; a picture that is still missing is simply not shown.
const CONFIG_WAIT_MS = 4000;
const IMAGES_WAIT_MS = 5000;
const within = (promise, ms) => Promise.race([promise, new Promise(resolve => setTimeout(resolve, ms))]);

const preloadImages = cfg =>
  within(Promise.all([cfg.welcomeImageUrl, cfg.loginImageUrl, cfg.verifyImageUrl].filter(Boolean).map(u => Image.prefetch(u).catch(() => false))), IMAGES_WAIT_MS);

/**
 * What the admin sets in Master settings > Delivery app: sign-in pictures, brand colour, top bar gradient, tagline.
 * The last answer is kept on the device and used straight away; a fresh one replaces it. `ready` turns true once the
 * settings are in and the pictures are downloaded (or the wait ran out).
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
        if (fresh && typeof fresh === 'object') {
          current = { ...EMPTY, ...fresh };
          AsyncStorage.setItem(KEY, JSON.stringify(fresh)).catch(() => {});
        }
      } catch { /* offline: keep what we have */ }
      if (live) setConfig(current);
      try { await preloadImages(current); } catch { /* no picture is fine */ }
      if (live) setReady(true);
    })();
    return () => { live = false; };
  }, []);

  useEffect(() => { setBrandColor(config.primaryColor || ''); }, [config.primaryColor, setBrandColor]);
  useEffect(() => { setAdminHeader([config.headerColorFrom || '', config.headerColorTo || '']); }, [config.headerColorFrom, config.headerColorTo, setAdminHeader]);

  useEffect(() => { if (ready) deliveryAlert.setSoundUrl(config.requestSoundUrl || ''); }, [ready, config.requestSoundUrl]);

  useEffect(() => { if (ready) deliveryAlert.setRideSoundUrl(config.rideSoundUrl || ''); }, [ready, config.rideSoundUrl]);

  const value = useMemo(() => ({ ...config, ready }), [config, ready]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAppConfig = () => useContext(Ctx);
