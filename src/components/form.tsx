"use client";

import { useFormStatus } from "react-dom";
import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/format";
import type { ActionResult } from "@/lib/types";
import { buttonClass, Notice } from "@/components/ui";

export const EMPTY: ActionResult = { ok: false };

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cx("size-4 animate-spin", className)} aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

type SubmitProps = ComponentProps<"button"> & {
  variant?: Parameters<typeof buttonClass>[0] extends infer P ? (P extends { variant?: infer V } ? V : never) : never;
  size?: "lg" | "md" | "sm";
  block?: boolean;
  busy?: boolean;
};

/** Bouton d'envoi : se désactive et montre l'attente pendant l'action serveur. */
export function Submit({ children, variant, size = "lg", block = true, busy, className, ...props }: SubmitProps) {
  const { pending } = useFormStatus();
  const waiting = pending || busy;
  return (
    <button {...props} type={props.type ?? "submit"} disabled={waiting || props.disabled} className={cx(buttonClass({ variant, size, block }), className)}>
      {waiting && <Spinner />}
      {children}
    </button>
  );
}

type FieldProps = ComponentProps<"input"> & { label: string; error?: string; hint?: ReactNode };

export function TextField({ label, error, hint, className, ...props }: FieldProps) {
  const id = useId();
  const [passwordVisible, setPasswordVisible] = useState(false);
  const isPassword = props.type === "password";
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className={isPassword ? "relative" : undefined}>
        <input
          id={id}
          {...props}
          type={isPassword && passwordVisible ? "text" : props.type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-e` : undefined}
          className={cx("field", isPassword && "pr-12")}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={passwordVisible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            aria-pressed={passwordVisible}
            onClick={() => setPasswordVisible((visible) => !visible)}
            disabled={props.disabled}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-muted transition-colors hover:text-ink disabled:pointer-events-none disabled:opacity-50"
          >
            {passwordVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-e`} role="alert" className="mt-1.5 text-[13px] leading-snug text-no">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-[13px] leading-snug text-muted">{hint}</p>
      )}
    </div>
  );
}

export function FormMessage({ state }: { state: ActionResult }) {
  if (!state.message) return null;
  return <Notice tone={state.ok ? "ok" : "no"}>{state.message}</Notice>;
}

/**
 * Champ piège : invisible et inatteignable au clavier pour une personne, mais
 * rempli par les robots qui complètent tous les champs. Contrôlé côté serveur
 * (botCheck dans lib/security.ts) ; le nom doit rester identique à HONEYPOT.
 */
export function Honeypot() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] top-auto size-px overflow-hidden opacity-0">
      <label>
        Laisse ce champ vide
        <input type="text" name="t360_site" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
    </div>
  );
}
