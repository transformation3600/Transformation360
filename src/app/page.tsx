import { ArrowRight, ArrowUpRight, Phone } from "lucide-react";
import type { Metadata, Viewport } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import heroSaving from "@/assets/hero-epargne.webp";
import heroPlanning from "@/assets/hero-planification.webp";
import heroPhoto from "@/assets/hero.webp";
import toolSaving from "@/assets/outil-epargne.webp";
import { Logo, LogoMark } from "@/components/brand";
import { LandingMenu } from "@/components/landing-menu";
import { ReportingScreen, SavingsScreen, TodayScreen } from "@/components/landing-screens";
import { Notice } from "@/components/ui";
import { getViewer, homeFor } from "@/lib/dal";

// La barre du navigateur mobile prend la couleur de la hero.
export const viewport: Viewport = { themeColor: "#0a2f6e" };
export const metadata: Metadata = {
  title: "TRANSFORMATION 360 — Planifier, Optimiser, Réussir",
  description:
    "Transforme tes objectifs en résultats : planification quotidienne, suivi financier et Challenge Épargne 2027 dans une seule plateforme.",
  alternates: { canonical: "/" },
};

const TOOLS: Array<{ n: string; title: string; text: string; thumb?: StaticImageData }> = [
  { n: "01", title: "La fiche du jour", text: "Un à cinq objectifs le matin, chacun avec son plan d’action. Le soir, tu coches, tu notes ton niveau, ta leçon et ton ressenti." },
  { n: "02", title: "La planification", thumb: heroPlanning, text: "Ta cascade : le mois se découpe en semaines, la semaine en journées. Avec le bilan de chaque semaine et de chaque mois." },
  { n: "03", title: "Le reporting financier", text: "Chaque franc qui entre, chaque franc qui sort. Le solde du jour, de la semaine et du mois se calcule tout seul." },
  { n: "04", title: "Le Challenge Épargne 2027", thumb: heroSaving, text: "Choisis parmi 12 niveaux avec un montant défini, de 25 F par jour à 20 000 F par mois, ou le niveau Libre, sans montant imposé. Avec un montant défini, réponds OUI si tu l’as épargné, Libre si tu as épargné une autre somme, ou NON si tu n’as rien épargné. En niveau Libre, note simplement la somme mise de côté et suis ta progression." },
];

const STEPS = [
  { title: "Suis la formation TRANSFORMATION 360.", text: "Sept modules, dont la planification et les finances personnelles." },
  { title: "Crée ton compte en deux minutes.", text: "Avec ou sans code : sans code, tu découvres d’abord la plateforme." },
  { title: "Active ton compte avec ton code d’accès.", text: "Il t’est remis pendant la formation et ouvre tous les outils." },
];

const CONTACT_EMAIL = "douanlarodrigue913@gmail.com";
const CONTACT_EMAIL_LINK = `<!--email_off--><a href="mailto:${CONTACT_EMAIL}" class="mt-3 block w-fit py-1 text-sm text-white/70 underline-offset-4 transition-colors hover:text-white hover:underline">${CONTACT_EMAIL}</a><!--/email_off-->`;

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  if (typeof params.code === "string" && params.code.length > 0 && params.code.length <= 2048) {
    redirect(`/auth/callback?code=${encodeURIComponent(params.code)}`);
  }
  const viewer = await getViewer();
  const primary = viewer ? { href: homeFor(viewer), label: "Ouvrir mon espace" } : { href: "/inscription", label: "Créer mon compte" };

  const pill = "shrink-0 rounded-full bg-accent px-3 py-2.5 text-[13px] font-semibold text-accent-ink transition-[filter,transform] hover:brightness-95 active:scale-[0.97] sm:px-6 sm:py-3 sm:text-sm";

  const h2 = "mt-3 text-balance text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] text-navy sm:text-5xl";

  return (
    <div className="bg-paper">
      {/* ------------------------------------------------------------------ */}
      <header className="on-dark header-lift sticky top-0 z-40 bg-navy text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-5 py-3.5 sm:gap-6 sm:px-8 sm:py-4">
          <Link href="/" aria-label="TRANSFORMATION 360, accueil" className="max-sm:hidden">
            <Logo tone="light" />
          </Link>
          <Link href="/" aria-label="TRANSFORMATION 360, accueil" className="inline-flex items-center gap-2 sm:hidden">
            <LogoMark tone="light" className="size-8 shrink-0" />
            <span className="text-[11.5px] font-bold leading-[1.15] tracking-[0.06em]">
              TRANSFORMATION
              <br />
              <span className="text-accent">360</span>
            </span>
          </Link>
          <div className="flex items-center gap-2 md:gap-8">
            <nav aria-label="Sections" className="hidden items-center gap-8 text-sm font-medium text-white/85 md:flex [&>a]:py-2 [&>a]:transition-colors [&>a:hover]:text-accent">
              <a href="#outils">Les outils</a>
              <a href="#acces">Comment y accéder</a>
              <span className="h-5 w-px bg-white/25" aria-hidden="true" />
              {!viewer && <Link href="/connexion">Se connecter</Link>}
            </nav>
            {/* Sur mobile, la pilule sert à se connecter : l'inscription est le bouton principal de la hero. */}
            <Link href={viewer ? primary.href : "/connexion"} className={`${pill} md:hidden`}>
              {viewer ? "Mon espace" : "Se connecter"}
            </Link>
            <Link href={primary.href} className={`${pill} max-md:hidden`}>
              {viewer ? "Mon espace" : "Créer mon compte"}
            </Link>
            <LandingMenu
              main={[
                { href: "#outils", label: "Les outils" },
                { href: "#acces", label: "Comment y accéder" },
              ]}
              secondary={[
                ...(viewer ? [{ href: homeFor(viewer), label: "Mon espace" }] : [{ href: "/connexion", label: "Se connecter" }, { href: "/inscription", label: "Créer mon compte" }]),
                { href: "/confidentialite", label: "Confidentialité" },
              ]}
            />
          </div>
        </div>
      </header>

      <div className="on-dark relative overflow-hidden bg-navy text-white">
        <div className="relative mx-auto grid max-w-7xl gap-x-10 px-5 sm:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="stagger relative z-10 flex flex-col items-center pb-16 pt-8 text-center lg:block lg:pb-24 lg:pt-16 lg:text-left">
            {params.compte === "supprime" && <Notice tone="accent" className="mb-6 w-fit">Ton compte et toutes tes données ont été supprimés.</Notice>}
            <h1 className="text-[clamp(2.25rem,9.5vw,3rem)] font-semibold leading-[1.28] tracking-[-0.03em] lg:text-[clamp(2.75rem,4.4vw,3.5rem)]">
              Planifier{" "}
              <span className="relative mx-[0.1em] inline-block size-[1.25em] -translate-y-[0.06em] rotate-3 align-middle">
                <Image src={heroPlanning} alt="" sizes="80px" className="size-full rounded-[0.3em] object-cover" />
                <svg viewBox="0 0 40 40" className="absolute -right-[0.5em] -top-[0.6em] size-[0.7em] -rotate-3 text-accent" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 22 7 6M18 24 32 4M24 34l12-5" />
                </svg>
              </span>
              <br className="hidden sm:inline" />
              Optimiser{" "}
              <span className="mx-[0.1em] inline-block size-[1.25em] -translate-y-[0.06em] -rotate-3 align-middle">
                <Image src={heroSaving} alt="" sizes="80px" className="size-full rounded-[0.3em] object-cover" />
              </span>{" "}
              Réussir
              <br className="hidden sm:inline" />{" "}
              <span className="font-serif text-[1.14em] font-normal italic tracking-[-0.01em] text-accent">chaque jour.</span>
            </h1>
            <p className="mt-6 max-w-md text-pretty text-[15px] font-normal leading-[1.65] text-white/75">
              Chaque jour de 2027, quelques minutes suffisent : tes objectifs le matin, ton bilan le soir, et une épargne qui grandit avec toi.
            </p>
            <div className="relative mt-7 w-fit max-lg:order-last lg:mt-8">
              <Link href={primary.href} className="group inline-flex h-14 items-center gap-2.5 rounded-full border-2 border-accent pl-8 pr-6 text-sm font-semibold tracking-[0.01em] text-white transition-[background-color,color,transform] duration-200 hover:bg-accent hover:text-accent-ink active:scale-[0.97]">
                <span>{viewer ? primary.label : "Créer mon compte"}</span>
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
              </Link>
              <svg viewBox="0 0 200 130" className="pointer-events-none absolute right-full top-[calc(50%-10px)] mr-3 w-[150px] max-w-none sm:hidden" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M0 120c62-2 98-14 112-46s40-48 78-60" pathLength="1" strokeDasharray="1" className="animate-draw [animation-delay:700ms]" style={{ ["--ring-length" as string]: 1 }} />
                <path d="m168 6 24 7-9 24" className="animate-fade [animation-delay:1500ms]" />
              </svg>
              <svg viewBox="0 0 520 200" className="pointer-events-none absolute left-full top-[-14px] ml-10 hidden w-[330px] xl:block" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 6C60 62 140 96 236 58s120-22 168 40 74 52 108 56" pathLength="1" strokeDasharray="1" className="animate-draw [animation-delay:700ms]" style={{ ["--ring-length" as string]: 1 }} />
                <path d="m484 122 30 32-42 38" className="animate-fade [animation-delay:1600ms]" />
              </svg>
            </div>
            <p className="mt-5 flex items-center justify-center gap-x-3 whitespace-nowrap text-sm font-medium text-white/80 lg:mt-10 lg:justify-start [&>a]:py-2 [&>a]:underline-offset-4 [&>a]:transition-colors [&>a:hover]:text-white [&>a:hover]:underline [&>span]:text-white/30">
              <a href="#outils">Les outils</a>
              <span aria-hidden="true">|</span>
              <a href="#acces">Comment y accéder</a>
              {!viewer && (
                <>
                  <span aria-hidden="true" className="max-sm:hidden">|</span>
                  <Link href="/connexion" className="max-sm:hidden">J’ai déjà un compte</Link>
                </>
              )}
            </p>
          </div>

          {/* Le participant, détouré, posé sur le disque blanc */}
          <div className="relative mx-auto h-[430px] w-full max-w-[520px] animate-rise self-end [animation-delay:250ms] lg:h-[580px]" aria-hidden="true">
            <div className="absolute right-[-14%] top-[14%] aspect-square w-[70%] rounded-full border-[36px] border-azure lg:border-[52px]" />
            <div className="absolute bottom-[-22%] right-[-16%] aspect-square w-[46%] rounded-full bg-accent" />
            <div className="absolute bottom-6 left-[2%] aspect-square w-[84%] rounded-full bg-white" />

            <Image src={heroPhoto} alt="" priority sizes="(min-width: 1024px) 420px, 300px" className="absolute bottom-0 left-[44%] h-[98%] w-auto lg:h-[112%] max-w-none -translate-x-1/2" />

            <svg viewBox="0 0 120 120" className="absolute bottom-4 right-[-3%] size-[108px] drop-shadow-lg lg:size-[136px]">
              <defs>
                <path id="seal-arc" d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1-90 0" />
              </defs>
              <circle cx="60" cy="60" r="59" fill="#fff" stroke="#ff914d" strokeWidth="2" />
              <circle cx="60" cy="60" r="33" fill="#fff1e6" stroke="#ff914d" strokeWidth="1.5" />
              <text fontSize="8" fontWeight="700" fill="#0a2f6e" textLength="276" lengthAdjust="spacing" className="animate-turn [transform-origin:60px_60px]">
                <textPath href="#seal-arc">DMR STARTUP ACADEMY · PROGRAMME ·</textPath>
              </text>
              <text x="60" y="66" textAnchor="middle" fontSize="17" fontWeight="700" fill="#0a2f6e">2027</text>
            </svg>
          </div>
        </div>
      </div>

      <p className="bg-accent px-5 py-3 text-center text-[11.5px] font-semibold uppercase tracking-[0.16em] text-accent-ink sm:text-xs">
        Ta plateforme de productivité maximale
      </p>

      {/* ------------------------------------------------------------------ */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-7xl grid-cols-3 divide-x divide-line px-5 sm:px-8">
          {[
            ["365", "jours de suivi"],
            ["12", "niveaux d’épargne"],
            ["10 min", "par jour suffisent"],
          ].map(([big, small]) => (
            <div key={small} className="px-2 py-9 text-center sm:py-14">
              <p className="text-[30px] font-semibold leading-none tracking-[-0.04em] text-navy tnum sm:text-6xl">{big}</p>
              <p className="mt-2.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted sm:mt-3 sm:text-xs">{small}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section id="outils" className="mx-auto grid max-w-7xl scroll-mt-16 gap-x-20 gap-y-12 overflow-x-clip px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:py-28">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="eyebrow">Ce que tu fais sur la plateforme</p>
          <h2 className={h2}>
            La formation donne la méthode. <span className="font-serif text-[1.12em] font-normal italic tracking-[-0.01em] text-brand">Le suivi change la vie.</span>
          </h2>
          <div className="relative mt-12 aspect-square w-full max-w-[280px] lg:max-w-[380px]" aria-hidden="true">
            <div className="absolute -right-[6%] top-0 size-[70%] rounded-full border-[30px] border-azure lg:border-[40px]" />
            <div className="absolute -bottom-[4%] right-[2%] size-[36%] rounded-full bg-accent" />
            <Image src={toolSaving} alt="" sizes="330px" className="absolute left-0 top-[14%] size-[82%] rounded-full object-cover" />
            <svg viewBox="0 0 40 40" className="absolute left-[2%] top-[4%] size-9 -scale-x-100 text-accent" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <path d="M6 22 7 6M18 24 32 4M24 34l12-5" />
            </svg>
          </div>
        </div>

        <ol className="border-t border-line">
          {TOOLS.map((t) => (
            <li key={t.n} className="reveal grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 border-b border-line py-8 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:py-11">
              <span className="font-serif text-[44px] italic leading-none text-accent sm:text-7xl">{t.n}</span>
              <div>
                <h3 className="text-2xl font-semibold leading-[1.25] tracking-[-0.03em] text-navy sm:text-[34px]">
                  {t.title}
                  {t.thumb && (
                    <span className="ml-[0.35em] inline-block size-[1.2em] rotate-3 align-middle">
                      <Image src={t.thumb} alt="" sizes="48px" className="size-full rounded-[0.3em] object-cover" />
                    </span>
                  )}
                </h3>
                <p className="mt-3 max-w-lg text-pretty leading-relaxed text-muted sm:text-base">{t.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section className="on-dark relative overflow-hidden bg-navy text-white">
        <div className="pointer-events-none absolute -left-40 top-1/2 size-[30rem] -translate-y-1/2 rounded-full border-[64px] border-azure/90 max-lg:hidden" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-28 right-[8%] size-64 rounded-full bg-accent max-lg:hidden" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-5 pt-20 sm:px-8 lg:pt-28">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow !text-white/60">L’application</p>
            <h2 className={`${h2} !text-white`}>
              Tout ton suivi tient <span className="font-serif text-[1.12em] font-normal italic tracking-[-0.01em] whitespace-nowrap text-accent">dans ta poche.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-md text-pretty text-white/70">Elle s’installe sur l’écran d’accueil de ton téléphone et s’ouvre comme une application.</p>
            <p className="mx-auto mt-7 flex w-fit items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-white/80 lg:hidden" aria-hidden="true">
              Fais glisser pour voir les trois écrans <ArrowRight className="size-3.5" />
            </p>
          </div>
        </div>
        <div className="relative -mb-12 mt-12 flex snap-x snap-mandatory items-start gap-5 overflow-x-auto px-[calc(50vw-140px)] pb-4 [scrollbar-width:none] lg:mt-16 lg:justify-center lg:gap-10 lg:overflow-visible lg:px-8 lg:pb-0">
          {(
            [
              [ReportingScreen, "Le reporting financier", "lg:mt-16 lg:-rotate-3"],
              [TodayScreen, "La fiche du jour", "max-lg:order-first"],
              [SavingsScreen, "Le Challenge Épargne", "lg:mt-16 lg:rotate-3"],
            ] as const
          ).map(([Screen, label, tilt]) => (
            <figure key={label} className={`shrink-0 snap-center transition-transform duration-500 ease-expo lg:hover:-translate-y-2 ${tilt}`}>
              <figcaption className="mb-4 text-center text-sm font-medium text-white/75">{label}</figcaption>
              <Screen />
            </figure>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section className="relative overflow-hidden bg-accent text-night">
        <div className="pointer-events-none absolute -bottom-44 -right-28 size-[26rem] rounded-full border-[60px] border-white/25" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
          <p className="eyebrow !text-night/70">Ton argent reste chez toi</p>
          <p className="reveal mt-5 max-w-5xl text-[38px] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-6xl lg:text-[76px]">
            La plateforme ne garde{" "}
            <span className="relative inline-block">
              jamais
              <svg viewBox="0 0 200 14" preserveAspectRatio="none" className="absolute -bottom-[0.08em] left-0 h-[0.16em] w-full" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" aria-hidden="true">
                <path d="M3 9C48 3 96 2 140 5s44 4 57 3" />
              </svg>
            </span>{" "}
            ton argent.
          </p>
          <p className="mt-8 max-w-xl text-pretty text-[17px] leading-relaxed text-night/80">
            Elle note, elle suit, elle t’encourage. Ton épargne reste là où tu la places, et c’est toi qui choisis :
          </p>
          <ul className="mt-6 flex flex-wrap gap-2.5">
            {[["un compte d’épargne"], ["un compte mobile money", " réservé à l’épargne"], ["une tontine"], ["une tirelire scellée"]].map(([place, more]) => (
              <li key={place} className="rounded-full border-2 border-night px-5 py-2.5 text-sm font-semibold">
                {place}
                {more && <span className="max-sm:hidden">{more}</span>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section id="acces" className="mx-auto max-w-7xl scroll-mt-10 px-5 py-20 sm:px-8 lg:py-28">
        <div className="on-dark relative overflow-hidden rounded-[2.25rem] bg-navy px-6 py-12 text-white sm:px-12 sm:py-16 lg:px-16 lg:py-20">
          <div className="pointer-events-none absolute -right-24 -top-32 size-80 rounded-full border-[48px] border-azure max-sm:hidden" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-24 -right-16 size-52 rounded-full bg-accent max-lg:hidden" aria-hidden="true" />

          <div className="relative max-w-xl">
            <p className="eyebrow !text-white/60">Accès réservé aux participants</p>
            <h2 className={`${h2} !text-white`}>
              Comment&nbsp;y <span className="font-serif text-[1.12em] font-normal italic tracking-[-0.01em] text-accent">accéder ?</span>
            </h2>
            <p className="mt-4 text-pretty text-white/70">TRANSFORMATION 360, ta plateforme de productivité maximale, se découvre librement et s’active avec le code remis pendant la formation.</p>
          </div>

          <ol className="relative mt-12 grid gap-x-10 lg:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="reveal grid grid-cols-[3.25rem_minmax(0,1fr)] border-t border-white/20 py-6 lg:block lg:pb-0">
                <span className="font-serif text-5xl italic leading-none text-accent lg:text-7xl">{i + 1}</span>
                <div className="lg:mt-5">
                  <h3 className="text-lg font-semibold leading-snug tracking-[-0.02em] lg:text-xl">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-white/65">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="relative mt-8 flex flex-col items-start gap-x-7 gap-y-4 sm:flex-row sm:items-center lg:mt-12">
            <Link href={primary.href} className="group inline-flex h-14 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 text-[13px] font-semibold text-accent-ink transition-[filter,transform] duration-200 hover:brightness-95 active:scale-[0.97] sm:w-auto sm:px-8 sm:text-sm">
              {primary.label} <ArrowUpRight className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            {!viewer && (
              <Link href="/connexion" className="py-2 text-sm font-medium text-white/80 underline-offset-4 transition-colors hover:text-white hover:underline max-sm:self-center">
                J’ai déjà un compte
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <footer className="on-dark bg-night text-white">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-12 py-16 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.7fr)] lg:py-20">
            <div>
              <Logo tone="light" tagline />
              <p className="mt-6 max-w-xs text-pretty text-sm leading-relaxed text-white/60">La plateforme de suivi du programme TRANSFORMATION 360, par DMR Startup Academy.</p>
            </div>
            <div>
              <p className="eyebrow !text-white/50">Inscriptions et renseignements</p>
              <a href="tel:+237678196007" className="group mt-4 flex w-fit items-center gap-3 text-2xl font-semibold tracking-tight tnum">
                <span className="grid size-10 place-items-center rounded-full bg-accent text-accent-ink transition-transform duration-200 group-hover:scale-110">
                  <Phone className="size-4" aria-hidden="true" />
                </span>
                +237 678 19 60 07
              </a>
              <span dangerouslySetInnerHTML={{ __html: CONTACT_EMAIL_LINK }} />
            </div>
            <nav aria-label="Pied de page" className="flex flex-col items-start gap-1 text-sm text-white/70 [&>a]:py-1.5 [&>a]:underline-offset-4 [&>a]:transition-colors [&>a:hover]:text-white [&>a:hover]:underline">
              <p className="eyebrow mb-3 !text-white/50">Plateforme</p>
              <a href="#outils">Les outils</a>
              <a href="#acces">Comment y accéder</a>
              <Link href={viewer ? homeFor(viewer) : "/connexion"}>{viewer ? "Mon espace" : "Se connecter"}</Link>
              <Link href="/confidentialite">Confidentialité</Link>
            </nav>
          </div>
          <p className="border-t border-white/10 py-6 text-xs text-white/50">© 2027 TRANSFORMATION 360 · Formateur : l’honorable Rodrigue DOUANLA</p>
        </div>
      </footer>
    </div>
  );
}
