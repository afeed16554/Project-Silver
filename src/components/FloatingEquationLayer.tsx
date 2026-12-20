import katex from 'katex';
import { Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { EditorMode, EquationItem } from '../types';
import { clampEquationPos } from '../utils/history';

interface FloatingEquationLayerProps {
  eq: EquationItem;
  mode: EditorMode;
  selected: boolean;
  sheetRef: React.RefObject<HTMLElement | null>;
  editorZoom?: number;
  onSelect: () => void;
  onMove: (x: number, y: number, immediate: boolean) => void;
  onResizeFont: (fontSize: number) => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function FloatingEquationLayer({
  eq,
  mode,
  selected,
  sheetRef,
  editorZoom = 1,
  onSelect,
  onMove,
  onResizeFont,
  onEdit,
  onDelete,
}: FloatingEquationLayerProps) {
  const mathRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const el = mathRef.current;
    if (!el) return;
    el.replaceChildren();
    try {
      katex.render(eq.latex.trim() || '\\text{?}', el, {
        displayMode: true,
        throwOnError: false,
        trust: false,
        strict: 'ignore',
        output: 'html',
      });
    } catch {
      el.textContent = eq.latex;
    }
  }, [eq.latex]);

  const interactive = mode !== 'reading';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelect();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: eq.x,
      origY: eq.y,
      moved: false,
    };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const scale = editorZoom > 0.1 ? editorZoom : 1;
    const dx = (e.clientX - st.startX) / scale;
    const dy = (e.clientY - st.startY) / scale;
    if (Math.hypot(dx, dy) > 3) st.moved = true;
    const sheet = sheetRef.current;
    const sheetW = sheet?.offsetWidth || 800;
    const sheetH = sheet?.offsetHeight || 1000;
    const clamped = clampEquationPos(st.origX + dx, st.origY + dy, sheetW, sheetH, 120, 48);
    onMove(clamped.x, clamped.y, false);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragRef.current = null;
    setDragging(false);
    const scale = editorZoom > 0.1 ? editorZoom : 1;
    const dx = (e.clientX - st.startX) / scale;
    const dy = (e.clientY - st.startY) / scale;
    const sheet = sheetRef.current;
    const sheetW = sheet?.offsetWidth || 800;
    const sheetH = sheet?.offsetHeight || 1000;
    if (st.moved) {
      const clamped = clampEquationPos(st.origX + dx, st.origY + dy, sheetW, sheetH, 120, 48);
      onMove(clamped.x, clamped.y, true);
    }
  };

  const fSize = Math.max(12, Math.min(48, eq.fontSize ?? 20));

  return (
    <div
      data-equation-id={eq.id}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onDoubleClick={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        onEdit();
      }}
      style={{
        left: `${eq.x}px`,
        top: `${eq.y}px`,
        fontSize: `${fSize}px`,
        color: eq.color || undefined,
      }}
      className={`absolute z-[22] px-2.5 py-1.5 rounded-xl select-none touch-none transition-shadow ${
        interactive ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
      } ${
        selected
          ? 'ring-2 ring-ink-blue/80 bg-ink-blue/8 shadow-lg'
          : 'hover:ring-1 hover:ring-ink-blue/35'
      } ${dragging ? 'opacity-90 scale-[1.01]' : ''}`}
      title={interactive ? 'Drag to move equation · Double-tap to edit LaTeX' : undefined}
    >
      <div ref={mathRef} className="pointer-events-none max-w-[82vw] overflow-x-auto no-scrollbar" />

      {selected && interactive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute -top-10 left-0 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-dark-surface-container/96 backdrop-blur-2xl border border-white/15 shadow-xl z-40 whitespace-nowrap animate-menu-in"
        >
          <button
            type="button"
            aria-label="Edit equation LaTeX"
            onClick={onEdit}
            className="w-7 h-7 rounded-full flex items-center justify-center text-ink-blue hover:bg-white/10"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Decrease equation size"
            onClick={() => onResizeFont(Math.max(12, fSize - 2))}
            className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10"
          >
            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="font-mono text-[10px] text-dark-on-surface-variant px-1">{fSize}px</span>
          <button
            type="button"
            aria-label="Increase equation size"
            onClick={() => onResizeFont(Math.min(48, fSize + 2))}
            className="w-7 h-7 rounded-full flex items-center justify-center text-dark-primary hover:bg-white/10"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Delete equation"
            onClick={onDelete}
            className="w-7 h-7 rounded-full flex items-center justify-center text-ink-red hover:bg-ink-red/15"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
