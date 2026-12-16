"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { ReportingScreen, SavingsScreen, TodayScreen } from "@/components/landing-screens";
import { cx } from "@/lib/format";

/**
 * Le logo qui se construit : le cercle se trace, les trois barres montent une
 * à une (Planifier, Optimiser, Réussir), puis la flèche jaillit.
 */
export function AnimatedLogo({ className }: { className?: string }) {
  const bar = "animate-sprout [transform-box:fill-box] [transform-origin:bottom]";
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        d="M31.5 8.2A17.5 17.5 0 1 0 41 28.6"
        fill="none"
        stroke="#fff"
        strokeWidth="4.6"
        strokeLinecap="round"
        pathLength="1"
        strokeDasharray="1"
        className="animate-draw [animation-delay:150ms] [animation-duration:1.1s]"
        style={{ ["--ring-length" as string]: -1 }}
      />
      <rect x="14.2" y="25.5" width="4.6" height="8" rx="1.4" fill="#fff" className={cx(bar, "[animation-delay:900ms]")} />
      <rect x="21" y="21.5" width="4.6" height="12" rx="1.4" fill="#fff" className={cx(bar, "[animation-delay:1050ms]")} />
      <rect x="27.8" y="16.5" width="4.6" height="17" rx="1.4" fill="#ff914d" className={cx(bar, "[animation-delay:1200ms]")} />
      <path d="M40.4 7.6 46.8 19H34z" fill="#ff914d" className="animate-pop [animation-delay:1500ms] [transform-box:fill-box] [transform-origin:center]" />
    </svg>
  );
}

const SLIDES: Array<{ eyebrow: string; title: string; accent: string; text: string; Screen: ComponentType<{ scale?: number; className?: string }> }> = [
  {
    eyebrow: "La fiche du jour",
    title: "Chaque matin,",
    accent: "tes objectifs.",
    text: "Écris un à cinq objectifs, chacun avec son plan d’action. Le soir, tu coches, tu notes ton niveau, ta leçon et ton ressenti.",
    Screen: TodayScreen,
  },
  {
    eyebrow: "Le reporting financier",
    title: "Chaque franc",
    accent: "compte.",
    text: "Note ce qui entre et ce qui sort. Le solde du jour, de la semaine et du mois se calcule tout seul.",
    Screen: ReportingScreen,
  },
  {
    eyebrow: "Le Challenge Épargne 2027",
    title: "Ton épargne",
    accent: "grandit.",
    text: "Choisis parmi douze niveaux à montant fixe, ou le niveau Libre pour noter chaque jour ce que tu as pu épargner. Ton argent reste là où tu le places.",
    Screen: SavingsScreen,
  },
];

const LAST = SLIDES.length;

export function Onboarding({ firstName, done }: { firstName: string; done: string }) {
  // 0 : l'accueil avec le logo animé, puis une étape par outil.
  const [step, setStep] = useState(0);
  const touch = useRef<number | null>(null);

  const go = (to: number) => setStep(Math.max(0, Math.min(LAST, to)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setStep((s) => Math.min(LAST, s + 1));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const slide = step > 0 ? SLIDES[step - 1] : null;
  const round = "grid size-14 shrink-0 place-items-center rounded-full transition-[transform,background-color] duration-200 active:scale-95";

  return (
    <main
      className="on-dark relative flex min-h-dvh flex-col overflow-hidden bg-navy text-white"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 56) go(step + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="pointer-events-none absolute -right-28 -top-28 size-80 rounded-full border-[52px] border-azure opacity-90 transition-transform duration-700 ease-expo sm:size-[26rem]" style={{ transform: `rotate(${step * 20}deg) translateY(${step * 10}px)` }} aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-28 -left-24 size-40 rounded-full bg-accent transition-transform duration-700 ease-expo sm:-bottom-24 sm:-left-20 sm:size-60" style={{ transform: `translateX(${step * 8}px)` }} aria-hidden="true" />

      <header className="relative z-10 mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-5 sm:px-8">
        <p className={cx("text-[13px] font-bold tracking-[0.06em] transition-opacity duration-500", step === 0 && "opacity-0")} aria-hidden={step === 0}>
          TRANSFORMATION <span className="text-accent">360</span>
        </p>
        <Link href={done} className="-mr-3 rounded-full px-3 py-2 text-sm font-medium text-white/70 transition-colors hover:text-white">
          Passer
        </Link>
      </header>

      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 sm:px-8">
        {slide === null ? (
          <section key="intro" className="flex flex-col items-center pb-6 text-center" aria-live="polite">
            <AnimatedLogo className="size-32 sm:size-40" />
            <p className="mt-8 animate-rise text-xl font-bold tracking-[0.08em] [animation-delay:1700ms] sm:text-2xl">
              TRANSFORMATION <span className="text-accent">360</span>
            </p>
            <p className="mt-2 flex gap-2 text-sm font-medium text-white/70">
              {["Planifier", "Optimiser", "Réussir"].map((word, i) => (
                <span key={word} className="animate-rise" style={{ animationDelay: `${1950 + i * 180}ms` }}>
                  {i > 0 && <span className="mr-2 text-white/30">-</span>}
                  {word}
                </span>
              ))}
            </p>
            <h1 className="mt-12 animate-rise text-balance text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] [animation-delay:2600ms] sm:text-5xl">
              Bienvenue, <span className="font-serif text-[1.12em] font-normal italic tracking-[-0.01em] text-accent">{firstName}.</span>
            </h1>
            <p className="mt-4 max-w-sm animate-rise text-pretty leading-relaxed text-white/70 [animation-delay:2750ms]">Ton compte est actif. Voici, en trois écrans, ce que tu vas faire ici chaque jour de 2027.</p>
          </section>
        ) : (
          <section key={step} className="grid items-center gap-x-16 gap-y-7 pb-4 lg:grid-cols-[minmax(0,1fr)_auto]" aria-live="polite">
            <div className="stagger max-lg:text-center">
              <p className="eyebrow !text-white/60">
                {step} sur {LAST} · {slide.eyebrow}
              </p>
              <h1 className="mt-3 text-balance text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-5xl lg:text-6xl">
                {slide.title} <span className="font-serif text-[1.12em] font-normal italic tracking-[-0.01em] text-accent">{slide.accent}</span>
              </h1>
              <p className="mt-4 max-w-md text-pretty leading-relaxed text-white/70 max-lg:mx-auto lg:text-base">{slide.text}</p>
            </div>
            <div className="mx-auto h-[300px] animate-rise overflow-hidden [animation-delay:120ms] [mask-image:linear-gradient(#000_78%,transparent)] sm:h-auto sm:overflow-visible sm:[mask-image:none]">
              <div className="sm:hidden"><slide.Screen scale={0.56} /></div>
              <div className="max-sm:hidden"><slide.Screen scale={0.66} className="lg:rotate-2" /></div>
            </div>
          </section>
        )}
      </div>

      <footer className={cx("relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 pb-8 pt-4 sm:px-8 sm:pb-10", step === 0 && "animate-rise [animation-delay:2900ms]")}>
        <div className="flex items-center gap-2" role="tablist" aria-label="Étapes">
          {Array.from({ length: LAST + 1 }, (_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === step}
              aria-label={i === 0 ? "Accueil" : `Étape ${i}`}
              onClick={() => go(i)}
              className="grid h-8 place-items-center"
            >
              <span className={cx("block h-1.5 rounded-full transition-[width,background-color] duration-500 ease-expo", i === step ? "w-8 bg-accent" : "w-1.5 bg-white/30")} />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)} aria-label="Étape précédente" className={cx(round, "border border-white/25 text-white hover:bg-white/10")}>
              <ArrowLeft className="size-5" aria-hidden="true" />
            </button>
          )}
          {step < LAST ? (
            <button type="button" onClick={() => go(step + 1)} className="group inline-flex h-14 items-center gap-2.5 rounded-full bg-accent pl-7 pr-6 text-sm font-semibold text-accent-ink transition-[filter,transform] duration-200 hover:brightness-95 active:scale-[0.97]">
              {step === 0 ? "Découvrir" : "Suivant"}
              <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
            </button>
          ) : (
            <Link href={done} className="group inline-flex h-14 items-center gap-2.5 rounded-full bg-accent pl-7 pr-6 text-sm font-semibold text-accent-ink transition-[filter,transform] duration-200 hover:brightness-95 active:scale-[0.97]">
              C’est parti
              <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          )}
        </div>
      </footer>
    </main>
  );
}
