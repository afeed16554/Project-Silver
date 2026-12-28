import { useState } from 'react';
import { Hash, RotateCcw, Type, X } from 'lucide-react';
import type {
  NoteStyleConfig,
  NoteStyleConfigPatch,
  ThemePresetId,
} from '../../types';
import { getStylePresetById, DEFAULT_NOTE_STYLE_CONFIG } from '../../utils/stylePresets';

interface SemanticStylePopoverProps {
  open: boolean;
  styleConfig: NoteStyleConfig;
  onUpdateStyle: (patch: NoteStyleConfigPatch) => void;
  onClose: () => void;
}

type RoleKey = 'h1' | 'h2' | 'h3' | 'body';

const ROLE_META: Array<{ key: RoleKey; label: string; min: number; max: number }> = [
  { key: 'h1', label: 'H1 Title', min: 20, max: 42 },
  { key: 'h2', label: 'H2 Section', min: 16, max: 32 },
  { key: 'h3', label: 'H3 Subhead', min: 14, max: 26 },
  { key: 'body', label: 'Body Text', min: 12, max: 22 },
];

export function SemanticStylePopover({
  open,
  styleConfig,
  onUpdateStyle,
  onClose,
}: SemanticStylePopoverProps) {
  const [role, setRole] = useState<RoleKey>('h1');
  if (!open) return null;

  const meta = ROLE_META.find((r) => r.key === role) ?? ROLE_META[0];
  const token = styleConfig.typography[role];

  const handleResetTypography = () => {
    const preset =
      styleConfig.themePresetId !== 'custom'
        ? getStylePresetById(styleConfig.themePresetId as Exclude<ThemePresetId, 'custom'>)?.config
        : DEFAULT_NOTE_STYLE_CONFIG;
    const base = preset ?? DEFAULT_NOTE_STYLE_CONFIG;
    onUpdateStyle({
      typography: {
        h1: { ...base.typography.h1 },
        h2: { ...base.typography.h2 },
        h3: { ...base.typography.h3 },
        body: { ...base.typography.body },
        mono: { ...base.typography.mono },
      },
      palette: {
        headingColor: base.palette.headingColor,
      },
    });
  };

  return (
    <div
      role="dialog"
      aria-label="Semantic heading and text styles"
      className="fixed z-50 right-3 left-3 sm:left-auto sm:right-4 top-[calc(env(safe-area-inset-top,0px)+64px)] sm:w-[320px] rounded-2xl bg-[#1E1E22]/96 backdrop-blur-2xl border border-white/15 shadow-2xl p-4 text-white animate-menu-in"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Type className="w-4 h-4 text-ink-blue" />
          <span className="text-sm font-semibold">Semantic Styles</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleResetTypography}
            title="Reset typography to preset defaults"
            aria-label="Reset typography to preset defaults"
            className="h-7 px-2 rounded-lg text-[11px] font-medium text-dark-on-surface-variant hover:text-white hover:bg-white/10 flex items-center gap-1 smooth-press"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close semantic styles"
            className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-white hover:bg-white/10 smooth-press"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Role switcher */}
      <div className="grid grid-cols-4 gap-1 mt-3 p-1 rounded-xl bg-white/5 border border-white/10">
        {ROLE_META.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setRole(item.key)}
            className={`py-1.5 rounded-lg text-[11.5px] font-semibold smooth-press ${
              role === item.key
                ? 'bg-ink-blue/25 text-ink-blue'
                : 'text-dark-on-surface-variant hover:text-white'
            }`}
          >
            {item.key.toUpperCase()}
          </button>
        ))}
      </div>

      {/* Live Preview */}
      <div
        className="mt-3 px-3 py-2.5 rounded-xl border border-white/10 truncate"
        style={{
          backgroundColor: styleConfig.palette.pageBg,
          color: role === 'body' ? styleConfig.palette.textPrimary : styleConfig.palette.headingColor,
          fontSize: `${Math.min(token.fontSizePx, 28)}px`,
          fontWeight: token.fontWeight,
          lineHeight: token.lineHeight,
        }}
      >
        {meta.label} Preview
      </div>

      {/* Controls */}
      <div className="mt-3.5 flex flex-col gap-3">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-dark-on-surface-variant">Size</span>
            <span className="font-mono tabular-nums text-white">{token.fontSizePx}px</span>
          </div>
          <input
            type="range"
            min={meta.min}
            max={meta.max}
            step={1}
            value={token.fontSizePx}
            onChange={(e) =>
              onUpdateStyle({
                typography: { [role]: { fontSizePx: Number(e.target.value) } },
              })
            }
            aria-label={`${meta.label} font size`}
            className="w-full accent-[#8EA8FF]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-dark-on-surface-variant">Line Height</span>
            <span className="font-mono tabular-nums text-white">{token.lineHeight.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={1.1}
            max={2.0}
            step={0.05}
            value={token.lineHeight}
            onChange={(e) =>
              onUpdateStyle({
                typography: { [role]: { lineHeight: Number(e.target.value) } },
              })
            }
            aria-label={`${meta.label} line height`}
            className="w-full accent-[#8EA8FF]"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-dark-on-surface-variant">Weight</span>
          <div className="flex gap-1">
            {[400, 500, 600, 700].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() =>
                  onUpdateStyle({
                    typography: { [role]: { fontWeight: w } },
                  })
                }
                className={`px-2 py-1 rounded-lg text-[11px] font-mono smooth-press ${
                  token.fontWeight === w
                    ? 'bg-ink-blue text-[#0F172A] font-bold'
                    : 'bg-white/8 text-dark-on-surface-variant hover:text-white'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between text-xs pt-2 border-t border-white/10">
          <span className="text-dark-on-surface-variant">Heading Color</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-dark-on-surface-variant">
              {styleConfig.palette.headingColor}
            </span>
            <input
              type="color"
              value={styleConfig.palette.headingColor}
              onChange={(e) =>
                onUpdateStyle({
                  themePresetId: 'custom',
                  palette: { headingColor: e.target.value },
                })
              }
              aria-label="Heading color"
              className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border border-white/20"
            />
          </div>
        </label>

        <button
          type="button"
          onClick={() =>
            onUpdateStyle({ headingNumbering: !styleConfig.headingNumbering })
          }
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-medium smooth-press ${
            styleConfig.headingNumbering
              ? 'bg-ink-blue/20 border-ink-blue/40 text-ink-blue'
              : 'bg-white/5 border-white/10 text-dark-on-surface-variant hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2">
            <Hash className="w-3.5 h-3.5" />
            Auto-number headings (1, 1.1, 1.1.1)
          </span>
          <span className="font-mono text-[10px]">
            {styleConfig.headingNumbering ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>
    </div>
  );
}
