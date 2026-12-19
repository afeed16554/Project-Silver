import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { saveAttachmentToDB } from '../../db/database';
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

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode PDF page image'));
      },
      'image/jpeg',
      quality,
    );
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
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  const totalPagesInPdf = pdfDoc.numPages;
  if (totalPagesInPdf === 0) {
    throw new Error('The selected PDF has no pages.');
  }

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
    const renderScale = Math.min(2.2, Math.max(1.2, 1440 / maxBaseDim));
    const viewport = pdfPage.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for PDF rendering.');
    }

    // Crisp white paper base behind transparent PDF pages
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await pdfPage.render({
      canvas,
      canvasContext: ctx,
      viewport,
    }).promise;

    const blob = await canvasToJpegBlob(canvas, 0.9);
    const pageId = `${noteId}-pdf-${Date.now()}-${i}`;
    const attId = `pdfpg-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
    const now = Date.now();

    await saveAttachmentToDB({
      id: attId,
      noteId,
      pageId,
      kind: 'scan',
      name: `${file.name} · Page ${i}`,
      mimeType: 'image/jpeg',
      size: blob.size,
      blob,
      createdAt: now,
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
