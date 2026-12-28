import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Info,
  Lightbulb,
  Quote,
  Sigma,
  Sparkles,
} from 'lucide-react';
import type { CalloutBlock as CalloutBlockData, CalloutTone } from '../../types';

interface CalloutBlockProps {
  block: CalloutBlockData;
  onChange: (next: CalloutBlockData) => void;
}

const TONE_META: Record<
  CalloutTone,
  {
    label: string;
    accent: string;
    tint: string;
    Icon: typeof Info;
  }
> = {
  info: { label: 'Info', accent: '#60A5FA', tint: 'rgba(96,165,250,0.10)', Icon: Info },
  tip: { label: 'Tip', accent: '#34D399', tint: 'rgba(52,211,153,0.10)', Icon: Lightbulb },
  warning: { label: 'Warning', accent: '#FBBF24', tint: 'rgba(251,191,36,0.10)', Icon: AlertTriangle },
  danger: { label: 'Alert', accent: '#F87171', tint: 'rgba(248,113,113,0.10)', Icon: AlertTriangle },
  key_formula: { label: 'Key Formula', accent: '#A78BFA', tint: 'rgba(167,139,250,0.12)', Icon: Sigma },
  decision: { label: 'Decision', accent: '#38BDF8', tint: 'rgba(56,189,248,0.12)', Icon: CheckCircle2 },
  quote: { label: 'Quote', accent: '#94A3B8', tint: 'rgba(148,163,184,0.10)', Icon: Quote },
  summary: { label: 'Summary', accent: '#8EA8FF', tint: 'rgba(142,168,255,0.12)', Icon: Sparkles },
};

const QUICK_TONES: CalloutTone[] = ['info', 'tip', 'warning', 'key_formula', 'decision', 'quote', 'summary'];

export function CalloutBlock({ block, onChange }: CalloutBlockProps) {
  const meta = TONE_META[block.tone] ?? TONE_META.info;
  const Icon = meta.Icon;
  const collapsed = Boolean(block.collapsed);

  return (
    <div
      className="rounded-xl px-3.5 py-3 border-l-[3.5px] transition-colors"
      style={{
        borderLeftColor: meta.accent,
        backgroundColor: meta.tint,
        color: 'var(--note-text)',
      }}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => onChange({ ...block, collapsed: !collapsed })}
          aria-label={collapsed ? 'Expand callout' : 'Collapse callout'}
          className="w-5 h-5 rounded-md flex items-center justify-center opacity-70 hover:opacity-100"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
        <Icon className="w-4 h-4 shrink-0" style={{ color: meta.accent }} />
        <input
          type="text"
          value={block.title ?? ''}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          placeholder={meta.label}
          aria-label="Callout title"
          className="flex-1 min-w-[120px] bg-transparent text-sm font-semibold focus:outline-none placeholder:opacity-60"
          style={{ color: 'var(--note-heading-color)' }}
        />
        <select
          value={block.tone}
          onChange={(e) => onChange({ ...block, tone: e.target.value as CalloutTone })}
          aria-label="Callout tone"
          className="text-[11px] font-medium rounded-lg px-2 py-0.5 bg-black/15 border border-current/15 focus:outline-none"
        >
          {QUICK_TONES.map((t) => (
            <option key={t} value={t} className="bg-[#1F2228] text-white">
              {TONE_META[t].label}
            </option>
          ))}
        </select>
      </div>

      {!collapsed && (
        <textarea
          value={block.body}
          onChange={(e) => onChange({ ...block, body: e.target.value })}
          placeholder={
            block.tone === 'key_formula'
              ? 'e.g. E = mc² or ΔG = ΔH - TΔS'
              : 'Write callout details...'
          }
          rows={Math.max(2, block.body.split('\n').length)}
          aria-label="Callout body"
          className={`mt-2 w-full bg-transparent text-sm leading-relaxed resize-y focus:outline-none placeholder:opacity-50 ${
            block.tone === 'key_formula' ? 'font-mono tracking-tight' : ''
          }`}
          style={{ color: 'var(--note-text)' }}
        />
      )}
    </div>
  );
}
