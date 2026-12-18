"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cx } from "@/lib/format";

// Champs de formulaire de l'espace administration : zone de texte avec
// compteur, interrupteur et liste déroulante avec chevron.

type TextAreaProps = Omit<ComponentProps<"textarea">, "className"> & { label: string; error?: string; hint?: ReactNode };

/** Zone de texte avec compteur de caractères quand une longueur maximale est fixée. */
export function TextArea({ label, error, hint, maxLength, value, defaultValue, onChange, rows = 3, ...props }: TextAreaProps) {
  const id = useId();
  const [typed, setTyped] = useState(String(defaultValue ?? "").length);
  const length = value === undefined ? typed : String(value).length;
  const nearLimit = maxLength !== undefined && length >= maxLength * 0.9;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
        {maxLength !== undefined && (
          <span className={cx("text-xs tnum", nearLimit ? "font-semibold text-accent-deep" : "text-faint")} aria-hidden="true">
            {length} / {maxLength}
          </span>
        )}
      </div>
      <textarea
        id={id}
        {...props}
        rows={rows}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        onChange={(event) => {
          setTyped(event.target.value.length);
          onChange?.(event);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-e` : undefined}
        className="field resize-y leading-relaxed"
      />
      {error
        ? <p id={`${id}-e`} role="alert" className="mt-1.5 text-[13px] leading-snug text-no">{error}</p>
        : hint && <p className="mt-1.5 text-[13px] leading-snug text-muted">{hint}</p>}
    </div>
  );
}

/** Interrupteur : une case à cocher native (envoyée avec le formulaire) habillée en bascule. */
export function Switch({ label, description, className, ...props }: Omit<ComponentProps<"input">, "type"> & { label: string; description?: ReactNode }) {
  return (
    <label className={cx("flex cursor-pointer items-center justify-between gap-4 rounded-control border border-line bg-surface px-4 py-3.5 transition-colors hover:border-brand/40 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60", className)}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {description && <span className="mt-0.5 block text-[13px] leading-snug text-muted">{description}</span>}
      </span>
      <input type="checkbox" {...props} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full bg-line transition-colors duration-200 after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:duration-200 peer-checked:bg-brand peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand"
      />
    </label>
  );
}

/** Liste déroulante native, avec le chevron que « appearance-none » lui retire. */
export function Select({ label, hint, className, children, ...props }: ComponentProps<"select"> & { label: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">{label}</label>
      <div className="relative">
        <select id={id} {...props} className="field cursor-pointer appearance-none pr-11">{children}</select>
        <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      </div>
      {hint && <p className="mt-1.5 text-[13px] leading-snug text-muted">{hint}</p>}
    </div>
  );
}
