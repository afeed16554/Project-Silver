import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Copy,
  Trash2,
} from 'lucide-react';
import type { StructuredBlock } from '../../types';
import { cloneBlockWithFreshIds, convertBlockType } from '../../utils/blockSerializers';
import { CalloutBlock } from './CalloutBlock';
import { DecisionLogBlock } from './DecisionLogBlock';
import { ChecklistBlock } from './ChecklistBlock';
import { SmartTableBlock } from '../tables/SmartTableBlock';
import { KpiStripBlock } from './KpiStripBlock';
import { DividerBlock } from './DividerBlock';
import { BadgeRowBlock } from './BadgeRowBlock';
import { DiagramEmbedBlock } from './DiagramEmbedBlock';

interface BlockRendererProps {
  blocks: StructuredBlock[];
  allNoteBlocks?: StructuredBlock[];
  readOnly?: boolean;
  onUpdateBlocks: (nextBlocks: StructuredBlock[]) => void;
  onSaveBlockTemplate?: (block: StructuredBlock) => void;
}

const CONVERT_OPTIONS: Array<{ type: StructuredBlock['type']; label: string }> = [
  { type: 'callout', label: 'Callout' },
  { type: 'checklist', label: 'Checklist' },
  { type: 'badge_row', label: 'Badges' },
  { type: 'divider', label: 'Divider' },
];

export function BlockRenderer({
  blocks,
  allNoteBlocks,
  readOnly = false,
  onUpdateBlocks,
  onSaveBlockTemplate,
}: BlockRendererProps) {
  if (!blocks || blocks.length === 0) return null;

  const lookupBlocks = allNoteBlocks ?? blocks;

  const replaceAt = (index: number, next: StructuredBlock) => {
    const copy = blocks.slice();
    copy[index] = next;
    onUpdateBlocks(copy);
  };

  const duplicateAt = (index: number) => {
    const copy = blocks.slice();
    copy.splice(index + 1, 0, cloneBlockWithFreshIds(blocks[index]));
    onUpdateBlocks(copy);
  };

  const moveAt = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const copy = blocks.slice();
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onUpdateBlocks(copy);
  };

  const deleteAt = (index: number) => {
    const copy = blocks.slice();
    copy.splice(index, 1);
    onUpdateBlocks(copy);
  };

  const renderBlockInner = (block: StructuredBlock, index: number) => {
    switch (block.type) {
      case 'callout':
        return <CalloutBlock block={block} onChange={(next) => replaceAt(index, next)} />;
      case 'decision_log':
        return <DecisionLogBlock block={block} onChange={(next) => replaceAt(index, next)} />;
      case 'checklist':
        return <ChecklistBlock block={block} onChange={(next) => replaceAt(index, next)} />;
      case 'smart_table':
        return <SmartTableBlock block={block} onChange={(next) => replaceAt(index, next)} />;
      case 'kpi_strip':
        return (
          <KpiStripBlock
            block={block}
            allBlocks={lookupBlocks}
            onChange={(next) => replaceAt(index, next)}
          />
        );
      case 'divider':
        return <DividerBlock block={block} onChange={(next) => replaceAt(index, next)} />;
      case 'badge_row':
        return <BadgeRowBlock block={block} onChange={(next) => replaceAt(index, next)} />;
      case 'diagram_embed':
        return <DiagramEmbedBlock block={block} onChange={(next) => replaceAt(index, next)} />;
    }
  };

  return (
    <div
      className="flex flex-col gap-3 px-gutter-md sm:px-gutter-xl pb-10 relative z-[1]"
      data-testid="structured-blocks-list"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {blocks.map((block, index) => (
        <section
          key={block.id}
          data-block-type={block.type}
          className="group/block relative rounded-2xl"
        >
          {!readOnly && (
            <div className="flex items-center justify-end gap-1 mb-1 opacity-75 sm:opacity-0 sm:group-hover/block:opacity-100 focus-within:opacity-100 transition-opacity">
              <span
                className="mr-auto text-[10px] font-mono uppercase tracking-wider opacity-60 px-1.5"
                style={{ color: 'var(--note-muted)' }}
              >
                {block.type.replace('_', ' ')}
              </span>

              {CONVERT_OPTIONS.some((o) => o.type === block.type) && (
                <select
                  value={block.type}
                  onChange={(e) =>
                    replaceAt(
                      index,
                      convertBlockType(block, e.target.value as StructuredBlock['type']),
                    )
                  }
                  aria-label="Convert block type"
                  className="h-6 rounded-md px-1.5 text-[10px] bg-black/15 border border-current/15 focus:outline-none"
                  style={{ color: 'var(--note-text)' }}
                >
                  {CONVERT_OPTIONS.map((opt) => (
                    <option key={opt.type} value={opt.type} className="bg-[#1F2228] text-white">
                      → {opt.label}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                disabled={index <= 0}
                onClick={() => moveAt(index, -1)}
                title="Move block up"
                aria-label="Move block up"
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/15 disabled:opacity-25"
                style={{ color: 'var(--note-text)' }}
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={index >= blocks.length - 1}
                onClick={() => moveAt(index, 1)}
                title="Move block down"
                aria-label="Move block down"
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/15 disabled:opacity-25"
                style={{ color: 'var(--note-text)' }}
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => duplicateAt(index)}
                title="Duplicate block"
                aria-label="Duplicate block"
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/15"
                style={{ color: 'var(--note-text)' }}
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              {onSaveBlockTemplate && (
                <button
                  type="button"
                  onClick={() => onSaveBlockTemplate(block)}
                  title="Save as reusable block"
                  aria-label="Save as reusable block"
                  className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-black/15"
                  style={{ color: 'var(--note-accent)' }}
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => deleteAt(index)}
                title="Delete block"
                aria-label="Delete block"
                className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-red-500/15 hover:text-red-400"
                style={{ color: 'var(--note-text)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {renderBlockInner(block, index)}
        </section>
      ))}
    </div>
  );
}
