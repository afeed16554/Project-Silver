import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eraser,
  MousePointerClick,
  PenTool,
  RotateCcw,
  Sliders,
  X,
} from 'lucide-react';
import { StylusInputManager } from '../engine/stylus/StylusInputManager';
import {
  detectStylusButton,
  getButtonShortcutLabel,
  STYLUS_BUTTON_OPTIONS,
  type DetectedStylusButton,
} from '../engine/stylus/stylusButtons';
import { STYLUS_PROFILE_PRESETS } from '../engine/stylus/StylusSettingsManager';
import type {
  ButtonShortcut,
  DeviceCapabilityProfile,
  EraserBehavior,
  NormalizedInputPoint,
  PalmRejectionMode,
  PreferredStylusProfile,
  PressureCurve,
  Stroke,
  StylusButtonId,
  StylusSettings,
} from '../types';

interface StylusSettingsModalProps {
  open: boolean;
  initialTab?: 'settings' | 'diagnostics';
  settings: StylusSettings;
  onUpdateSettings: (patch: Partial<StylusSettings>) => void;
  onClose: () => void;
}

export function StylusSettingsModal({
  open,
  initialTab = 'settings',
  settings,
  onUpdateSettings,
  onClose,
}: StylusSettingsModalProps) {
  const [tab, setTab] = useState<'settings' | 'diagnostics'>(initialTab);
  const [lastPoint, setLastPoint] = useState<NormalizedInputPoint | null>(null);
  const [lastDecision, setLastDecision] = useState<string>('Awaiting input');
  const [profiles, setProfiles] = useState<DeviceCapabilityProfile[]>([]);
  const [diagHz, setDiagHz] = useState<number>(0);
  const [diagMaxGapMs, setDiagMaxGapMs] = useState<number>(0);
  const [detectedBtn, setDetectedBtn] = useState<
    (DetectedStylusButton & { pointerType: string; at: number }) | null
  >(null);
  const [isButtonPressedNow, setIsButtonPressedNow] = useState(false);
  const diagTimesRef = useRef<number[]>([]);
  const diagMaxGapRef = useRef<number>(0);
  const managerRef = useRef(new StylusInputManager());
  const testCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const strokesRef = useRef<Stroke[]>([]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  const handleDetectorPointer = (
    e: React.PointerEvent<HTMLDivElement>,
    phase: 'down' | 'move' | 'up',
  ) => {
    if (phase === 'down') {
      e.preventDefault();
    }
    const info = detectStylusButton(e.buttons, e.button);
    if (phase === 'up') {
      setIsButtonPressedNow(false);
      return;
    }
    if (info.buttonId || phase === 'down') {
      setDetectedBtn({
        ...info,
        pointerType: e.pointerType || 'unknown',
        at: Date.now(),
      });
      setIsButtonPressedNow(info.buttonId !== null);
    }
  };

  const redrawTestCanvas = useCallback(() => {
    const c = testCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    for (const s of strokesRef.current) {
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < s.points.length; i++) {
        const a = s.points[i - 1];
        const b = s.points[i];
        ctx.lineWidth = Math.max(1.2, s.width * (0.4 + (b.p ?? 0.5) * 1.4));
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, []);

  useEffect(() => {
    if (!open || tab !== 'diagnostics') return;
    const c = testCanvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    c.width = Math.max(300, Math.round(rect.width));
    c.height = 180;
    redrawTestCanvas();
  }, [open, tab, redrawTestCanvas]);

  if (!open) return null;

  const handleTestPointer = (
    e: React.PointerEvent<HTMLCanvasElement>,
    phase: 'hover' | 'down' | 'move' | 'up' | 'cancel',
  ) => {
    const c = testCanvasRef.current;
    if (!c) return;
    const bounds = c.getBoundingClientRect();
    const bundle = managerRef.current.normalizeEvent(e.nativeEvent, phase, bounds, settings, true);
    const pt = bundle.points[bundle.points.length - 1];
    if (pt) setLastPoint(pt);
    setProfiles(managerRef.current.capabilities.getProfiles());

    if (phase === 'down') {
      diagTimesRef.current = [performance.now()];
      diagMaxGapRef.current = 0;
      setDiagMaxGapMs(0);
      setLastDecision(bundle.decision.reason);
      if (!bundle.decision.allowDraw) return;
      c.setPointerCapture(e.pointerId);
      const st: Stroke = {
        id: `diag-${Date.now()}`,
        color: pt.pointerType === 'pen' ? '#8EA8FF' : pt.pointerType === 'touch' ? '#F7E28C' : '#FFFFFF',
        tool: 'pen',
        width: 4,
        points: [{ x: pt.x, y: pt.y, p: pt.pressure }],
      };
      activeStrokeRef.current = st;
      strokesRef.current.push(st);
    } else if (phase === 'move' && activeStrokeRef.current) {
      const now = performance.now();
      const prevTs = diagTimesRef.current[diagTimesRef.current.length - 1];
      if (prevTs !== undefined) {
        const gap = now - prevTs;
        if (gap > diagMaxGapRef.current) {
          diagMaxGapRef.current = gap;
          setDiagMaxGapMs(Math.round(gap));
        }
      }
      diagTimesRef.current.push(now);
      if (diagTimesRef.current.length > 30) diagTimesRef.current.shift();
      if (diagTimesRef.current.length >= 3) {
        const span = diagTimesRef.current[diagTimesRef.current.length - 1] - diagTimesRef.current[0];
        if (span > 0) setDiagHz(Math.round(((diagTimesRef.current.length - 1) * 1000) / span));
      }
      bundle.points.forEach((p) => {
        activeStrokeRef.current?.points.push({ x: p.x, y: p.y, p: p.pressure });
      });
      redrawTestCanvas();
    } else if (phase === 'up' || phase === 'cancel') {
      activeStrokeRef.current = null;
      if (phase === 'cancel') setLastDecision('Pointer cancelled safely');
    }
  };

  const curvePath = (() => {
    const pts: string[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const gain = 0.45 + (settings.pressureSensitivity / 100) * 1.15;
      let y = Math.max(0, Math.min(1, t * gain));
      if (settings.pressureCurve === 'soft') y = Math.pow(y, 0.68);
      if (settings.pressureCurve === 'firm') y = Math.pow(y, 1.48);
      if (settings.pressureCurve === 's-curve') y = y * y * (3 - 2 * y);
      pts.push(`${i === 0 ? 'M' : 'L'}${(t * 100).toFixed(1)} ${(100 - y * 100).toFixed(1)}`);
    }
    return pts.join(' ');
  })();

  const buttonRows: {
    id: StylusButtonId;
    title: string;
    subtitle: string;
    value: ButtonShortcut;
    onChange: (val: ButtonShortcut) => void;
  }[] = [
    {
      id: 'primary',
      title: 'Primary button',
      subtitle: 'Lower barrel button · bit 2',
      value: settings.buttonShortcut ?? 'eraser',
      onChange: (val) => onUpdateSettings({ buttonShortcut: val }),
    },
    {
      id: 'secondary',
      title: 'Secondary button',
      subtitle: 'Upper / aux barrel button · bit 4',
      value: settings.secondaryButtonShortcut ?? 'lasso',
      onChange: (val) => onUpdateSettings({ secondaryButtonShortcut: val }),
    },
    {
      id: 'eraser',
      title: 'Tail eraser / 3rd button',
      subtitle: 'Stylus eraser end · bit 32',
      value: settings.eraserButtonShortcut ?? 'eraser',
      onChange: (val) => onUpdateSettings({ eraserButtonShortcut: val }),
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stylusSettingsTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-dim/65 backdrop-blur-sm p-gutter-md sm:p-gutter-lg"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-dark-surface-container/95 backdrop-blur-2xl backdrop-saturate-150 border border-dark-primary/15 p-gutter-lg flex flex-col gap-gutter-lg shadow-2xl">
        <header className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <PenTool className="w-5 h-5 text-ink-blue" aria-hidden="true" />
            <h2 id="stylusSettingsTitle" className="font-headline text-headline-md text-dark-primary">
              Stylus &amp; Input
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close stylus settings"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-dark-surface-container-highest flex items-center justify-center text-dark-primary hover:bg-dark-surface-variant"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 p-gutter-xs rounded-full bg-dark-surface-container-low border border-dark-outline-variant/60">
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`py-gutter-xs rounded-full font-label text-label-md flex items-center justify-center gap-gutter-xs transition-colors ${
              tab === 'settings'
                ? 'bg-dark-surface-container-highest text-dark-primary'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            <Sliders className="w-4 h-4" aria-hidden="true" />
            Settings
          </button>
          <button
            type="button"
            onClick={() => setTab('diagnostics')}
            className={`py-gutter-xs rounded-full font-label text-label-md flex items-center justify-center gap-gutter-xs transition-colors ${
              tab === 'diagnostics'
                ? 'bg-dark-surface-container-highest text-dark-primary'
                : 'text-dark-on-surface-variant hover:text-dark-primary'
            }`}
          >
            <Activity className="w-4 h-4" aria-hidden="true" />
            Input Diagnostics
          </button>
        </div>

        {tab === 'settings' ? (
          <div className="flex flex-col gap-gutter-md">
            {/* Stylus Button Configuration (Interactive Live Detector + Function Mapping) */}
            <div className="rounded-lg bg-dark-surface-container-low/80 border border-dark-outline-variant/50 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <div>
                  <h3 className="font-title text-title-md text-dark-primary">
                    Stylus button configuration
                  </h3>
                  <p className="font-body text-label-md text-dark-on-surface-variant">
                    Press any stylus button on the pad below to detect it, then pick its tool.
                  </p>
                </div>
                {detectedBtn?.buttonId && (
                  <span className="px-2.5 py-1 rounded-full bg-ink-blue/20 border border-ink-blue/40 font-mono text-label-md text-ink-blue shrink-0">
                    {detectedBtn.buttonId.toUpperCase()}
                  </span>
                )}
              </div>

              {/* Interactive Press-to-Detect Pad */}
              <div
                role="region"
                aria-label="Stylus button detector pad"
                data-detected-button={detectedBtn?.buttonId ?? 'none'}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => handleDetectorPointer(e, 'down')}
                onPointerMove={(e) => handleDetectorPointer(e, 'move')}
                onPointerUp={(e) => handleDetectorPointer(e, 'up')}
                onPointerCancel={() => setIsButtonPressedNow(false)}
                className={`rounded-lg border-2 border-dashed p-gutter-md flex items-center justify-between gap-gutter-md select-none touch-none cursor-crosshair transition-colors ${
                  isButtonPressedNow
                    ? 'border-ink-blue bg-ink-blue/15'
                    : detectedBtn?.buttonId
                      ? 'border-ink-blue/50 bg-dark-surface-container/70'
                      : 'border-dark-outline-variant/70 bg-dark-surface-container-lowest/70 hover:border-dark-primary/35'
                }`}
              >
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      detectedBtn?.buttonId
                        ? 'bg-ink-blue text-dark-on-primary'
                        : 'bg-dark-surface-container-highest text-dark-on-surface-variant'
                    }`}
                  >
                    <MousePointerClick className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-label-lg text-dark-primary truncate">
                      {detectedBtn
                        ? detectedBtn.label
                        : 'Press or hover + hold stylus button here'}
                    </span>
                    <span className="font-mono text-[11px] text-dark-on-surface-variant truncate">
                      {detectedBtn
                        ? `${detectedBtn.pointerType} · ${detectedBtn.detail}`
                        : 'Supports Primary, Secondary, and Tail Eraser buttons'}
                    </span>
                  </div>
                </div>
                {detectedBtn?.buttonId && (
                  <span className="px-2 py-0.5 rounded-full bg-dark-surface-container-highest font-label text-label-sm text-dark-primary shrink-0">
                    {getButtonShortcutLabel(
                      detectedBtn.buttonId === 'primary'
                        ? settings.buttonShortcut
                        : detectedBtn.buttonId === 'secondary'
                          ? settings.secondaryButtonShortcut
                          : settings.eraserButtonShortcut,
                    )}
                  </span>
                )}
              </div>

              {/* Side-by-side Button -> Tool Function Rows */}
              <div className="flex flex-col gap-gutter-sm">
                {buttonRows.map((row) => {
                  const isHighlighted = detectedBtn?.buttonId === row.id;
                  return (
                    <div
                      key={row.id}
                      className={`rounded-md border px-gutter-md py-gutter-sm flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm transition-colors ${
                        isHighlighted
                          ? 'bg-ink-blue/12 border-ink-blue'
                          : 'bg-dark-surface-container/65 border-dark-outline-variant/40'
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-lg text-dark-primary flex items-center gap-1.5">
                          {row.title}
                          {isHighlighted && (
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-ink-blue text-dark-on-primary">
                              Active
                            </span>
                          )}
                        </span>
                        <span className="font-mono text-[11px] text-dark-on-surface-variant">
                          {row.subtitle}
                        </span>
                      </div>
                      <select
                        aria-label={`${row.title} function`}
                        value={row.value}
                        onChange={(e) => row.onChange(e.target.value as ButtonShortcut)}
                        className="sm:w-52 rounded-sm bg-dark-surface-container-lowest border border-dark-outline-variant px-gutter-sm py-1.5 text-body-md text-dark-primary focus:outline-none focus:border-ink-blue"
                      >
                        {STYLUS_BUTTON_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              {/* Eraser behavior */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-dark-outline-variant/40">
                <span className="font-label text-label-md text-dark-on-surface-variant">
                  Eraser mode
                </span>
                <div className="grid grid-cols-2 gap-gutter-xs p-gutter-xs rounded-full bg-dark-surface-container border border-dark-outline-variant/40 sm:w-52">
                  {(['stroke', 'area'] as EraserBehavior[]).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => onUpdateSettings({ eraserBehavior: b })}
                      className={`py-1 rounded-full capitalize font-label text-label-md flex items-center justify-center gap-1 ${
                        settings.eraserBehavior === b
                          ? 'bg-dark-surface-container-highest text-dark-primary'
                          : 'text-dark-on-surface-variant'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                      {b}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Automatic detection & Profile */}
            <div className="rounded-lg bg-dark-surface-container-low/80 border border-dark-outline-variant/50 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-title text-title-md text-dark-primary">
                    Automatic stylus detection
                  </div>
                  <div className="font-body text-body-md text-dark-on-surface-variant">
                    Prioritize active stylus capabilities exposed via Pointer Events.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoDetect}
                  onClick={() => onUpdateSettings({ autoDetect: !settings.autoDetect })}
                  className={`w-11 h-6 shrink-0 rounded-full p-0.5 flex items-center transition-colors ${
                    settings.autoDetect ? 'bg-dark-secondary-container' : 'bg-dark-surface-container-highest'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                      settings.autoDetect ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="preferred-stylus-profile"
                  className="font-label text-label-md text-dark-on-surface-variant"
                >
                  Preferred input profile
                </label>
                <select
                  id="preferred-stylus-profile"
                  value={settings.preferredProfile}
                  onChange={(e) => {
                    const p = e.target.value as PreferredStylusProfile;
                    const preset = STYLUS_PROFILE_PRESETS[p];
                    onUpdateSettings({ preferredProfile: p, ...(preset.defaults ?? {}) });
                  }}
                  className="w-full rounded-sm bg-dark-surface-container border border-dark-outline-variant px-gutter-md py-gutter-sm text-body-md text-dark-primary focus:outline-none focus:border-ink-blue"
                >
                  {(Object.keys(STYLUS_PROFILE_PRESETS) as PreferredStylusProfile[]).map((k) => (
                    <option key={k} value={k}>
                      {STYLUS_PROFILE_PRESETS[k].label}
                    </option>
                  ))}
                </select>
                <p className="font-body text-label-md text-dark-on-surface-variant">
                  {STYLUS_PROFILE_PRESETS[settings.preferredProfile].note}
                </p>
              </div>
            </div>

            {/* Palm Rejection */}
            <div className="rounded-lg bg-dark-surface-container-low/80 border border-dark-outline-variant/50 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-title text-title-md text-dark-primary">Palm rejection mode</span>
                <span className="font-mono text-label-md text-dark-on-surface-variant">
                  App-level filter
                </span>
              </div>

              <div className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded-full bg-dark-surface-container border border-dark-outline-variant/40">
                {(['strict', 'balanced', 'relaxed'] as PalmRejectionMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateSettings({ palmRejectionMode: mode })}
                    className={`py-gutter-xs rounded-full capitalize font-label text-label-md transition-colors ${
                      settings.palmRejectionMode === mode
                        ? 'bg-dark-surface-container-highest text-dark-primary'
                        : 'text-dark-on-surface-variant hover:text-dark-primary'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between font-label text-label-md text-dark-on-surface-variant">
                  <span>Sensitivity</span>
                  <span className="font-mono tabular-nums text-dark-primary">
                    {settings.palmRejectionSensitivity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.palmRejectionSensitivity}
                  onChange={(e) => onUpdateSettings({ palmRejectionSensitivity: Number(e.target.value) })}
                  className="w-full accent-ink-blue"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-xs border-t border-dark-outline-variant/40">
                <label className="flex items-center justify-between gap-gutter-sm cursor-pointer">
                  <span className="font-body text-body-md text-dark-primary">Finger drawing</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.fingerDrawing}
                    onClick={() => onUpdateSettings({ fingerDrawing: !settings.fingerDrawing })}
                    className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                      settings.fingerDrawing ? 'bg-dark-secondary-container' : 'bg-dark-surface-container-highest'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                        settings.fingerDrawing ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </label>

                <label className="flex items-center justify-between gap-gutter-sm cursor-pointer">
                  <span className="font-body text-body-md text-dark-primary">Finger navigation</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.fingerNavigation}
                    onClick={() => onUpdateSettings({ fingerNavigation: !settings.fingerNavigation })}
                    className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                      settings.fingerNavigation ? 'bg-dark-secondary-container' : 'bg-dark-surface-container-highest'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                        settings.fingerNavigation ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </label>
              </div>
              <p className="font-body text-label-md text-dark-on-surface-variant">
                Note: A browser app cannot guarantee hardware-level palm rejection on every Android device. OS rejection is supplemented by pointer-ID priority and contact-size filtering.
              </p>
            </div>

            {/* Pressure & Tilt */}
            <div className="rounded-lg bg-dark-surface-container-low/80 border border-dark-outline-variant/50 p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-start justify-between gap-gutter-md">
                <div className="flex-1 flex flex-col gap-gutter-sm">
                  <span className="font-title text-title-md text-dark-primary">Pressure response</span>
                  <div className="grid grid-cols-4 gap-gutter-xs">
                    {(['linear', 'soft', 'firm', 's-curve'] as PressureCurve[]).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => onUpdateSettings({ pressureCurve: c })}
                        className={`py-gutter-xs rounded-sm font-label text-label-md capitalize transition-colors ${
                          settings.pressureCurve === c
                            ? 'bg-dark-surface-container-highest text-dark-primary border border-ink-blue'
                            : 'bg-dark-surface-container text-dark-on-surface-variant border border-dark-outline-variant/40'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between font-label text-label-md text-dark-on-surface-variant">
                    <span>Pressure gain</span>
                    <span className="font-mono tabular-nums text-dark-primary">
                      {settings.pressureSensitivity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={settings.pressureSensitivity}
                    onChange={(e) => onUpdateSettings({ pressureSensitivity: Number(e.target.value) })}
                    className="w-full accent-ink-blue"
                  />
                </div>
                <div className="w-20 h-20 shrink-0 rounded-sm bg-dark-surface-container-lowest border border-dark-outline-variant/60 p-1.5">
                  <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
                    <line x1="0" y1="100" x2="100" y2="0" stroke="rgba(142,145,147,0.3)" strokeDasharray="4 4" />
                    <path d={curvePath} stroke="#8EA8FF" strokeWidth="3" fill="none" strokeLinecap="round" />
                  </svg>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-xs border-t border-dark-outline-variant/40">
                <label className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-body text-body-md text-dark-primary">Tilt response</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.tiltResponse}
                    onClick={() => onUpdateSettings({ tiltResponse: !settings.tiltResponse })}
                    className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                      settings.tiltResponse ? 'bg-dark-secondary-container' : 'bg-dark-surface-container-highest'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                        settings.tiltResponse ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </label>

                <label className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-body text-body-md text-dark-primary">Hover preview</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.hoverPreview}
                    onClick={() => onUpdateSettings({ hoverPreview: !settings.hoverPreview })}
                    className={`w-11 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                      settings.hoverPreview ? 'bg-dark-secondary-container' : 'bg-dark-surface-container-highest'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-dark-primary transition-transform ${
                        settings.hoverPreview ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </label>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            <div className="rounded-lg bg-dark-surface-container-lowest border border-dark-outline-variant/60 overflow-hidden relative">
              <canvas
                ref={testCanvasRef}
                onPointerDown={(e) => handleTestPointer(e, 'down')}
                onPointerMove={(e) => handleTestPointer(e, e.buttons === 0 ? 'hover' : 'move')}
                onPointerUp={(e) => handleTestPointer(e, 'up')}
                onPointerCancel={(e) => handleTestPointer(e, 'cancel')}
                className="w-full h-[180px] touch-none cursor-crosshair block"
              />
              <button
                type="button"
                aria-label="Clear test canvas"
                onClick={() => {
                  strokesRef.current = [];
                  redrawTestCanvas();
                }}
                className="absolute top-gutter-sm right-gutter-sm px-gutter-sm py-gutter-xs rounded-full bg-dark-surface-container/90 border border-dark-outline-variant/60 font-label text-label-md text-dark-primary flex items-center gap-1 hover:bg-dark-surface-container-highest"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
              <span className="pointer-events-none absolute bottom-gutter-sm left-gutter-md font-label text-label-md text-dark-on-surface-variant/75">
                Draw or hover here with a stylus, finger, or mouse to inspect PointerEvent data
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
              {[
                { label: 'Pointer type', value: lastPoint?.pointerType ?? '—' },
                { label: 'Pressure', value: lastPoint ? `${lastPoint.pressure.toFixed(2)}${lastPoint.pressureAvailable ? '' : ' (fallback)'}` : '—' },
                { label: 'Tilt X / Y', value: lastPoint ? `${Math.round(lastPoint.tiltX)}° / ${Math.round(lastPoint.tiltY)}°` : '—' },
                { label: 'Twist', value: lastPoint ? `${Math.round(lastPoint.twist)}°` : '—' },
                { label: 'Dimensions', value: lastPoint ? `${Math.round(lastPoint.width)}×${Math.round(lastPoint.height)}px` : '—' },
                { label: 'Buttons', value: lastPoint ? `${lastPoint.buttons}${lastPoint.isEraserButton ? ' (eraser)' : lastPoint.isBarrelButton ? ' (barrel)' : ''}` : '—' },
                { label: 'Hover state', value: lastPoint ? (lastPoint.isHover ? 'Hovering' : 'Contact') : '—' },
                { label: 'Pointer ID', value: lastPoint ? String(lastPoint.pointerId) : '—' },
                { label: 'Sample rate', value: diagHz > 0 ? `${diagHz} Hz` : '—' },
                { label: 'Max gap', value: diagMaxGapMs > 0 ? `${diagMaxGapMs} ms` : '—' },
              ].map((row) => (
                <div
                  key={row.label}
                  className="rounded-sm bg-dark-surface-container-low border border-dark-outline-variant/40 p-gutter-sm flex flex-col gap-0.5"
                >
                  <span className="font-label text-label-md text-dark-on-surface-variant">{row.label}</span>
                  <span className="font-mono text-mono-sm tabular-nums text-dark-primary truncate">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-lg bg-dark-surface-container-low border border-dark-outline-variant/50 p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-dark-primary">Palm rejection decision</span>
                <span className="font-mono text-mono-sm text-ink-blue">{lastDecision}</span>
              </div>
              {profiles.length === 0 ? (
                <span className="font-body text-body-md text-dark-on-surface-variant">
                  No pointers observed yet. Interact with the test area above.
                </span>
              ) : (
                <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
                  {profiles.map((prof) => (
                    <div
                      key={prof.id}
                      className="flex items-center justify-between gap-gutter-sm py-1 border-t border-dark-outline-variant/30 font-body text-body-md"
                    >
                      <span className="flex items-center gap-gutter-xs text-dark-primary">
                        <CheckCircle2 className="w-4 h-4 text-ink-blue shrink-0" aria-hidden="true" />
                        {prof.label}
                      </span>
                      <span className="font-mono text-label-md text-dark-on-surface-variant truncate">
                        {prof.observedFeatures.length > 0 ? prof.observedFeatures.join(' · ') : 'Basic pointer'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
