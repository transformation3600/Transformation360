import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

let configured = false;
function ready() {
  if (!env.vapidPublicKey || !env.vapidPrivateKey || !env.vapidSubject) return false;
  if (!configured) {
    setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey);
    configured = true;
  }
  return true;
}

/**
 * Envoie une notification à tous les appareils des utilisateurs donnés.
 * Renvoie le nombre d'utilisateurs effectivement atteints. Les abonnements
 * expirés (404 / 410) sont supprimés au passage.
 */
export async function pushToUsers(userIds: string[], payload: PushPayload): Promise<number> {
  if (!ready() || userIds.length === 0) return 0;
  const admin = createAdminClient();
  const reached = new Set<string>();
  const dead: string[] = [];

  for (let i = 0; i < userIds.length; i += 200) {
    const { data: subs } = await admin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth_key")
      .in("user_id", userIds.slice(i, i + 200));

    await Promise.allSettled(
      (subs ?? []).map(async (s) => {
        try {
          await sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_key } },
            JSON.stringify(payload),
            { TTL: 60 * 60 * 6 },
          );
          reached.add(s.user_id);
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) dead.push(s.id);
        }
      }),
    );
  }

  if (dead.length) await admin.from("push_subscriptions").delete().in("id", dead);
  return reached.size;
}
