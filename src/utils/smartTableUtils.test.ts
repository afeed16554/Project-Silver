import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeColumnAggregation,
  computeProgressRatio,
  convertHtmlTableToSmartTable,
  evaluateConditionalRules,
  formatSmartTableNumber,
  getHeatmapStyleForCell,
  getSortedRows,
  markdownToSmartTable,
  resolveKpiItemDisplay,
  smartTableToMarkdown,
} from './smartTableUtils';
import type { SmartTableBlock, SmartTableData } from '../types';

const sampleTable: SmartTableData = {
  title: 'Sprint Budget',
  showFooter: true,
  columns: [
    { id: 'item', label: 'Item', type: 'text' },
    {
      id: 'cost',
      label: 'Cost',
      type: 'number',
      footerAggregation: 'sum',
      numberFormat: { style: 'currency', currencySymbol: '$', decimals: 2, thousandsSeparator: true },
      heatmap: { enabled: true, mode: '3-stop', lowColor: '#4A2429', midColor: '#5A4A1F', highColor: '#1F4D36' },
    },
    { id: 'done', label: 'Done', type: 'checkbox', footerAggregation: 'checked_count' },
    { id: 'status', label: 'Status', type: 'dropdown', options: ['Todo', 'Done', 'Blocked'] },
  ],
  rows: [
    { id: 'r1', cells: { item: 'UI', cost: 100, done: true, status: 'Done' } },
    { id: 'r2', cells: { item: 'API', cost: 250.5, done: false, status: 'Blocked' } },
    { id: 'r3', cells: { item: 'QA', cost: 0, done: true, status: 'Todo' } },
  ],
  conditionalRules: [
    { id: 'rule1', columnId: 'status', operator: 'eq', value: 'Done', tone: 'success', target: 'cell' },
    { id: 'rule2', columnId: 'status', operator: 'eq', value: 'Blocked', tone: 'danger', target: 'row' },
  ],
};

test('computeColumnAggregation calculates sum, avg, count, checked_count, min, max', () => {
  assert.equal(computeColumnAggregation(sampleTable.rows, sampleTable.columns[1], 'sum'), 350.5);
  assert.ok(Math.abs((computeColumnAggregation(sampleTable.rows, sampleTable.columns[1], 'avg') ?? 0) - 116.8333) < 0.01);
  assert.equal(computeColumnAggregation(sampleTable.rows, sampleTable.columns[0], 'count'), 3);
  assert.equal(computeColumnAggregation(sampleTable.rows, sampleTable.columns[2], 'checked_count'), 2);
  assert.equal(computeColumnAggregation(sampleTable.rows, sampleTable.columns[1], 'min'), 0);
  assert.equal(computeColumnAggregation(sampleTable.rows, sampleTable.columns[1], 'max'), 250.5);
});

test('formatSmartTableNumber formats currencies, percent, units, and suppresses zeros', () => {
  assert.equal(formatSmartTableNumber(1234.5, { style: 'currency', currencySymbol: '$', decimals: 2 }), '$1,234.50');
  assert.equal(formatSmartTableNumber(500, { style: 'currency', currencySymbol: '৳', decimals: 0 }), '৳500');
  assert.equal(formatSmartTableNumber(82.4, { style: 'percent', decimals: 1 }), '82.4%');
  assert.equal(formatSmartTableNumber(12.5, { style: 'plain', decimals: 1, suffix: ' hrs' }), '12.5 hrs');
  assert.equal(formatSmartTableNumber(0, { style: 'plain', decimals: 0, suppressZero: true }), '');
});

test('computeProgressRatio clamps ratio between 0 and 1', () => {
  assert.equal(computeProgressRatio(50, 100), 0.5);
  assert.equal(computeProgressRatio(180, 100), 1);
  assert.equal(computeProgressRatio(-10, 100), 0);
  assert.equal(computeProgressRatio('invalid', 100), null);
});

test('evaluateConditionalRules matches cell and row targets', () => {
  const r1 = evaluateConditionalRules(sampleTable.conditionalRules, sampleTable.rows[0], 'status');
  assert.equal(r1.matchedCellRule?.tone, 'success');
  assert.equal(r1.matchedRowRule, null);

  const r2 = evaluateConditionalRules(sampleTable.conditionalRules, sampleTable.rows[1], 'item');
  assert.equal(r2.matchedCellRule, null);
  assert.equal(r2.matchedRowRule?.tone, 'danger');
});

test('getHeatmapStyleForCell interpolates 3-stop scale with readable text color', () => {
  const low = getHeatmapStyleForCell(sampleTable.rows, sampleTable.columns[1], 0, sampleTable.columns[1].heatmap);
  const high = getHeatmapStyleForCell(sampleTable.rows, sampleTable.columns[1], 250.5, sampleTable.columns[1].heatmap);
  assert.ok(low && low.backgroundColor.startsWith('#'));
  assert.ok(high && high.backgroundColor.startsWith('#'));
  assert.notEqual(low.backgroundColor, high.backgroundColor);
});

test('Markdown round-trip and HTML table conversion preserve schema and values', () => {
  const md = smartTableToMarkdown(sampleTable);
  assert.match(md, /\| Item \| Cost \| Done \| Status \|/);
  assert.match(md, /sum: \$350\.50/);

  const bodyOnlyMd = md
    .split('\n')
    .filter((line) => !line.includes('**sum:'))
    .join('\n');
  const parsed = markdownToSmartTable(bodyOnlyMd, 'Parsed');
  assert.ok(parsed);
  assert.equal(parsed.columns.length, 4);
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.columns[2].type, 'checkbox');
  assert.equal(parsed.rows[0].cells[parsed.columns[2].id], true);

  const html = '<table><tr><th>Task</th><th>Hours</th></tr><tr><td>Build</td><td>4</td></tr><tr><td>Test</td><td>2</td></tr></table>';
  const converted = convertHtmlTableToSmartTable(html);
  assert.ok(converted);
  assert.equal(converted.columns[1].type, 'number');
  assert.equal(converted.rows.length, 2);
});

test('resolveKpiItemDisplay computes live bindings and threshold alert tones', () => {
  const tblBlock: SmartTableBlock = { id: 'tbl-1', type: 'smart_table', data: sampleTable };
  const resolved = resolveKpiItemDisplay(
    {
      id: 'k1',
      label: 'Total Cost',
      value: '0',
      target: 500,
      tone: 'neutral',
      binding: { tableBlockId: 'tbl-1', columnId: 'cost', aggregation: 'sum' },
      alertThreshold: { operator: 'gt', value: 300, tone: 'warning' },
    },
    [tblBlock],
  );
  assert.equal(resolved.isBound, true);
  assert.equal(resolved.displayValue, '$350.50');
  assert.equal(resolved.effectiveTone, 'warning');
  assert.ok(resolved.progressRatio && Math.abs(resolved.progressRatio - 0.701) < 0.01);
});

test('getSortedRows orders numeric values properly in asc and desc', () => {
  const asc = getSortedRows(sampleTable.rows, sampleTable.columns, { columnId: 'cost', direction: 'asc' });
  assert.equal(asc[0].id, 'r3');
  assert.equal(asc[2].id, 'r2');

  const desc = getSortedRows(sampleTable.rows, sampleTable.columns, { columnId: 'cost', direction: 'desc' });
  assert.equal(desc[0].id, 'r2');
});
