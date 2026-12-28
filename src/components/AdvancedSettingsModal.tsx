import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { DEFAULT_APP_ADVANCED_SETTINGS } from '../data/seed';
import { parseImportedNoteFiles } from '../engine/import/notesImporter';
import type { AppAdvancedSettings, HandwritingLanguageId, NoteItem } from '../types';
import {
  HANDWRITING_LANGUAGES,
  getHandwritingLanguageLabel,
  moveToolbarItem,
} from '../utils/linkAndPaste';

function OneUiSwitch({
  checked,
  disabled,
  label,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`w-[46px] h-[26px] rounded-full p-[3px] flex items-center shrink-0 transition-colors duration-200 ${
        disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
      } ${checked ? 'bg-[#3B78FF]' : 'bg-[#545658]'}`}
    >
      <span
        className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function AdvancedSettingsModal({
  open,
  settings,
  onUpdateSettings,
  onImportNotes,
  onToast,
  onClose,
}: {
  open: boolean;
  settings: AppAdvancedSettings;
  onUpdateSettings: (patch: Partial<AppAdvancedSettings>) => void;
  onImportNotes: (imported: NoteItem[]) => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}) {
  const [subScreen, setSubScreen] = useState<'main' | 'toolbar' | 'language'>('main');
  const [toolbarModeTab, setToolbarModeTab] = useState<'stylus' | 'typing'>('stylus');
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setSubScreen('main');
    onClose();
  };

  const handleBack = () => {
    if (subScreen !== 'main') {
      setSubScreen('main');
      return;
    }
    handleClose();
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setImporting(true);
    try {
      const inputs = await Promise.all(
        Array.from(fileList).map(async (f) => ({
          name: f.name,
          content: await f.text(),
        })),
      );
      const parsed = parseImportedNoteFiles(inputs);
      if (parsed.length === 0) {
        onToast('No importable notes found in selected file');
        return;
      }
      onImportNotes(parsed);
      onToast(`Imported ${parsed.length} note${parsed.length === 1 ? '' : 's'} into Library`);
    } catch {
      onToast('Could not read one or more note files');
    } finally {
      setImporting(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  const activeToolbarItems =
    toolbarModeTab === 'stylus' ? settings.stylusToolbarItems : settings.typingToolbarItems;

  const setActiveToolbarItems = (nextItems: AppAdvancedSettings['stylusToolbarItems']) => {
    if (toolbarModeTab === 'stylus') {
      onUpdateSettings({ stylusToolbarItems: nextItems });
    } else {
      onUpdateSettings({ typingToolbarItems: nextItems });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Advanced settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-md sm:p-4"
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-[520px] sm:rounded-[30px] bg-[#0B0B0B] text-white border border-white/10 shadow-[0_24px_70px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden animate-menu-in">
        {/* Top Navigation Header (< Advanced) */}
        <header className="shrink-0 flex items-center gap-3 px-4 pt-[max(env(safe-area-inset-top,0px),14px)] pb-3 bg-[#0B0B0B]">
          <button
            type="button"
            aria-label={subScreen === 'main' ? 'Back from Advanced settings' : 'Back to Advanced settings'}
            onClick={handleBack}
            className="w-9 h-9 rounded-full flex items-center justify-center text-white hover:bg-white/10 active:scale-95 transition-all"
          >
            <ChevronLeft className="w-6 h-6" aria-hidden="true" />
          </button>
          <h2 className="font-headline text-[21px] font-bold tracking-tight text-white flex-1">
            {subScreen === 'main'
              ? 'Advanced'
              : subScreen === 'toolbar'
                ? 'Customise toolbar'
                : 'Handwriting recognition'}
          </h2>
          {subScreen === 'toolbar' && (
            <button
              type="button"
              onClick={() => {
                setActiveToolbarItems(
                  (toolbarModeTab === 'stylus'
                    ? DEFAULT_APP_ADVANCED_SETTINGS.stylusToolbarItems
                    : DEFAULT_APP_ADVANCED_SETTINGS.typingToolbarItems
                  ).map((item) => ({ ...item })),
                );
                onToast(`Reset ${toolbarModeTab} toolbar to default`);
              }}
              className="px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-label text-dark-on-surface flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pb-[max(env(safe-area-inset-bottom,0px),22px)] pt-1">
          {subScreen === 'main' && (
            <div className="flex flex-col gap-5">
              {/* SECTION: Tools */}
              <section aria-labelledby="adv-tools-heading" className="flex flex-col">
                <h3
                  id="adv-tools-heading"
                  className="px-4 pb-1.5 text-[13px] font-medium text-[#9EA2A8]"
                >
                  Tools
                </h3>

                <div className="rounded-[24px] bg-[#1C1B1B] px-5 py-4 flex items-center justify-between gap-4">
                  <span className="text-[16px] font-normal text-white">Quick tools</span>
                  <OneUiSwitch
                    checked={settings.quickTools}
                    label="Quick tools"
                    onToggle={() => onUpdateSettings({ quickTools: !settings.quickTools })}
                  />
                </div>
                <p className="px-4 pt-2 pb-3 text-[13px] leading-snug text-[#9EA2A8]">
                  Show pen tools when you hover your S Pen over the screen and press the Pen button.
                </p>

                <button
                  type="button"
                  onClick={() => setSubScreen('toolbar')}
                  className="w-full rounded-[24px] bg-[#1C1B1B] hover:bg-[#242323] active:scale-[0.995] transition-all px-5 py-4 flex items-center justify-between text-left"
                >
                  <span className="text-[16px] font-normal text-white">Customise toolbar</span>
                  <ChevronRight className="w-4 h-4 text-[#8E9193]" aria-hidden="true" />
                </button>
              </section>

              {/* SECTION: Interface */}
              <section aria-labelledby="adv-interface-heading" className="flex flex-col">
                <h3
                  id="adv-interface-heading"
                  className="px-4 pb-1.5 text-[13px] font-medium text-[#9EA2A8]"
                >
                  Interface
                </h3>

                <div className="rounded-[24px] bg-[#1C1B1B] overflow-hidden divide-y divide-white/[0.08] mb-3.5">
                  <div className="px-5 py-4 flex items-center justify-between gap-4">
                    <span className="text-[16px] font-normal text-white">
                      Hide scroll bar while editing
                    </span>
                    <OneUiSwitch
                      checked={settings.hideScrollBarWhileEditing}
                      label="Hide scroll bar while editing"
                      onToggle={() =>
                        onUpdateSettings({
                          hideScrollBarWhileEditing: !settings.hideScrollBarWhileEditing,
                        })
                      }
                    />
                  </div>
                  <div className="px-5 py-4 flex items-center justify-between gap-4">
                    <span className="text-[16px] font-normal text-white">
                      Block Back button while editing
                    </span>
                    <OneUiSwitch
                      checked={settings.blockBackButtonWhileEditing}
                      label="Block Back button while editing"
                      onToggle={() =>
                        onUpdateSettings({
                          blockBackButtonWhileEditing: !settings.blockBackButtonWhileEditing,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="rounded-[24px] bg-[#1C1B1B] px-5 py-4 flex items-center justify-between gap-4">
                  <span className="text-[16px] font-normal text-white">
                    Hide navigation bar while handwriting
                  </span>
                  <OneUiSwitch
                    checked={settings.hideNavigationBarWhileHandwriting}
                    label="Hide navigation bar while handwriting"
                    onToggle={() =>
                      onUpdateSettings({
                        hideNavigationBarWhileHandwriting:
                          !settings.hideNavigationBarWhileHandwriting,
                      })
                    }
                  />
                </div>
                <p className="px-4 pt-2 text-[13px] leading-snug text-[#9EA2A8]">
                  Only affects full-screen notes. Swipe up from the bottom of the screen to show it again.
                </p>
              </section>

              {/* SECTION: Objects */}
              <section aria-labelledby="adv-objects-heading" className="flex flex-col">
                <h3
                  id="adv-objects-heading"
                  className="px-4 pb-1.5 text-[13px] font-medium text-[#9EA2A8]"
                >
                  Objects
                </h3>

                <div className="rounded-[24px] bg-[#1C1B1B] px-5 py-4 flex items-center justify-between gap-4">
                  <span className="text-[16px] font-normal text-white">Show links in notes</span>
                  <OneUiSwitch
                    checked={settings.showLinksInNotes}
                    label="Show links in notes"
                    onToggle={() =>
                      onUpdateSettings({ showLinksInNotes: !settings.showLinksInNotes })
                    }
                  />
                </div>
                <p className="px-4 pt-2 pb-3 text-[13px] leading-snug text-[#9EA2A8]">
                  Turn web addresses and other links into tappable hyperlinks.
                </p>

                <div className="rounded-[24px] bg-[#1C1B1B] overflow-hidden divide-y divide-white/[0.08]">
                  <div className="px-5 py-4 flex items-center justify-between gap-4">
                    <span
                      className={`text-[16px] font-normal ${
                        settings.showLinksInNotes ? 'text-white' : 'text-white/40'
                      }`}
                    >
                      Show web previews
                    </span>
                    <OneUiSwitch
                      checked={settings.showLinksInNotes && settings.showWebPreviews}
                      disabled={!settings.showLinksInNotes}
                      label="Show web previews"
                      onToggle={() =>
                        onUpdateSettings({ showWebPreviews: !settings.showWebPreviews })
                      }
                    />
                  </div>

                  <div className="px-5 py-4 flex items-center justify-between gap-4">
                    <span className="text-[16px] font-normal text-white">
                      Show action shortcuts next to handwriting
                    </span>
                    <OneUiSwitch
                      checked={settings.showActionShortcutsNextToHandwriting}
                      label="Show action shortcuts next to handwriting"
                      onToggle={() =>
                        onUpdateSettings({
                          showActionShortcutsNextToHandwriting:
                            !settings.showActionShortcutsNextToHandwriting,
                        })
                      }
                    />
                  </div>

                  <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSubScreen('language')}
                      className="flex-1 min-w-0 flex flex-col items-start text-left py-0.5 hover:opacity-90 transition-opacity"
                    >
                      <span className="text-[16px] font-normal text-white leading-tight">
                        Handwriting recognition
                      </span>
                      <span className="text-[13px] font-normal text-[#4E89FF] mt-0.5 truncate max-w-full">
                        {getHandwritingLanguageLabel(settings.handwritingLanguage)}
                      </span>
                    </button>
                    <span className="h-7 w-px bg-white/15 shrink-0" aria-hidden="true" />
                    <OneUiSwitch
                      checked={settings.handwritingRecognition}
                      label="Handwriting recognition"
                      onToggle={() =>
                        onUpdateSettings({
                          handwritingRecognition: !settings.handwritingRecognition,
                        })
                      }
                    />
                  </div>

                  <div className="px-5 py-4 flex items-center justify-between gap-4">
                    <span className="text-[16px] font-normal text-white">
                      Match style when pasting
                    </span>
                    <OneUiSwitch
                      checked={settings.matchStyleWhenPasting}
                      label="Match style when pasting"
                      onToggle={() =>
                        onUpdateSettings({
                          matchStyleWhenPasting: !settings.matchStyleWhenPasting,
                        })
                      }
                    />
                  </div>
                </div>
                <p className="px-4 pt-2 text-[13px] leading-snug text-[#9EA2A8]">
                  Pasted text will match the style of the text around where you paste it.
                </p>
              </section>

              {/* SECTION: Old notes */}
              <section aria-labelledby="adv-oldnotes-heading" className="flex flex-col pb-2">
                <h3
                  id="adv-oldnotes-heading"
                  className="px-4 pb-1.5 text-[13px] font-medium text-[#9EA2A8]"
                >
                  Old notes
                </h3>

                <input
                  ref={importInputRef}
                  type="file"
                  multiple
                  accept=".json,.md,.markdown,.txt,.html,.htm"
                  className="sr-only"
                  onChange={(e) => void handleFilesSelected(e.target.files)}
                />
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => importInputRef.current?.click()}
                  className="w-full rounded-[24px] bg-[#1C1B1B] hover:bg-[#242323] active:scale-[0.995] transition-all px-5 py-4 flex items-center justify-between text-left disabled:opacity-50"
                >
                  <span className="text-[16px] font-normal text-white">
                    {importing ? 'Importing notes...' : 'Import notes'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#8E9193]" aria-hidden="true" />
                </button>
                <p className="px-4 pt-2 text-[13px] leading-snug text-[#9EA2A8]">
                  Import notes from other note-taking apps (.json, .md, .txt, .html).
                </p>
              </section>
            </div>
          )}

          {/* SUB-SCREEN: Customise toolbar */}
          {subScreen === 'toolbar' && (
            <div className="flex flex-col gap-4">
              <div
                role="tablist"
                aria-label="Toolbar mode to customise"
                className="p-1 rounded-full bg-[#1C1B1B] flex items-center gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={toolbarModeTab === 'stylus'}
                  onClick={() => setToolbarModeTab('stylus')}
                  className={`flex-1 py-2 rounded-full text-[13px] font-label transition-colors ${
                    toolbarModeTab === 'stylus'
                      ? 'bg-[#3B78FF] text-white'
                      : 'text-[#9EA2A8] hover:text-white'
                  }`}
                >
                  Stylus toolbar
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={toolbarModeTab === 'typing'}
                  onClick={() => setToolbarModeTab('typing')}
                  className={`flex-1 py-2 rounded-full text-[13px] font-label transition-colors ${
                    toolbarModeTab === 'typing'
                      ? 'bg-[#3B78FF] text-white'
                      : 'text-[#9EA2A8] hover:text-white'
                  }`}
                >
                  Typing toolbar
                </button>
              </div>

              <div className="rounded-[24px] bg-[#1C1B1B] overflow-hidden divide-y divide-white/[0.08]">
                {activeToolbarItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="px-4 py-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Move ${item.label} up`}
                        disabled={idx === 0}
                        onClick={() =>
                          setActiveToolbarItems(moveToolbarItem(activeToolbarItems, idx, 'up'))
                        }
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[#9EA2A8] hover:bg-white/10 disabled:opacity-25"
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${item.label} down`}
                        disabled={idx === activeToolbarItems.length - 1}
                        onClick={() =>
                          setActiveToolbarItems(moveToolbarItem(activeToolbarItems, idx, 'down'))
                        }
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[#9EA2A8] hover:bg-white/10 disabled:opacity-25"
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <span className="flex-1 text-[15px] text-white truncate">{item.label}</span>
                    <OneUiSwitch
                      checked={item.enabled}
                      label={`Show ${item.label}`}
                      onToggle={() =>
                        setActiveToolbarItems(
                          activeToolbarItems.map((entry) =>
                            entry.id === item.id ? { ...entry, enabled: !entry.enabled } : entry,
                          ),
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SUB-SCREEN: Handwriting recognition language */}
          {subScreen === 'language' && (
            <div className="rounded-[24px] bg-[#1C1B1B] overflow-hidden divide-y divide-white/[0.08]">
              {HANDWRITING_LANGUAGES.map((lang) => {
                const selected = settings.handwritingLanguage === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        handwritingLanguage: lang.id as HandwritingLanguageId,
                      });
                      setSubScreen('main');
                      onToast(`Handwriting language: ${lang.label}`);
                    }}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.05] transition-colors"
                  >
                    <div className="flex flex-col">
                      <span
                        className={`text-[16px] ${
                          selected ? 'text-[#4E89FF] font-semibold' : 'text-white'
                        }`}
                      >
                        {lang.label}
                      </span>
                      <span className="text-[12px] text-[#9EA2A8]">{lang.nativeName}</span>
                    </div>
                    {selected && <Check className="w-5 h-5 text-[#4E89FF]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
