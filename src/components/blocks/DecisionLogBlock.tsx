import { CheckSquare, Plus, Square, Trash2 } from 'lucide-react';
import type { DecisionLogBlock as DecisionLogBlockData, DecisionLogEntry } from '../../types';
import { makeBlockId } from '../../utils/smartTableUtils';

interface DecisionLogBlockProps {
  block: DecisionLogBlockData;
  onChange: (next: DecisionLogBlockData) => void;
}

const STATUS_STYLE: Record<DecisionLogEntry['status'], { label: string; bg: string; fg: string }> = {
  approved: { label: 'Approved', bg: 'rgba(52,211,153,0.18)', fg: '#34D399' },
  proposed: { label: 'Proposed', bg: 'rgba(96,165,250,0.18)', fg: '#60A5FA' },
  revisit: { label: 'Revisit', bg: 'rgba(251,191,36,0.18)', fg: '#FBBF24' },
  rejected: { label: 'Rejected', bg: 'rgba(248,113,113,0.18)', fg: '#F87171' },
};

export function DecisionLogBlock({ block, onChange }: DecisionLogBlockProps) {
  const updateEntry = (id: string, patch: Partial<DecisionLogEntry>) => {
    onChange({
      ...block,
      entries: block.entries.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    });
  };

  const addEntry = () => {
    onChange({
      ...block,
      entries: [
        ...block.entries,
        {
          id: makeBlockId('de'),
          decision: '',
          status: 'proposed',
          owner: '',
          date: new Date().toISOString().slice(0, 10),
          rationale: '',
          followUps: [],
        },
      ],
    });
  };

  const removeEntry = (id: string) => {
    onChange({
      ...block,
      entries: block.entries.filter((e) => e.id !== id),
    });
  };

  const addFollowUp = (entry: DecisionLogEntry) => {
    updateEntry(entry.id, {
      followUps: [
        ...(entry.followUps ?? []),
        { id: makeBlockId('fu'), text: '', done: false },
      ],
    });
  };

  return (
    <div
      className="rounded-xl border p-3.5"
      style={{
        backgroundColor: 'var(--note-surface-bg)',
        borderColor: 'var(--note-border)',
        color: 'var(--note-text)',
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <input
          type="text"
          value={block.title ?? 'Decision Log'}
          onChange={(e) => onChange({ ...block, title: e.target.value })}
          aria-label="Decision log title"
          className="bg-transparent text-sm font-bold focus:outline-none min-w-0 flex-1"
          style={{ color: 'var(--note-heading-color)' }}
        />
        <button
          type="button"
          onClick={addEntry}
          className="shrink-0 h-7 px-2.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 smooth-press hover:opacity-90"
          style={{ borderColor: 'var(--note-border)', color: 'var(--note-accent)' }}
        >
          <Plus className="w-3.5 h-3.5" />
          Decision
        </button>
      </div>

      <div className="flex flex-col gap-2.5">
        {block.entries.map((entry) => {
          const st = STATUS_STYLE[entry.status] ?? STATUS_STYLE.proposed;
          return (
            <div
              key={entry.id}
              className="rounded-lg border p-2.5 flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--note-page-bg)',
                borderColor: 'var(--note-border)',
              }}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={entry.status}
                  onChange={(e) =>
                    updateEntry(entry.id, {
                      status: e.target.value as DecisionLogEntry['status'],
                    })
                  }
                  aria-label="Decision status"
                  className="text-[11px] font-semibold rounded-full px-2.5 py-0.5 focus:outline-none"
                  style={{ backgroundColor: st.bg, color: st.fg }}
                >
                  {(Object.keys(STATUS_STYLE) as DecisionLogEntry['status'][]).map((k) => (
                    <option key={k} value={k} className="bg-[#1F2228] text-white">
                      {STATUS_STYLE[k].label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={entry.owner ?? ''}
                  onChange={(e) => updateEntry(entry.id, { owner: e.target.value })}
                  placeholder="Owner / Tag"
                  aria-label="Decision owner"
                  className="w-28 bg-transparent text-[11.5px] opacity-80 border-b border-transparent focus:border-current focus:outline-none"
                />
                <input
                  type="date"
                  value={entry.date ?? ''}
                  onChange={(e) => updateEntry(entry.id, { date: e.target.value })}
                  aria-label="Decision date"
                  className="bg-transparent text-[11px] opacity-75 font-mono focus:outline-none ml-auto"
                />
                {block.entries.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeEntry(entry.id)}
                    aria-label="Delete decision entry"
                    className="p-1 rounded-md opacity-50 hover:opacity-100 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <input
                type="text"
                value={entry.decision}
                onChange={(e) => updateEntry(entry.id, { decision: e.target.value })}
                placeholder="Decision summary..."
                aria-label="Decision summary"
                className="bg-transparent text-sm font-semibold focus:outline-none placeholder:opacity-50"
                style={{ color: 'var(--note-heading-color)' }}
              />
              <textarea
                value={entry.rationale ?? ''}
                onChange={(e) => updateEntry(entry.id, { rationale: e.target.value })}
                placeholder="Rationale or trade-offs..."
                rows={1}
                aria-label="Decision rationale"
                className="bg-transparent text-xs opacity-85 resize-y focus:outline-none placeholder:opacity-50"
              />

              {/* Follow-up actions */}
              <div className="flex flex-col gap-1 pt-1 border-t border-current/10">
                {(entry.followUps ?? []).map((fu) => (
                  <div key={fu.id} className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        updateEntry(entry.id, {
                          followUps: (entry.followUps ?? []).map((x) =>
                            x.id === fu.id ? { ...x, done: !x.done } : x,
                          ),
                        })
                      }
                      aria-label={fu.done ? 'Mark follow-up incomplete' : 'Mark follow-up complete'}
                      className="shrink-0 opacity-80 hover:opacity-100"
                      style={{ color: fu.done ? 'var(--note-accent)' : 'inherit' }}
                    >
                      {fu.done ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                    </button>
                    <input
                      type="text"
                      value={fu.text}
                      onChange={(e) =>
                        updateEntry(entry.id, {
                          followUps: (entry.followUps ?? []).map((x) =>
                            x.id === fu.id ? { ...x, text: e.target.value } : x,
                          ),
                        })
                      }
                      placeholder="Follow-up action..."
                      className={`flex-1 bg-transparent focus:outline-none ${fu.done ? 'line-through opacity-55' : ''}`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateEntry(entry.id, {
                          followUps: (entry.followUps ?? []).filter((x) => x.id !== fu.id),
                        })
                      }
                      aria-label="Remove follow-up"
                      className="opacity-40 hover:opacity-100 hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => addFollowUp(entry)}
                  className="self-start text-[11px] opacity-65 hover:opacity-100 flex items-center gap-1 mt-0.5"
                >
                  <Plus className="w-3 h-3" />
                  Follow-up
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
