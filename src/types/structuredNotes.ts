export type ThemePresetId =
  | 'paper-clean'
  | 'warm-cream'
  | 'soft-slate'
  | 'blueprint-study'
  | 'sage-calm'
  | 'midnight-oled'
  | 'custom';

export type NotePageMode = 'paged' | 'pageless';

export type PagelessWidthId = 'narrow' | 'standard' | 'wide' | 'full';

export interface TypographyToken {
  /** Font size in pixels (e.g. 28 for H1, 15 for body). */
  fontSizePx: number;
  /** Numeric CSS font weight (400..800). */
  fontWeight: number;
  /** Unitless line-height multiplier (e.g. 1.25, 1.65). */
  lineHeight: number;
  /** CSS letter-spacing value (e.g. '-0.02em', '0em'). */
  letterSpacing: string;
  /** Optional font family override for this role. */
  fontFamily?: string;
}

export interface NoteTypographyConfig {
  h1: TypographyToken;
  h2: TypographyToken;
  h3: TypographyToken;
  body: TypographyToken;
  mono: TypographyToken;
}

export interface NoteColorPalette {
  canvasBg: string;
  pageBg: string;
  surfaceBg: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  borderSubtle: string;
  headingColor: string;
}

export interface NoteTableDefaults {
  cardFramed: boolean;
  zebraRows: boolean;
  showGridlines: boolean;
  suppressZeros: boolean;
}

export interface NoteStyleConfig {
  typography: NoteTypographyConfig;
  pageMode: NotePageMode;
  pagelessWidth?: PagelessWidthId;
  themePresetId: ThemePresetId;
  palette: NoteColorPalette;
  headingNumbering: boolean;
  tableDefaults: NoteTableDefaults;
}

export interface NoteStyleConfigPatch {
  typography?: Partial<{
    h1: Partial<TypographyToken>;
    h2: Partial<TypographyToken>;
    h3: Partial<TypographyToken>;
    body: Partial<TypographyToken>;
    mono: Partial<TypographyToken>;
  }>;
  pageMode?: NotePageMode;
  pagelessWidth?: PagelessWidthId;
  themePresetId?: ThemePresetId;
  palette?: Partial<NoteColorPalette>;
  headingNumbering?: boolean;
  tableDefaults?: Partial<NoteTableDefaults>;
}

/* ===========================
   Smart Structured Table Types
   =========================== */

export type ColumnType = 'text' | 'number' | 'checkbox' | 'dropdown' | 'date' | 'person';

export type FooterAggregation = 'none' | 'sum' | 'avg' | 'count' | 'checked_count' | 'min' | 'max';

export interface NumberFormatConfig {
  style: 'plain' | 'currency' | 'percent';
  decimals: number;
  currencySymbol?: string;
  prefix?: string;
  suffix?: string;
  suppressZero?: boolean;
  thousandsSeparator?: boolean;
}

export interface ColumnHeatmapConfig {
  enabled: boolean;
  mode: '2-stop' | '3-stop';
  lowColor?: string;
  midColor?: string;
  highColor?: string;
  min?: number;
  max?: number;
}

export type ConditionalOperator =
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'eq'
  | 'neq'
  | 'contains'
  | 'is_checked'
  | 'is_empty';

export interface ConditionalRule {
  id: string;
  columnId: string;
  operator: ConditionalOperator;
  value?: string | number | boolean;
  /** Semantic tone or explicit hex accent applied when matched. */
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';
  bgColor?: string;
  textColor?: string;
  target: 'cell' | 'row';
}

export interface SmartTableColumn {
  id: string;
  label: string;
  type: ColumnType;
  widthPx?: number;
  align?: 'left' | 'center' | 'right';
  options?: string[];
  numberFormat?: NumberFormatConfig;
  footerAggregation?: FooterAggregation;
  heatmap?: ColumnHeatmapConfig;
  progressBar?: boolean;
  maxValue?: number;
  hidden?: boolean;
}

export type SmartTableCellValue = string | number | boolean | null;

export interface SmartTableRow {
  id: string;
  cells: Record<string, SmartTableCellValue>;
  note?: string;
}

export interface SmartTableData {
  title?: string;
  columns: SmartTableColumn[];
  rows: SmartTableRow[];
  conditionalRules?: ConditionalRule[];
  cardFramed?: boolean;
  zebraRows?: boolean;
  showGridlines?: boolean;
  suppressZeros?: boolean;
  sortBy?: {
    columnId: string;
    direction: 'asc' | 'desc';
  };
  showFooter?: boolean;
}

/* ===========================
   Structured Content Blocks
   =========================== */

export type CalloutTone =
  | 'info'
  | 'tip'
  | 'warning'
  | 'danger'
  | 'quote'
  | 'summary'
  | 'key_formula'
  | 'decision';

export interface CalloutBlock {
  id: string;
  type: 'callout';
  tone: CalloutTone;
  title?: string;
  body: string;
  collapsible?: boolean;
  collapsed?: boolean;
}

export interface DecisionLogEntry {
  id: string;
  decision: string;
  owner?: string;
  status: 'proposed' | 'approved' | 'rejected' | 'revisit';
  rationale?: string;
  date?: string;
  followUps?: Array<{ id: string; text: string; done: boolean }>;
}

export interface DecisionLogBlock {
  id: string;
  type: 'decision_log';
  title?: string;
  entries: DecisionLogEntry[];
}

export interface ChecklistBlockItem {
  id: string;
  text: string;
  checked: boolean;
  assignee?: string;
  dueDate?: string;
}

export interface ChecklistBlock {
  id: string;
  type: 'checklist';
  title?: string;
  hideCompleted?: boolean;
  items: ChecklistBlockItem[];
}

export interface SmartTableBlock {
  id: string;
  type: 'smart_table';
  data: SmartTableData;
}

export interface KpiLiveBinding {
  tableBlockId: string;
  columnId: string;
  aggregation: FooterAggregation;
}

export interface KpiAlertThreshold {
  operator: 'lt' | 'lte' | 'gt' | 'gte';
  value: number;
  tone: 'warning' | 'danger' | 'success';
}

export interface KpiStripItem {
  id: string;
  label: string;
  value: string;
  prefix?: string;
  suffix?: string;
  delta?: string;
  trend?: 'up' | 'down' | 'flat';
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  current?: number;
  target?: number;
  binding?: KpiLiveBinding;
  alertThreshold?: KpiAlertThreshold;
}

export interface KpiStripBlock {
  id: string;
  type: 'kpi_strip';
  items: KpiStripItem[];
}

export interface DividerBlock {
  id: string;
  type: 'divider';
  style: 'solid' | 'dashed' | 'dotted' | 'accent' | 'gradient';
  label?: string;
}

export interface BadgeItem {
  id: string;
  label: string;
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';
}

export interface BadgeRowBlock {
  id: string;
  type: 'badge_row';
  items: BadgeItem[];
}

export interface DiagramEmbedBlock {
  id: string;
  type: 'diagram_embed';
  kind: 'flow' | 'timeline' | 'mindmap' | 'progress' | 'comparison';
  title?: string;
  /** Lightweight serializable node/label specs (kept independent of raw SVG markup). */
  nodes: Array<{
    id: string;
    label: string;
    detail?: string;
    value?: number;
    parentId?: string;
    side?: 'left' | 'right';
  }>;
  /** Optional raw SVG markup sanitized before rendering. */
  rawSvg?: string;
  /** Optional Mermaid source kept as labeled preview text without bundling mermaid.js. */
  mermaidSource?: string;
}

export type StructuredBlock =
  | CalloutBlock
  | DecisionLogBlock
  | ChecklistBlock
  | SmartTableBlock
  | KpiStripBlock
  | DividerBlock
  | BadgeRowBlock
  | DiagramEmbedBlock;

/* ===========================
   Reusable Template Presets
   =========================== */

export type NoteTemplateCategory = 'general' | 'study' | 'meeting' | 'project' | 'journal' | 'custom';

export interface NoteTemplatePreset {
  id: string;
  name: string;
  category: NoteTemplateCategory;
  description?: string;
  styleConfig: NoteStyleConfig;
  starterBlocks?: StructuredBlock[];
  isBuiltIn?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SavedBlockTemplate {
  id: string;
  name: string;
  description?: string;
  block: StructuredBlock;
  createdAt: number;
}
