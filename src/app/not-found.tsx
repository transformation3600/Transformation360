import { LogoMark } from "@/components/brand";
import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-sm">
        <LogoMark className="mx-auto size-14" />
        <p className="mt-6 font-serif text-7xl italic text-accent">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy">Cette page n’existe pas.</h1>
        <LinkButton href="/" className="mt-8">Retour à l’accueil</LinkButton>
      </div>
    </div>
  );
}
