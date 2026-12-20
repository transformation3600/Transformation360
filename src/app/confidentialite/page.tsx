import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand";

export const metadata: Metadata = { title: "Confidentialité" };

const CONTACT_EMAIL = "douanlarodrigue913@gmail.com";

const SECTIONS: Array<[string, string[]]> = [
  ["Qui est responsable de tes données ?", [
    "Le programme TRANSFORMATION 360, animé par l’honorable Rodrigue DOUANLA (DMR Startup Academy), est responsable des données enregistrées sur cette plateforme. Contact : douanlarodrigue913@gmail.com, +237 678 19 60 07.",
  ]],
  ["Quelles données sont enregistrées ?", [
    "Ton identité : prénom, nom, adresse mail, numéro WhatsApp, pays, ville et, si tu l’indiques, ton établissement.",
    "Ton suivi : tes fiches journalières, tes planifications et bilans, ton reporting financier, ton niveau de challenge et tes réponses d’épargne.",
    "Si tu crées ton compte sans code d’accès, seule ton identité est enregistrée : ton compte reste « non activé » et les fiches, le reporting et l’épargne que tu vois sont des exemples, pas des données te concernant.",
    "Des données techniques minimales : la date de ta dernière connexion et, si tu actives les rappels, l’identifiant de notification de ton téléphone.",
  ]],
  ["Qui peut voir quoi ?", [
    "Toi seul vois le détail de tes fiches, tes leçons, tes ressentis et chaque mouvement de ton reporting financier. Même l’équipe d’administration n’y a pas accès.",
    "L’équipe TRANSFORMATION 360 voit ton identité et tes indicateurs de suivi : pourcentage de fiches remplies, régularité de l’épargne, épargne cumulée déclarée et date de dernière connexion. Ces indicateurs servent à t’accompagner et à te relancer.",
    "Si tu demandes un code d’accès depuis la page d’activation, ton nom, ton adresse mail, ton numéro WhatsApp et ta ville sont transmis par mail à l’équipe, qui te recontacte. Si tu choisis de lui écrire sur WhatsApp, c’est WhatsApp qui achemine ton message.",
    "Les autres participants voient ton nom et ton score dans le classement. Tu peux choisir, dans ton profil, de n’y apparaître que par tes initiales.",
    "Ton mot de passe est enregistré sous forme chiffrée. Personne ne peut le lire, pas même les administrateurs.",
  ]],
  ["Ton argent", [
    "La plateforme ne détient jamais d’argent. Elle sert uniquement à noter et à suivre ton épargne. L’argent reste là où tu le places : compte d’épargne, compte mobile money, tontine ou tirelire.",
  ]],
  ["À quoi servent tes données ?", [
    "Si ton compte reste non activé, tu reçois un seul mail de rappel, quelques jours après ton inscription. Aucun autre message ne suit.",
    "À te fournir le service de suivi, à t’envoyer les rappels que tu as acceptés, et à établir le classement du challenge. Tes données ne sont ni vendues, ni louées, ni utilisées pour de la publicité.",
  ]],
  ["Où sont-elles conservées et combien de temps ?", [
    "Les données sont hébergées chez des prestataires techniques reconnus (base de données, hébergement, envoi d’e-mails), avec des connexions chiffrées en HTTPS et des sauvegardes automatiques quotidiennes.",
    "Elles sont conservées pendant la durée du programme. Tu peux demander leur suppression à tout moment, y compris si ton compte n’est pas activé.",
  ]],
  ["Tes droits", [
    "Conformément à la réglementation camerounaise sur la protection des données personnelles, tu peux consulter, corriger ou faire supprimer tes données.",
    "Tu corriges ton identité dans ton profil. Tu supprimes ton compte et toutes tes données depuis ton profil, rubrique « Supprimer mon compte » : la suppression est immédiate et définitive. Tu peux aussi écrire à l’équipe à l’adresse indiquée plus haut.",
  ]],
  ["Cookies", [
    "La plateforme n’utilise qu’un cookie strictement nécessaire : celui qui garde ta session ouverte sur ton téléphone. Aucun cookie publicitaire, aucun traceur.",
  ]],
];

export default function Page() {
  const renderParagraph = (paragraph: string) => {
    const emailIndex = paragraph.indexOf(CONTACT_EMAIL);
    if (emailIndex === -1) return paragraph;
    const emailHtml = `<!--email_off-->${CONTACT_EMAIL}<!--/email_off-->`;
    return (
      <>
        {paragraph.slice(0, emailIndex)}
        <span dangerouslySetInnerHTML={{ __html: emailHtml }} />
        {paragraph.slice(emailIndex + CONTACT_EMAIL.length)}
      </>
    );
  };

  return (
    <div className="mx-auto max-w-2xl px-5 py-8 sm:py-14">
      <Link href="/">
        <Logo />
      </Link>
      <p className="eyebrow mt-12">Confidentialité</p>
      <h1 className="mt-3 text-4xl font-semibold leading-[1.05] tracking-tight text-navy sm:text-5xl">
        Tes données t’appartiennent. <span className="font-serif text-[1.1em] font-normal italic text-brand">Voici ce qu’on en fait.</span>
      </h1>
      <p className="mt-4 text-sm text-muted">Dernière mise à jour : décembre 2026.</p>
      <div className="mt-10 divide-y divide-line border-y border-line">
        {SECTIONS.map(([title, paragraphs]) => (
          <section key={title} className="py-7">
            <h2 className="text-lg font-semibold tracking-tight text-navy">{title}</h2>
            {paragraphs.map((p) => (
              <p key={p} className="mt-3 leading-relaxed text-ink/80">
                {renderParagraph(p)}
              </p>
            ))}
          </section>
        ))}
      </div>
      <Link href="/" className="mt-10 inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline">
        Retour à l’accueil
      </Link>
    </div>
  );
}
