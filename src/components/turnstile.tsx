"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef } from "react";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Vérification anti-robot Cloudflare Turnstile. Ajoute au formulaire parent un
 * champ caché « cf-turnstile-response », contrôlé côté serveur avant toute action.
 * `resetKey` change après chaque envoi : un jeton ne sert qu'une fois.
 */
export function Turnstile({ siteKey, nonce, resetKey }: { siteKey: string; nonce?: string; resetKey?: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);

  const mount = useCallback(() => {
    if (!box.current || !window.turnstile || widget.current) return;
    widget.current = window.turnstile.render(box.current, { sitekey: siteKey, theme: "light", size: "flexible", language: "fr" });
  }, [siteKey]);

  useEffect(() => {
    mount();
    return () => {
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [mount]);

  useEffect(() => {
    if (widget.current && window.turnstile) window.turnstile.reset(widget.current);
  }, [resetKey]);

  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" nonce={nonce} onReady={mount} />
      <div ref={box} className="min-h-[65px]" />
    </>
  );
}
