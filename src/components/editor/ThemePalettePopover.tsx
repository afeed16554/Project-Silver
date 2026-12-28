import { useState } from 'react';
import { AlertTriangle, Check, Copy, Layers, Palette, Sparkles, X } from 'lucide-react';
import type {
  NoteColorPalette,
  NoteStyleConfig,
  NoteStyleConfigPatch,
  PagelessWidthId,
} from '../../types';
import { NOTE_STYLE_PRESETS, cloneStyleConfig } from '../../utils/stylePresets';
import {
  getContrastGrade,
  getContrastRatio,
  pickReadableHeadingColor,
  pickReadableMutedColor,
  pickReadableTextColor,
} from '../../utils/contrast';
import { PAGELESS_WIDTH_PRESETS } from '../../utils/canvasLayout';
import { ColorWheelPicker, type ColorWheelMode } from '../ColorWheelPicker';

interface ThemePalettePopoverProps {
  open: boolean;
  styleConfig: NoteStyleConfig;
  hasFolder: boolean;
  onUpdateStyle: (patch: NoteStyleConfigPatch) => void;
  onApplyToFolder?: (styleConfig: NoteStyleConfig) => void;
  onCopyFormat: () => void;
  onPasteFormat: () => void;
  canPasteFormat: boolean;
  onSaveAsTemplate: (name: string, includeBlocks: boolean) => void;
  onClose: () => void;
}

const SOFT_PAGE_SWATCHES = [
  { label: 'Paper', hex: '#F9F8F6' },
  { label: 'Cream', hex: '#F6F0E4' },
  { label: 'Sage', hex: '#EEF2EE' },
  { label: 'Mist', hex: '#EEF3F9' },
  { label: 'Slate', hex: '#1F2228' },
  { label: 'Blueprint', hex: '#132033' },
  { label: 'OLED', hex: '#121214' },
];

type PaletteSlot = keyof Pick<NoteColorPalette, 'pageBg' | 'accent' | 'textPrimary' | 'canvasBg'>;

export function ThemePalettePopover({
  open,
  styleConfig,
  hasFolder,
  onUpdateStyle,
  onApplyToFolder,
  onCopyFormat,
  onPasteFormat,
  canPasteFormat,
  onSaveAsTemplate,
  onClose,
}: ThemePalettePopoverProps) {
  const [activeSlot, setActiveSlot] = useState<PaletteSlot>('pageBg');
  const [wheelMode, setWheelMode] = useState<ColorWheelMode>('square');
  const [showWheel, setShowWheel] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [includeBlocks, setIncludeBlocks] = useState(false);
  const [templateSaved, setTemplateSaved] = useState(false);

  if (!open) return null;

  const contrastRatio = getContrastRatio(
    styleConfig.palette.textPrimary,
    styleConfig.palette.pageBg,
  );
  const contrastGrade = getContrastGrade(contrastRatio);
  const isLowContrast = contrastRatio < 4.5;

  const handleAutoFixContrast = () => {
    const bg = styleConfig.palette.pageBg;
    onUpdateStyle({
      themePresetId: 'custom',
      palette: {
        textPrimary: pickReadableTextColor(bg),
        textMuted: pickReadableMutedColor(bg),
        headingColor: pickReadableHeadingColor(bg),
      },
    });
  };

  const handleSaveTemplate = () => {
    const clean = templateName.trim() || 'Custom Note Style';
    onSaveAsTemplate(clean, includeBlocks);
    setTemplateName('');
    setTemplateSaved(true);
    setTimeout(() => setTemplateSaved(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-label="Theme palette and page layout"
      className="fixed z-50 right-3 left-3 sm:left-auto sm:right-4 top-[calc(env(safe-area-inset-top,0px)+64px)] sm:w-[348px] max-h-[calc(100dvh-90px)] overflow-y-auto rounded-2xl bg-[#1E1E22]/96 backdrop-blur-2xl border border-white/15 shadow-2xl p-4 text-white animate-menu-in"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-ink-blue" />
          <span className="text-sm font-semibold">Theme & Format</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close theme palette"
          className="w-7 h-7 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-white hover:bg-white/10 smooth-press"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 6 Semantic Theme Presets */}
      <div className="mt-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-dark-on-surface-variant mb-2">
          Presets
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {NOTE_STYLE_PRESETS.map((preset) => {
            const active = styleConfig.themePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onUpdateStyle({
                    ...cloneStyleConfig(preset.config),
                    pageMode: styleConfig.pageMode,
                    pagelessWidth: styleConfig.pagelessWidth,
                  })
                }
                className={`p-2 rounded-xl border text-left flex items-center gap-2 smooth-press ${
                  active
                    ? 'border-ink-blue bg-ink-blue/15'
                    : 'border-white/10 bg-white/4 hover:bg-white/8'
                }`}
              >
                <span
                  className="w-7 h-7 rounded-lg shrink-0 border flex items-center justify-center text-[10px] font-bold"
                  style={{
                    backgroundColor: preset.config.palette.pageBg,
                    color: preset.config.palette.headingColor,
                    borderColor: preset.config.palette.borderSubtle,
                  }}
                >
                  Aa
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{preset.name}</div>
                  <div
                    className="h-1 w-8 rounded-full mt-1"
                    style={{ backgroundColor: preset.config.palette.accent }}
                  />
                </div>
                {active && <Check className="w-3.5 h-3.5 text-ink-blue shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Reading Layout Mode (Paged vs Pageless + Width) */}
      <div className="mt-4 pt-3 border-t border-white/10">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-dark-on-surface-variant">
            Page Layout
          </span>
          <div className="inline-flex rounded-xl p-0.5 bg-white/5 border border-white/10">
            {(['paged', 'pageless'] as const).map((pm) => (
              <button
                key={pm}
                type="button"
                onClick={() => onUpdateStyle({ pageMode: pm })}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize smooth-press ${
                  styleConfig.pageMode === pm
                    ? 'bg-ink-blue text-[#0F172A]'
                    : 'text-dark-on-surface-variant hover:text-white'
                }`}
              >
                {pm}
              </button>
            ))}
          </div>
        </div>
        {styleConfig.pageMode === 'pageless' && (
          <div className="grid grid-cols-4 gap-1 mt-2">
            {PAGELESS_WIDTH_PRESETS.map((wp) => {
              const selected = (styleConfig.pagelessWidth ?? 'standard') === wp.id;
              return (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() =>
                    onUpdateStyle({ pagelessWidth: wp.id as PagelessWidthId })
                  }
                  className={`py-1.5 rounded-lg text-[11px] font-medium border smooth-press ${
                    selected
                      ? 'bg-ink-blue/20 border-ink-blue/45 text-ink-blue'
                      : 'bg-white/5 border-white/10 text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  {wp.shortLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Soft page swatches + WCAG contrast indicator */}
      <div className="mt-4 pt-3 border-t border-white/10">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-dark-on-surface-variant">
            Page Color
          </span>
          <button
            type="button"
            onClick={() => setShowWheel((v) => !v)}
            className="text-[11px] text-ink-blue hover:underline font-medium"
          >
            {showWheel ? 'Hide Color Wheel' : 'Custom Wheel'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {SOFT_PAGE_SWATCHES.map((sw) => (
            <button
              key={sw.hex}
              type="button"
              title={sw.label}
              aria-label={`Set page color to ${sw.label}`}
              onClick={() =>
                onUpdateStyle({
                  themePresetId: 'custom',
                  palette: {
                    pageBg: sw.hex,
                    textPrimary: pickReadableTextColor(sw.hex),
                    textMuted: pickReadableMutedColor(sw.hex),
                    headingColor: pickReadableHeadingColor(sw.hex),
                  },
                })
              }
              className={`w-7 h-7 rounded-full border-2 smooth-press ${
                styleConfig.palette.pageBg.toUpperCase() === sw.hex.toUpperCase()
                  ? 'border-ink-blue scale-110'
                  : 'border-white/25'
              }`}
              style={{ backgroundColor: sw.hex }}
            />
          ))}
        </div>

        {showWheel && (
          <div className="mt-3 p-2.5 rounded-xl bg-black/25 border border-white/10 flex flex-col items-center gap-2">
            <div className="grid grid-cols-4 gap-1 w-full">
              {([
                ['pageBg', 'Page'],
                ['canvasBg', 'Canvas'],
                ['textPrimary', 'Text'],
                ['accent', 'Accent'],
              ] as Array<[PaletteSlot, string]>).map(([slot, label]) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  className={`py-1 rounded-lg text-[10.5px] font-semibold smooth-press ${
                    activeSlot === slot
                      ? 'bg-ink-blue/25 text-ink-blue'
                      : 'text-dark-on-surface-variant hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <ColorWheelPicker
              color={styleConfig.palette[activeSlot]}
              wheelMode={wheelMode}
              onChangeMode={setWheelMode}
              onChangeColor={(hex) =>
                onUpdateStyle({
                  themePresetId: 'custom',
                  palette: { [activeSlot]: hex },
                })
              }
            />
          </div>
        )}

        {/* WCAG Contrast Check */}
        <div
          className={`mt-3 px-2.5 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
            isLowContrast
              ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
              : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {isLowContrast ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Check className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate font-mono tabular-nums">
              {contrastRatio.toFixed(2)}:1 · {contrastGrade}
            </span>
          </span>
          {isLowContrast && (
            <button
              type="button"
              onClick={handleAutoFixContrast}
              className="shrink-0 px-2 py-0.5 rounded-lg bg-amber-400/25 hover:bg-amber-400/35 text-amber-100 font-semibold smooth-press"
            >
              Auto-fix text color
            </button>
          )}
        </div>
      </div>

      {/* Copy Format & Apply to Folder */}
      <div className="mt-4 pt-3 border-t border-white/10 flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onCopyFormat}
            className="px-2.5 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5 smooth-press"
          >
            <Copy className="w-3.5 h-3.5 text-ink-blue" />
            Copy format
          </button>
          <button
            type="button"
            disabled={!canPasteFormat}
            onClick={onPasteFormat}
            className="px-2.5 py-2 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 smooth-press"
          >
            <Sparkles className="w-3.5 h-3.5 text-ink-blue" />
            Paste format
          </button>
        </div>

        {hasFolder && onApplyToFolder && (
          <button
            type="button"
            onClick={() => onApplyToFolder(styleConfig)}
            className="w-full px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5 text-dark-on-surface smooth-press"
          >
            <Layers className="w-3.5 h-3.5 text-ink-blue" />
            Apply to entire folder
          </button>
        )}

        {/* Save as Template */}
        <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-dark-on-surface-variant">
            Save as Course / Project Template
          </span>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="Template name..."
              aria-label="Template name"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-white placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:border-ink-blue/60"
            />
            <button
              type="button"
              onClick={handleSaveTemplate}
              className="shrink-0 px-3 py-1.5 rounded-xl bg-ink-blue text-[#0F172A] text-xs font-semibold hover:brightness-110 smooth-press"
            >
              {templateSaved ? 'Saved' : 'Save'}
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-dark-on-surface-variant cursor-pointer">
            <input
              type="checkbox"
              checked={includeBlocks}
              onChange={(e) => setIncludeBlocks(e.target.checked)}
              className="accent-[#8EA8FF]"
            />
            Include current page blocks (structure only)
          </label>
        </div>
      </div>
    </div>
  );
}
