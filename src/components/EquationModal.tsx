import katex from 'katex';
import { Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { EquationItem } from '../types';

interface EquationModalProps {
  open: boolean;
  initialEquation?: EquationItem | null;
  onClose: () => void;
  onSave: (latex: string, fontSize: number, existingId?: string) => void;
  onDelete?: (id: string) => void;
}

interface SymbolBtn {
  label: string;
  snippet: string;
  title: string;
}

const SYMBOL_GROUPS: { title: string; items: SymbolBtn[] }[] = [
  {
    title: 'Structures',
    items: [
      { label: 'a/b', snippet: '\\frac{a}{b}', title: 'Fraction' },
      { label: '√x', snippet: '\\sqrt{x}', title: 'Square root' },
      { label: 'ⁿ√x', snippet: '\\sqrt[n]{x}', title: 'Nth root' },
      { label: 'xⁿ', snippet: 'x^{2}', title: 'Superscript / Power' },
      { label: 'xᵢ', snippet: 'x_{i}', title: 'Subscript' },
      { label: '( )', snippet: '\\left( x \\right)', title: 'Scaled parentheses' },
    ],
  },
  {
    title: 'Calculus',
    items: [
      { label: '∫', snippet: '\\int_{a}^{b} f(x)\\,dx', title: 'Definite integral' },
      { label: '∑', snippet: '\\sum_{i=1}^{n} x_i', title: 'Summation' },
      { label: '∏', snippet: '\\prod_{i=1}^{n} x_i', title: 'Product' },
      { label: 'lim', snippet: '\\lim_{x \\to \\infty} ', title: 'Limit' },
      { label: '∂', snippet: '\\frac{\\partial f}{\\partial x}', title: 'Partial derivative' },
      { label: '∞', snippet: '\\infty', title: 'Infinity' },
    ],
  },
  {
    title: 'Greek & Ops',
    items: [
      { label: 'α', snippet: '\\alpha', title: 'alpha' },
      { label: 'β', snippet: '\\beta', title: 'beta' },
      { label: 'θ', snippet: '\\theta', title: 'theta' },
      { label: 'π', snippet: '\\pi', title: 'pi' },
      { label: 'Δ', snippet: '\\Delta', title: 'Delta' },
      { label: '±', snippet: '\\pm', title: 'Plus-minus' },
      { label: '×', snippet: '\\times', title: 'Multiply' },
      { label: '≤', snippet: '\\leq', title: 'Less than or equal' },
      { label: '≥', snippet: '\\geq', title: 'Greater than or equal' },
      { label: '≠', snippet: '\\neq', title: 'Not equal' },
      { label: '→', snippet: '\\rightarrow', title: 'Arrow' },
      { label: 'Matrix', snippet: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', title: '2x2 Matrix' },
    ],
  },
];

const QUICK_TEMPLATES: { label: string; latex: string }[] = [
  { label: 'Quadratic', latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
  { label: 'Energy', latex: 'E = mc^2' },
  { label: 'Gaussian', latex: 'f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{1}{2}\\left(\\frac{x-\\mu}{\\sigma}\\right)^2}' },
  { label: 'Pythagoras', latex: 'a^2 + b^2 = c^2' },
];

export function renderLatexSafe(latex: string): string {
  const expr = latex.trim() || '\\text{Type LaTeX above...}';
  try {
    return katex.renderToString(expr, {
      displayMode: true,
      throwOnError: false,
      trust: false,
      strict: 'ignore',
      output: 'html',
    });
  } catch {
    return katex.renderToString('\\text{Invalid LaTeX}', {
      displayMode: false,
      throwOnError: false,
      trust: false,
      output: 'html',
    });
  }
}

export function EquationModal({
  open,
  initialEquation,
  onClose,
  onSave,
  onDelete,
}: EquationModalProps) {
  const [latex, setLatex] = useState('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
  const [fontSize, setFontSize] = useState(20);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setLatex(initialEquation?.latex ?? 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
    setFontSize(initialEquation?.fontSize ?? 20);
    const id = window.setTimeout(() => textareaRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, [initialEquation, open]);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const renderedHtml = useMemo(() => renderLatexSafe(latex), [latex]);

  useEffect(() => {
    if (!open || !previewRef.current) return;
    // Render safely through KaTeX DOM API with trust:false
    previewRef.current.replaceChildren();
    try {
      katex.render(latex.trim() || '\\text{Type LaTeX above...}', previewRef.current, {
        displayMode: true,
        throwOnError: false,
        trust: false,
        strict: 'ignore',
        output: 'html',
      });
    } catch {
      previewRef.current.textContent = latex;
    }
  }, [latex, open, renderedHtml]);

  if (!open) return null;

  const insertSnippet = (snippet: string) => {
    const ta = textareaRef.current;
    if (!ta) {
      setLatex((prev) => `${prev} ${snippet}`.trim());
      return;
    }
    const start = ta.selectionStart ?? latex.length;
    const end = ta.selectionEnd ?? latex.length;
    const next = `${latex.slice(0, start)}${snippet}${latex.slice(end)}`;
    setLatex(next);
    window.requestAnimationFrame(() => {
      ta.focus();
      const pos = start + snippet.length;
      ta.setSelectionRange(pos, pos);
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialEquation ? 'Edit LaTeX equation' : 'Create LaTeX equation'}
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-6 safe-shell-pad"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-[28px] bg-dark-surface-container/96 backdrop-blur-3xl border border-white/15 p-4 sm:p-5 flex flex-col gap-3.5 shadow-[0_28px_80px_-16px_rgba(0,0,0,0.8)] animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-title-md text-dark-primary">
              {initialEquation ? 'Edit Equation' : 'Equation Creator (LaTeX)'}
            </h2>
            <p className="font-body text-[12px] text-dark-on-surface-variant">
              Insert as a draggable equation object anywhere on the page
            </p>
          </div>
          <button
            type="button"
            aria-label="Close equation creator"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-primary hover:bg-white/10"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Live KaTeX Preview */}
        <div
          className="min-h-[84px] px-4 py-3 rounded-2xl bg-dark-surface-container-lowest/90 border border-white/10 flex items-center justify-center overflow-x-auto text-dark-primary"
          style={{ fontSize: `${Math.max(14, Math.min(34, fontSize))}px` }}
        >
          <div ref={previewRef} className="select-text" />
        </div>

        {/* Raw LaTeX Code Input + Size */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ns-latex-input" className="font-label text-[11px] uppercase tracking-wider text-dark-on-surface-variant">
              LaTeX Code
            </label>
            <div className="flex items-center gap-1.5">
              <label htmlFor="ns-eq-size" className="font-label text-[11px] text-dark-on-surface-variant">
                Size
              </label>
              <input
                id="ns-eq-size"
                type="number"
                min={12}
                max={48}
                value={fontSize}
                onChange={(e) => setFontSize(Math.max(12, Math.min(48, Number(e.target.value) || 20)))}
                className="w-14 h-7 px-2 rounded-lg bg-dark-surface-container-high border border-white/12 font-mono text-[12px] text-dark-primary text-center focus:outline-none focus:border-ink-blue"
              />
            </div>
          </div>
          <textarea
            id="ns-latex-input"
            ref={textareaRef}
            rows={2}
            value={latex}
            onChange={(e) => setLatex(e.target.value)}
            placeholder="e.g. \frac{a}{b} + \sqrt{c}"
            spellCheck={false}
            className="w-full rounded-2xl bg-dark-surface-container-low border border-white/12 px-3.5 py-2.5 font-mono text-[13px] text-dark-primary placeholder:text-dark-on-surface-variant/50 focus:outline-none focus:border-ink-blue resize-none"
          />
        </div>

        {/* Quick Preset Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {QUICK_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => setLatex(tpl.latex)}
              className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-label text-dark-on-surface hover:bg-white/[0.12] whitespace-nowrap shrink-0"
            >
              {tpl.label}
            </button>
          ))}
        </div>

        {/* Interactive Symbol Keypad */}
        <div className="flex flex-col gap-2 max-h-[250px] overflow-y-auto pr-0.5">
          {SYMBOL_GROUPS.map((grp) => (
            <div key={grp.title} className="flex flex-col gap-1">
              <span className="font-label text-[10px] uppercase tracking-wider text-dark-on-surface-variant/75">
                {grp.title}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {grp.items.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    title={item.title}
                    onClick={() => insertSnippet(item.snippet)}
                    className="h-8 min-w-[36px] px-2 rounded-xl bg-dark-surface-container-high border border-white/10 font-mono text-[12px] text-dark-primary hover:bg-ink-blue/20 hover:border-ink-blue/40 active:scale-95 transition-all"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          {initialEquation && onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete(initialEquation.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-ink-red hover:bg-ink-red/15 font-label text-[13px]"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-white/[0.06] text-dark-on-surface font-label text-[13px] hover:bg-white/[0.12]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!latex.trim()}
              onClick={() => {
                onSave(latex.trim(), fontSize, initialEquation?.id);
                onClose();
              }}
              className="px-5 py-2 rounded-full bg-ink-blue text-dark-surface font-label text-[13px] font-semibold hover:brightness-110 disabled:opacity-40"
            >
              {initialEquation ? 'Update' : 'Insert Equation'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
