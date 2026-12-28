export type NoteType = 'document' | 'notes';
export type NoteGroup = 'today' | 'week';
export type NotePreviewKind = 'cover' | 'doc' | 'table' | 'sketch' | 'locked';
export type LibraryCategory = 'all' | 'document' | 'notes' | 'voice' | 'folders' | 'bookmarks';
export type ViewMode = 'live' | 'detail';
export type EditorMode = 'stylus' | 'typing' | 'reading';

export type DrawingTool =
  | 'highlighter'
  | 'pen'
  | 'fineliner'
  | 'eraser'
  | 'lasso'
  | 'shape'
  | 'laser'
  | 'tape';
export type PenType = 'fountain' | 'calligraphy' | 'fineliner' | 'pencil' | 'brush';
export type ShapeKind = 'line' | 'rect' | 'ellipse' | 'arrow';
export type EraserBehavior = 'stroke' | 'area';
export type LineStyle = 'solid' | 'dashed' | 'dotted' | 'dash-dot';
export type HighlighterShape = 'chisel' | 'rounded';
export type LaserStyle = 'line' | 'bordered' | 'dot';
export type LaserColorMode = 'rainbow' | 'single';
export type TapePattern =
  | 'solid'
  | 'stripes-blue'
  | 'stripes-pink'
  | 'dots'
  | 'diagonal'
  | 'grid'
  | 'waves';

export interface HighlighterConfig {
  shape: HighlighterShape;
  width: number;
  opacity: number;
  color: string;
  straighten: boolean;
}

export interface LaserConfig {
  style: LaserStyle;
  colorMode: LaserColorMode;
  color: string;
  borderColor: string;
  fillColor: string;
}

export interface TapeConfig {
  mode: 'color' | 'pattern';
  color: string;
  pattern: TapePattern;
  width: number;
  straighten: boolean;
}

export interface EraserConfig {
  size: number;
  highlighterOnly: boolean;
  tapeOnly: boolean;
}

export type PageTemplate =
  | 'blank'
  | 'lined'
  | 'lined-narrow'
  | 'lined-wide'
  | 'grid'
  | 'grid-narrow'
  | 'cornell'
  | 'dot-grid'
  | 'planner'
  | 'checklist'
  | 'journal'
  | 'storyboard';

export type CoverPaletteId = 'cobalt' | 'sage' | 'coral' | 'butter' | 'charcoal' | 'sky';
export type CoverStyleId = 'minimal' | 'spiral' | 'spine' | 'summary' | 'wave' | 'band' | 'frame' | 'split';
export type CoverStickerId = 'none' | 'note' | 'work' | 'school' | 'book' | 'list';
export type CoverCategory = 'pattern' | 'illustration' | 'text';
export type PageTemplateCategory = 'basic' | 'academic' | 'planners' | 'journals' | 'creative';

export type ScrollDirection = 'vertical' | 'horizontal' | 'two-page';
export type PageBackgroundId = 'transparent' | 'paper-white' | 'warm-cream' | 'soft-blush' | 'pale-ice' | 'dark-ink';
export type PageSizeId = 'auto' | 'a4' | 'a5' | 'letter' | 'legal' | 'wide';
export type PageOrientation = 'vertical' | 'horizontal';

export interface StrokePoint {
  x: number;
  y: number;
  p?: number;
  tiltX?: number;
  tiltY?: number;
  twist?: number;
  t?: number;
}

export interface Stroke {
  id: string;
  color: string;
  tool: 'pen' | 'highlighter' | 'fineliner' | 'shape' | 'tape';
  penType?: PenType;
  shapeKind?: ShapeKind;
  lineStyle?: LineStyle;
  highlighterShape?: HighlighterShape;
  tapePattern?: TapePattern;
  peeled?: boolean;
  variableThickness?: boolean;
  width: number;
  opacity?: number;
  points: StrokePoint[];
  straightened?: boolean;
  audioRecordingId?: string;
  audioTimeMs?: number;
}

export type AttachmentKind = 'image' | 'pdf' | 'audio' | 'recording' | 'scan';

export interface AttachmentCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AttachmentRef {
  id: string;
  kind: AttachmentKind;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
  durationMs?: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  zIndex?: number;
  rotation?: number;
  crop?: AttachmentCrop;
}

export interface StickyNoteItem {
  id: string;
  text: string;
  color: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface TextBoxItem {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
}

export interface EquationItem {
  id: string;
  latex: string;
  x: number;
  y: number;
  width?: number;
  fontSize?: number;
  color?: string;
}

export interface NotePage {
  id: string;
  label: string;
  bookmarked: boolean;
  html: string;
  strokes: Stroke[];
  attachments: AttachmentRef[];
  stickyNotes: StickyNoteItem[];
  textBoxes: TextBoxItem[];
  equations?: EquationItem[];
  template?: PageTemplate;
  background?: PageBackgroundId;
  blocks?: import('./types/structuredNotes').StructuredBlock[];
  pdfPageImageId?: string;
  pdfSourceBlobId?: string;
  pdfPageNumber?: number;
}

export interface CoverConfig {
  enabled: boolean;
  category: CoverCategory;
  palette: CoverPaletteId;
  style: CoverStyleId;
  sticker: CoverStickerId;
}

export interface NoteEditorPrefs {
  drawingTool: DrawingTool;
  penType: PenType;
  shapeKind: ShapeKind;
  currentColor: string;
  strokeWidth: number;
  strokeOpacity: number;
  lineStyle: LineStyle;
  variableThickness: boolean;
  straightenLines: boolean;
  highlighterConfig: HighlighterConfig;
  laserConfig: LaserConfig;
  tapeConfig: TapeConfig;
  eraserConfig: EraserConfig;
  fontIdx: number;
  sizeIdx: number;
  fontSizePx?: number;
  spacingIdx: number;
  alignMode: 'left' | 'center' | 'right';
  inkLayerVisible: boolean;
  canvasLocked: boolean;
  zoom?: number;
  toolbarSwatches?: string[];
  typingSwatches?: string[];
  typingColor?: string;
  typingHighlightColor?: string;
}

export interface NoteItem {
  id: string;
  type: NoteType;
  group: NoteGroup;
  preview: NotePreviewKind;
  title: string;
  mode: string;
  updated: string;
  updatedAt: number;
  excerpt: string;
  folderId?: string;
  tags: string[];
  favorite: boolean;
  locked: boolean;
  pageTemplate: PageTemplate;
  scrollDirection: ScrollDirection;
  pageBackground: PageBackgroundId;
  pageSize?: PageSizeId;
  pageOrientation?: PageOrientation;
  adjustDarkMode: boolean;
  cover: CoverConfig;
  pages: NotePage[];
  activePageIndex: number;
  defaultEditorMode: EditorMode;
  fingerDrawing: boolean;
  mathsSolver: boolean;
  editorPrefs?: Partial<NoteEditorPrefs>;
  styleConfig?: import('./types/structuredNotes').NoteStyleConfig;
}

export interface FolderItem {
  id: string;
  name: string;
  tab: string;
  body: string;
}

/* ===========================
   Universal Multi-Brand Stylus Types
   =========================== */

export type InputSourceKind = 'pen' | 'touch' | 'mouse' | 'unknown';
export type PalmRejectionMode = 'strict' | 'balanced' | 'relaxed';
export type PressureCurve = 'linear' | 'soft' | 'firm' | 's-curve';
export type StylusButtonId = 'primary' | 'secondary' | 'eraser';
export type ButtonShortcut =
  | 'none'
  | 'eraser'
  | 'laser'
  | 'tape'
  | 'brush'
  | 'pen'
  | 'highlighter'
  | 'lasso'
  | 'undo'
  | 'toggle-mode';
export type PreferredStylusProfile =
  | 'auto'
  | 'samsung-spen'
  | 'xiaomi-smart-pen'
  | 'oneplus-stylo'
  | 'wacom'
  | 'generic-active'
  | 'capacitive';

export interface DeviceCapabilityProfile {
  id: string;
  label: string;
  pointerType: InputSourceKind;
  pressureSupported: boolean;
  pressureMin: number;
  pressureMax: number;
  tiltSupported: boolean;
  twistSupported: boolean;
  hoverSupported: boolean;
  barrelButtonSupported: boolean;
  eraserButtonSupported: boolean;
  palmRejectionLevel: 'os-and-app' | 'app-only' | 'none';
  observedFeatures: string[];
  lastSeenAt: number;
}

export interface NormalizedInputPoint {
  pointerId: number;
  pointerType: InputSourceKind;
  x: number;
  y: number;
  rawPressure: number;
  pressure: number;
  pressureAvailable: boolean;
  tiltX: number;
  tiltY: number;
  twist: number;
  azimuth: number;
  altitude: number;
  width: number;
  height: number;
  buttons: number;
  isEraserButton: boolean;
  isBarrelButton: boolean;
  isSecondaryButton: boolean;
  activeButtonId: StylusButtonId | null;
  isHover: boolean;
  timestamp: number;
  phase: 'hover' | 'down' | 'move' | 'up' | 'cancel';
}

export interface StylusSettings {
  autoDetect: boolean;
  preferredProfile: PreferredStylusProfile;
  palmRejectionMode: PalmRejectionMode;
  palmRejectionSensitivity: number; // 0..100
  fingerDrawing: boolean;
  fingerNavigation: boolean;
  pressureSensitivity: number; // 0..100
  pressureCurve: PressureCurve;
  tiltResponse: boolean;
  hoverPreview: boolean;
  buttonShortcut: ButtonShortcut;
  secondaryButtonShortcut: ButtonShortcut;
  eraserButtonShortcut: ButtonShortcut;
  eraserBehavior: EraserBehavior;
}

export type HandwritingLanguageId =
  | 'en-US'
  | 'bn-BD'
  | 'bn-IN'
  | 'hi-IN'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE'
  | 'ar-SA'
  | 'ja-JP'
  | 'ko-KR'
  | 'zh-CN';

export interface ToolbarItemConfig {
  id: string;
  label: string;
  enabled: boolean;
}

export interface AppAdvancedSettings {
  quickTools: boolean;
  stylusToolbarItems: ToolbarItemConfig[];
  typingToolbarItems: ToolbarItemConfig[];
  hideScrollBarWhileEditing: boolean;
  blockBackButtonWhileEditing: boolean;
  hideNavigationBarWhileHandwriting: boolean;
  showLinksInNotes: boolean;
  showWebPreviews: boolean;
  showActionShortcutsNextToHandwriting: boolean;
  handwritingRecognition: boolean;
  handwritingLanguage: HandwritingLanguageId;
  matchStyleWhenPasting: boolean;
}

export interface StoredAttachmentRecord {
  id: string;
  noteId: string;
  pageId: string;
  kind: AttachmentKind;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: number;
}

export interface WorkspaceSnapshot {
  notes: NoteItem[];
  folders: FolderItem[];
  lastOpenedId: string | null;
  darkMode: boolean;
  stylusSettings: StylusSettings;
  appSettings?: AppAdvancedSettings;
  lockPolicy?: import('./utils/noteSecurity').NoteLockPolicy;
  savedStyleTemplates?: import('./types/structuredNotes').NoteTemplatePreset[];
}

export * from './types/structuredNotes';
