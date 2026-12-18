"use client";

import { useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";

GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

// Morceaux d'un mégaoctet : un livre de 50 Mo reste sous la limite de requêtes de lecture.
const CHUNK = 1024 * 1024;
const MAX_PIXEL_RATIO = 2.5;

type Status = "loading" | "ready" | "error";

/**
 * Lecteur de livre dessiné par la plateforme. Les navigateurs mobiles
 * n'affichent pas un PDF dans un cadre ; ici chaque page est rendue dans la
 * page elle-même, à l'approche de l'écran, puis libérée quand elle s'éloigne.
 */
export function BookReader({ src, title }: { src: string; title: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [pages, setPages] = useState(0);
  const [ratio, setRatio] = useState(1.414);
  const [current, setCurrent] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);

  useEffect(() => {
    let cancelled = false;
    const task = getDocument({ url: src, rangeChunkSize: CHUNK, disableAutoFetch: true, disableStream: true, withCredentials: true });
    task.promise
      .then(async (doc) => {
        const first = await doc.getPage(1);
        if (cancelled) return;
        const view = first.getViewport({ scale: 1 });
        setRatio(view.height / view.width);
        setPages(doc.numPages);
        setPdf(doc);
        setStatus("ready");
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Could not open the book.", error);
        setStatus("error");
      });
    return () => {
      cancelled = true;
      setPdf(null);
      void task.destroy();
    };
  }, [src, attempt]);

  useEffect(() => {
    const root = holder.current;
    if (!pdf || !root) return;
    const slots = Array.from(root.querySelectorAll<HTMLDivElement>("[data-page]"));
    const tasks = new Map<number, RenderTask>();
    let disposed = false;

    const clear = (slot: HTMLDivElement, number: number) => {
      tasks.get(number)?.cancel();
      tasks.delete(number);
      const canvas = slot.querySelector("canvas");
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        canvas.remove();
      }
      delete slot.dataset.drawn;
    };

    const draw = async (slot: HTMLDivElement, number: number) => {
      if (slot.dataset.drawn) return;
      slot.dataset.drawn = "1";
      try {
        const page = await pdf.getPage(number);
        if (disposed || !slot.dataset.drawn) return;
        const base = page.getViewport({ scale: 1 });
        const width = slot.clientWidth || 320;
        const pixels = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        const viewport = page.getViewport({ scale: (width / base.width) * pixels });
        slot.style.aspectRatio = `${base.width} / ${base.height}`;
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.className = "absolute inset-0 size-full";
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `Page ${number}`);
        const task = page.render({ canvas, viewport, background: "#ffffff" });
        tasks.set(number, task);
        await task.promise;
        tasks.delete(number);
        if (disposed || !slot.dataset.drawn) {
          canvas.width = 0;
          canvas.height = 0;
          return;
        }
        slot.append(canvas);
      } catch (error) {
        tasks.delete(number);
        delete slot.dataset.drawn;
        if ((error as { name?: string })?.name !== "RenderingCancelledException") console.error("Could not draw a book page.", error);
      }
    };

    // Dessine les pages proches de l'écran, libère celles qui s'en éloignent.
    const near = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const slot = entry.target as HTMLDivElement;
        const number = Number(slot.dataset.page);
        if (entry.isIntersecting) void draw(slot, number);
        else clear(slot, number);
      }
    }, { rootMargin: "150% 0px" });

    // Repère la page en cours de lecture.
    const visible = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) setCurrent(Number((entry.target as HTMLDivElement).dataset.page));
      }
    }, { rootMargin: "-45% 0px -45% 0px" });

    for (const slot of slots) {
      near.observe(slot);
      visible.observe(slot);
    }

    // Redessine à la bonne taille après une rotation de l'écran.
    let lastWidth = root.clientWidth;
    const resize = new ResizeObserver(() => {
      if (Math.abs(root.clientWidth - lastWidth) < 8) return;
      lastWidth = root.clientWidth;
      for (const slot of slots) {
        if (!slot.dataset.drawn) continue;
        clear(slot, Number(slot.dataset.page));
        near.unobserve(slot);
        near.observe(slot);
      }
    });
    resize.observe(root);

    return () => {
      disposed = true;
      near.disconnect();
      visible.disconnect();
      resize.disconnect();
      for (const slot of slots) clear(slot, Number(slot.dataset.page));
    };
  }, [pdf, pages]);

  if (status === "error") {
    return (
      <div className="rounded-[20px] border border-line bg-surface p-6 text-center">
        <p className="font-semibold text-navy">Le livre n’a pas pu s’ouvrir.</p>
        <p className="mt-1 text-sm text-muted">Vérifie ta connexion internet, puis réessaie.</p>
        <button
          type="button"
          onClick={() => { setStatus("loading"); setAttempt((n) => n + 1); }}
          className="mt-4 inline-flex min-h-11 items-center rounded-control bg-brand px-5 text-sm font-semibold text-white"
        >
          Réessayer
        </button>
      </div>
    );
  }

  return (
    <div ref={holder} className="mx-auto max-w-3xl" aria-label={`Lecture de ${title}`} aria-busy={status === "loading"}>
      {status === "loading" && (
        <div role="status" className="grid min-h-[50dvh] place-items-center rounded-[20px] border border-line bg-surface text-sm text-muted">
          Ouverture du livre…
        </div>
      )}
      {status === "ready" && (
        <>
          <div className="space-y-3">
            {Array.from({ length: pages }, (_, index) => (
              <div
                key={index}
                data-page={index + 1}
                style={{ aspectRatio: `1 / ${ratio}` }}
                className="relative w-full overflow-hidden rounded-[14px] border border-line bg-white"
              />
            ))}
          </div>
          <div className="pointer-events-none sticky bottom-24 z-10 mt-3 flex justify-center lg:bottom-6">
            <span className="rounded-full bg-navy/90 px-3.5 py-1.5 text-xs font-semibold tabular-nums text-white shadow-lg">
              Page {current} sur {pages}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
