import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CheckSquare,
  Gauge,
  GitBranch,
  ListChecks,
  MessageSquareQuote,
  Minus,
  Search,
  Table2,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedBlockTemplate, StructuredBlock } from '../../types';
import { cloneBlockWithFreshIds, createDefaultBlock } from '../../utils/blockSerializers';

interface BlockPickerSheetProps {
  open: boolean;
  savedBlockTemplates: SavedBlockTemplate[];
  onInsertBlock: (block: StructuredBlock) => void;
  onDeleteSavedTemplate: (id: string) => void;
  onClose: () => void;
}

const BLOCK_CATALOG: Array<{
  type: StructuredBlock['type'];
  label: string;
  description: string;
  Icon: typeof MessageSquareQuote;
}> = [
  { type: 'callout', label: 'Callout', description: 'Info, tip, warning, key formula, or decision note', Icon: MessageSquareQuote },
  { type: 'smart_table', label: 'Smart Table', description: 'Typed columns, totals, sorting, rules & heatmaps', Icon: Table2 },
  { type: 'checklist', label: 'Checklist', description: 'Progress bar, reorderable tasks & hide completed', Icon: CheckSquare },
  { type: 'decision_log', label: 'Decision Log', description: 'Status pill, owner, rationale & follow-ups', Icon: ListChecks },
  { type: 'kpi_strip', label: 'KPI Strip', description: 'Manual metrics or live-bound smart table summaries', Icon: Gauge },
  { type: 'divider', label: 'Divider', description: 'Solid, dashed, gradient fade, or labeled break', Icon: Minus },
  { type: 'badge_row', label: 'Badge Row', description: 'Theme-aware status & category pills', Icon: Tags },
  { type: 'diagram_embed', label: 'Diagram', description: 'Pure-SVG flow, hierarchy, pros/cons, timeline or SVG', Icon: GitBranch },
];

export function BlockPickerSheet({
  open,
  savedBlockTemplates,
  onInsertBlock,
  onDeleteSavedTemplate,
  onClose,
}: BlockPickerSheetProps) {
  const [query, setQuery] = useState('');

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BLOCK_CATALOG;
    return BLOCK_CATALOG.filter(
      (b) => b.label.toLowerCase().includes(q) || b.description.toLowerCase().includes(q),
    );
  }, [query]);

  const filteredSaved = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedBlockTemplates;
    return savedBlockTemplates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.description ?? '').toLowerCase().includes(q),
    );
  }, [savedBlockTemplates, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Insert structured block"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
    >
      <button
        type="button"
        aria-label="Dismiss block picker"
        className="absolute inset-0"
        onClick={onClose}
      />
      <div className="relative w-full sm:max-w-lg max-h-[82dvh] rounded-t-3xl sm:rounded-3xl bg-[#1E1E22]/98 border border-white/15 shadow-2xl flex flex-col overflow-hidden safe-system-bottom animate-fade-up">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <span className="text-sm font-semibold text-white">Insert Block</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close block picker"
            className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-white/5">
          <label className="relative flex items-center">
            <Search className="w-4 h-4 text-dark-on-surface-variant absolute left-3 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search blocks (callout, table, kpi, diagram...)"
              aria-label="Search blocks"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm text-white placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:border-ink-blue/60"
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {filteredCatalog.map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => {
                    onInsertBlock(createDefaultBlock(item.type));
                    setQuery('');
                    onClose();
                  }}
                  className="p-3 rounded-2xl border border-white/10 bg-white/4 hover:bg-white/10 hover:border-ink-blue/40 text-left flex items-start gap-2.5 smooth-press"
                >
                  <span className="w-8 h-8 rounded-xl bg-ink-blue/15 text-ink-blue flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">{item.label}</div>
                    <div className="text-[11px] text-dark-on-surface-variant/85 leading-snug mt-0.5">
                      {item.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {filteredSaved.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-dark-on-surface-variant flex items-center gap-1.5">
                <BookmarkPlus className="w-3.5 h-3.5 text-ink-blue" />
                Saved Reusable Blocks
              </div>
              {filteredSaved.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/4 px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onInsertBlock(cloneBlockWithFreshIds(tpl.block));
                      setQuery('');
                      onClose();
                    }}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="text-xs font-semibold text-white truncate">{tpl.name}</div>
                    <div className="text-[10.5px] text-dark-on-surface-variant capitalize">
                      {tpl.block.type.replace('_', ' ')}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedTemplate(tpl.id)}
                    aria-label={`Delete saved block ${tpl.name}`}
                    className="p-1.5 rounded-lg text-dark-on-surface-variant hover:text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
