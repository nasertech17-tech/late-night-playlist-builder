import React from 'react';

interface TopBarProps {
  activeSection: 'curator' | 'library';
  savedCount: number;
  isGenerating: boolean;
  onSelectSection: (section: 'curator' | 'library') => void;
  onOpenImport: () => void;
  onExportCsv: () => void;
  onQuickCurate: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  savedCount,
  isGenerating,
  onSelectSection,
  onOpenImport,
  onExportCsv,
  onQuickCurate,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0B0D11]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('curator')}
          className="font-display text-lg font-semibold tracking-tight text-[#F3F4F6] whitespace-nowrap shrink-0 hover:text-[#E5A93C] transition-colors cursor-pointer"
        >
          Nightline
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9CA3AF]"
        >
          <button
            type="button"
            onClick={() => onSelectSection('curator')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b ${
              activeSection === 'curator'
                ? 'text-[#F3F4F6] border-[#E5A93C]'
                : 'border-transparent hover:text-[#F3F4F6] hover:border-white/25'
            }`}
          >
            Curator Studio
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b border-transparent hover:text-[#F3F4F6] hover:border-white/25"
          >
            Import History
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('library')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b ${
              activeSection === 'library'
                ? 'text-[#F3F4F6] border-[#E5A93C]'
                : 'border-transparent hover:text-[#F3F4F6] hover:border-white/25'
            }`}
          >
            Saved Mixes ({savedCount})
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b border-transparent hover:text-[#F3F4F6] hover:border-white/25"
          >
            Export CSV
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onQuickCurate}
            disabled={isGenerating}
            className="px-4 py-2 text-xs font-semibold text-[#0B0D11] bg-[#E5A93C] hover:bg-[#EEB854] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? 'Curating Mix...' : 'Curate Playlist'}
          </button>
        </div>
      </div>
    </header>
  );
};
