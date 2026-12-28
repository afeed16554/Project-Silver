import type {
  BadgeRowBlock,
  CalloutBlock,
  ChecklistBlock,
  DecisionLogBlock,
  DiagramEmbedBlock,
  DividerBlock,
  KpiStripBlock,
  SmartTableBlock,
  StructuredBlock,
} from '../types';
import { makeBlockId, smartTableToMarkdown } from './smartTableUtils';

export function createDefaultBlock(type: StructuredBlock['type']): StructuredBlock {
  switch (type) {
    case 'callout':
      return {
        id: makeBlockId('callout'),
        type: 'callout',
        tone: 'info',
        title: 'Key Note',
        body: 'Write an important takeaway, formula, or reminder here.',
      } satisfies CalloutBlock;

    case 'decision_log':
      return {
        id: makeBlockId('dec'),
        type: 'decision_log',
        title: 'Decision Log',
        entries: [
          {
            id: makeBlockId('de'),
            decision: 'Adopt clean card-framed tables for weekly reviews',
            status: 'approved',
            owner: 'Team',
            date: new Date().toISOString().slice(0, 10),
            rationale: 'Easier scanning on tablet and mobile without heavy borders.',
            followUps: [{ id: makeBlockId('fu'), text: 'Share template with team', done: false }],
          },
        ],
      } satisfies DecisionLogBlock;

    case 'checklist':
      return {
        id: makeBlockId('chk'),
        type: 'checklist',
        title: 'Action Items',
        hideCompleted: false,
        items: [
          { id: makeBlockId('ci'), text: 'Draft initial outline', checked: true },
          { id: makeBlockId('ci'), text: 'Review calculations & totals', checked: false },
          { id: makeBlockId('ci'), text: 'Export clean PDF summary', checked: false },
        ],
      } satisfies ChecklistBlock;

    case 'smart_table': {
      const c1 = 'col-item';
      const c2 = 'col-status';
      const c3 = 'col-amount';
      const c4 = 'col-done';
      return {
        id: makeBlockId('tbl'),
        type: 'smart_table',
        data: {
          title: 'Budget & Tracker',
          cardFramed: true,
          zebraRows: true,
          showGridlines: true,
          showFooter: true,
          suppressZeros: false,
          columns: [
            { id: c1, label: 'Item', type: 'text', align: 'left' },
            {
              id: c2,
              label: 'Status',
              type: 'dropdown',
              align: 'left',
              options: ['Planned', 'In Progress', 'Done', 'Blocked'],
            },
            {
              id: c3,
              label: 'Amount',
              type: 'number',
              align: 'right',
              footerAggregation: 'sum',
              numberFormat: { style: 'currency', currencySymbol: '$', decimals: 2, thousandsSeparator: true },
            },
            { id: c4, label: 'Verified', type: 'checkbox', align: 'center', footerAggregation: 'checked_count' },
          ],
          rows: [
            { id: makeBlockId('row'), cells: { [c1]: 'Design Tokens', [c2]: 'Done', [c3]: 120, [c4]: true } },
            { id: makeBlockId('row'), cells: { [c1]: 'QA Testing', [c2]: 'In Progress', [c3]: 85.5, [c4]: false } },
            { id: makeBlockId('row'), cells: { [c1]: 'Release Assets', [c2]: 'Planned', [c3]: 44.5, [c4]: false } },
          ],
          conditionalRules: [
            {
              id: makeBlockId('rule'),
              columnId: c2,
              operator: 'eq',
              value: 'Done',
              tone: 'success',
              target: 'cell',
            },
            {
              id: makeBlockId('rule'),
              columnId: c2,
              operator: 'eq',
              value: 'Blocked',
              tone: 'danger',
              target: 'cell',
            },
          ],
        },
      } satisfies SmartTableBlock;
    }

    case 'kpi_strip':
      return {
        id: makeBlockId('kpi'),
        type: 'kpi_strip',
        items: [
          { id: makeBlockId('ki'), label: 'Target Score', value: '92', suffix: '%', current: 92, target: 100, trend: 'up', tone: 'success' },
          { id: makeBlockId('ki'), label: 'Open Tasks', value: '4', trend: 'down', tone: 'info' },
          { id: makeBlockId('ki'), label: 'Hours Logged', value: '12.5', suffix: ' hrs', current: 12.5, target: 20, trend: 'flat', tone: 'neutral' },
        ],
      } satisfies KpiStripBlock;

    case 'divider':
      return {
        id: makeBlockId('div'),
        type: 'divider',
        style: 'gradient',
        label: 'Section Break',
      } satisfies DividerBlock;

    case 'badge_row':
      return {
        id: makeBlockId('bdg'),
        type: 'badge_row',
        items: [
          { id: makeBlockId('bi'), label: 'Priority', tone: 'accent' },
          { id: makeBlockId('bi'), label: 'In Review', tone: 'info' },
          { id: makeBlockId('bi'), label: 'Q4', tone: 'neutral' },
        ],
      } satisfies BadgeRowBlock;

    case 'diagram_embed':
      return {
        id: makeBlockId('dia'),
        type: 'diagram_embed',
        kind: 'flow',
        title: 'Process Flow',
        nodes: [
          { id: makeBlockId('dn'), label: 'Capture', detail: 'Draft ideas' },
          { id: makeBlockId('dn'), label: 'Structure', detail: 'Group & refine' },
          { id: makeBlockId('dn'), label: 'Review', detail: 'Export & share' },
        ],
      } satisfies DiagramEmbedBlock;
  }
}

export function serializeBlockToMarkdown(block: StructuredBlock): string {
  switch (block.type) {
    case 'callout': {
      const heading = block.title ? `**${block.title}**` : `**${block.tone.replace('_', ' ').toUpperCase()}**`;
      return `> ${heading}\n> ${block.body.split(/\r?\n/).join('\n> ')}`;
    }
    case 'decision_log': {
      const lines = [`#### ${block.title || 'Decision Log'}`];
      for (const e of block.entries) {
        lines.push(`- **[${e.status.toUpperCase()}]** ${e.decision}${e.owner ? ` _(${e.owner})_` : ''}${e.date ? ` — ${e.date}` : ''}`);
        if (e.rationale) lines.push(`  - Rationale: ${e.rationale}`);
        for (const fu of e.followUps ?? []) {
          lines.push(`  - [${fu.done ? 'x' : ' '}] ${fu.text}`);
        }
      }
      return lines.join('\n');
    }
    case 'checklist': {
      const lines: string[] = [];
      if (block.title) lines.push(`#### ${block.title}`);
      for (const item of block.items) {
        lines.push(`- [${item.checked ? 'x' : ' '}] ${item.text}`);
      }
      return lines.join('\n');
    }
    case 'smart_table':
      return smartTableToMarkdown(block.data);
    case 'kpi_strip':
      return block.items
        .map((k) => `**${k.label}:** ${k.prefix ?? ''}${k.value}${k.suffix ?? ''}${k.delta ? ` (${k.delta})` : ''}`)
        .join(' · ');
    case 'divider':
      return block.label ? `--- *${block.label}* ---` : '---';
    case 'badge_row':
      return block.items.map((b) => `\`${b.label}\``).join(' ');
    case 'diagram_embed': {
      const lines = [`#### ${block.title || 'Diagram'} (${block.kind})`];
      if (block.mermaidSource?.trim()) {
        lines.push('```mermaid', block.mermaidSource.trim(), '```');
      } else {
        for (const n of block.nodes) {
          lines.push(`- **${n.label}**${n.detail ? `: ${n.detail}` : ''}${n.side ? ` (${n.side})` : ''}`);
        }
      }
      return lines.join('\n');
    }
  }
}

export function serializeBlocksToMarkdown(blocks: StructuredBlock[] | undefined): string {
  if (!blocks || blocks.length === 0) return '';
  return blocks.map(serializeBlockToMarkdown).filter(Boolean).join('\n\n');
}

export function cloneBlockWithFreshIds(block: StructuredBlock): StructuredBlock {
  const cloned = JSON.parse(JSON.stringify(block)) as StructuredBlock;
  cloned.id = makeBlockId(block.type.slice(0, 4));
  if (cloned.type === 'checklist') {
    cloned.items = cloned.items.map((it) => ({ ...it, id: makeBlockId('ci') }));
  } else if (cloned.type === 'decision_log') {
    cloned.entries = cloned.entries.map((en) => ({
      ...en,
      id: makeBlockId('de'),
      followUps: en.followUps?.map((fu) => ({ ...fu, id: makeBlockId('fu') })),
    }));
  } else if (cloned.type === 'kpi_strip') {
    cloned.items = cloned.items.map((it) => ({ ...it, id: makeBlockId('ki') }));
  } else if (cloned.type === 'badge_row') {
    cloned.items = cloned.items.map((it) => ({ ...it, id: makeBlockId('bi') }));
  } else if (cloned.type === 'diagram_embed') {
    cloned.nodes = cloned.nodes.map((n) => ({ ...n, id: makeBlockId('dn') }));
  } else if (cloned.type === 'smart_table') {
    cloned.data.rows = cloned.data.rows.map((r) => ({ ...r, id: makeBlockId('row') }));
    cloned.data.conditionalRules = cloned.data.conditionalRules?.map((r) => ({
      ...r,
      id: makeBlockId('rule'),
    }));
  }
  return cloned;
}

export function convertBlockType(block: StructuredBlock, targetType: StructuredBlock['type']): StructuredBlock {
  if (block.type === targetType) return block;
  const fresh = createDefaultBlock(targetType);
  const extractedText = (() => {
    switch (block.type) {
      case 'callout':
        return [block.title, block.body].filter(Boolean).join(': ');
      case 'checklist':
        return block.items.map((i) => i.text).join('\n');
      case 'decision_log':
        return block.entries.map((e) => e.decision).join('\n');
      case 'divider':
        return block.label || '';
      case 'badge_row':
        return block.items.map((b) => b.label).join(', ');
      case 'kpi_strip':
        return block.items.map((k) => `${k.label}: ${k.value}`).join('\n');
      case 'diagram_embed':
        return block.nodes.map((n) => n.label).join('\n');
      case 'smart_table':
        return block.data.title || '';
    }
  })();

  if (fresh.type === 'callout' && extractedText) {
    fresh.body = extractedText;
  } else if (fresh.type === 'checklist' && extractedText) {
    const lines = extractedText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length > 0) {
      fresh.items = lines.map((text) => ({ id: makeBlockId('ci'), text, checked: false }));
    }
  } else if (fresh.type === 'badge_row' && extractedText) {
    const parts = extractedText.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
    if (parts.length > 0) {
      fresh.items = parts.map((label) => ({ id: makeBlockId('bi'), label, tone: 'neutral' }));
    }
  } else if (fresh.type === 'divider' && extractedText) {
    fresh.label = extractedText.slice(0, 48);
  }
  return fresh;
}

export function blockToPrintableHtml(block: StructuredBlock): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  switch (block.type) {
    case 'callout':
      return `<div class="sn-block sn-callout" style="break-inside:avoid;border-left:3px solid var(--note-accent,#2F5BB7);background:var(--note-surface-bg,#F1EFEA);padding:12px 14px;border-radius:10px;margin:12px 0;">
        ${block.title ? `<div style="font-weight:700;margin-bottom:4px;">${esc(block.title)}</div>` : ''}
        <div style="white-space:pre-wrap;">${esc(block.body)}</div>
      </div>`;
    case 'decision_log':
      return `<div class="sn-block" style="break-inside:avoid;border:1px solid var(--note-border,#DCDBD6);border-radius:12px;padding:12px;margin:12px 0;">
        <div style="font-weight:700;margin-bottom:8px;">${esc(block.title || 'Decision Log')}</div>
        ${block.entries
          .map(
            (e) => `<div style="padding:6px 0;border-top:1px solid var(--note-border,#DCDBD6);">
              <div><strong>[${esc(e.status.toUpperCase())}]</strong> ${esc(e.decision)}</div>
              ${e.rationale ? `<div style="opacity:0.8;font-size:0.9em;">${esc(e.rationale)}</div>` : ''}
            </div>`,
          )
          .join('')}
      </div>`;
    case 'checklist':
      return `<div class="sn-block" style="break-inside:avoid;border:1px solid var(--note-border,#DCDBD6);border-radius:12px;padding:12px;margin:12px 0;">
        ${block.title ? `<div style="font-weight:700;margin-bottom:6px;">${esc(block.title)}</div>` : ''}
        <ul style="list-style:none;padding:0;margin:0;">
          ${block.items
            .map(
              (i) =>
                `<li style="margin:4px 0;${i.checked ? 'text-decoration:line-through;opacity:0.65;' : ''}">${i.checked ? '☑' : '☐'} ${esc(i.text)}</li>`,
            )
            .join('')}
        </ul>
      </div>`;
    case 'smart_table': {
      const cols = block.data.columns.filter((c) => !c.hidden);
      return `<div class="sn-block" style="margin:12px 0;border:1px solid var(--note-border,#DCDBD6);border-radius:12px;overflow:hidden;">
        ${block.data.title ? `<div style="font-weight:700;padding:8px 12px;background:var(--note-surface-bg,#F1EFEA);">${esc(block.data.title)}</div>` : ''}
        <table style="width:100%;border-collapse:collapse;font-size:0.9em;">
          <thead style="display:table-header-group;">
            <tr>${cols.map((c) => `<th style="text-align:${c.align || (c.type === 'number' ? 'right' : 'left')};padding:7px 10px;border-bottom:1px solid var(--note-border,#DCDBD6);background:var(--note-surface-bg,#F1EFEA);">${esc(c.label)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${block.data.rows
              .map(
                (r, idx) =>
                  `<tr style="break-inside:avoid;${block.data.zebraRows && idx % 2 === 1 ? 'background:rgba(127,127,127,0.06);' : ''}">${cols
                    .map((c) => {
                      const val = r.cells[c.id];
                      const txt = c.type === 'checkbox' ? (val === true ? '☑' : '☐') : String(val ?? '');
                      return `<td style="text-align:${c.align || (c.type === 'number' ? 'right' : 'left')};padding:6px 10px;border-bottom:1px solid var(--note-border,#DCDBD6);font-variant-numeric:tabular-nums;">${esc(txt)}</td>`;
                    })
                    .join('')}</tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
    }
    case 'kpi_strip':
      return `<div class="sn-block" style="break-inside:avoid;display:flex;flex-wrap:wrap;gap:8px;margin:12px 0;">
        ${block.items
          .map(
            (k) => `<div style="flex:1 1 120px;border:1px solid var(--note-border,#DCDBD6);border-radius:10px;padding:10px;background:var(--note-surface-bg,#F1EFEA);">
              <div style="font-size:0.75em;opacity:0.75;">${esc(k.label)}</div>
              <div style="font-size:1.3em;font-weight:700;font-variant-numeric:tabular-nums;">${esc((k.prefix ?? '') + k.value + (k.suffix ?? ''))}</div>
            </div>`,
          )
          .join('')}
      </div>`;
    case 'divider':
      return `<div style="display:flex;align-items:center;gap:10px;margin:16px 0;opacity:0.75;">
        <hr style="flex:1;border:none;border-top:1px ${block.style === 'dashed' ? 'dashed' : block.style === 'dotted' ? 'dotted' : 'solid'} var(--note-border,#DCDBD6);" />
        ${block.label ? `<span style="font-size:0.78em;font-weight:600;">${esc(block.label)}</span><hr style="flex:1;border:none;border-top:1px ${block.style === 'dashed' ? 'dashed' : block.style === 'dotted' ? 'dotted' : 'solid'} var(--note-border,#DCDBD6);" />` : ''}
      </div>`;
    case 'badge_row':
      return `<div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;">
        ${block.items
          .map(
            (b) =>
              `<span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:0.78em;font-weight:600;border:1px solid var(--note-border,#DCDBD6);background:var(--note-surface-bg,#F1EFEA);">${esc(b.label)}</span>`,
          )
          .join('')}
      </div>`;
    case 'diagram_embed':
      return `<div class="sn-block" style="break-inside:avoid;border:1px solid var(--note-border,#DCDBD6);border-radius:12px;padding:12px;margin:12px 0;">
        <div style="font-weight:700;margin-bottom:6px;">${esc(block.title || 'Diagram')}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${block.nodes.map((n) => `<span style="padding:4px 10px;border-radius:8px;border:1px solid var(--note-border,#DCDBD6);">${esc(n.label)}</span>`).join(' → ')}
        </div>
      </div>`;
  }
}
