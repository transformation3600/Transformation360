"use client";

/* eslint-disable @next/next/no-img-element -- cover images are served by an authenticated route */
import { useState } from "react";
import { BookOpen } from "lucide-react";
import { cx } from "@/lib/format";

export function BookCover({ bookId, title, hasCover, className }: { bookId: string; title: string; hasCover: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className={cx("relative block aspect-[3/4] overflow-hidden rounded-xl bg-brand-50", className)}>
      {hasCover && !failed ? (
        <img
          src={`/api/books/${bookId}/cover`}
          alt={`Couverture de ${title}`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <span className="grid size-full place-items-center text-brand" aria-hidden="true">
          <BookOpen className="size-7" />
        </span>
      )}
    </span>
  );
}
