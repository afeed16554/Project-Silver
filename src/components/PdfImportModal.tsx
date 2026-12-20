import { FileText, Loader2 } from 'lucide-react';

interface PdfImportModalProps {
  fileName: string;
  currentPage: number;
  totalPages: number;
}

export function PdfImportModal({
  fileName,
  currentPage,
  totalPages,
}: PdfImportModalProps) {
  const percent = totalPages > 0 ? Math.round((currentPage / totalPages) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Importing PDF"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4 animate-menu-in"
    >
      <div className="w-[min(92vw,360px)] p-6 rounded-[32px] bg-[#1c1c1f]/95 backdrop-blur-3xl border border-white/12 shadow-[0_32px_80px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.15)] flex flex-col items-center text-center gap-4">
        {/* Animated Icon Badge */}
        <div className="relative w-16 h-16 rounded-2xl bg-ink-red/15 border border-ink-red/30 flex items-center justify-center shadow-inner">
          <FileText className="w-8 h-8 text-ink-red animate-pulse" aria-hidden="true" />
          <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-dark-surface-container border border-white/10 flex items-center justify-center shadow-xs">
            <Loader2 className="w-3.5 h-3.5 text-ink-blue animate-spin" />
          </div>
        </div>

        {/* Headings */}
        <div className="flex flex-col gap-1 w-full">
          <h2 className="font-headline text-headline-sm font-semibold text-dark-primary">
            Importing PDF
          </h2>
          <p className="font-body text-body-sm text-dark-on-surface-variant truncate px-2" title={fileName}>
            {fileName}
          </p>
        </div>

        {/* Progress Display */}
        <div className="w-full flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-dark-primary/90">
            <span>
              {totalPages > 0 ? `Page ${currentPage} of ${totalPages}` : 'Preparing pages...'}
            </span>
            <span className="font-semibold text-ink-blue">{percent}%</span>
          </div>

          {/* Smooth Progress Bar */}
          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden p-0.5">
            <div
              className="h-full bg-gradient-to-r from-ink-blue via-indigo-400 to-purple-400 rounded-full transition-all duration-200 ease-out"
              style={{ width: `${Math.max(4, Math.min(100, percent))}%` }}
            />
          </div>
        </div>

        <p className="font-label text-[11px] text-dark-on-surface-variant/80">
          Rendering high-resolution vector pages for crisp handwriting and reading.
        </p>
      </div>
    </div>
  );
}
