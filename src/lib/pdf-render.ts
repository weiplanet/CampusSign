"use client";

export type RenderedPdfPage = {
  pageNumber: number;
  blob: Blob;
  width: number;
  height: number;
};

const MAX_PDF_PAGES = 30;
const MAX_RENDER_WIDTH = 1920;

function canvasBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("A PDF page could not be converted.")), "image/png");
  });
}

export async function renderPdfPages(file: File, onProgress: (page: number, total: number) => void): Promise<RenderedPdfPage[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const pdf = await loadingTask.promise;
  if (pdf.numPages > MAX_PDF_PAGES) {
    await loadingTask.destroy();
    throw new Error(`PDFs can contain up to ${MAX_PDF_PAGES} pages.`);
  }

  const pages: RenderedPdfPage[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      onProgress(pageNumber, pdf.numPages);
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2, MAX_RENDER_WIDTH / baseViewport.width, 4096 / baseViewport.height);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("This browser cannot render PDF pages.");
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      pages.push({ pageNumber, blob: await canvasBlob(canvas), width: canvas.width, height: canvas.height });
      page.cleanup();
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}
