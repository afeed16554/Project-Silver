import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { BadgeItem, BadgeRowBlock as BadgeRowBlockData } from '../../types';
import { makeBlockId } from '../../utils/smartTableUtils';

interface BadgeRowBlockProps {
  block: BadgeRowBlockData;
  onChange: (next: BadgeRowBlockData) => void;
}

const TONE_MAP: Record<BadgeItem['tone'], { bg: string; fg: string; border: string }> = {
  neutral: { bg: 'rgba(148,163,184,0.14)', fg: 'var(--note-text)', border: 'var(--note-border)' },
  accent: { bg: 'rgba(142,168,255,0.18)', fg: 'var(--note-accent)', border: 'rgba(142,168,255,0.4)' },
  info: { bg: 'rgba(96,165,250,0.16)', fg: '#60A5FA', border: 'rgba(96,165,250,0.35)' },
  success: { bg: 'rgba(52,211,153,0.16)', fg: '#34D399', border: 'rgba(52,211,153,0.35)' },
  warning: { bg: 'rgba(251,191,36,0.16)', fg: '#FBBF24', border: 'rgba(251,191,36,0.35)' },
  danger: { bg: 'rgba(248,113,113,0.16)', fg: '#F87171', border: 'rgba(248,113,113,0.35)' },
};

const TONE_ORDER: BadgeItem['tone'][] = ['accent', 'info', 'success', 'warning', 'danger', 'neutral'];

export function BadgeRowBlock({ block, onChange }: BadgeRowBlockProps) {
  const [draft, setDraft] = useState('');
  const [tone, setTone] = useState<BadgeItem['tone']>('accent');

  const addBadge = () => {
    const label = draft.trim();
    if (!label) return;
    onChange({
      ...block,
      items: [...block.items, { id: makeBlockId('bi'), label, tone }],
    });
    setDraft('');
  };

  const removeBadge = (id: string) => {
    onChange({ ...block, items: block.items.filter((b) => b.id !== id) });
  };

  const cycleTone = (id: string) => {
    onChange({
      ...block,
      items: block.items.map((b) => {
        if (b.id !== id) return b;
        const idx = TONE_ORDER.indexOf(b.tone);
        return { ...b, tone: TONE_ORDER[(idx + 1) % TONE_ORDER.length] };
      }),
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 py-1">
      {block.items.map((badge) => {
        const st = TONE_MAP[badge.tone] ?? TONE_MAP.neutral;
        return (
          <span
            key={badge.id}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border"
            style={{ backgroundColor: st.bg, color: st.fg, borderColor: st.border }}
          >
            <button
              type="button"
              onClick={() => cycleTone(badge.id)}
              title="Tap to cycle pill color"
              className="hover:opacity-80"
            >
              {badge.label}
            </button>
            <button
              type="button"
              onClick={() => removeBadge(badge.id)}
              aria-label={`Remove badge ${badge.label}`}
              className="opacity-60 hover:opacity-100"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        );
      })}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addBadge();
        }}
        className="inline-flex items-center gap-1"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="+ tag"
          aria-label="New badge label"
          className="w-20 px-2 py-0.5 rounded-full text-[11px] bg-black/10 border border-dashed focus:outline-none placeholder:opacity-50"
          style={{ borderColor: 'var(--note-border)', color: 'var(--note-text)' }}
        />
        <select
          value={tone}
          onChange={(e) => setTone(e.target.value as BadgeItem['tone'])}
          aria-label="New badge tone"
          className="rounded-full text-[10.5px] px-1.5 py-0.5 bg-black/10 border border-current/15 focus:outline-none"
        >
          {TONE_ORDER.map((t) => (
            <option key={t} value={t} className="bg-[#1F2228] text-white">
              {t}
            </option>
          ))}
        </select>
        {draft.trim() && (
          <button
            type="submit"
            aria-label="Add badge"
            className="w-5 h-5 rounded-full flex items-center justify-center bg-ink-blue text-[#0F172A]"
          >
            <Plus className="w-3 h-3" />
          </button>
        )}
      </form>
    </div>
  );
}
