import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckSquare,
  Download,
  Eye,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  ColumnType,
  FooterAggregation,
  SmartTableBlock as SmartTableBlockData,
  SmartTableCellValue,
  SmartTableColumn,
  SmartTableData,
} from '../../types';
import {
  computeColumnAggregation,
  computeProgressRatio,
  evaluateConditionalRules,
  formatSmartTableNumber,
  getHeatmapStyleForCell,
  getSortedRows,
  makeBlockId,
  smartTableToMarkdown,
  toNumericValue,
} from '../../utils/smartTableUtils';
import { ConditionalRulesPopover } from './ConditionalRulesPopover';

interface SmartTableBlockProps {
  block: SmartTableBlockData;
  onChange: (next: SmartTableBlockData) => void;
}

const TONE_PILL_STYLES: Record<string, { bg: string; color: string }> = {
  success: { bg: 'rgba(52,211,153,0.18)', color: '#34D399' },
  warning: { bg: 'rgba(251,191,36,0.18)', color: '#FBBF24' },
  danger: { bg: 'rgba(248,113,113,0.18)', color: '#F87171' },
  info: { bg: 'rgba(96,165,250,0.18)', color: '#60A5FA' },
  accent: { bg: 'rgba(142,168,255,0.20)', color: '#8EA8FF' },
  neutral: { bg: 'rgba(148,163,184,0.16)', color: '#CBD5E1' },
};

const AGG_OPTIONS: Array<{ id: FooterAggregation; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'sum', label: 'Sum' },
  { id: 'avg', label: 'Avg' },
  { id: 'count', label: 'Count' },
  { id: 'checked_count', label: 'Checked' },
  { id: 'min', label: 'Min' },
  { id: 'max', label: 'Max' },
];

const CURRENCY_PRESETS = [
  { label: 'Plain', style: 'plain' as const, currencySymbol: undefined, suffix: undefined },
  { label: '$ USD', style: 'currency' as const, currencySymbol: '$', suffix: undefined },
  { label: '৳ BDT', style: 'currency' as const, currencySymbol: '৳', suffix: undefined },
  { label: '%', style: 'percent' as const, currencySymbol: undefined, suffix: undefined },
  { label: 'kg', style: 'plain' as const, currencySymbol: undefined, suffix: ' kg' },
  { label: 'hrs', style: 'plain' as const, currencySymbol: undefined, suffix: ' hrs' },
];

export function SmartTableBlock({ block, onChange }: SmartTableBlockProps) {
  const { data } = block;
  const [cleanView, setCleanView] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hasRightShadow, setHasRightShadow] = useState(false);
  const [hasLeftShadow, setHasLeftShadow] = useState(false);

  const visibleCols = data.columns.filter((c) => !c.hidden);
  const sortedRows = getSortedRows(data.rows, data.columns, data.sortBy);
  const cardFramed = data.cardFramed ?? true;
  const zebraRows = data.zebraRows ?? true;
  const showGridlines = data.showGridlines ?? true;

  const updateData = (patch: Partial<SmartTableData>) => {
    onChange({ ...block, data: { ...data, ...patch } });
  };

  const updateCell = (rowId: string, colId: string, value: SmartTableCellValue) => {
    updateData({
      rows: data.rows.map((r) =>
        r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: value } } : r,
      ),
    });
  };

  const addRow = () => {
    const cells: Record<string, SmartTableCellValue> = {};
    data.columns.forEach((c) => {
      cells[c.id] = c.type === 'checkbox' ? false : c.type === 'number' ? null : '';
    });
    updateData({ rows: [...data.rows, { id: makeBlockId('row'), cells }] });
  };

  const deleteRow = (rowId: string) => {
    updateData({ rows: data.rows.filter((r) => r.id !== rowId) });
  };

  const moveRow = (rowId: string, delta: -1 | 1) => {
    const idx = data.rows.findIndex((r) => r.id === rowId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= data.rows.length) return;
    const next = [...data.rows];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    updateData({ sortBy: undefined, rows: next });
  };

  const addColumn = () => {
    const id = makeBlockId('col');
    const col: SmartTableColumn = {
      id,
      label: `Column ${data.columns.length + 1}`,
      type: 'text',
      align: 'left',
      footerAggregation: 'none',
    };
    updateData({ columns: [...data.columns, col] });
    setEditingColId(id);
  };

  const updateColumn = (colId: string, patch: Partial<SmartTableColumn>) => {
    updateData({
      columns: data.columns.map((c) => (c.id === colId ? { ...c, ...patch } : c)),
    });
  };

  const deleteColumn = (colId: string) => {
    if (data.columns.length <= 1) return;
    updateData({
      columns: data.columns.filter((c) => c.id !== colId),
      conditionalRules: data.conditionalRules?.filter((r) => r.columnId !== colId),
    });
    if (editingColId === colId) setEditingColId(null);
  };

  const toggleSort = (colId: string) => {
    const prev = data.sortBy;
    if (prev && prev.columnId === colId) {
      if (prev.direction === 'asc') {
        updateData({ sortBy: { columnId: colId, direction: 'desc' } });
      } else {
        updateData({ sortBy: undefined });
      }
    } else {
      updateData({ sortBy: { columnId: colId, direction: 'asc' } });
    }
  };

  const handleCopyMarkdown = async () => {
    const md = smartTableToMarkdown(data);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1500);
    } catch {
      // clipboard blocked
    }
  };

  const handleScrollShadows = () => {
    const el = scrollRef.current;
    if (!el) return;
    setHasLeftShadow(el.scrollLeft > 4);
    setHasRightShadow(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  const editingCol = data.columns.find((c) => c.id === editingColId) ?? null;

  return (
    <div
      className={`${
        cardFramed
          ? 'rounded-2xl border shadow-sm overflow-hidden'
          : 'rounded-lg overflow-hidden'
      }`}
      style={{
        backgroundColor: 'var(--note-page-bg)',
        borderColor: 'var(--note-border)',
        color: 'var(--note-text)',
      }}
    >
      {/* Header toolbar */}
      <div
        className="flex items-center justify-between gap-2 px-3 py-2 flex-wrap border-b"
        style={{
          backgroundColor: 'var(--note-surface-bg)',
          borderColor: 'var(--note-border)',
        }}
      >
        <input
          type="text"
          value={data.title ?? ''}
          onChange={(e) => updateData({ title: e.target.value })}
          placeholder="Smart Table"
          aria-label="Smart table title"
          className="bg-transparent text-sm font-bold focus:outline-none min-w-[120px] flex-1"
          style={{ color: 'var(--note-heading-color)' }}
        />

        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setCleanView((v) => !v)}
            title={cleanView ? 'Switch to edit view' : 'Switch to clean card view'}
            aria-label={cleanView ? 'Switch to edit view' : 'Switch to clean card view'}
            className={`h-7 px-2 rounded-lg text-[11px] font-medium border flex items-center gap-1 smooth-press ${
              cleanView ? 'bg-ink-blue/20 text-ink-blue border-ink-blue/40' : 'opacity-80 hover:opacity-100'
            }`}
            style={cleanView ? undefined : { borderColor: 'var(--note-border)' }}
          >
            <Eye className="w-3 h-3" />
            {cleanView ? 'Clean' : 'Card View'}
          </button>

          {!cleanView && (
            <>
              <button
                type="button"
                onClick={() => setShowRules((v) => !v)}
                aria-label="Conditional rules and heatmaps"
                className={`h-7 px-2 rounded-lg text-[11px] font-medium border flex items-center gap-1 smooth-press ${
                  showRules ? 'bg-ink-blue/20 text-ink-blue border-ink-blue/40' : 'opacity-80 hover:opacity-100'
                }`}
                style={showRules ? undefined : { borderColor: 'var(--note-border)' }}
              >
                <Sparkles className="w-3 h-3" />
                Rules
              </button>
              <button
                type="button"
                onClick={addColumn}
                aria-label="Add column"
                className="h-7 px-2 rounded-lg text-[11px] font-medium border flex items-center gap-1 opacity-85 hover:opacity-100 smooth-press"
                style={{ borderColor: 'var(--note-border)' }}
              >
                <Plus className="w-3 h-3" />
                Col
              </button>
              <button
                type="button"
                onClick={() =>
                  updateData({
                    suppressZeros: !data.suppressZeros,
                  })
                }
                title="Hide zero values"
                aria-label="Toggle zero suppression"
                className={`h-7 px-2 rounded-lg text-[11px] font-mono border smooth-press ${
                  data.suppressZeros ? 'bg-ink-blue/20 text-ink-blue border-ink-blue/40' : 'opacity-75 hover:opacity-100'
                }`}
                style={data.suppressZeros ? undefined : { borderColor: 'var(--note-border)' }}
              >
                0→∅
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleCopyMarkdown}
            title="Copy table as Markdown"
            aria-label="Copy table as Markdown"
            className="h-7 px-2 rounded-lg text-[11px] border flex items-center gap-1 opacity-80 hover:opacity-100 smooth-press"
            style={{ borderColor: 'var(--note-border)' }}
          >
            <Download className="w-3 h-3" />
            {copiedMd ? 'Copied' : 'MD'}
          </button>
        </div>
      </div>

      {/* Column settings drawer */}
      {!cleanView && editingCol && (
        <div
          className="px-3 py-2 border-b flex flex-wrap items-center gap-2 text-[11px]"
          style={{
            backgroundColor: 'var(--note-surface-bg)',
            borderColor: 'var(--note-border)',
          }}
        >
          <span className="font-semibold flex items-center gap-1 opacity-80">
            <SlidersHorizontal className="w-3 h-3" />
            Column:
          </span>
          <input
            type="text"
            value={editingCol.label}
            onChange={(e) => updateColumn(editingCol.id, { label: e.target.value })}
            aria-label="Column label"
            className="w-28 rounded-md px-2 py-1 bg-black/15 border border-current/15 focus:outline-none"
          />
          <select
            value={editingCol.type}
            onChange={(e) => {
              const type = e.target.value as ColumnType;
              updateColumn(editingCol.id, {
                type,
                align: type === 'number' ? 'right' : type === 'checkbox' ? 'center' : 'left',
                footerAggregation: type === 'number' ? 'sum' : type === 'checkbox' ? 'checked_count' : 'none',
                options: type === 'dropdown' ? editingCol.options ?? ['Todo', 'In Progress', 'Done'] : editingCol.options,
              });
            }}
            aria-label="Column type"
            className="rounded-md px-2 py-1 bg-black/15 border border-current/15 focus:outline-none"
          >
            <option value="text" className="bg-[#1F2228] text-white">Text</option>
            <option value="number" className="bg-[#1F2228] text-white">Number</option>
            <option value="checkbox" className="bg-[#1F2228] text-white">Checkbox</option>
            <option value="dropdown" className="bg-[#1F2228] text-white">Dropdown</option>
            <option value="date" className="bg-[#1F2228] text-white">Date</option>
            <option value="person" className="bg-[#1F2228] text-white">Person</option>
          </select>

          {editingCol.type === 'number' && (
            <>
              <select
                value={
                  CURRENCY_PRESETS.find(
                    (p) =>
                      p.style === (editingCol.numberFormat?.style ?? 'plain') &&
                      p.currencySymbol === editingCol.numberFormat?.currencySymbol &&
                      p.suffix === editingCol.numberFormat?.suffix,
                  )?.label ?? 'Plain'
                }
                onChange={(e) => {
                  const found = CURRENCY_PRESETS.find((p) => p.label === e.target.value);
                  if (!found) return;
                  updateColumn(editingCol.id, {
                    numberFormat: {
                      ...(editingCol.numberFormat ?? { decimals: 0 }),
                      style: found.style,
                      currencySymbol: found.currencySymbol,
                      suffix: found.suffix,
                      decimals: found.style === 'currency' ? 2 : editingCol.numberFormat?.decimals ?? 0,
                      thousandsSeparator: true,
                    },
                  });
                }}
                aria-label="Number format preset"
                className="rounded-md px-2 py-1 bg-black/15 border border-current/15 focus:outline-none"
              >
                {CURRENCY_PRESETS.map((p) => (
                  <option key={p.label} value={p.label} className="bg-[#1F2228] text-white">
                    {p.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingCol.progressBar)}
                  onChange={(e) => updateColumn(editingCol.id, { progressBar: e.target.checked })}
                  className="accent-[#8EA8FF]"
                />
                Bar
              </label>
            </>
          )}

          {editingCol.type === 'dropdown' && (
            <input
              type="text"
              value={(editingCol.options ?? []).join(', ')}
              onChange={(e) =>
                updateColumn(editingCol.id, {
                  options: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="opt1, opt2..."
              aria-label="Dropdown options comma separated"
              className="w-36 rounded-md px-2 py-1 bg-black/15 border border-current/15 focus:outline-none"
            />
          )}

          <select
            value={editingCol.footerAggregation ?? 'none'}
            onChange={(e) =>
              updateColumn(editingCol.id, { footerAggregation: e.target.value as FooterAggregation })
            }
            aria-label="Footer summary aggregation"
            className="rounded-md px-2 py-1 bg-black/15 border border-current/15 focus:outline-none"
          >
            {AGG_OPTIONS.map((a) => (
              <option key={a.id} value={a.id} className="bg-[#1F2228] text-white">
                Footer: {a.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={data.columns.length <= 1}
            onClick={() => deleteColumn(editingCol.id)}
            className="ml-auto px-2 py-1 rounded-md text-red-400 hover:bg-red-500/15 disabled:opacity-30 flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            Delete col
          </button>
          <button
            type="button"
            onClick={() => setEditingColId(null)}
            className="px-2 py-1 rounded-md border border-current/20 hover:bg-black/15"
          >
            Done
          </button>
        </div>
      )}

      {/* Conditional rules editor */}
      {!cleanView && showRules && (
        <div className="px-3 pb-2">
          <ConditionalRulesPopover
            open={showRules}
            data={data}
            onChange={(next) => updateData(next)}
            onClose={() => setShowRules(false)}
          />
        </div>
      )}

      {/* Scrollable table with subtle edge shadows for mobile */}
      <div className="relative">
        {hasLeftShadow && (
          <div className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/25 to-transparent z-10" />
        )}
        {hasRightShadow && (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-4 bg-gradient-to-l from-black/25 to-transparent z-10" />
        )}
        <div
          ref={scrollRef}
          onScroll={handleScrollShadows}
          className="overflow-x-auto max-w-full"
        >
          <table className="w-full border-collapse text-xs sm:text-[13px]">
            <thead
              className="sticky top-0 z-[5]"
              style={{ backgroundColor: 'var(--note-surface-bg)' }}
            >
              <tr>
                {visibleCols.map((col) => {
                  const alignClass =
                    col.align === 'right' || (!col.align && col.type === 'number')
                      ? 'text-right'
                      : col.align === 'center' || (!col.align && col.type === 'checkbox')
                        ? 'text-center'
                        : 'text-left';
                  const sorted = data.sortBy?.columnId === col.id;
                  return (
                    <th
                      key={col.id}
                      className={`px-3 py-2 font-semibold whitespace-nowrap border-b ${alignClass} ${
                        showGridlines ? 'border-r last:border-r-0' : ''
                      }`}
                      style={{
                        borderColor: 'var(--note-border)',
                        color: 'var(--note-heading-color)',
                      }}
                    >
                      <div className={`inline-flex items-center gap-1 ${col.align === 'right' ? 'flex-row-reverse' : ''}`}>
                        <button
                          type="button"
                          onClick={() => toggleSort(col.id)}
                          className="hover:underline inline-flex items-center gap-1"
                        >
                          {col.label}
                          <ArrowUpDown
                            className={`w-3 h-3 ${sorted ? 'opacity-100' : 'opacity-35'}`}
                            style={sorted ? { color: 'var(--note-accent)' } : undefined}
                          />
                        </button>
                        {!cleanView && (
                          <button
                            type="button"
                            onClick={() => setEditingColId(editingColId === col.id ? null : col.id)}
                            aria-label={`Configure ${col.label} column`}
                            className="p-0.5 rounded opacity-45 hover:opacity-100"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </th>
                  );
                })}
                {!cleanView && (
                  <th
                    className="w-16 px-2 py-2 border-b text-right"
                    style={{ borderColor: 'var(--note-border)' }}
                  />
                )}
              </tr>
            </thead>

            <tbody>
              {sortedRows.map((row, rowIdx) => {
                const { matchedRowRule } = evaluateConditionalRules(data.conditionalRules, row, '');
                const rowToneStyle = matchedRowRule
                  ? TONE_PILL_STYLES[matchedRowRule.tone] ?? null
                  : null;
                const baseRowBg = rowToneStyle
                  ? rowToneStyle.bg
                  : zebraRows && rowIdx % 2 === 1
                    ? 'rgba(127,127,127,0.06)'
                    : 'transparent';
                return (
                  <tr
                    key={row.id}
                    className="group"
                    style={{ backgroundColor: baseRowBg }}
                  >
                    {visibleCols.map((col) => {
                      const raw = row.cells[col.id];
                      const { matchedCellRule } = evaluateConditionalRules(
                        data.conditionalRules,
                        row,
                        col.id,
                      );
                      const cellTone = matchedCellRule
                        ? TONE_PILL_STYLES[matchedCellRule.tone] ?? null
                        : null;
                      const heatmap =
                        col.type === 'number'
                          ? getHeatmapStyleForCell(data.rows, col, raw, col.heatmap)
                          : null;
                      const alignClass =
                        col.align === 'right' || (!col.align && col.type === 'number')
                          ? 'text-right'
                          : col.align === 'center' || (!col.align && col.type === 'checkbox')
                            ? 'text-center'
                            : 'text-left';
                      const numVal = toNumericValue(raw);
                      const ratio = col.progressBar
                        ? computeProgressRatio(raw, col.maxValue)
                        : null;

                      return (
                        <td
                          key={col.id}
                          className={`px-3 py-1.5 border-b align-middle ${alignClass} ${
                            col.type === 'number' ? 'tabular-nums font-mono' : ''
                          } ${showGridlines ? 'border-r last:border-r-0' : ''}`}
                          style={{
                            borderColor: 'var(--note-border)',
                            backgroundColor: heatmap?.backgroundColor ?? undefined,
                            color: heatmap?.color ?? undefined,
                          }}
                        >
                          {col.type === 'checkbox' ? (
                            <button
                              type="button"
                              disabled={cleanView}
                              onClick={() => updateCell(row.id, col.id, raw !== true)}
                              aria-label={`${col.label} row ${rowIdx + 1}`}
                              className="inline-flex items-center justify-center smooth-press"
                              style={{ color: raw === true ? 'var(--note-accent)' : 'var(--note-muted)' }}
                            >
                              {raw === true ? (
                                <CheckSquare className="w-4 h-4" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          ) : col.type === 'dropdown' ? (
                            cleanView ? (
                              <span
                                className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold"
                                style={
                                  cellTone ?? {
                                    backgroundColor: 'rgba(127,127,127,0.14)',
                                    color: 'var(--note-text)',
                                  }
                                }
                              >
                                {String(raw ?? '—')}
                              </span>
                            ) : (
                              <select
                                value={String(raw ?? '')}
                                onChange={(e) => updateCell(row.id, col.id, e.target.value)}
                                aria-label={`${col.label} row ${rowIdx + 1}`}
                                className="rounded-full px-2 py-0.5 text-[11px] font-semibold focus:outline-none max-w-[140px]"
                                style={
                                  cellTone ?? {
                                    backgroundColor: 'rgba(127,127,127,0.14)',
                                    color: 'var(--note-text)',
                                  }
                                }
                              >
                                <option value="" className="bg-[#1F2228] text-white">
                                  —
                                </option>
                                {(col.options ?? []).map((opt) => (
                                  <option key={opt} value={opt} className="bg-[#1F2228] text-white">
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            )
                          ) : col.type === 'number' ? (
                            <div className="flex flex-col items-end gap-0.5">
                              {cleanView ? (
                                <span
                                  className="px-1 rounded"
                                  style={cellTone ? { backgroundColor: cellTone.bg, color: cellTone.color } : undefined}
                                >
                                  {formatSmartTableNumber(numVal, col.numberFormat, data.suppressZeros)}
                                </span>
                              ) : (
                                <input
                                  type="number"
                                  step="any"
                                  value={numVal === null ? '' : numVal}
                                  onChange={(e) =>
                                    updateCell(
                                      row.id,
                                      col.id,
                                      e.target.value === '' ? null : Number(e.target.value),
                                    )
                                  }
                                  placeholder="0"
                                  aria-label={`${col.label} row ${rowIdx + 1}`}
                                  className="w-full min-w-[68px] text-right bg-transparent focus:outline-none tabular-nums"
                                  style={cellTone ? { color: cellTone.color } : undefined}
                                />
                              )}
                              {ratio !== null && (
                                <div className="w-full h-1 rounded-full bg-current/15 overflow-hidden">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.round(ratio * 100)}%`,
                                      backgroundColor: 'var(--note-accent)',
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                          ) : col.type === 'date' ? (
                            cleanView ? (
                              <span className="font-mono text-[11px] opacity-85">{String(raw ?? '')}</span>
                            ) : (
                              <input
                                type="date"
                                value={String(raw ?? '')}
                                onChange={(e) => updateCell(row.id, col.id, e.target.value)}
                                aria-label={`${col.label} row ${rowIdx + 1}`}
                                className="bg-transparent font-mono text-[11px] focus:outline-none"
                              />
                            )
                          ) : cleanView ? (
                            <span
                              className={cellTone ? 'px-1.5 py-0.5 rounded-full text-[11px] font-semibold' : ''}
                              style={cellTone ? { backgroundColor: cellTone.bg, color: cellTone.color } : undefined}
                            >
                              {String(raw ?? '')}
                            </span>
                          ) : (
                            <input
                              type="text"
                              value={String(raw ?? '')}
                              onChange={(e) => updateCell(row.id, col.id, e.target.value)}
                              placeholder={col.type === 'person' ? '@name' : '...'}
                              aria-label={`${col.label} row ${rowIdx + 1}`}
                              className="w-full min-w-[84px] bg-transparent focus:outline-none placeholder:opacity-35"
                              style={cellTone ? { color: cellTone.color } : undefined}
                            />
                          )}
                        </td>
                      );
                    })}
                    {!cleanView && (
                      <td
                        className="px-1.5 py-1 border-b text-right whitespace-nowrap"
                        style={{ borderColor: 'var(--note-border)' }}
                      >
                        <div className="inline-flex items-center gap-0.5 opacity-60 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => moveRow(row.id, -1)}
                            aria-label="Move row up"
                            className="p-0.5 rounded hover:bg-black/15"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveRow(row.id, 1)}
                            aria-label="Move row down"
                            className="p-0.5 rounded hover:bg-black/15"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteRow(row.id)}
                            aria-label="Delete row"
                            className="p-0.5 rounded hover:bg-black/15 hover:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>

            {(data.showFooter ?? true) &&
              visibleCols.some((c) => c.footerAggregation && c.footerAggregation !== 'none') && (
                <tfoot>
                  <tr style={{ backgroundColor: 'var(--note-surface-bg)' }}>
                    {visibleCols.map((col) => {
                      const agg = col.footerAggregation ?? 'none';
                      const val =
                        agg === 'none'
                          ? null
                          : computeColumnAggregation(data.rows, col, agg);
                      const alignClass =
                        col.align === 'right' || (!col.align && col.type === 'number')
                          ? 'text-right'
                          : col.align === 'center' || (!col.align && col.type === 'checkbox')
                            ? 'text-center'
                            : 'text-left';
                      const formatted =
                        val === null
                          ? ''
                          : agg === 'count' || agg === 'checked_count'
                            ? String(val)
                            : formatSmartTableNumber(val, col.numberFormat, false);
                      return (
                        <td
                          key={col.id}
                          className={`px-3 py-2 text-[11.5px] font-semibold tabular-nums font-mono ${alignClass}`}
                          style={{ color: 'var(--note-heading-color)' }}
                        >
                          {agg !== 'none' && val !== null ? (
                            <span className="inline-flex items-baseline gap-1">
                              <span className="opacity-55 font-sans uppercase text-[9.5px] tracking-wider">
                                {agg.replace('_', ' ')}
                              </span>
                              <span>{formatted}</span>
                            </span>
                          ) : null}
                        </td>
                      );
                    })}
                    {!cleanView && <td />}
                  </tr>
                </tfoot>
              )}
          </table>
        </div>
      </div>

      {/* Bottom add row + framing toggle */}
      {!cleanView && (
        <div
          className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]"
          style={{ backgroundColor: 'var(--note-surface-bg)' }}
        >
          <button
            type="button"
            onClick={addRow}
            className="font-semibold flex items-center gap-1 smooth-press hover:opacity-100 opacity-85"
            style={{ color: 'var(--note-accent)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            Add row
          </button>
          <div className="flex items-center gap-3 opacity-75">
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={cardFramed}
                onChange={(e) => updateData({ cardFramed: e.target.checked })}
                className="accent-[#8EA8FF]"
              />
              Frame
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={zebraRows}
                onChange={(e) => updateData({ zebraRows: e.target.checked })}
                className="accent-[#8EA8FF]"
              />
              Zebra
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={showGridlines}
                onChange={(e) => updateData({ showGridlines: e.target.checked })}
                className="accent-[#8EA8FF]"
              />
              Grid
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
