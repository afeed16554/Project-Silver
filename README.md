# Note & Stylus

A dual-mode (rich-text typing + pressure-sensitive stylus) note-taking app packaged as a native **Android** app via **Capacitor** (`com.noteandstylus.app`), optimized for Android tablets with multi-window support, dark system bars, hardware back-button navigation, and local IndexedDB storage.

## Download for Android Tablet (Easy)

1. Open the **Releases** page on the right side of this GitHub repository.
2. Tap **`NoteAndStylus.apk`** under the **Latest** release (no `.zip` to extract).
3. Open the downloaded file on your Android tablet, allow *Install unknown apps* if prompted, and tap **Install**.

Every push to `main` automatically rebuilds and updates the **Latest** release. Tagging a commit like `v1.0.0` also creates a permanent versioned release.

## Project Structure

- `src/` — React + TypeScript editor, library workspace, stylus engine, IndexedDB store, and native Android bridge (`src/native/androidBridge.ts`)
- `android/` — Native Android Studio / Gradle project (adaptive launcher icons, tablet manifest, dark splash theme, Capacitor plugins)
- `.github/workflows/build-android.yml` — Automated cloud build that compiles the APK and publishes it to **Releases** (and **Actions → Artifacts**)

## Quick Start (Web Dev)

```bash
npm install
npm run dev
```

## Build Locally in Android Studio

```bash
npm install
npm run android:sync
npm run android:open
```

In Android Studio:
1. Wait for Gradle sync to finish.
2. Select your Android tablet (USB debugging enabled) or create a Tablet emulator.
3. Click **Run** or choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Release Signing (Google Play)

To publish a Play Store release `.aab`/`.apk`:
1. In Android Studio, go to **Build → Generate Signed Bundle / APK...**
2. Create and securely back up your `.jks` keystore (**never commit `.jks` or `.keystore` files to GitHub** — they are already ignored in `.gitignore`).
3. Update `versionCode` and `versionName` in `android/app/build.gradle` for each release.
4. Upload the signed `.aab` to Google Play Console.

## Scripts

- `npm run dev` — Start local Vite dev server on port 3000
- `npm run build` — Build production bundle into `dist/`
- `npm run lint` — Run TypeScript type check (`tsc --noEmit`)
- `npm run android:sync` — Build web assets (excluding workspace media) and sync into `android/`
- `npm run android:open` — Open the native `android/` project in Android Studio
