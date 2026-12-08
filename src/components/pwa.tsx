"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { subscribePushAction, unsubscribePushAction } from "@/lib/actions/participant";
import { Button, Notice } from "@/components/ui";

export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

const toKey = (base64: string) => {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

type State = "loading" | "unsupported" | "off" | "on" | "denied";

/** Active ou coupe les rappels sur ce téléphone (notifications push de la PWA). */
export function PushToggle({ vapidKey }: { vapidKey: string }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      if (!vapidKey || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [vapidKey]);

  const enable = async () => {
    setBusy(true);
    setError("");
    try {
      if ((await Notification.requestPermission()) !== "granted") return setState("denied");
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(vapidKey) });
      const result = await subscribePushAction(sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } });
      if (!result.ok) throw new Error();
      setState("on");
    } catch {
      setError("Impossible d’activer les rappels sur ce téléphone pour le moment.");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await unsubscribePushAction(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  };

  if (state === "loading") return <div className="h-12 animate-pulse rounded-control bg-brand-50" />;
  if (state === "unsupported")
    return <Notice>Pour recevoir les rappels, ajoute d’abord la plateforme à l’écran d’accueil de ton téléphone, puis reviens ici.</Notice>;
  if (state === "denied")
    return <Notice tone="accent">Les notifications sont bloquées pour ce site. Autorise-les dans les réglages de ton navigateur.</Notice>;

  return (
    <div className="space-y-3">
      {state === "on" ? (
        <Button variant="soft" block onClick={disable} disabled={busy}>
          <BellOff className="size-4" aria-hidden="true" /> Couper les rappels sur ce téléphone
        </Button>
      ) : (
        <Button variant="accent" block onClick={enable} disabled={busy}>
          <Bell className="size-4" aria-hidden="true" /> Activer les rappels sur ce téléphone
        </Button>
      )}
      {error && <Notice tone="no">{error}</Notice>}
    </div>
  );
}
