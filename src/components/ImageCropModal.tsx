import { useEffect, useRef, useState } from 'react';
import { Check, Crop, X } from 'lucide-react';
import type { AttachmentCrop } from '../types';

const ASPECT_PRESETS: { id: string; label: string; ratio: number | null }[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
];

/**
 * Interactive drag-and-resize crop editor for page image attachments.
 * Exports the cropped image region as a lossless PNG Blob.
 */
export function ImageCropModal({
  imageUrl,
  fileName,
  initialCrop,
  onApply,
  onClose,
}: {
  imageUrl: string;
  fileName: string;
  initialCrop?: AttachmentCrop;
  onApply: (blob: Blob, crop: AttachmentCrop, width: number, height: number) => void;
  onClose: () => void;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [crop, setCrop] = useState<AttachmentCrop>(
    initialCrop ?? { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
  );
  const [aspect, setAspect] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const dragRef = useRef<{
    kind: 'none' | 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    orig: AttachmentCrop;
  }>({ kind: 'none', startX: 0, startY: 0, orig: crop });

  useEffect(() => {
    setCrop(initialCrop ?? { x: 0.08, y: 0.08, w: 0.84, h: 0.84 });
  }, [imageUrl, initialCrop]);

  const applyAspect = (ratio: number | null) => {
    setAspect(ratio);
    if (!ratio || !imgRef.current) return;
    const natW = imgRef.current.naturalWidth || 1;
    const natH = imgRef.current.naturalHeight || 1;
    const imgRatio = natW / natH;
    let w = 0.8;
    let h = (w * imgRatio) / ratio;
    if (h > 0.85) {
      h = 0.85;
      w = (h * ratio) / imgRatio;
    }
    setCrop({
      x: Math.max(0, (1 - w) / 2),
      y: Math.max(0, (1 - h) / 2),
      w: Math.min(1, w),
      h: Math.min(1, h),
    });
  };

  const beginDrag = (
    e: React.PointerEvent<HTMLElement>,
    kind: 'move' | 'nw' | 'ne' | 'sw' | 'se',
  ) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    dragRef.current = { kind, startX: e.clientX, startY: e.clientY, orig: { ...crop } };
  };

  const onDragMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (drag.kind === 'none' || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dx = (e.clientX - drag.startX) / Math.max(1, rect.width);
    const dy = (e.clientY - drag.startY) / Math.max(1, rect.height);
    const o = drag.orig;
    const minSize = 0.12;

    if (drag.kind === 'move') {
      setCrop({
        x: Math.max(0, Math.min(1 - o.w, o.x + dx)),
        y: Math.max(0, Math.min(1 - o.h, o.y + dy)),
        w: o.w,
        h: o.h,
      });
      return;
    }

    let x = o.x;
    let y = o.y;
    let w = o.w;
    let h = o.h;

    if (drag.kind === 'nw' || drag.kind === 'sw') {
      const nextX = Math.max(0, Math.min(o.x + o.w - minSize, o.x + dx));
      w = o.x + o.w - nextX;
      x = nextX;
    } else {
      w = Math.max(minSize, Math.min(1 - o.x, o.w + dx));
    }

    if (drag.kind === 'nw' || drag.kind === 'ne') {
      const nextY = Math.max(0, Math.min(o.y + o.h - minSize, o.y + dy));
      h = o.y + o.h - nextY;
      y = nextY;
    } else {
      h = Math.max(minSize, Math.min(1 - o.y, o.h + dy));
    }

    if (aspect && imgRef.current) {
      const imgRatio = (imgRef.current.naturalWidth || 1) / (imgRef.current.naturalHeight || 1);
      h = Math.max(minSize, Math.min(1 - y, (w * imgRatio) / aspect));
    }

    setCrop({ x, y, w, h });
  };

  const endDrag = () => {
    dragRef.current.kind = 'none';
  };

  const handleApply = async () => {
    const img = imgRef.current;
    if (!img || busy) return;
    setBusy(true);
    try {
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      const sx = Math.round(crop.x * natW);
      const sy = Math.round(crop.y * natH);
      const sw = Math.max(1, Math.round(crop.w * natW));
      const sh = Math.max(1, Math.round(crop.h * natH));
      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      );
      if (blob) {
        onApply(blob, { x: 0, y: 0, w: 1, h: 1 }, sw, sh);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop image attachment"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-lg rounded-[28px] bg-[#1e1e22]/95 border border-white/12 shadow-2xl p-4 sm:p-5 flex flex-col gap-4">
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-full bg-ink-blue/15 text-ink-blue flex items-center justify-center shrink-0">
              <Crop className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-headline text-title-md text-dark-primary truncate">Crop Image</h2>
              <p className="font-mono text-[11px] text-dark-on-surface-variant truncate">{fileName}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close crop editor"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-dark-primary"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex items-center justify-center bg-black/50 rounded-2xl p-3 overflow-hidden max-h-[55vh]">
          <div ref={stageRef} className="relative inline-block max-w-full max-h-[50vh] select-none touch-none">
            <img
              ref={imgRef}
              src={imageUrl}
              alt={fileName}
              draggable={false}
              className="block max-w-full max-h-[50vh] object-contain rounded-lg"
            />
            {/* Dimmed outside mask */}
            <div className="pointer-events-none absolute inset-0 bg-black/45" />
            {/* Clear crop window */}
            <div
              onPointerDown={(e) => beginDrag(e, 'move')}
              onPointerMove={onDragMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`,
              }}
              className="absolute border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] cursor-move touch-none"
            >
              {/* Rule-of-thirds guides */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="border border-white/40" />
                ))}
              </div>
              {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                <button
                  key={corner}
                  type="button"
                  aria-label={`Resize crop ${corner}`}
                  onPointerDown={(e) => beginDrag(e, corner)}
                  onPointerMove={onDragMove}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className={`absolute w-5 h-5 rounded-full bg-white border-2 border-ink-blue shadow-md touch-none ${
                    corner === 'nw' ? '-top-2.5 -left-2.5 cursor-nw-resize' : ''
                  } ${corner === 'ne' ? '-top-2.5 -right-2.5 cursor-ne-resize' : ''} ${
                    corner === 'sw' ? '-bottom-2.5 -left-2.5 cursor-sw-resize' : ''
                  } ${corner === 'se' ? '-bottom-2.5 -right-2.5 cursor-se-resize' : ''}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          {ASPECT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyAspect(p.ratio)}
              className={`px-3 py-1 rounded-full font-label text-label-md transition-colors ${
                aspect === p.ratio
                  ? 'bg-ink-blue text-dark-surface-container'
                  : 'bg-white/[0.06] text-dark-primary hover:bg-white/[0.12]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <footer className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.12] font-label text-label-md text-dark-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleApply()}
            className="px-5 py-2 rounded-full bg-ink-blue hover:brightness-110 font-label text-label-md text-dark-surface-container flex items-center gap-1.5 disabled:opacity-50"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            {busy ? 'Cropping...' : 'Apply Crop'}
          </button>
        </footer>
      </div>
    </div>
  );
}
