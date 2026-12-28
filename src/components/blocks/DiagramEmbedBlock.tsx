import { useMemo, useState } from 'react';
import { Code2, Eye, Plus, Trash2 } from 'lucide-react';
import type { DiagramEmbedBlock as DiagramEmbedBlockData } from '../../types';
import { makeBlockId } from '../../utils/smartTableUtils';
import { looksLikeMermaidSource, sanitizeSvgMarkup } from '../../utils/svgSanitizer';

interface DiagramEmbedBlockProps {
  block: DiagramEmbedBlockData;
  onChange: (next: DiagramEmbedBlockData) => void;
}

const KINDS: Array<{ id: DiagramEmbedBlockData['kind']; label: string }> = [
  { id: 'flow', label: 'Flow / Steps' },
  { id: 'mindmap', label: 'Hierarchy / Tree' },
  { id: 'comparison', label: 'Pros / Cons' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'progress', label: 'Progress Bars' },
];

export function DiagramEmbedBlock({ block, onChange }: DiagramEmbedBlockProps) {
  const [editing, setEditing] = useState(false);
  const [sourceDraft, setSourceDraft] = useState(block.rawSvg ?? block.mermaidSource ?? '');

  const sanitizedSvg = useMemo(
    () => (block.rawSvg ? sanitizeSvgMarkup(block.rawSvg) : ''),
    [block.rawSvg],
  );

  const addNode = (side?: 'left' | 'right') => {
    onChange({
      ...block,
      nodes: [
        ...block.nodes,
        {
          id: makeBlockId('dn'),
          label: `Step ${block.nodes.length + 1}`,
          detail: '',
          value: 50,
          side,
        },
      ],
    });
  };

  const updateNode = (
    id: string,
    patch: Partial<DiagramEmbedBlockData['nodes'][number]>,
  ) => {
    onChange({
      ...block,
      nodes: block.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    });
  };

  const removeNode = (id: string) => {
    onChange({
      ...block,
      nodes: block.nodes.filter((n) => n.id !== id),
    });
  };

  const applyPastedSource = () => {
    const trimmed = sourceDraft.trim();
    if (!trimmed) {
      onChange({ ...block, rawSvg: undefined, mermaidSource: undefined });
      return;
    }
    if (looksLikeMermaidSource(trimmed)) {
      onChange({ ...block, mermaidSource: trimmed, rawSvg: undefined });
    } else {
      const safe = sanitizeSvgMarkup(trimmed);
      if (safe) {
        onChange({ ...block, rawSvg: safe, mermaidSource: undefined });
      } else {
        // Store unrecognized snippet cleanly as source preview text
        onChange({ ...block, mermaidSource: trimmed, rawSvg: undefined });
      }
    }
  };

  const renderStructuredSvg = () => {
    const nodes = block.nodes;
    if (block.kind === 'comparison') {
      const leftNodes = nodes.filter((n, idx) => (n.side ? n.side === 'left' : idx % 2 === 0));
      const rightNodes = nodes.filter((n, idx) => (n.side ? n.side === 'right' : idx % 2 === 1));
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            className="rounded-xl border p-3"
            style={{ borderColor: 'rgba(52,211,153,0.35)', backgroundColor: 'rgba(52,211,153,0.08)' }}
          >
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-2">
              Pros / Option A
            </div>
            <ul className="flex flex-col gap-1.5 text-xs">
              {leftNodes.map((n) => (
                <li key={n.id} className="flex flex-col">
                  <span className="font-semibold">{n.label}</span>
                  {n.detail && <span className="opacity-70">{n.detail}</span>}
                </li>
              ))}
              {leftNodes.length === 0 && <li className="opacity-50">No items yet</li>}
            </ul>
          </div>
          <div
            className="rounded-xl border p-3"
            style={{ borderColor: 'rgba(248,113,113,0.35)', backgroundColor: 'rgba(248,113,113,0.08)' }}
          >
            <div className="text-xs font-bold uppercase tracking-wider text-rose-400 mb-2">
              Cons / Option B
            </div>
            <ul className="flex flex-col gap-1.5 text-xs">
              {rightNodes.map((n) => (
                <li key={n.id} className="flex flex-col">
                  <span className="font-semibold">{n.label}</span>
                  {n.detail && <span className="opacity-70">{n.detail}</span>}
                </li>
              ))}
              {rightNodes.length === 0 && <li className="opacity-50">No items yet</li>}
            </ul>
          </div>
        </div>
      );
    }

    if (block.kind === 'progress') {
      return (
        <div className="flex flex-col gap-2.5">
          {nodes.map((n) => {
            const pct = Math.max(0, Math.min(100, Number(n.value ?? 0)));
            return (
              <div key={n.id} className="flex flex-col gap-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">{n.label}</span>
                  <span className="font-mono tabular-nums opacity-75">{pct}%</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden bg-current/15">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: 'var(--note-accent)' }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (block.kind === 'mindmap') {
      const root = nodes[0];
      const children = nodes.slice(1);
      if (!root) return null;
      const w = 640;
      const h = Math.max(150, children.length * 46 + 40);
      const rootY = h / 2;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label={block.title || 'Hierarchy diagram'}>
          {children.map((child, idx) => {
            const cy = ((idx + 1) / (children.length + 1)) * h;
            return (
              <g key={child.id}>
                <path
                  d={`M 185 ${rootY} C 260 ${rootY}, 260 ${cy}, 320 ${cy}`}
                  fill="none"
                  stroke="var(--note-accent)"
                  strokeWidth="2"
                  strokeOpacity="0.65"
                />
                <rect
                  x="320"
                  y={cy - 18}
                  width="290"
                  height="36"
                  rx="10"
                  fill="var(--note-page-bg)"
                  stroke="var(--note-border)"
                />
                <text
                  x="336"
                  y={cy + 4}
                  fontSize="13"
                  fontWeight="600"
                  fill="var(--note-heading-color)"
                >
                  {child.label}
                </text>
              </g>
            );
          })}
          <rect
            x="24"
            y={rootY - 24}
            width="161"
            height="48"
            rx="12"
            fill="var(--note-accent)"
            fillOpacity="0.2"
            stroke="var(--note-accent)"
            strokeWidth="1.5"
          />
          <text
            x="104"
            y={rootY + 5}
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill="var(--note-heading-color)"
          >
            {root.label}
          </text>
        </svg>
      );
    }

    // Default: pure-SVG horizontal Flow / Timeline
    const boxW = 148;
    const gap = 36;
    const totalW = Math.max(240, nodes.length * boxW + Math.max(0, nodes.length - 1) * gap + 24);
    const totalH = 96;
    return (
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${totalW} ${totalH}`}
          className="min-w-[320px] w-full h-auto"
          role="img"
          aria-label={block.title || 'Process flow diagram'}
        >
          {nodes.map((node, idx) => {
            const x = 12 + idx * (boxW + gap);
            const y = 18;
            const hasNext = idx < nodes.length - 1;
            return (
              <g key={node.id}>
                <rect
                  x={x}
                  y={y}
                  width={boxW}
                  height={60}
                  rx="12"
                  fill="var(--note-page-bg)"
                  stroke="var(--note-border)"
                  strokeWidth="1.25"
                />
                {block.kind === 'timeline' && (
                  <circle cx={x + boxW / 2} cy={y} r="5" fill="var(--note-accent)" />
                )}
                <text
                  x={x + boxW / 2}
                  y={y + (node.detail ? 26 : 34)}
                  textAnchor="middle"
                  fontSize="13"
                  fontWeight="700"
                  fill="var(--note-heading-color)"
                >
                  {node.label.slice(0, 18)}
                </text>
                {node.detail && (
                  <text
                    x={x + boxW / 2}
                    y={y + 44}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="var(--note-muted)"
                  >
                    {node.detail.slice(0, 22)}
                  </text>
                )}
                {hasNext && (
                  <g>
                    <line
                      x1={x + boxW + 4}
                      y1={y + 30}
                      x2={x + boxW + gap - 8}
                      y2={y + 30}
                      stroke="var(--note-accent)"
                      strokeWidth="2"
                      strokeOpacity="0.8"
                    />
                    <polygon
                      points={`${x + boxW + gap - 4},${y + 30} ${x + boxW + gap - 12},${y + 25} ${x + boxW + gap - 12},${y + 35}`}
                      fill="var(--note-accent)"
                    />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  return (
    <div
      className="rounded-xl border p-3.5 flex flex-col gap-3"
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
          placeholder="Diagram Title"
          aria-label="Diagram title"
          className="bg-transparent text-sm font-bold focus:outline-none min-w-[120px] flex-1"
          style={{ color: 'var(--note-heading-color)' }}
        />
        <div className="flex items-center gap-1.5">
          <select
            value={block.kind}
            onChange={(e) =>
              onChange({ ...block, kind: e.target.value as DiagramEmbedBlockData['kind'] })
            }
            aria-label="Diagram type"
            className="text-[11px] rounded-lg px-2 py-1 bg-black/15 border border-current/15 focus:outline-none"
          >
            {KINDS.map((k) => (
              <option key={k.id} value={k.id} className="bg-[#1F2228] text-white">
                {k.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="h-7 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 smooth-press"
            style={{ borderColor: 'var(--note-border)', color: 'var(--note-accent)' }}
          >
            {editing ? <Eye className="w-3 h-3" /> : <Code2 className="w-3 h-3" />}
            {editing ? 'View' : 'Edit'}
          </button>
        </div>
      </div>

      {/* Rendered View */}
      {!editing && (
        sanitizedSvg ? (
          <div
            className="rounded-lg overflow-x-auto p-2 bg-white/5"
            dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
          />
        ) : block.mermaidSource ? (
          <div
            className="rounded-lg border p-3 text-xs"
            style={{ borderColor: 'var(--note-border)', backgroundColor: 'var(--note-page-bg)' }}
          >
            <div className="text-[10.5px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
              Mermaid / Diagram Source (Preview Only — lightweight mode)
            </div>
            <pre className="font-mono whitespace-pre-wrap overflow-x-auto opacity-90">
              {block.mermaidSource}
            </pre>
          </div>
        ) : (
          renderStructuredSvg()
        )
      )}

      {/* Editor View */}
      {editing && (
        <div className="flex flex-col gap-2 text-xs">
          {block.nodes.map((node) => (
            <div key={node.id} className="flex items-center gap-1.5 flex-wrap">
              <input
                type="text"
                value={node.label}
                onChange={(e) => updateNode(node.id, { label: e.target.value })}
                placeholder="Label"
                className="flex-1 min-w-[100px] px-2 py-1 rounded-md bg-black/15 border border-current/15 focus:outline-none"
              />
              <input
                type="text"
                value={node.detail ?? ''}
                onChange={(e) => updateNode(node.id, { detail: e.target.value })}
                placeholder="Detail (optional)"
                className="flex-1 min-w-[100px] px-2 py-1 rounded-md bg-black/15 border border-current/15 focus:outline-none"
              />
              {block.kind === 'progress' && (
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={node.value ?? 50}
                  onChange={(e) => updateNode(node.id, { value: Number(e.target.value) })}
                  className="w-16 px-2 py-1 rounded-md bg-black/15 border border-current/15 font-mono focus:outline-none"
                />
              )}
              {block.kind === 'comparison' && (
                <select
                  value={node.side ?? 'left'}
                  onChange={(e) => updateNode(node.id, { side: e.target.value as 'left' | 'right' })}
                  className="px-1.5 py-1 rounded-md bg-black/15 border border-current/15 text-[11px]"
                >
                  <option value="left" className="bg-[#1F2228] text-white">Pro / A</option>
                  <option value="right" className="bg-[#1F2228] text-white">Con / B</option>
                </select>
              )}
              <button
                type="button"
                onClick={() => removeNode(node.id)}
                aria-label="Remove diagram node"
                className="p-1 opacity-60 hover:opacity-100 hover:text-red-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => addNode(block.kind === 'comparison' ? 'left' : undefined)}
            className="self-start flex items-center gap-1 font-semibold opacity-80 hover:opacity-100"
            style={{ color: 'var(--note-accent)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            Add node
          </button>

          <div className="pt-2 border-t border-current/10 flex flex-col gap-1.5">
            <label className="text-[11px] opacity-75">
              Optional: paste sanitized SVG markup or Mermaid source text
            </label>
            <textarea
              value={sourceDraft}
              onChange={(e) => setSourceDraft(e.target.value)}
              rows={3}
              placeholder="<svg viewBox='0 0 200 60'>...</svg> or flowchart LR; A-->B"
              className="w-full rounded-lg p-2 bg-black/15 border border-current/15 font-mono text-[11px] focus:outline-none"
            />
            <button
              type="button"
              onClick={applyPastedSource}
              className="self-start px-3 py-1 rounded-lg bg-ink-blue text-[#0F172A] text-[11px] font-semibold"
            >
              Apply Source
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
