import { useEffect, useState } from 'react';
import {
  Bold,
  CheckSquare,
  Heading,
  Italic,
  ListTree,
  MessageSquareQuote,
  Minus,
  Plus,
  Redo2,
  Table2,
  Underline,
  Undo2,
} from 'lucide-react';
import type { StructuredBlock } from '../../types';

interface MobileFormatStripProps {
  visible: boolean;
  onFormat: (cmd: 'bold' | 'italic' | 'underline') => void;
  onCycleHeading: () => void;
  onInsertBlock: (type: StructuredBlock['type']) => void;
  onOpenBlockPicker: () => void;
  onToggleOutline: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * Compact scrollable formatting strip that anchors just above the soft keyboard
 * using window.visualViewport. Auto-hides when in stylus mode or when no
 * compact/touch viewport keyboard is active.
 */
export function MobileFormatStrip({
  visible,
  onFormat,
  onCycleHeading,
  onInsertBlock,
  onOpenBlockPicker,
  onToggleOutline,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: MobileFormatStripProps) {
  const [keyboardOffsetPx, setKeyboardOffsetPx] = useState(0);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => {
      const diff = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardOffsetPx(diff);
      setKeyboardOpen(diff > 110);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);

  // Show strictly when the soft keyboard is open so it anchors cleanly above the
  // keyboard without stacking a third bar over the existing mobile thumb dock.
  if (!visible || !keyboardOpen) {
    return null;
  }

  const bottomStyle = `${keyboardOffsetPx + 6}px`;

  return (
    <div
      role="toolbar"
      aria-label="Quick formatting strip"
      className="fixed left-2 right-2 z-40 rounded-2xl bg-[#1E1E22]/95 backdrop-blur-xl border border-white/15 shadow-xl px-1.5 py-1 flex items-center gap-1 overflow-x-auto no-scrollbar"
      style={{ bottom: bottomStyle }}
    >
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onCycleHeading}
        aria-label="Cycle heading level"
        className="shrink-0 w-8 h-8 rounded-xl bg-white/8 hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <Heading className="w-3.5 h-3.5 text-ink-blue" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onFormat('bold')}
        aria-label="Bold"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <Bold className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onFormat('italic')}
        aria-label="Italic"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <Italic className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onFormat('underline')}
        aria-label="Underline"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <Underline className="w-3.5 h-3.5" />
      </button>
      <div className="w-px h-5 bg-white/12 shrink-0 mx-0.5" />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onInsertBlock('checklist')}
        aria-label="Insert checklist block"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <CheckSquare className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onInsertBlock('callout')}
        aria-label="Insert callout block"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <MessageSquareQuote className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onInsertBlock('smart_table')}
        aria-label="Insert smart table"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <Table2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onInsertBlock('divider')}
        aria-label="Insert divider"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onOpenBlockPicker}
        aria-label="Open block picker"
        className="shrink-0 h-8 px-2 rounded-xl bg-ink-blue/20 text-ink-blue text-xs font-semibold flex items-center gap-1 smooth-press"
      >
        <Plus className="w-3.5 h-3.5" />
        Block
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onToggleOutline}
        aria-label="Toggle outline"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white flex items-center justify-center smooth-press"
      >
        <ListTree className="w-3.5 h-3.5" />
      </button>
      <div className="w-px h-5 bg-white/12 shrink-0 mx-0.5" />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        disabled={!canUndo}
        onClick={onUndo}
        aria-label="Undo"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white disabled:opacity-35 flex items-center justify-center smooth-press"
      >
        <Undo2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        disabled={!canRedo}
        onClick={onRedo}
        aria-label="Redo"
        className="shrink-0 w-8 h-8 rounded-xl hover:bg-white/15 text-white disabled:opacity-35 flex items-center justify-center smooth-press"
      >
        <Redo2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
