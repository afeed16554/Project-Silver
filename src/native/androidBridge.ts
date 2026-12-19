import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function syncNativeSystemBars(darkMode: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: darkMode ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: darkMode ? '#131313' : '#FCF9F8' });
  } catch {
    // Ignore on platforms where StatusBar API is unavailable
  }
}

export async function hideNativeSplash(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 180 });
  } catch {
    // Ignore if splash screen already hidden
  }
}

export function registerAndroidBackButton(onBack: () => boolean): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};

  let handle: { remove: () => Promise<void> } | null = null;
  let disposed = false;

  void CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      void CapApp.exitApp();
    }
  }).then((listener) => {
    if (disposed) {
      void listener.remove();
    } else {
      handle = listener;
    }
  });

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove();
    }
  };
}

export function registerAndroidAppPause(onPause: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};

  let stateHandle: { remove: () => Promise<void> } | null = null;
  let pauseHandle: { remove: () => Promise<void> } | null = null;
  let disposed = false;

  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) onPause();
  }).then((listener) => {
    if (disposed) void listener.remove();
    else stateHandle = listener;
  });

  void CapApp.addListener('pause', () => {
    onPause();
  }).then((listener) => {
    if (disposed) void listener.remove();
    else pauseHandle = listener;
  });

  return () => {
    disposed = true;
    if (stateHandle) void stateHandle.remove();
    if (pauseHandle) void pauseHandle.remove();
  };
}
