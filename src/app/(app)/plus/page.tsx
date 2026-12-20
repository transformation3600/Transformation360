import { BookOpen, ChevronRight, GraduationCap, LogOut, ShieldCheck, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHeader } from "@/components/app/shell";
import { Button, Card, CardTitle, Empty } from "@/components/ui";
import { logoutAction } from "@/lib/actions/auth";
import { isPending, requireMember } from "@/lib/dal";
import { getLeaderboard, getLeaderboardPreview } from "@/lib/data";
import { cx, initials } from "@/lib/format";

export const metadata: Metadata = { title: "Classement et profil" };

export default async function PlusPage() {
  const { profile } = await requireMember();
  // Compte non activé : il voit les rangs, pas qui les occupe.
  const pending = isPending(profile);
  const board = pending ? await getLeaderboardPreview() : await getLeaderboard();
  const me = board.find((r) => r.is_me);

  return (
    <Page>
      <PageHeader eyebrow="Les plus réguliers" title="Classement" accent="du challenge." />
      <div className="space-y-4 stagger">
        {me && (
          <Card tone="night" className="flex items-center justify-between gap-4">
            <div>
              <p className="eyebrow !text-white/60">Ma place</p>
              <p className="mt-1 text-[44px] font-bold leading-none tracking-tight tnum">
                {me.rank}
                <span className="align-top font-serif text-xl font-normal italic text-accent">{me.rank === 1 ? "re" : "e"}</span>
                <span className="ml-2 text-base font-medium text-white/60">sur {board.length}</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[34px] font-bold leading-none tracking-tight text-accent tnum">{me.score}</p>
              <p className="mt-1 text-xs text-white/60">score de régularité</p>
            </div>
          </Card>
        )}

        <Card>
          <CardTitle>Classement général</CardTitle>
          <p className="-mt-2 mb-4 text-sm text-muted">
            Le score combine la régularité des fiches remplies et celle de l’épargne.
            {pending && " Les noms sont masqués tant que ton compte n’est pas activé."}
          </p>
          {board.length === 0 ? (
            <Empty title="Le classement arrive.">Il se remplit dès les premières fiches.</Empty>
          ) : (
            <ol className="space-y-1">
              {board.map((r, i) => (
                <li key={i} className={cx("flex items-center gap-3 rounded-2xl px-3 py-3", r.is_me && "bg-brand-50 ring-1 ring-brand/15")}>
                  <span className={cx("grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold tnum", r.rank <= 3 ? "bg-accent text-accent-ink" : "bg-paper text-muted")}>{r.rank}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold leading-snug">
                      {pending ? (
                        <>
                          <span aria-hidden="true" className="inline-block h-3 rounded-full bg-line align-middle" style={{ width: `${5 + ((i * 7) % 5)}rem` }} />
                          <span className="sr-only">Nom masqué</span>
                        </>
                      ) : (
                        r.display_name
                      )}
                      {r.is_me && <span className="font-normal text-muted"> (toi)</span>}
                    </p>
                    <p className="text-xs text-muted tnum">Fiches {r.sheets_pct} % · Épargne {r.savings_pct} %</p>
                  </div>
                  <p className="text-lg font-bold tracking-tight tnum">{r.score}</p>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card>
          <div className="flex items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand text-lg font-bold text-white">{initials(profile.first_name, profile.last_name)}</span>
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold tracking-tight text-navy">{profile.first_name} {profile.last_name}</p>
              <p className="truncate text-sm text-muted">{profile.institution ?? profile.email}</p>
            </div>
          </div>
          <nav className="mt-5 divide-y divide-line border-t border-line">
            {[
              { href: "/formations", label: "Formations vidéo", icon: GraduationCap },
              { href: "/livres", label: "Livres", icon: BookOpen },
              { href: "/plus/profil", label: "Mon profil, mes rappels, mon mot de passe", icon: UserRound },
              { href: "/confidentialite", label: "Confidentialité et données personnelles", icon: ShieldCheck },
            ].map((l) => (
              <Link key={l.href} href={l.href} className="flex items-center gap-3 py-4 font-medium hover:text-brand">
                <l.icon className="size-5 text-muted" aria-hidden="true" />
                <span className="flex-1">{l.label}</span>
                <ChevronRight className="size-4 text-faint" aria-hidden="true" />
              </Link>
            ))}
          </nav>
          <form action={logoutAction} className="mt-2">
            <Button variant="soft" block>
              <LogOut className="size-4" aria-hidden="true" /> Me déconnecter
            </Button>
          </form>
        </Card>
      </div>
    </Page>
  );
}
