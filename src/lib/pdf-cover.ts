"use client";

import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";

GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const MAX_WIDTH = 640;
const MAX_HEIGHT = 900;

export async function renderBookCover(file: Blob): Promise<Blob> {
  const loadingTask = getDocument({ data: await file.arrayBuffer() });
  try {
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(1.5, MAX_WIDTH / base.width, MAX_HEIGHT / base.height);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        canvas.width = 0;
        canvas.height = 0;
        if (blob) resolve(blob);
        else reject(new Error("Could not encode the PDF cover image."));
      }, "image/jpeg", 0.82);
    });
  } finally {
    await loadingTask.destroy();
  }
}
