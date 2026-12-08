import type { ReactNode } from "react";

export function AdminTitle({ title, accent, children, action }: { title: string; accent?: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-7 flex animate-rise flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[32px] font-semibold leading-[1.08] tracking-tight text-navy sm:text-[40px]">
          {title} {accent && <span className="font-serif text-[1.1em] font-normal italic text-brand">{accent}</span>}
        </h1>
        {children && <p className="mt-2 max-w-xl text-muted">{children}</p>}
      </div>
      {action}
    </header>
  );
}
