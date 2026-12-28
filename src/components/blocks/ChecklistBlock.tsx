import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Eye,
  EyeOff,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import type { ChecklistBlock as ChecklistBlockData } from '../../types';
import { makeBlockId } from '../../utils/smartTableUtils';

interface ChecklistBlockProps {
  block: ChecklistBlockData;
  onChange: (next: ChecklistBlockData) => void;
}

export function ChecklistBlock({ block, onChange }: ChecklistBlockProps) {
  const total = block.items.length;
  const completed = block.items.filter((i) => i.checked).length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const visibleItems = block.hideCompleted
    ? block.items.filter((i) => !i.checked)
    : block.items;

  const updateItem = (id: string, text: string) => {
    onChange({
      ...block,
      items: block.items.map((i) => (i.id === id ? { ...i, text } : i)),
    });
  };

  const toggleItem = (id: string) => {
    onChange({
      ...block,
      items: block.items.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)),
    });
  };

  const addItemAfter = (afterId?: string) => {
    const newItem = { id: makeBlockId('ci'), text: '', checked: false };
    if (!afterId) {
      onChange({ ...block, items: [...block.items, newItem] });
      return;
    }
    const idx = block.items.findIndex((i) => i.id === afterId);
    const next = [...block.items];
    next.splice(idx + 1, 0, newItem);
    onChange({ ...block, items: next });
  };

  const moveItem = (id: string, delta: -1 | 1) => {
    const idx = block.items.findIndex((i) => i.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= block.items.length) return;
    const next = [...block.items];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onChange({ ...block, items: next });
  };

  const removeItem = (id: string) => {
    onChange({
      ...block,
      items: block.items.filter((i) => i.id !== id),
    });
  };

  return (
    <div
      className="rounded-xl border p-3.5"
      style={{
        backgroundColor: 'var(--note-surface-bg)',
        borderColor: 'var(--note-border)',
        color: 'var(--note-text)',
      }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <input
          type="text"
          value={block.title ?? ''}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          placeholder="Checklist"
          aria-label="Checklist title"
          className="bg-transparent text-sm font-bold focus:outline-none min-w-[120px] flex-1"
          style={{ color: 'var(--note-heading-color)' }}
        />
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono tabular-nums opacity-75">
            {completed}/{total} ({pct}%)
          </span>
          <button
            type="button"
            onClick={() => onChange({ ...block, hideCompleted: !block.hideCompleted })}
            title={block.hideCompleted ? 'Show completed items' : 'Hide completed items'}
            aria-label={block.hideCompleted ? 'Show completed items' : 'Hide completed items'}
            className="h-7 px-2 rounded-lg text-[11px] border flex items-center gap-1 smooth-press opacity-80 hover:opacity-100"
            style={{ borderColor: 'var(--note-border)' }}
          >
            {block.hideCompleted ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            {block.hideCompleted ? 'Show done' : 'Hide done'}
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div
        className="w-full h-1.5 rounded-full overflow-hidden mt-2 mb-3"
        style={{ backgroundColor: 'var(--note-border)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-200"
          style={{ width: `${pct}%`, backgroundColor: 'var(--note-accent)' }}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        {visibleItems.map((item) => {
          const realIdx = block.items.findIndex((i) => i.id === item.id);
          return (
            <div key={item.id} className="flex items-center gap-2 group">
              <button
                type="button"
                onClick={() => toggleItem(item.id)}
                aria-label={item.checked ? `Uncheck ${item.text || 'item'}` : `Check ${item.text || 'item'}`}
                className="shrink-0 w-5 h-5 flex items-center justify-center rounded smooth-press"
                style={{ color: item.checked ? 'var(--note-accent)' : 'var(--note-muted)' }}
              >
                {item.checked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
              </button>
              <input
                type="text"
                value={item.text}
                onChange={(e) => updateItem(item.id, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addItemAfter(item.id);
                  }
                }}
                placeholder="To-do item..."
                className={`flex-1 min-w-0 bg-transparent text-sm focus:outline-none placeholder:opacity-45 ${
                  item.checked ? 'line-through opacity-55' : ''
                }`}
              />
              <div className="flex items-center gap-0.5 shrink-0 opacity-60 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                <button
                  type="button"
                  disabled={realIdx <= 0}
                  onClick={() => moveItem(item.id, -1)}
                  aria-label="Move item up"
                  className="p-1 rounded hover:bg-black/15 disabled:opacity-25"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={realIdx >= block.items.length - 1}
                  onClick={() => moveItem(item.id, 1)}
                  aria-label="Move item down"
                  className="p-1 rounded hover:bg-black/15 disabled:opacity-25"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label="Delete item"
                  className="p-1 rounded hover:bg-black/15 hover:text-red-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
        {visibleItems.length === 0 && block.hideCompleted && total > 0 && (
          <div className="text-xs opacity-65 py-1">All items completed!</div>
        )}
      </div>

      <button
        type="button"
        onClick={() => addItemAfter()}
        className="mt-2.5 text-xs font-medium flex items-center gap-1 opacity-75 hover:opacity-100 smooth-press"
        style={{ color: 'var(--note-accent)' }}
      >
        <Plus className="w-3.5 h-3.5" />
        Add item
      </button>
    </div>
  );
}
