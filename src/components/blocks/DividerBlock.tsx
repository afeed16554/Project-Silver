import type { DividerBlock as DividerBlockData } from '../../types';

interface DividerBlockProps {
  block: DividerBlockData;
  onChange: (next: DividerBlockData) => void;
}

const STYLES: Array<{ id: DividerBlockData['style']; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'dashed', label: 'Dashed' },
  { id: 'dotted', label: 'Dotted' },
  { id: 'accent', label: 'Accent' },
  { id: 'gradient', label: 'Fade' },
];

export function DividerBlock({ block, onChange }: DividerBlockProps) {
  const lineClass =
    block.style === 'gradient'
      ? 'h-px flex-1 bg-gradient-to-r from-transparent via-[var(--note-accent)] to-transparent opacity-65'
      : '';

  const lineStyle =
    block.style === 'gradient'
      ? undefined
      : {
          borderTopWidth: block.style === 'accent' ? '2px' : '1px',
          borderTopStyle: (block.style === 'dashed' || block.style === 'dotted' ? block.style : 'solid') as
            | 'solid'
            | 'dashed'
            | 'dotted',
          borderTopColor: block.style === 'accent' ? 'var(--note-accent)' : 'var(--note-border)',
        };

  return (
    <div className="py-2 group flex flex-col gap-1.5">
      <div className="flex items-center gap-3">
        <div className={`flex-1 ${lineClass}`} style={lineStyle} />
        <input
          type="text"
          value={block.label ?? ''}
          onChange={(e) => onChange({ ...block, label: e.target.value })}
          placeholder="Label (optional)"
          aria-label="Divider label"
          className="text-[11px] font-semibold uppercase tracking-wider text-center bg-transparent focus:outline-none placeholder:opacity-0 group-hover:placeholder:opacity-50 focus:placeholder:opacity-50 min-w-[40px] max-w-[180px]"
          style={{ color: 'var(--note-muted)' }}
        />
        <div className={`flex-1 ${lineClass}`} style={lineStyle} />
      </div>
      <div className="flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        {STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onChange({ ...block, style: s.id })}
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
              block.style === s.id ? 'border-ink-blue text-ink-blue bg-ink-blue/15' : 'border-current/15 opacity-65'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
