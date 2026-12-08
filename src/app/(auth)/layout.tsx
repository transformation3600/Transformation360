import Link from "next/link";
import { Logo } from "@/components/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Panneau de marque — visible sur grand écran */}
      <aside className="relative hidden overflow-hidden bg-night p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <svg viewBox="0 0 600 600" className="pointer-events-none absolute -right-48 -top-40 size-[720px] opacity-[0.07]" aria-hidden="true">
          <circle cx="300" cy="300" r="240" fill="none" stroke="#fff" strokeWidth="56" />
        </svg>
        <div className="pointer-events-none absolute -bottom-40 -left-24 size-[420px] rounded-full bg-accent/20 blur-[110px]" />
        <Link href="/" className="relative w-fit">
          <Logo tone="light" tagline />
        </Link>
        <blockquote className="relative max-w-md animate-rise">
          <p className="font-serif text-[44px] leading-[1.08] tracking-tight">
            Mieux vaut un petit niveau tenu toute l’année qu’un grand niveau <em className="text-accent">abandonné en mars.</em>
          </p>
          <footer className="mt-6 text-sm text-white/60">Le principe du Challenge Épargne 2027.</footer>
        </blockquote>
        <p className="relative text-xs text-white/45">DMR Startup Academy · Programme TRANSFORMATION 360</p>
      </aside>

      <main className="flex flex-col">
        <header className="flex items-center justify-between px-5 pt-5 lg:hidden">
          <Link href="/">
            <Logo />
          </Link>
        </header>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10 sm:px-0">
          <div className="stagger">{children}</div>
        </div>
      </main>
    </div>
  );
}
