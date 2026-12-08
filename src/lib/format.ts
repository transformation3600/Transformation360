const NUM = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Montant en francs CFA : entier, espace entre les milliers — « 1 500 F ». */
export const fcfa = (n: number | bigint | null | undefined) => `${NUM.format(Number(n ?? 0))} F`;
export const num = (n: number | bigint | null | undefined) => NUM.format(Number(n ?? 0));

export const initials = (first: string, last: string) =>
  `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();

export const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");
