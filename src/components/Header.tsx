import React from 'react';
import { Volume2, VolumeX, Maximize2, Keyboard, Download, Music, Sparkles, Settings, Sun, Moon } from 'lucide-react';
import { playChime } from '../utils/audio';
import { standalone } from '../utils/storage';

interface HeaderProps {
  courseTitle: string;
  dirtySetup: boolean;
  storageAvailable: boolean | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenProjector: () => void;
  onOpenShortcuts: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  courseTitle,
  dirtySetup,
  storageAvailable,
  theme,
  onToggleTheme,
  soundEnabled,
  onToggleSound,
  onOpenProjector,
  onOpenShortcuts,
}) => {
  const toolbar = React.useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    const element = toolbar.current;
    if (!element) return;
    const updateHeight = () => {
      document.documentElement.style.setProperty('--toolbar-height', element.offsetHeight + 'px');
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const handleTestChime = () => {
    playChime();
  };


  return (
    <header ref={toolbar} className="sticky top-0 z-40 border-b border-slate-800 bg-slate-900/90 backdrop-blur-md px-4 py-3 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        {/* Branding & Course Info */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-500 font-extrabold text-white shadow-lg shadow-indigo-500/25">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 title={courseTitle} className="max-w-[62vw] truncate font-bold text-base md:max-w-xs md:text-lg text-slate-100 tracking-tight leading-tight">
                {courseTitle || 'Presentation Session'}
              </h1>
              <a
                href="#setup-section"
                className="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/90 px-2 py-0.5 text-[11px] font-medium text-indigo-300 hover:text-white hover:border-indigo-500 transition"
                title="Classroom Setup"
              >
                <Settings className="h-3.5 w-3.5" /> Setup
              </a>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span role="status" className={'inline-flex items-center gap-1 font-medium ' + (!storageAvailable || dirtySetup ? 'text-amber-300' : 'text-emerald-400')}>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                {storageAvailable === null ? 'Checking storage…' : !storageAvailable ? 'This tab only. Download a backup.' : dirtySetup ? 'Unsaved setup changes' : 'Saved on this device'}
              </span>
              <span className="hidden xl:inline">·</span>
              <span className="hidden xl:inline">Press <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-slate-300 border border-slate-700">Space</kbd> Pres, <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-slate-300 border border-slate-700">Q</kbd> Q&A, <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-slate-300 border border-slate-700">A</kbd> Respondent, <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-slate-300 border border-slate-700">N</kbd> Pick</span>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex w-full flex-wrap items-center gap-1 sm:w-auto sm:gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span className="hidden xl:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          <a
            href="#setup-section"
            aria-label="Classroom Setup"
            className="sm:hidden flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-indigo-300 hover:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400"
          >
            <Settings className="h-3.5 w-3.5" />
            Setup
          </a>
          {/* Sound Mute Toggle */}
          <button
            onClick={onToggleSound}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              soundEnabled
                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'border-rose-900/50 bg-rose-950/30 text-rose-300 hover:bg-rose-900/40'
            }`}
            aria-label="Sound chimes" aria-pressed={soundEnabled} title="Toggle sound chimes (M)"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-emerald-400" /> : <VolumeX className="h-3.5 w-3.5 text-rose-400" />}
            <span className="hidden md:inline">{soundEnabled ? 'Chime On' : 'Muted'}</span>
          </button>

          {/* Test Sound */}
          <button
            onClick={handleTestChime}
            className="hidden sm:flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition"
            title="Test sound in lecture hall"
          >
            <Music className="h-3.5 w-3.5 text-indigo-400" />
            <span>Test Bell</span>
          </button>

          {!standalone && (
            <a
              href={import.meta.env.BASE_URL + 'Presentation.html'}
              download="index.html"
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:border-indigo-500 hover:bg-slate-800 transition"
              title="Download a blank offline page without session data"
              aria-label="Download HTML"
            >
              <Download className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden md:inline">Download HTML</span>
            </a>
          )}

          {/* Shortcuts Info */}
          <button
            onClick={onOpenShortcuts}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition"
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard Shortcuts"
          >
            <Keyboard className="h-4 w-4" />
          </button>

          {/* Projector Mode */}
          <button
            onClick={onOpenProjector}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 sm:px-4 py-1.5 text-xs font-bold text-white shadow-md shadow-indigo-600/30 hover:from-indigo-500 hover:to-violet-500 active:scale-95 transition"
            title="Open Fullscreen Projector Mode (P)"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="sm:hidden">Projector</span>
            <span className="hidden sm:inline">Projector [P]</span>
          </button>
        </div>
      </div>
    </header>
  );
};
