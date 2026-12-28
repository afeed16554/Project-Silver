import { useMemo, useState } from 'react';
import { ListTree, Search, X } from 'lucide-react';
import type { HeadingOutlineItem } from '../../utils/markdownShortcuts';

interface OutlineSidebarProps {
  open: boolean;
  headings: HeadingOutlineItem[];
  activeHeadingId: string | null;
  onSelectHeading: (item: HeadingOutlineItem) => void;
  onClose: () => void;
  isCompact: boolean;
}

export function OutlineSidebar({
  open,
  headings,
  activeHeadingId,
  onSelectHeading,
  onClose,
  isCompact,
}: OutlineSidebarProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return headings;
    return headings.filter((h) => h.text.toLowerCase().includes(q));
  }, [headings, query]);

  if (!open) return null;

  const body = (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <ListTree className="w-4 h-4 text-ink-blue shrink-0" />
          <span className="text-sm font-semibold text-white truncate">Outline</span>
          <span className="text-[11px] font-mono text-dark-on-surface-variant tabular-nums">
            {headings.length}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close outline"
          className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-white hover:bg-white/10 smooth-press"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 py-2 border-b border-white/5">
        <label className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-dark-on-surface-variant absolute left-2.5 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter headings..."
            aria-label="Filter outline headings"
            className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:border-ink-blue/60"
          />
        </label>
      </div>

      <nav
        aria-label="Document outline"
        className="flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-0.5"
      >
        {filtered.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-dark-on-surface-variant/80 leading-relaxed">
            {headings.length === 0
              ? 'Add H1, H2, or H3 headings (or type # + Space) to build a live table of contents.'
              : 'No headings match your search.'}
          </div>
        ) : (
          filtered.map((item) => {
            const isActive = item.id === activeHeadingId;
            const indentClass =
              item.level === 1 ? 'pl-2.5' : item.level === 2 ? 'pl-5' : 'pl-8';
            const sizeClass =
              item.level === 1
                ? 'text-[13px] font-semibold'
                : item.level === 2
                  ? 'text-[12.5px] font-medium'
                  : 'text-[12px] font-normal';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectHeading(item);
                  if (isCompact) onClose();
                }}
                className={`w-full text-left py-2 pr-2.5 ${indentClass} rounded-xl flex items-center justify-between gap-2 smooth-press ${
                  isActive
                    ? 'bg-ink-blue/20 text-ink-blue border border-ink-blue/35'
                    : 'text-dark-on-surface/85 hover:bg-white/8 hover:text-white border border-transparent'
                }`}
              >
                <span className={`${sizeClass} truncate`}>{item.text}</span>
                <span className="shrink-0 text-[10px] font-mono opacity-60 tabular-nums">
                  H{item.level}
                </span>
              </button>
            );
          })
        )}
      </nav>
    </div>
  );

  if (isCompact) {
    return (
      <div className="fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-sm">
        <button
          type="button"
          aria-label="Dismiss outline drawer"
          className="absolute inset-0"
          onClick={onClose}
        />
        <aside className="relative w-full max-h-[68dvh] rounded-t-3xl bg-[#1E1E22]/96 backdrop-blur-xl border-t border-white/15 shadow-2xl flex flex-col overflow-hidden safe-system-bottom">
          <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2 shrink-0" />
          {body}
        </aside>
      </div>
    );
  }

  return (
    <aside className="fixed left-3 top-[calc(env(safe-area-inset-top,0px)+68px)] bottom-6 w-[256px] z-30 rounded-2xl bg-[#1D1D21]/92 backdrop-blur-xl border border-white/12 shadow-2xl overflow-hidden flex flex-col animate-fade-up">
      {body}
    </aside>
  );
}
