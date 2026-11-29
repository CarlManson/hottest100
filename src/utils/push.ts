import { supabase } from '../lib/supabase';
import { brand } from '../config/brand';

/**
 * Web push: song alerts that reach the phone even when Fairest 100 is closed.
 * Needs supabase-add-push.sql and the send-push function (see supabase/functions/send-push).
 * Until those exist every call here fails quietly and alerts work only while the app is open.
 */

const PUSH_FLAG = 'song_alerts_push';

export const pushSupported = () =>
  brand.push &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  typeof window !== 'undefined' &&
  'PushManager' in window;

/** True when this device has a working push subscription, so the in-app alerts can stand down */
export const pushActive = () => {
  try {
    return localStorage.getItem(PUSH_FLAG) === '1';
  } catch {
    return false;
  }
};

const setPushFlag = (on: boolean) => {
  try {
    if (on) localStorage.setItem(PUSH_FLAG, '1');
    else localStorage.removeItem(PUSH_FLAG);
  } catch {
    // Storage blocked: in-app alerts carry on as before
  }
};

const keyBytes = (base64url: string) => {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
};

// The server makes and keeps the key pair; phones only ever see the public half
let publicKeyPromise: Promise<string> | null = null;
const fetchPublicKey = () => {
  publicKeyPromise ??= supabase.functions
    .invoke('send-push', { body: { action: 'public-key' } })
    .then(({ data, error }) => {
      if (error || !data?.publicKey) throw error ?? new Error('No public key');
      return data.publicKey as string;
    })
    .catch((error) => {
      publicKeyPromise = null;
      throw error;
    });
  return publicKeyPromise;
};

const callRpc = (fn: string, args: Record<string, unknown>) =>
  (supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ error: unknown }>)(fn, args);

/** Subscribe this device (or refresh which mate it belongs to). Resolves false if push isn't available. */
export async function subscribePush(memberId: string | null): Promise<boolean> {
  if (!pushSupported()) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(await fetchPublicKey()),
      }));
    const json = subscription.toJSON();
    const { error } = await callRpc('save_push_subscription', {
      p_endpoint: subscription.endpoint,
      p_p256dh: json.keys?.p256dh,
      p_auth: json.keys?.auth,
      p_member_id: memberId,
    });
    if (error) throw error;
    setPushFlag(true);
    return true;
  } catch (error) {
    console.warn('Push alerts not available, using in-app alerts:', error);
    setPushFlag(false);
    return false;
  }
}

export async function unsubscribePush(): Promise<void> {
  setPushFlag(false);
  if (!pushSupported()) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return;
    await callRpc('remove_push_subscription', { p_endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  } catch (error) {
    console.warn('Could not turn off push alerts:', error);
  }
}

/**
 * Ask the server to send any new alerts. Called by the Admin/Host browser after it changes the
 * countdown; the server works out what's new and sends each alert once.
 */
export function requestPushSend(): void {
  if (!brand.push) return;
  void supabase.functions.invoke('send-push', { body: {} }).catch(() => undefined);
}
