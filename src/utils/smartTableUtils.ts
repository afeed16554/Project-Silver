import type {
  ColumnHeatmapConfig,
  ConditionalRule,
  FooterAggregation,
  KpiStripItem,
  NumberFormatConfig,
  SmartTableBlock,
  SmartTableCellValue,
  SmartTableColumn,
  SmartTableData,
  SmartTableRow,
  StructuredBlock,
} from '../types';
import { interpolateHexColor, pickReadableTextColor } from './contrast';

export function makeBlockId(prefix = 'blk'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function toNumericValue(val: SmartTableCellValue | undefined): number | null {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return null;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const cleaned = val.replace(/[$,৳€£,\s%]/g, '').replace(/(kg|hrs|hr|pts|px)$/i, '');
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function computeColumnAggregation(
  rows: SmartTableRow[],
  column: Pick<SmartTableColumn, 'id' | 'type'>,
  aggregation: FooterAggregation,
): number | null {
  if (aggregation === 'none') return null;

  if (aggregation === 'count') {
    return rows.filter((r) => {
      const v = r.cells[column.id];
      return v !== null && v !== undefined && String(v).trim() !== '';
    }).length;
  }

  if (aggregation === 'checked_count') {
    return rows.filter((r) => r.cells[column.id] === true).length;
  }

  const nums = rows
    .map((r) => toNumericValue(r.cells[column.id]))
    .filter((n): n is number => n !== null);

  if (nums.length === 0) return null;

  switch (aggregation) {
    case 'sum':
      return nums.reduce((acc, n) => acc + n, 0);
    case 'avg':
      return nums.reduce((acc, n) => acc + n, 0) / nums.length;
    case 'min':
      return Math.min(...nums);
    case 'max':
      return Math.max(...nums);
    default:
      return null;
  }
}

export function formatSmartTableNumber(
  value: number | null | undefined,
  format?: NumberFormatConfig,
  globalSuppressZero = false,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const suppressZero = format?.suppressZero ?? globalSuppressZero;
  if (suppressZero && value === 0) return '';

  const decimals = Math.max(0, Math.min(6, Math.round(format?.decimals ?? 0)));
  const useSep = format?.thousandsSeparator ?? true;
  const style = format?.style ?? 'plain';
  const rawFormatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: useSep,
  });

  const prefix = format?.prefix ?? '';
  const suffix = format?.suffix ?? '';

  if (style === 'currency') {
    const sym = format?.currencySymbol ?? '$';
    const isNeg = value < 0;
    const absStr = Math.abs(value).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: useSep,
    });
    return `${prefix}${isNeg ? '-' : ''}${sym}${absStr}${suffix}`;
  }
  if (style === 'percent') {
    return `${prefix}${rawFormatted}%${suffix}`;
  }
  return `${prefix}${rawFormatted}${suffix}`;
}

export function computeProgressRatio(
  value: SmartTableCellValue | undefined,
  maxValue?: number,
): number | null {
  const num = toNumericValue(value);
  if (num === null) return null;
  const max = maxValue && maxValue > 0 ? maxValue : 100;
  return Math.max(0, Math.min(1, num / max));
}

export function evaluateConditionalRule(
  rule: ConditionalRule,
  cellValue: SmartTableCellValue | undefined,
): boolean {
  const { operator, value } = rule;
  switch (operator) {
    case 'is_checked':
      return cellValue === true;
    case 'is_empty':
      return cellValue === null || cellValue === undefined || String(cellValue).trim() === '';
    case 'contains': {
      const hay = String(cellValue ?? '').toLowerCase();
      const needle = String(value ?? '').toLowerCase();
      return needle.length > 0 && hay.includes(needle);
    }
    case 'eq': {
      const numA = toNumericValue(cellValue);
      const numB = toNumericValue(value as SmartTableCellValue);
      if (numA !== null && numB !== null) return numA === numB;
      return String(cellValue ?? '').trim().toLowerCase() === String(value ?? '').trim().toLowerCase();
    }
    case 'neq': {
      const numA = toNumericValue(cellValue);
      const numB = toNumericValue(value as SmartTableCellValue);
      if (numA !== null && numB !== null) return numA !== numB;
      return String(cellValue ?? '').trim().toLowerCase() !== String(value ?? '').trim().toLowerCase();
    }
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const numA = toNumericValue(cellValue);
      const numB = toNumericValue(value as SmartTableCellValue);
      if (numA === null || numB === null) return false;
      if (operator === 'gt') return numA > numB;
      if (operator === 'gte') return numA >= numB;
      if (operator === 'lt') return numA < numB;
      return numA <= numB;
    }
    default:
      return false;
  }
}

export function evaluateConditionalRules(
  rules: ConditionalRule[] | undefined,
  row: SmartTableRow,
  targetColumnId: string,
): { matchedCellRule: ConditionalRule | null; matchedRowRule: ConditionalRule | null } {
  if (!rules || rules.length === 0) {
    return { matchedCellRule: null, matchedRowRule: null };
  }
  let matchedCellRule: ConditionalRule | null = null;
  let matchedRowRule: ConditionalRule | null = null;
  for (const rule of rules) {
    const val = row.cells[rule.columnId];
    if (!evaluateConditionalRule(rule, val)) continue;
    if (rule.target === 'row' && !matchedRowRule) {
      matchedRowRule = rule;
    } else if (rule.target === 'cell' && rule.columnId === targetColumnId && !matchedCellRule) {
      matchedCellRule = rule;
    }
  }
  return { matchedCellRule, matchedRowRule };
}

export function getHeatmapStyleForCell(
  rows: SmartTableRow[],
  column: SmartTableColumn,
  cellValue: SmartTableCellValue | undefined,
  config?: ColumnHeatmapConfig,
): { backgroundColor: string; color: string } | null {
  if (!config || !config.enabled) return null;
  const num = toNumericValue(cellValue);
  if (num === null) return null;

  const nums = rows
    .map((r) => toNumericValue(r.cells[column.id]))
    .filter((n): n is number => n !== null);
  if (nums.length === 0) return null;

  const min = config.min !== undefined ? config.min : Math.min(...nums);
  const max = config.max !== undefined ? config.max : Math.max(...nums);
  const span = max - min;
  const t = span === 0 ? 0.5 : Math.max(0, Math.min(1, (num - min) / span));

  const low = config.lowColor ?? '#4A2429';
  const mid = config.midColor ?? '#5A4A1F';
  const high = config.highColor ?? '#1F4D36';

  const bg =
    config.mode === '3-stop'
      ? t < 0.5
        ? interpolateHexColor(low, mid, t * 2)
        : interpolateHexColor(mid, high, (t - 0.5) * 2)
      : interpolateHexColor(low, high, t);

  return {
    backgroundColor: bg,
    color: pickReadableTextColor(bg),
  };
}

export function getSortedRows(
  rows: SmartTableRow[],
  columns: SmartTableColumn[],
  sortBy?: SmartTableData['sortBy'],
): SmartTableRow[] {
  if (!sortBy) return rows;
  const col = columns.find((c) => c.id === sortBy.columnId);
  if (!col) return rows;
  const dir = sortBy.direction === 'desc' ? -1 : 1;

  return [...rows].sort((a, b) => {
    const va = a.cells[col.id];
    const vb = b.cells[col.id];
    if (col.type === 'number') {
      const na = toNumericValue(va);
      const nb = toNumericValue(vb);
      if (na === null && nb === null) return 0;
      if (na === null) return 1;
      if (nb === null) return -1;
      return (na - nb) * dir;
    }
    if (col.type === 'checkbox') {
      const ba = va === true ? 1 : 0;
      const bb = vb === true ? 1 : 0;
      return (ba - bb) * dir;
    }
    return String(va ?? '').localeCompare(String(vb ?? ''), undefined, { numeric: true }) * dir;
  });
}

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function smartTableToMarkdown(data: SmartTableData): string {
  const cols = data.columns.filter((c) => !c.hidden);
  if (cols.length === 0) return '';

  const lines: string[] = [];
  if (data.title?.trim()) {
    lines.push(`#### ${data.title.trim()}`);
    lines.push('');
  }

  lines.push(`| ${cols.map((c) => escapeMdCell(c.label)).join(' | ')} |`);
  lines.push(
    `| ${cols
      .map((c) => {
        const align = c.align ?? (c.type === 'number' ? 'right' : c.type === 'checkbox' ? 'center' : 'left');
        if (align === 'right') return '---:';
        if (align === 'center') return ':---:';
        return '---';
      })
      .join(' | ')} |`,
  );

  for (const row of data.rows) {
    const cells = cols.map((c) => {
      const raw = row.cells[c.id];
      if (c.type === 'checkbox') return raw === true ? '[x]' : '[ ]';
      if (c.type === 'number') {
        return escapeMdCell(formatSmartTableNumber(toNumericValue(raw), c.numberFormat, data.suppressZeros));
      }
      return escapeMdCell(String(raw ?? ''));
    });
    lines.push(`| ${cells.join(' | ')} |`);
  }

  if (data.showFooter && cols.some((c) => c.footerAggregation && c.footerAggregation !== 'none')) {
    const footerCells = cols.map((c) => {
      const agg = c.footerAggregation ?? 'none';
      if (agg === 'none') return '';
      const result = computeColumnAggregation(data.rows, c, agg);
      if (result === null) return '';
      const formatted =
        agg === 'count' || agg === 'checked_count'
          ? String(result)
          : formatSmartTableNumber(result, c.numberFormat, false);
      return `**${agg.replace('_', ' ')}: ${formatted}**`;
    });
    lines.push(`| ${footerCells.join(' | ')} |`);
  }

  return lines.join('\n');
}

export function markdownToSmartTable(markdown: string, title?: string): SmartTableData | null {
  const lines = markdown
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|'));
  if (lines.length < 2) return null;

  const parseRow = (line: string): string[] => {
    const stripped = line.replace(/^\|/, '').replace(/\|$/, '');
    return stripped
      .split(/(?<!\\)\|/)
      .map((cell) => cell.replace(/\\\|/g, '|').trim());
  };

  const headers = parseRow(lines[0]);
  const sep = parseRow(lines[1]);
  const isSeparator = sep.every((c) => /^:?-{2,}:?$/.test(c.trim()));
  const bodyLines = isSeparator ? lines.slice(2) : lines.slice(1);

  const columns: SmartTableColumn[] = headers.map((label, idx) => {
    const alignSpec = isSeparator ? sep[idx] ?? '' : '';
    const align: SmartTableColumn['align'] =
      alignSpec.startsWith(':') && alignSpec.endsWith(':')
        ? 'center'
        : alignSpec.endsWith(':')
          ? 'right'
          : 'left';
    const sampleVals = bodyLines.map((l) => parseRow(l)[idx] ?? '').filter(Boolean);
    const allCheckbox =
      sampleVals.length > 0 && sampleVals.every((v) => /^\[(x| )\]$/i.test(v));
    const allNumber =
      sampleVals.length > 0 && sampleVals.every((v) => toNumericValue(v) !== null);
    const type: SmartTableColumn['type'] = allCheckbox
      ? 'checkbox'
      : allNumber
        ? 'number'
        : 'text';
    return {
      id: `col-${idx + 1}`,
      label: label || `Column ${idx + 1}`,
      type,
      align: type === 'number' ? 'right' : align,
      footerAggregation: type === 'number' ? 'sum' : 'none',
    };
  });

  const rows: SmartTableRow[] = bodyLines.map((line, rIdx) => {
    const parts = parseRow(line);
    const cells: Record<string, SmartTableCellValue> = {};
    columns.forEach((col, cIdx) => {
      const raw = parts[cIdx] ?? '';
      if (col.type === 'checkbox') {
        cells[col.id] = /^\[x\]$/i.test(raw);
      } else if (col.type === 'number') {
        cells[col.id] = toNumericValue(raw);
      } else {
        cells[col.id] = raw;
      }
    });
    return { id: `row-${rIdx + 1}`, cells };
  });

  return {
    title,
    columns,
    rows,
    cardFramed: true,
    zebraRows: true,
    showGridlines: true,
    showFooter: columns.some((c) => c.type === 'number'),
  };
}

export function smartTableToJson(data: SmartTableData): string {
  return JSON.stringify(data, null, 2);
}

/**
 * Non-destructively converts an existing HTML `<table>` string/element into a SmartTableData object.
 */
export function convertHtmlTableToSmartTable(html: string): SmartTableData | null {
  const rowMatches = html.match(/<tr[\s\S]*?<\/tr>/gi);
  if (!rowMatches || rowMatches.length === 0) return null;

  const stripCellText = (cellHtml: string): string =>
    cellHtml
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .trim();

  const parsedRows = rowMatches.map((rowHtml) => {
    const cellMatches = rowHtml.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) ?? [];
    return cellMatches.map(stripCellText);
  });

  const maxCols = Math.max(1, ...parsedRows.map((r) => r.length));
  const headerRow = parsedRows[0] ?? [];
  const dataRows = parsedRows.slice(1);

  const columns: SmartTableColumn[] = Array.from({ length: maxCols }, (_, idx) => {
    const sample = dataRows.map((r) => r[idx] ?? '').filter(Boolean);
    const allNum = sample.length > 0 && sample.every((v) => toNumericValue(v) !== null);
    return {
      id: `col-${idx + 1}`,
      label: headerRow[idx] || `Column ${idx + 1}`,
      type: allNum ? 'number' : 'text',
      align: allNum ? 'right' : 'left',
      footerAggregation: allNum ? 'sum' : 'none',
    };
  });

  const rows: SmartTableRow[] = dataRows.map((r, rIdx) => {
    const cells: Record<string, SmartTableCellValue> = {};
    columns.forEach((col, cIdx) => {
      const raw = r[cIdx] ?? '';
      cells[col.id] = col.type === 'number' ? toNumericValue(raw) : raw;
    });
    return { id: makeBlockId(`r${rIdx}`), cells };
  });

  return {
    title: 'Imported Table',
    columns,
    rows,
    cardFramed: true,
    zebraRows: true,
    showGridlines: true,
    showFooter: columns.some((c) => c.type === 'number'),
  };
}

/**
 * Resolves live display value and alert tone for a KPI item, optionally bound
 * to a Smart Table block's column aggregation.
 */
export function resolveKpiItemDisplay(
  item: KpiStripItem,
  allBlocks: StructuredBlock[],
): {
  displayValue: string;
  numericValue: number | null;
  progressRatio: number | null;
  effectiveTone: NonNullable<KpiStripItem['tone']>;
  isBound: boolean;
  boundLabel?: string;
} {
  let numericValue: number | null =
    typeof item.current === 'number' ? item.current : toNumericValue(item.value);
  let displayValue = `${item.prefix ?? ''}${item.value}${item.suffix ?? ''}`;
  let isBound = false;
  let boundLabel: string | undefined;

  if (item.binding) {
    const tableBlock = allBlocks.find(
      (b): b is SmartTableBlock => b.type === 'smart_table' && b.id === item.binding!.tableBlockId,
    );
    const col = tableBlock?.data.columns.find((c) => c.id === item.binding!.columnId);
    if (tableBlock && col) {
      isBound = true;
      boundLabel = `${col.label} (${item.binding.aggregation.replace('_', ' ')})`;
      const aggVal = computeColumnAggregation(
        tableBlock.data.rows,
        col,
        item.binding.aggregation,
      );
      numericValue = aggVal;
      if (aggVal === null) {
        displayValue = '—';
      } else if (
        item.binding.aggregation === 'count' ||
        item.binding.aggregation === 'checked_count'
      ) {
        displayValue = `${item.prefix ?? ''}${aggVal}${item.suffix ?? ''}`;
      } else {
        const formatted = formatSmartTableNumber(aggVal, col.numberFormat, false);
        displayValue = `${item.prefix ?? ''}${formatted}${item.suffix ?? ''}`;
      }
    }
  }

  let effectiveTone: NonNullable<KpiStripItem['tone']> = item.tone ?? 'neutral';
  if (item.alertThreshold && numericValue !== null) {
    const { operator, value, tone } = item.alertThreshold;
    const hit =
      (operator === 'lt' && numericValue < value) ||
      (operator === 'lte' && numericValue <= value) ||
      (operator === 'gt' && numericValue > value) ||
      (operator === 'gte' && numericValue >= value);
    if (hit) effectiveTone = tone;
  }

  const progressRatio =
    typeof item.target === 'number' && item.target > 0 && numericValue !== null
      ? Math.max(0, Math.min(1, numericValue / item.target))
      : null;

  return {
    displayValue,
    numericValue,
    progressRatio,
    effectiveTone,
    isBound,
    boundLabel,
  };
}
