import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { getAttachmentFromDB, saveAttachmentToDB } from '../../db/database';
import type { NotePage, PageOrientation, PageSizeId } from '../../types';
import { inferPageMetricsFromDimensions } from '../../utils/pageGeometry';

export interface PdfImportResult {
  title: string;
  excerpt: string;
  pages: NotePage[];
  pageSize: PageSizeId;
  pageOrientation: PageOrientation;
  totalPagesInPdf: number;
}

const MAX_IMPORT_PAGES = 50;
const MAX_VECTOR_CANVAS_DIM = 4096;

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;
interface CachedPdfEntry {
  promise: Promise<PDFDocumentProxy>;
  destroy: () => void;
}
const pdfDocCache = new Map<string, CachedPdfEntry>();

async function getPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      return mod;
    });
  }
  return pdfjsPromise;
}

function getCachedPdfDocument(pdfSourceBlobId: string): Promise<PDFDocumentProxy> {
  const existing = pdfDocCache.get(pdfSourceBlobId);
  if (existing) return existing.promise;

  let destroyFn = () => {};
  const promise = (async () => {
    const rec = await getAttachmentFromDB(pdfSourceBlobId);
    if (!rec?.blob) {
      throw new Error('Source PDF binary missing from local storage.');
    }
    const pdfjsLib = await getPdfJs();
    const data = new Uint8Array(await rec.blob.arrayBuffer());
    const loadingTask = pdfjsLib.getDocument({ data });
    destroyFn = () => {
      void loadingTask.destroy().catch(() => {});
    };
    return loadingTask.promise;
  })();

  promise.catch(() => {
    pdfDocCache.delete(pdfSourceBlobId);
  });

  // Keep cache bounded to 6 documents to avoid memory bloat on tablets
  if (pdfDocCache.size >= 6) {
    const oldestKey = pdfDocCache.keys().next().value;
    if (oldestKey) {
      const oldest = pdfDocCache.get(oldestKey);
      pdfDocCache.delete(oldestKey);
      if (oldest) {
        void oldest.promise
          .then((d) => d.cleanup())
          .catch(() => {})
          .finally(() => oldest.destroy());
      }
    }
  }

  pdfDocCache.set(pdfSourceBlobId, { promise, destroy: () => destroyFn() });
  return promise;
}

export interface VectorRenderHandle {
  cancel: () => void;
  promise: Promise<boolean>;
}

/**
 * Renders a single PDF page from the original lossless vector PDF blob directly onto a canvas
 * at the exact physical pixel density required for current screen DPI and zoom level.
 */
export function renderPdfPageVector(
  pdfSourceBlobId: string,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  targetCssWidth: number,
  targetCssHeight: number,
  zoom: number,
): VectorRenderHandle {
  let cancelled = false;
  let activeRenderTask: RenderTask | null = null;

  const promise = (async (): Promise<boolean> => {
    const pdfDoc = await getCachedPdfDocument(pdfSourceBlobId);
    if (cancelled) return false;
    if (pageNumber < 1 || pageNumber > pdfDoc.numPages) return false;

    const pdfPage = await pdfDoc.getPage(pageNumber);
    if (cancelled) return false;

    const baseViewport = pdfPage.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const desiredScaleW = (Math.max(120, targetCssWidth) * dpr * Math.max(1, zoom)) / Math.max(1, baseViewport.width);
    const desiredScaleH = (Math.max(120, targetCssHeight) * dpr * Math.max(1, zoom)) / Math.max(1, baseViewport.height);
    let renderScale = Math.min(desiredScaleW, desiredScaleH);

    // Ensure crisp text even on low-DPI desktop monitors
    renderScale = Math.max(1.5, Math.min(6.0, renderScale));

    // Clamp max canvas edge for mobile/WebView GPU stability
    const maxDim = Math.max(baseViewport.width * renderScale, baseViewport.height * renderScale, 1);
    if (maxDim > MAX_VECTOR_CANVAS_DIM) {
      renderScale *= MAX_VECTOR_CANVAS_DIM / maxDim;
    }

    const viewport = pdfPage.getViewport({ scale: renderScale });
    const nextW = Math.max(1, Math.round(viewport.width));
    const nextH = Math.max(1, Math.round(viewport.height));

    // Render to an offscreen canvas first so visible canvas never flashes blank while zooming
    const offscreen = document.createElement('canvas');
    offscreen.width = nextW;
    offscreen.height = nextH;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return false;

    offCtx.imageSmoothingEnabled = true;
    offCtx.imageSmoothingQuality = 'high';
    offCtx.fillStyle = '#FFFFFF';
    offCtx.fillRect(0, 0, nextW, nextH);

    activeRenderTask = pdfPage.render({
      canvas: offscreen,
      canvasContext: offCtx,
      viewport,
    });
    await activeRenderTask.promise;
    if (cancelled) return false;

    canvas.width = nextW;
    canvas.height = nextH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(offscreen, 0, 0);
    return true;
  })().catch((err: unknown) => {
    if (cancelled) return false;
    const name = err instanceof Error ? err.name : '';
    if (name === 'RenderingCancelledException') return false;
    return false;
  });

  return {
    cancel: () => {
      cancelled = true;
      try {
        activeRenderTask?.cancel();
      } catch {
        // Ignore cancellation race
      }
    },
    promise,
  };
}

function canvasToLosslessPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode lossless PDF page image'));
    }, 'image/png');
  });
}

export async function importPdfFileAsPages(
  file: File,
  noteId: string,
  options?: {
    startPageNumber?: number;
    onProgress?: (current: number, total: number) => void;
  },
): Promise<PdfImportResult> {
  const pdfjsLib = await getPdfJs();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) });
  const pdfDoc = await loadingTask.promise;

  const totalPagesInPdf = pdfDoc.numPages;
  if (totalPagesInPdf === 0) {
    throw new Error('The selected PDF has no pages.');
  }

  // Persist the exact original vector PDF once so the editor can re-render razor-sharp at any zoom
  const pdfSourceBlobId = `pdfsrc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const sourceBlob = new Blob([buffer], { type: 'application/pdf' });
  await saveAttachmentToDB({
    id: pdfSourceBlobId,
    noteId,
    pageId: '__source_pdf__',
    kind: 'pdf',
    name: file.name,
    mimeType: 'application/pdf',
    size: sourceBlob.size,
    blob: sourceBlob,
    createdAt: Date.now(),
  });

  const pageCount = Math.min(totalPagesInPdf, MAX_IMPORT_PAGES);
  const startPageNumber = options?.startPageNumber ?? 1;
  const pages: NotePage[] = [];
  let inferredSize: PageSizeId = 'a4';
  let inferredOrientation: PageOrientation = 'vertical';
  const excerptParts: string[] = [];

  for (let i = 1; i <= pageCount; i++) {
    options?.onProgress?.(i, pageCount);
    const pdfPage = await pdfDoc.getPage(i);
    const baseViewport = pdfPage.getViewport({ scale: 1 });

    if (i === 1) {
      const inferred = inferPageMetricsFromDimensions(baseViewport.width, baseViewport.height);
      inferredSize = inferred.pageSize;
      inferredOrientation = inferred.pageOrientation;
    }

    const maxBaseDim = Math.max(baseViewport.width, baseViewport.height, 1);
    // Crisp lossless PNG fallback (2400px long edge) for instant first paint, thumbnails & exports
    const renderScale = Math.max(2.2, Math.min(3.5, 2400 / maxBaseDim));
    const viewport = pdfPage.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for PDF rendering.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await pdfPage.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    const blob = await canvasToLosslessPngBlob(canvas);
    const pageId = `${noteId}-pdf-${Date.now()}-${i}`;
    const attId = `pdfpg-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;

    await saveAttachmentToDB({
      id: attId,
      noteId,
      pageId,
      kind: 'scan',
      name: `${file.name} · Page ${i}`,
      mimeType: 'image/png',
      size: blob.size,
      blob,
      createdAt: Date.now(),
    });

    if (excerptParts.length < 3) {
      try {
        const textContent = await pdfPage.getTextContent();
        const pageText = textContent.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (pageText) excerptParts.push(pageText);
      } catch {
        // Optional text extraction failure shouldn't block PDF visual import
      }
    }

    const pageNumLabel = startPageNumber + i - 1;
    pages.push({
      id: pageId,
      label: `Page ${pageNumLabel}`,
      bookmarked: false,
      html: '',
      strokes: [],
      attachments: [],
      stickyNotes: [],
      textBoxes: [],
      pdfPageImageId: attId,
      pdfSourceBlobId,
      pdfPageNumber: i,
    });
  }

  try {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  } catch {
    // Ignore cleanup errors
  }

  const title = file.name.replace(/\.pdf$/i, '').trim() || 'Imported PDF';
  const rawExcerpt = excerptParts.join(' ').trim();
  const excerpt = rawExcerpt
    ? rawExcerpt.length > 105
      ? `${rawExcerpt.slice(0, 102)}...`
      : rawExcerpt
    : `Imported PDF (${pageCount} ${pageCount === 1 ? 'page' : 'pages'}) ready for stylus markup.`;

  return {
    title,
    excerpt,
    pages,
    pageSize: inferredSize,
    pageOrientation: inferredOrientation,
    totalPagesInPdf,
  };
}
