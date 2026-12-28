import { Plus, Sparkles, Trash2, X } from 'lucide-react';
import type {
  ConditionalOperator,
  ConditionalRule,
  SmartTableColumn,
  SmartTableData,
} from '../../types';
import { makeBlockId } from '../../utils/smartTableUtils';

interface ConditionalRulesPopoverProps {
  open: boolean;
  data: SmartTableData;
  onChange: (next: SmartTableData) => void;
  onClose: () => void;
}

const OPERATORS: Array<{ id: ConditionalOperator; label: string }> = [
  { id: 'eq', label: 'equals' },
  { id: 'neq', label: 'not equal' },
  { id: 'contains', label: 'contains' },
  { id: 'gt', label: '>' },
  { id: 'gte', label: '>=' },
  { id: 'lt', label: '<' },
  { id: 'lte', label: '<=' },
  { id: 'is_checked', label: 'is checked' },
  { id: 'is_empty', label: 'is empty' },
];

const TONES: Array<{ id: ConditionalRule['tone']; label: string; dot: string }> = [
  { id: 'success', label: 'Green', dot: '#34D399' },
  { id: 'warning', label: 'Amber', dot: '#FBBF24' },
  { id: 'danger', label: 'Red', dot: '#F87171' },
  { id: 'info', label: 'Blue', dot: '#60A5FA' },
  { id: 'accent', label: 'Accent', dot: '#8EA8FF' },
  { id: 'neutral', label: 'Slate', dot: '#94A3B8' },
];

export function ConditionalRulesPopover({
  open,
  data,
  onChange,
  onClose,
}: ConditionalRulesPopoverProps) {
  if (!open) return null;

  const rules = data.conditionalRules ?? [];
  const numberCols = data.columns.filter((c) => c.type === 'number');

  const addRule = () => {
    const firstCol = data.columns[0];
    if (!firstCol) return;
    const rule: ConditionalRule = {
      id: makeBlockId('rule'),
      columnId: firstCol.id,
      operator: firstCol.type === 'number' ? 'gt' : firstCol.type === 'checkbox' ? 'is_checked' : 'eq',
      value: firstCol.type === 'number' ? 0 : '',
      tone: 'success',
      target: 'cell',
    };
    onChange({ ...data, conditionalRules: [...rules, rule] });
  };

  const updateRule = (id: string, patch: Partial<ConditionalRule>) => {
    onChange({
      ...data,
      conditionalRules: rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const deleteRule = (id: string) => {
    onChange({
      ...data,
      conditionalRules: rules.filter((r) => r.id !== id),
    });
  };

  const updateColumnHeatmap = (col: SmartTableColumn, patch: Partial<NonNullable<SmartTableColumn['heatmap']>>) => {
    onChange({
      ...data,
      columns: data.columns.map((c) => {
        if (c.id !== col.id) return c;
        const prev = c.heatmap ?? {
          enabled: false,
          mode: '2-stop' as const,
          lowColor: '#4A2429',
          midColor: '#5A4A1F',
          highColor: '#1F4D36',
        };
        return { ...c, heatmap: { ...prev, ...patch } };
      }),
    });
  };

  return (
    <div
      role="dialog"
      aria-label="Conditional rules and heatmap"
      className="mt-2 rounded-xl border p-3 flex flex-col gap-3 text-xs"
      style={{
        backgroundColor: 'var(--note-page-bg)',
        borderColor: 'var(--note-border)',
        color: 'var(--note-text)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--note-heading-color)' }}>
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--note-accent)' }} />
          Conditional Formatting & Heatmaps
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close rules"
          className="p-1 rounded-md opacity-70 hover:opacity-100"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Rules list */}
      <div className="flex flex-col gap-1.5">
        {rules.length === 0 && (
          <div className="opacity-65 text-[11px]">No conditional rules yet. Add one to highlight statuses or thresholds.</div>
        )}
        {rules.map((rule) => (
          <div
            key={rule.id}
            className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg border"
            style={{ borderColor: 'var(--note-border)', backgroundColor: 'var(--note-surface-bg)' }}
          >
            <select
              value={rule.columnId}
              onChange={(e) => updateRule(rule.id, { columnId: e.target.value })}
              aria-label="Rule column"
              className="rounded-md px-1.5 py-1 bg-black/15 border border-current/15 focus:outline-none text-[11px]"
            >
              {data.columns.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#1F2228] text-white">
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={rule.operator}
              onChange={(e) => updateRule(rule.id, { operator: e.target.value as ConditionalOperator })}
              aria-label="Rule operator"
              className="rounded-md px-1.5 py-1 bg-black/15 border border-current/15 focus:outline-none text-[11px]"
            >
              {OPERATORS.map((op) => (
                <option key={op.id} value={op.id} className="bg-[#1F2228] text-white">
                  {op.label}
                </option>
              ))}
            </select>
            {rule.operator !== 'is_checked' && rule.operator !== 'is_empty' && (
              <input
                type="text"
                value={String(rule.value ?? '')}
                onChange={(e) => updateRule(rule.id, { value: e.target.value })}
                placeholder="Value"
                aria-label="Rule comparison value"
                className="w-20 rounded-md px-1.5 py-1 bg-black/15 border border-current/15 focus:outline-none text-[11px]"
              />
            )}
            <select
              value={rule.tone}
              onChange={(e) => updateRule(rule.id, { tone: e.target.value as ConditionalRule['tone'] })}
              aria-label="Rule tone"
              className="rounded-md px-1.5 py-1 bg-black/15 border border-current/15 focus:outline-none text-[11px]"
            >
              {TONES.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#1F2228] text-white">
                  {t.label}
                </option>
              ))}
            </select>
            <select
              value={rule.target}
              onChange={(e) => updateRule(rule.id, { target: e.target.value as 'cell' | 'row' })}
              aria-label="Rule target"
              className="rounded-md px-1.5 py-1 bg-black/15 border border-current/15 focus:outline-none text-[11px]"
            >
              <option value="cell" className="bg-[#1F2228] text-white">Cell</option>
              <option value="row" className="bg-[#1F2228] text-white">Row</option>
            </select>
            <button
              type="button"
              onClick={() => deleteRule(rule.id)}
              aria-label="Delete rule"
              className="ml-auto p-1 rounded opacity-60 hover:opacity-100 hover:text-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={addRule}
          className="self-start h-7 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 smooth-press"
          style={{ borderColor: 'var(--note-border)', color: 'var(--note-accent)' }}
        >
          <Plus className="w-3 h-3" />
          Add rule
        </button>
      </div>

      {/* Numeric column heatmaps */}
      {numberCols.length > 0 && (
        <div className="pt-2 border-t border-current/10 flex flex-col gap-1.5">
          <span className="font-semibold text-[11px] opacity-80">Numeric Heatmap Scales</span>
          {numberCols.map((col) => {
            const hm = col.heatmap;
            return (
              <div key={col.id} className="flex items-center justify-between gap-2 flex-wrap">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(hm?.enabled)}
                    onChange={(e) => updateColumnHeatmap(col, { enabled: e.target.checked })}
                    className="accent-[#8EA8FF]"
                  />
                  <span>{col.label}</span>
                </label>
                {hm?.enabled && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={hm.mode}
                      onChange={(e) => updateColumnHeatmap(col, { mode: e.target.value as '2-stop' | '3-stop' })}
                      aria-label={`${col.label} heatmap stops`}
                      className="rounded px-1.5 py-0.5 bg-black/15 border border-current/15 text-[10.5px]"
                    >
                      <option value="2-stop" className="bg-[#1F2228] text-white">2-stop</option>
                      <option value="3-stop" className="bg-[#1F2228] text-white">3-stop</option>
                    </select>
                    <input
                      type="color"
                      value={hm.lowColor ?? '#4A2429'}
                      onChange={(e) => updateColumnHeatmap(col, { lowColor: e.target.value })}
                      title="Low color"
                      className="w-5 h-5 rounded cursor-pointer border border-white/20"
                    />
                    {hm.mode === '3-stop' && (
                      <input
                        type="color"
                        value={hm.midColor ?? '#5A4A1F'}
                        onChange={(e) => updateColumnHeatmap(col, { midColor: e.target.value })}
                        title="Mid color"
                        className="w-5 h-5 rounded cursor-pointer border border-white/20"
                      />
                    )}
                    <input
                      type="color"
                      value={hm.highColor ?? '#1F4D36'}
                      onChange={(e) => updateColumnHeatmap(col, { highColor: e.target.value })}
                      title="High color"
                      className="w-5 h-5 rounded cursor-pointer border border-white/20"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
