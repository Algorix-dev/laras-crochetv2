import { useCallback, useEffect, useState } from 'react';

/* -----------------------------------------------------------
   TIP — "STAY WHERE YOU STOPPED" (drafts)

   A reload used to wipe everything a visitor had typed, because React state lives in memory
   only. These helpers save a copy in the browser as the person goes, and put it back after a reload.

   - storage "local"   : survives closing the tab (used for the bag and for the contact / custom-order
                         wizard, where people type long messages and measurements)
   - storage "session" : survives a reload but is wiped when the tab closes (used for checkout, which
                         holds a name, phone and address — so it doesn't linger on a shared computer)

   Every draft carries a timestamp and expires after `ttlMs` (default 24 hours), so an old half-finished
   form doesn't pop up days later. Storage can be blocked (private mode, full disk) — every call is
   wrapped so a failure just means "no draft", never a crash.
----------------------------------------------------------- */
const DAY_MS = 24 * 60 * 60 * 1000;

function area(kind) {
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

export function readDraft(key, { storage = 'local', ttlMs = DAY_MS } = {}) {
  try {
    const raw = area(storage)?.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.t !== 'number' || Date.now() - parsed.t > ttlMs) {
      area(storage)?.removeItem(key);
      return null;
    }
    return parsed.d ?? null;
  } catch {
    return null;
  }
}

export function writeDraft(key, data, { storage = 'local' } = {}) {
  try {
    area(storage)?.setItem(key, JSON.stringify({ t: Date.now(), d: data }));
  } catch {
    /* storage full or blocked — fine, the form just won't be remembered */
  }
}

export function clearDraft(key, { storage = 'local' } = {}) {
  try {
    area(storage)?.removeItem(key);
  } catch {
    /* ignore */
  }
}

const isPlainObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

/* Drop-in replacement for useState that remembers its value across reloads.
   const [form, setForm, clearForm] = usePersistedState('my-key', { name: '' }, { storage: 'session' }); */
export function usePersistedState(key, initial, options = {}) {
  const { storage = 'local', ttlMs } = options;
  const [value, setValue] = useState(() => {
    const base = typeof initial === 'function' ? initial() : initial;
    const saved = readDraft(key, { storage, ttlMs });
    if (saved === null) return base;
    // merge so a field added to the form later still exists on an older saved draft
    return isPlainObject(base) && isPlainObject(saved) ? { ...base, ...saved } : saved;
  });

  useEffect(() => {
    writeDraft(key, value, { storage });
  }, [key, value, storage]);

  const clear = useCallback(() => clearDraft(key, { storage }), [key, storage]);
  return [value, setValue, clear];
}

/* The checkout form is remembered in sessionStorage under these keys (see CheckoutPage). They are wiped
   once an order is paid (OrderConfirmationPage), so a name / phone / address never lingers. */
export const CHECKOUT_DRAFT_KEYS = [
  'laras-draft-checkout-form',
  'laras-draft-checkout-shipping',
  'laras-draft-checkout-code',
];
export const clearCheckoutDraft = () =>
  CHECKOUT_DRAFT_KEYS.forEach((key) => clearDraft(key, { storage: 'session' }));
