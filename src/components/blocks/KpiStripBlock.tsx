import { useState } from 'react';
import { Link2, Plus, Settings2, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import type {
  FooterAggregation,
  KpiStripBlock as KpiStripBlockData,
  KpiStripItem,
  SmartTableBlock,
  StructuredBlock,
} from '../../types';
import { makeBlockId, resolveKpiItemDisplay } from '../../utils/smartTableUtils';

interface KpiStripBlockProps {
  block: KpiStripBlockData;
  allBlocks: StructuredBlock[];
  onChange: (next: KpiStripBlockData) => void;
}

const TONE_TINTS: Record<NonNullable<KpiStripItem['tone']>, { bg: string; accent: string }> = {
  neutral: { bg: 'var(--note-surface-bg)', accent: 'var(--note-accent)' },
  info: { bg: 'rgba(96,165,250,0.12)', accent: '#60A5FA' },
  success: { bg: 'rgba(52,211,153,0.12)', accent: '#34D399' },
  warning: { bg: 'rgba(251,191,36,0.14)', accent: '#FBBF24' },
  danger: { bg: 'rgba(248,113,113,0.14)', accent: '#F87171' },
};

export function KpiStripBlock({ block, allBlocks, onChange }: KpiStripBlockProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const tableBlocks = allBlocks.filter(
    (b): b is SmartTableBlock => b.type === 'smart_table',
  );

  const updateItem = (id: string, patch: Partial<KpiStripItem>) => {
    onChange({
      ...block,
      items: block.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    });
  };

  const addItem = () => {
    const id = makeBlockId('ki');
    onChange({
      ...block,
      items: [
        ...block.items,
        { id, label: 'Metric', value: '0', tone: 'neutral' },
      ],
    });
    setEditingId(id);
  };

  const removeItem = (id: string) => {
    onChange({
      ...block,
      items: block.items.filter((it) => it.id !== id),
    });
    if (editingId === id) setEditingId(null);
  };

  const editingItem = block.items.find((i) => i.id === editingId) ?? null;

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
        {block.items.map((item) => {
          const resolved = resolveKpiItemDisplay(item, allBlocks);
          const toneStyle = TONE_TINTS[resolved.effectiveTone] ?? TONE_TINTS.neutral;
          return (
            <div
              key={item.id}
              className="rounded-xl border p-3 flex flex-col gap-1 relative group"
              style={{
                backgroundColor: toneStyle.bg,
                borderColor: 'var(--note-border)',
                color: 'var(--note-text)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium opacity-75 truncate">{item.label}</span>
                <div className="flex items-center gap-0.5 shrink-0">
                  {resolved.isBound && (
                    <span title={`Live bound to ${resolved.boundLabel}`}>
                      <Link2 className="w-3 h-3 opacity-75" style={{ color: toneStyle.accent }} />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingId(editingId === item.id ? null : item.id)}
                    aria-label={`Configure KPI ${item.label}`}
                    className="p-0.5 rounded opacity-55 hover:opacity-100"
                  >
                    <Settings2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <div className="flex items-baseline gap-2">
                <span
                  className="text-xl font-bold font-mono tabular-nums truncate"
                  style={{ color: 'var(--note-heading-color)' }}
                >
                  {resolved.displayValue}
                </span>
                {item.delta && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold font-mono"
                    style={{ color: toneStyle.accent }}
                  >
                    {item.trend === 'up' && <TrendingUp className="w-3 h-3" />}
                    {item.trend === 'down' && <TrendingDown className="w-3 h-3" />}
                    {item.delta}
                  </span>
                )}
              </div>

              {resolved.progressRatio !== null && (
                <div
                  className="w-full h-1.5 rounded-full overflow-hidden mt-1"
                  style={{ backgroundColor: 'rgba(127,127,127,0.2)' }}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.round(resolved.progressRatio * 100)}%`,
                      backgroundColor: toneStyle.accent,
                    }}
                  />
                </div>
              )}
              {resolved.isBound && resolved.boundLabel && (
                <span className="text-[10px] opacity-60 truncate">
                  Live: {resolved.boundLabel}
                </span>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={addItem}
          aria-label="Add KPI card"
          className="rounded-xl border border-dashed p-3 flex items-center justify-center gap-1.5 text-xs font-medium opacity-65 hover:opacity-100 min-h-[72px] smooth-press"
          style={{ borderColor: 'var(--note-border)', color: 'var(--note-accent)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          Add KPI
        </button>
      </div>

      {/* Inline KPI inspector */}
      {editingItem && (
        <div
          className="rounded-xl border p-3 text-xs flex flex-col gap-2"
          style={{
            backgroundColor: 'var(--note-page-bg)',
            borderColor: 'var(--note-border)',
            color: 'var(--note-text)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={editingItem.label}
              onChange={(e) => updateItem(editingItem.id, { label: e.target.value })}
              placeholder="Label"
              className="flex-1 min-w-[100px] px-2 py-1 rounded-md bg-black/15 border border-current/15 focus:outline-none"
            />
            {!editingItem.binding && (
              <input
                type="text"
                value={editingItem.value}
                onChange={(e) => updateItem(editingItem.id, { value: e.target.value })}
                placeholder="Value"
                className="w-24 px-2 py-1 rounded-md bg-black/15 border border-current/15 font-mono focus:outline-none"
              />
            )}
            <input
              type="text"
              value={editingItem.prefix ?? ''}
              onChange={(e) => updateItem(editingItem.id, { prefix: e.target.value })}
              placeholder="Prefix"
              className="w-16 px-2 py-1 rounded-md bg-black/15 border border-current/15 focus:outline-none"
            />
            <input
              type="text"
              value={editingItem.suffix ?? ''}
              onChange={(e) => updateItem(editingItem.id, { suffix: e.target.value })}
              placeholder="Suffix"
              className="w-16 px-2 py-1 rounded-md bg-black/15 border border-current/15 focus:outline-none"
            />
            <input
              type="number"
              step="any"
              value={editingItem.target ?? ''}
              onChange={(e) =>
                updateItem(editingItem.id, {
                  target: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              placeholder="Target"
              className="w-20 px-2 py-1 rounded-md bg-black/15 border border-current/15 font-mono focus:outline-none"
            />
          </div>

          {tableBlocks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-current/10">
              <span className="inline-flex items-center gap-1 opacity-75 font-medium">
                <Link2 className="w-3 h-3" />
                Live table source:
              </span>
              <select
                value={editingItem.binding?.tableBlockId ?? ''}
                onChange={(e) => {
                  const tblId = e.target.value;
                  if (!tblId) {
                    updateItem(editingItem.id, { binding: undefined });
                    return;
                  }
                  const tbl = tableBlocks.find((b) => b.id === tblId);
                  const firstCol =
                    tbl?.data.columns.find((c) => c.type === 'number') ??
                    tbl?.data.columns[0];
                  if (firstCol) {
                    updateItem(editingItem.id, {
                      binding: {
                        tableBlockId: tblId,
                        columnId: firstCol.id,
                        aggregation: firstCol.type === 'number' ? 'sum' : 'count',
                      },
                    });
                  }
                }}
                className="px-2 py-1 rounded-md bg-black/15 border border-current/15 text-[11px]"
              >
                <option value="" className="bg-[#1F2228] text-white">Manual value</option>
                {tableBlocks.map((t) => (
                  <option key={t.id} value={t.id} className="bg-[#1F2228] text-white">
                    {t.data.title || 'Smart Table'}
                  </option>
                ))}
              </select>

              {editingItem.binding && (() => {
                const tbl = tableBlocks.find((b) => b.id === editingItem.binding!.tableBlockId);
                return (
                  <>
                    <select
                      value={editingItem.binding.columnId}
                      onChange={(e) =>
                        updateItem(editingItem.id, {
                          binding: { ...editingItem.binding!, columnId: e.target.value },
                        })
                      }
                      className="px-2 py-1 rounded-md bg-black/15 border border-current/15 text-[11px]"
                    >
                      {(tbl?.data.columns ?? []).map((c) => (
                        <option key={c.id} value={c.id} className="bg-[#1F2228] text-white">
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editingItem.binding.aggregation}
                      onChange={(e) =>
                        updateItem(editingItem.id, {
                          binding: {
                            ...editingItem.binding!,
                            aggregation: e.target.value as FooterAggregation,
                          },
                        })
                      }
                      className="px-2 py-1 rounded-md bg-black/15 border border-current/15 text-[11px]"
                    >
                      {(['sum', 'avg', 'count', 'checked_count', 'min', 'max'] as FooterAggregation[]).map(
                        (agg) => (
                          <option key={agg} value={agg} className="bg-[#1F2228] text-white">
                            {agg.replace('_', ' ')}
                          </option>
                        ),
                      )}
                    </select>
                  </>
                );
              })()}
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => removeItem(editingItem.id)}
              className="text-red-400 hover:underline flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              Remove card
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="px-2.5 py-1 rounded-md border border-current/20 hover:bg-black/15 font-medium"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
