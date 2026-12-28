import { useCallback, useEffect, useRef, useState } from 'react';
import { AdvancedSettingsModal } from './components/AdvancedSettingsModal';
import { LibraryWorkspace } from './components/LibraryWorkspace';
import { NoteEditor } from './components/NoteEditor';
import { StylusSettingsModal } from './components/StylusSettingsModal';
import { Toast } from './components/Toast';
import { useWorkspaceStore } from './store/useWorkspaceStore';
import {
  hideNativeSplash,
  registerAndroidBackButton,
  syncNativeSystemBars,
} from './native/androidBridge';
import { cloneStyleConfig, stripUndefinedDeep } from './utils/stylePresets';
import { cloneBlockWithFreshIds } from './utils/blockSerializers';
import type { NoteTemplatePreset } from './types';

export default function App() {
  const {
    notes,
    folders,
    lastOpenedId,
    darkMode,
    stylusSettings,
    appSettings,
    lockPolicy,
    savedStyleTemplates,
    loading,
    error,
    saveStatus,
    createNote,
    registerNote,
    duplicateNote,
    updateNote,
    markOpened,
    deleteNote,
    createFolder,
    toggleDarkMode,
    updateStylusSettings,
    updateAppSettings,
    updateLockPolicy,
    saveStyleTemplate,
    updateNoteStyleConfig,
    resetWorkspace,
    flushPendingSaves,
  } = useWorkspaceStore();

  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [stylusModal, setStylusModal] = useState<{ open: boolean; tab: 'settings' | 'diagnostics' }>({
    open: false,
    tab: 'settings',
  });
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const activeNote = activeNoteId ? notes.find((n) => n.id === activeNoteId) ?? null : null;

  const handleOpenNote = useCallback(
    (noteId: string) => {
      markOpened(noteId);
      setActiveNoteId(noteId);
    },
    [markOpened],
  );

  const handleCreateNote = useCallback(
    (type: 'document' | 'notes', mode: 'stylus' | 'typing', folderId?: string) => {
      const created = createNote({ type, defaultEditorMode: mode, folderId });
      setActiveNoteId(created.id);
      showToast(`Created "${created.title}"`);
    },
    [createNote, showToast],
  );

  const handleCreateNoteFromTemplate = useCallback(
    (template: NoteTemplatePreset) => {
      const created = createNote({ type: 'document', defaultEditorMode: 'typing' });
      updateNote(
        created.id,
        (prev) => ({
          ...prev,
          title: template.name,
          styleConfig: stripUndefinedDeep(cloneStyleConfig(template.styleConfig)),
          pages: prev.pages.map((p, idx) =>
            idx === 0 && template.starterBlocks?.length
              ? { ...p, blocks: template.starterBlocks.map((b) => cloneBlockWithFreshIds(b)) }
              : p,
          ),
        }),
        { immediate: true },
      );
      setActiveNoteId(created.id);
      showToast(`New note from "${template.name}"`);
    },
    [createNote, showToast, updateNote],
  );

  const handleApplyStyleToFolder = useCallback(
    (folderId: string, styleConfig: import('./types').NoteStyleConfig) => {
      const clean = stripUndefinedDeep(cloneStyleConfig(styleConfig));
      for (const n of notes) {
        if (n.folderId === folderId) {
          updateNote(n.id, (prev) => ({ ...prev, styleConfig: cloneStyleConfig(clean) }), {
            immediate: true,
          });
        }
      }
    },
    [notes, updateNote],
  );

  const handleBack = useCallback(() => {
    void flushPendingSaves();
    setActiveNoteId(null);
  }, [flushPendingSaves]);

  useEffect(() => {
    void syncNativeSystemBars(darkMode);
  }, [darkMode]);

  useEffect(() => {
    if (!loading) {
      void hideNativeSplash();
    }
  }, [loading]);

  // Block hardware/browser back navigation while actively editing when setting is enabled
  useEffect(() => {
    if (!activeNoteId || !appSettings.blockBackButtonWhileEditing) return;
    const stateTag = { silverNoteEditingGuard: activeNoteId };
    try {
      window.history.pushState(stateTag, '');
    } catch {
      // Ignore restricted history state
    }
    const onPopState = () => {
      if (stylusModal.open || advancedOpen) return;
      try {
        window.history.pushState(stateTag, '');
      } catch {
        // Ignore restricted history state
      }
      showToast('Back button blocked while editing');
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [activeNoteId, advancedOpen, appSettings.blockBackButtonWhileEditing, showToast, stylusModal.open]);

  useEffect(() => {
    return registerAndroidBackButton(() => {
      if (advancedOpen) {
        setAdvancedOpen(false);
        return true;
      }
      if (stylusModal.open) {
        setStylusModal((s) => ({ ...s, open: false }));
        return true;
      }
      if (activeNoteId) {
        if (appSettings.blockBackButtonWhileEditing) {
          showToast('Back button blocked while editing');
          return true;
        }
        handleBack();
        return true;
      }
      return false;
    });
  }, [
    activeNoteId,
    advancedOpen,
    appSettings.blockBackButtonWhileEditing,
    handleBack,
    showToast,
    stylusModal.open,
  ]);

  if (loading) {
    return (
      <div className="min-h-screen w-full bg-dark-surface text-dark-on-surface flex items-center justify-center">
        <div className="px-gutter-lg py-gutter-md rounded-full bg-dark-surface-container border border-dark-primary/15 font-label text-label-md">
          Loading Silver Note workspace...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen w-full bg-dark-surface text-dark-on-surface flex items-center justify-center p-gutter-lg">
        <div className="max-w-md rounded-xl bg-dark-surface-container border border-ink-red/40 p-gutter-lg flex flex-col gap-gutter-sm">
          <h1 className="font-headline text-headline-md text-dark-primary">Storage error</h1>
          <p className="font-body text-body-md text-dark-on-surface-variant">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {activeNote ? (
        <NoteEditor
          note={activeNote}
          folders={folders}
          stylusSettings={stylusSettings}
          appSettings={appSettings}
          lockPolicy={lockPolicy}
          saveStatus={saveStatus}
          onUpdateNote={updateNote}
          onUpdateStylusSettings={updateStylusSettings}
          onUpdateLockPolicy={updateLockPolicy}
          onDeleteNote={deleteNote}
          onBack={handleBack}
          onOpenStylusSettings={(tab = 'settings') => setStylusModal({ open: true, tab })}
          onOpenAdvancedSettings={() => setAdvancedOpen(true)}
          onUpdateNoteStyleConfig={updateNoteStyleConfig}
          onApplyStyleToFolder={handleApplyStyleToFolder}
          onSaveStyleTemplate={saveStyleTemplate}
          onToast={showToast}
        />
      ) : (
        <LibraryWorkspace
          notes={notes}
          folders={folders}
          lastOpenedId={lastOpenedId}
          darkMode={darkMode}
          stylusFingerDrawing={stylusSettings.fingerDrawing}
          lockPolicy={lockPolicy}
          savedStyleTemplates={savedStyleTemplates}
          onCreateNoteFromTemplate={handleCreateNoteFromTemplate}
          onUpdateLockPolicy={updateLockPolicy}
          onOpenNote={handleOpenNote}
          onCreateNote={handleCreateNote}
          onImportPdfNote={(imported) => {
            const saved = registerNote(imported);
            setActiveNoteId(saved.id);
          }}
          onDuplicateNote={(id) => {
            duplicateNote(id);
          }}
          onDeleteNote={deleteNote}
          onRenameNote={(id, title) =>
            updateNote(id, (prev) => ({ ...prev, title }), { immediate: true })
          }
          onMoveNote={(id, folderId) =>
            updateNote(id, (prev) => ({ ...prev, folderId }), { immediate: true })
          }
          onToggleFavorite={(id) =>
            updateNote(id, (prev) => ({ ...prev, favorite: !prev.favorite }), { immediate: true })
          }
          onToggleLock={(id) =>
            updateNote(id, (prev) => ({ ...prev, locked: !prev.locked }), { immediate: true })
          }
          onCreateFolder={createFolder}
          onToggleDarkMode={toggleDarkMode}
          onResetWorkspace={() => void resetWorkspace()}
          onOpenStylusSettings={(tab = 'settings') => setStylusModal({ open: true, tab })}
          onOpenAdvancedSettings={() => setAdvancedOpen(true)}
          onToast={showToast}
        />
      )}

      <StylusSettingsModal
        open={stylusModal.open}
        initialTab={stylusModal.tab}
        settings={stylusSettings}
        onUpdateSettings={updateStylusSettings}
        onClose={() => setStylusModal((s) => ({ ...s, open: false }))}
      />

      <AdvancedSettingsModal
        open={advancedOpen}
        settings={appSettings}
        onUpdateSettings={updateAppSettings}
        onImportNotes={(imported) => {
          for (const item of imported) {
            registerNote(item);
          }
          setAdvancedOpen(false);
        }}
        onToast={showToast}
        onClose={() => setAdvancedOpen(false)}
      />

      <Toast message={toastMsg} />
    </>
  );
}
