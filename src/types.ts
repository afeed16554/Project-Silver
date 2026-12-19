export type NoteType = 'document' | 'notes';
export type NoteGroup = 'today' | 'week';
export type NotePreviewKind = 'cover' | 'doc' | 'table' | 'sketch' | 'locked';
export type LibraryCategory = 'all' | 'document' | 'notes' | 'folders' | 'bookmarks';
export type ViewMode = 'live' | 'detail';
export type EditorMode = 'stylus' | 'typing' | 'reading';

export type DrawingTool = 'highlighter' | 'pen' | 'fineliner' | 'eraser' | 'lasso' | 'shape';
export type PenType = 'fountain' | 'calligraphy' | 'fineliner' | 'pencil' | 'brush';
export type ShapeKind = 'line' | 'rect' | 'ellipse' | 'arrow';
export type EraserBehavior = 'stroke' | 'area';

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
  tool: 'pen' | 'highlighter' | 'fineliner' | 'shape';
  penType?: PenType;
  shapeKind?: ShapeKind;
  width: number;
  opacity?: number;
  points: StrokePoint[];
  straightened?: boolean;
}

export type AttachmentKind = 'image' | 'pdf' | 'audio' | 'recording' | 'scan';

export interface AttachmentRef {
  id: string;
  kind: AttachmentKind;
  name: string;
  mimeType: string;
  size: number;
  createdAt: number;
  x?: number;
  y?: number;
  width?: number;
}

export interface StickyNoteItem {
  id: string;
  text: string;
  color: string;
  x: number;
  y: number;
}

export interface TextBoxItem {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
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
  template?: PageTemplate;
  background?: PageBackgroundId;
}

export interface CoverConfig {
  enabled: boolean;
  category: CoverCategory;
  palette: CoverPaletteId;
  style: CoverStyleId;
  sticker: CoverStickerId;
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
  adjustDarkMode: boolean;
  cover: CoverConfig;
  pages: NotePage[];
  activePageIndex: number;
  defaultEditorMode: EditorMode;
  fingerDrawing: boolean;
  mathsSolver: boolean;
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
export type ButtonShortcut = 'none' | 'eraser' | 'undo' | 'lasso' | 'toggle-mode';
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
  eraserBehavior: EraserBehavior;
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
}
