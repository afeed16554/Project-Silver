# Silver Note

**Silver Note** is a local-first, dual-mode note-taking application combining structured rich-text editing, LaTeX math equations, lossless vector PDF annotation, voice-synced handwriting, and a multi-brand pressure/tilt stylus engine in a unified frosted-glass interface. Built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, and **IndexedDB**, and packaged as a native **Android** app via **Capacitor** (`com.noteandstylus.app`).

---

## Key Features & Functions

### 1. Library Workspace & Organization
- **Categories & Views:** Filter across **All Notes**, **Documents**, **Notes**, **Voice Notes** (notes containing audio recordings or audio-synced ink), **Bookmarks**, and **Folders**.
- **Color-Coded Folders:** Create custom folders with color tags and move single or multi-selected notes between folders.
- **Full-Text Search & Sorting:** Search across titles, mode metadata, excerpts, and tags; sort by last modified or alphabetical order.
- **Live & Detail Views:** Switch between live mini-preview cards (rendering actual ink strokes, headings, checklists, tables, and attachments) and clean detail cards.
- **Document Operations:** Create, rename, duplicate, bookmark, lock/unlock, delete single notes, or enter multi-select mode for batch move, PDF export, share, and deletion.
- **High-Resolution PDF Import:** Import multi-page PDF documents with a progress modal (`PdfImportModal`) and per-page lossless vector re-rendering.

### 2. Automatic Adaptive Layout (Web, Desktop, Tablet, Foldable, Phone & Samsung DeX)
- **Zero Manual Mode Toggles:** Automatically detects screen dimensions and orientation (`useResponsiveViewport`) to adapt across desktop monitors, Samsung DeX freeform/split-screen windows, tablets, foldables, and compact phones in portrait or landscape.
- **Portrait Mobile Dock:** Uses a two-container bottom navigation bar (`All Notes | Voice Notes | Folders` alongside `[Search | Menu]`) with a floating **Start** pill above and an Android-style slide-out drawer.
- **Landscape Mobile & Tablet/DeX:** Automatically transitions to compact top-rail toolbars and a collapsible left navigation rail while respecting system status-bar and navigation-bar safe-area insets.

### 3. Unified Dual-Mode Editor (Typing, Stylus & Reading)
- **Non-Destructive Mode Switching:** **Typing**, **Stylus**, and **Reading** modes share the exact same underlying page data model—switching never flattens or clears ink, text, equations, or attachments.
- **Unified 15-Version Undo / Redo History:** Dedicated fixed-position Undo and Redo actions tracking up to 15 snapshots across both typing and stylus layers.
- **Separated Document Title:** Inline editable note title positioned cleanly above Page 1, keeping editor toolbars compact.
- **Smooth Focal Zooming & Panning:** Zoom from `50%` to `300%` using the bottom-right zoom pill, `Ctrl` / `Cmd` + Scroll Wheel, `Ctrl` + `+` / `-` / `0`, or two-finger pinch-and-pan with focal-point scroll anchoring.
- **Canvas Lock vs. Note Lock:**
  - **Canvas Lock** freezes accidental viewport scroll and zoom while keeping handwriting/drawing active.
  - **Note Lock** restricts access to private notes with **PBKDF2-HMAC-SHA256** passwords and optional platform **WebAuthn biometric / device lock** verification (`Only on locked notes` or `On open & editing`).

### 4. Typing Engine & LaTeX Equation Creator
- **Rich Text Formatting:** Headings (`Heading 01`, `Heading 02`, `Heading 03`), Paragraphs, Bold, Italic, Underline, Superscript, Text Color, Text Highlighting, Font Family (`Geist`, `Mulish`, `Geist Mono`), numeric pixel font-size input & presets, and Text Alignment (`Left`, `Center`, `Right`).
- **Lists & Structured Blocks:** Bullet lists, numbered lists, interactive checklists (`☑` / `☐`), resizable floating text boxes, movable/recolorable sticky notes, and clickable/editable hyperlinks (`https://`, `mailto:`, `#page-*` anchors).
- **Full Table Editor:** Insert tables directly and dynamically add/delete rows, add/delete columns, toggle header styling, or delete the table from contextual table controls.
- **LaTeX Equation Creator & Maths Solver:** Built-in KaTeX equation modal with live math preview, expression evaluation (`(24 * 15) + 3^2`), quick scientific symbol keypad, custom text sizing/color, and free drag-and-drop placement on any page.

### 5. Universal Multi-Brand Stylus Engine
Built on a capability-based Pointer Events pipeline supporting **Samsung S Pen**, **Xiaomi Smart Pen**, **OnePlus Stylo**, **Wacom-compatible AES/EMR styluses**, generic active pens, and capacitive input:
- **6 Pen & Marker Types:** Fountain pen, Nib pen, Fine pen, Pencil, Brush, andHighlighter (freehand or straight-line mode with customizable shape/opacity), plus **Masking/Study Tape** (tap-to-peel flashcard strips) and **Shapes** (line, rectangle, ellipse, arrow with auto-straightening toggle).
- **Laser Pointer:** Real-time fading trail and point-pointer modes for presentations.
- **Eraser Modes:** Configurable stroke eraser or area eraser with highlighter-only / tape-only filters and live eraser ring indicator.
- **Lasso Selection:** Freehand lasso to select, move, resize, cut, copy, duplicate, or delete ink strokes.
- **Color Wheel & Canvas Eyedropper:** Interactive HSV Square & Triangle native color wheel (`ColorWheelPicker`) plus an in-canvas pixel eyedropper to sample colors from PDFs, images, or ink strokes.
- **Button Mapping:** Independently map primary barrel, secondary barrel, and tail-eraser bitmasks (`buttons` / `button`) to eraser, lasso, laser, tape, highlighter, pen, brush, undo, or mode switch.
- **Palm Rejection & Diagnostics:** Configurable `Strict`, `Balanced`, and `Relaxed` palm rejection filters, adjustable pressure/tilt response curves, hover cursor previews, and a live **Input Diagnostics** pad displaying pointer type, pressure, tilt (`tiltX` / `tiltY`), twist, contact dimensions, buttons, sample rate, and detected capabilities.

### 6. Multi-Page Management, Attachments & Voice Sync
- **Multi-Page Layouts & Templates:** Configure vertical scrolling, horizontal snap swiping, or two-page side-by-side layout; choose paper presets (`Auto`, `A4`, `A5`, `Letter`, `Legal`, `16:9`) in vertical or horizontal orientation with dark/light paper backgrounds and templates (`Blank`, `Lined`, `Grid`, `Dot Grid`, `Cornell`, `Checklist`, `Planner`, `Journal`, `Storyboard`).
- **Page Sorter:** Visual page sorter with live previews to reorder, add, duplicate, cut/copy/paste, bookmark, or delete pages.
- **Borderless Floating Attachment Layers:** Insert images, live camera captures, scanned images, PDFs, and audio files. Drag to reposition, resize proportionally or freely, crop images (`ImageCropModal`), reorder Z-index layers (`front` / `forward` / `backward` / `back`), or cut/copy/duplicate/delete via a floating selection pill.
- **Voice Recording with Synced Ink Playback:** Record voice memos (`MediaRecorder` with pause/resume/save) directly onto pages; strokes written while recording store timestamps so tapping a stroke in Reading mode seeks and plays back audio while highlighting synchronized ink (`audioRecordingId` / `audioTimeMs`).

### 7. Export, Persistence & Offline Storage
- **IndexedDB Storage:** All notebooks, folders, page structures, ink strokes, equations, and binary attachments (images, audio blobs, source PDFs) persist locally in IndexedDB with automatic debounced + immediate flush saving and unexpected-closure recovery.
- **Exports & Native Share:** Export full multi-page notes (merging text, equations, PDF backgrounds, images, and vector/raster ink) to **PDF** (browser download or Android Share / `Documents/SilverNote`), **JSON backup**, **Markdown**, and **PNG**.

---

## Download for Android (APK)

1. Open the **Releases** page of this GitHub repository.
2. Download **`SilverNote.apk`** under the **Latest** release (or versioned tag release).
3. Open the APK on your Android phone or tablet, allow *Install unknown apps* if prompted, and tap **Install**.

Every push to `main` / `master` or version tag (`v*`) automatically runs type-checking, unit tests, production bundle build, Capacitor Android sync, and APK compilation via `.github/workflows/build-android.yml`.

---

## Local Development

### Prerequisites
- **Node.js 22+** and **npm**
- (Optional for native builds) **Android Studio** + Android SDK API 35 + Java 21

### Web Development Server

```bash
npm install
npm run dev
```

The development server runs at `http://localhost:3000`.

### Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port `3000` |
| `npm run build` | Build production bundle into `dist/` |
| `npm run lint` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run android:sync` | Build production web bundle and run `npx cap sync android` |
| `npm run android:open` | Open the Capacitor `android/` project in Android Studio |

### Unit Tests

Run all logic, geometry, gesture, stylus button, history, security, and voice-recording unit tests:

```bash
npx --yes tsx --test \
  src/utils/pageGeometry.test.ts \
  src/utils/colorAndSecurity.test.ts \
  src/utils/history.test.ts \
  src/engine/stylus/stylusButtons.test.ts \
  src/engine/stylus/touchGestureManager.test.ts \
  src/engine/audio/voiceRecorder.test.ts
```

---

## Native Android Build & Play Store Signing

```bash
npm install
npm run android:sync
npm run android:open
```

1. Wait for Gradle sync to finish inside Android Studio.
2. Select a physical Android device (USB debugging enabled) or emulator and click **Run** or **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. For Google Play Store releases, use **Build → Generate Signed Bundle / APK...** and store your `.jks` keystore outside version control (`*.jks` and `*.keystore` are excluded in `.gitignore`). For automated CI release signing, configure repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`.

---

## Project Architecture

```text
├── .github/workflows/
│   └── build-android.yml        # Automated lint, tests, Vite build, Capacitor sync & GitHub Release APK
├── android/                     # Native Capacitor Android Studio / Gradle project
├── capacitor.config.json        # Capacitor runtime configuration (Silver Note)
├── index.html                   # App shell & typography/meta entrypoint
└── src/
    ├── App.tsx                  # Root workspace state, Android back navigation, modals & toast host
    ├── components/
    │   ├── LibraryWorkspace.tsx # Adaptive library grid, folders, mobile dock + drawer, batch actions
    │   ├── NoteEditor.tsx       # Dual-mode editor shell, toolbars, zoom/pan orchestration, audio recorder
    │   ├── PageSheet.tsx        # Multi-layer page sheet (PDF vector canvas, HTML text, attachments, ink)
    │   ├── ColorWheelPicker.tsx # HSV square & triangle native color wheel
    │   ├── EquationModal.tsx    # KaTeX LaTeX Equation Creator modal
    │   ├── FloatingEquationLayer.tsx # Draggable/resizable rendered LaTeX equations
    │   ├── ImageCropModal.tsx   # Interactive image cropper
    │   ├── NoteLockModal.tsx    # Password & biometric WebAuthn lock setup & unlock prompt
    │   ├── PageSorterPreview.tsx# Live page thumbnails for reordering & page operations
    │   ├── PdfImportModal.tsx   # Multi-page PDF import progress dialog
    │   └── StylusSettingsModal.tsx # Multi-brand stylus profiles, curves, buttons & diagnostics pad
    ├── db/database.ts           # IndexedDB persistence for notes, folders & binary attachments
    ├── engine/
    │   ├── audio/voiceRecorder.ts       # Audio MIME negotiation & stroke sync helpers
    │   ├── export/exportManager.ts      # Multi-page PDF, JSON, Markdown & PNG exporters
    │   ├── import/pdfImporter.ts        # PDF.js raster & zoom-adaptive vector page renderer
    │   └── stylus/
    │       ├── StylusInputManager.ts    # Hardware-independent Pointer Events normalization
    │       ├── DeviceCapabilityDetector.ts # Runtime pressure/tilt/eraser/hover capability profiling
    │       ├── PalmRejectionManager.ts  # Multi-level palm filtering (Strict / Balanced / Relaxed)
    │       ├── TouchGestureManager.ts   # Cumulative two-finger pinch-zoom & pan tracking
    │       ├── StrokeRenderer.ts        # Pressure/tilt canvas stroke, highlighter, tape & laser renderer
    │       ├── stylusButtons.ts         # Cross-device barrel & eraser bitmask button decoder
    │       ├── PressureProcessor.ts     # Configurable pressure curves
    │       └── TiltProcessor.ts         # Tilt azimuth/altitude shading processor
    ├── hooks/useOneHandMode.ts  # Automatic viewport responsiveness (compact, landscape, tablet/DeX)
    ├── native/androidBridge.ts  # Capacitor StatusBar, SplashScreen & back-button bridge
    ├── store/useWorkspaceStore.ts # Local-first workspace store & autosave queue
    └── utils/
        ├── pageGeometry.ts      # Page presets, focal-point zoom anchoring & coordinate unscaling
        ├── colorWheel.ts        # HSV / RGB / Hex conversion utilities
        ├── history.ts           # 15-step undo/redo snapshot helpers & equation position clamping
        ├── noteSecurity.ts      # PBKDF2 password hashing & WebAuthn platform biometric helpers
        ├── previewHtml.ts       # Lightweight HTML/SVG preview extraction
        └── tableDom.ts          # Dynamic table row/column/header DOM manipulation
```
