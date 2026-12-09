import React, { useRef, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import type { ParsedHistorySummary } from '../types';
import { SAMPLE_HISTORY_TEXT } from '../data/presets';

interface HistoryImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplySummary: (summary: ParsedHistorySummary) => void;
}

export const HistoryImportModal: React.FC<HistoryImportModalProps> = ({
  isOpen,
  onClose,
  onApplySummary,
}) => {
  const [rawText, setRawText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedHistorySummary | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      setRawText(text);
      await runParse(text);
    } catch {
      setError('Could not read the selected file.');
    }
  };

  const runParse = async (contentToParse: string) => {
    setIsParsing(true);
    setError(null);
    setParsed(null);
    try {
      const res = await fetch('/api/parse-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawContent: contentToParse }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to parse listening history.');
      }
      setParsed(data as ParsedHistorySummary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to parse listening history.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-white/10 bg-[#12151C] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h2
              id="import-modal-title"
              className="font-display text-lg font-semibold text-[#F3F4F6]"
            >
              Import Listening History
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Upload a Spotify StreamingHistory JSON, CSV (track,artist,plays), or paste lines of &quot;Track - Artist&quot;.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="py-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#191D26] hover:bg-[#232936] border border-white/10 text-xs font-medium text-[#F3F4F6] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#E5A93C]" />
                Choose JSON / CSV File
              </button>
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_HISTORY_TEXT);
                  runParse(SAMPLE_HISTORY_TEXT);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-transparent hover:bg-white/5 border border-white/10 text-xs font-medium text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                Load Sample Log
              </button>
            </div>
          </div>

          <textarea
            rows={6}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`Paste listening history here, e.g.\nThe Less I Know The Better - Tame Impala\n10% - Kaytranada\nCirrus - Bonobo`}
            className="w-full rounded-lg bg-[#0B0D11] border border-white/10 p-3 text-xs font-mono-tabular text-[#F3F4F6] placeholder:text-[#6B7280] focus:outline-none focus:border-[#E5A93C]"
          />

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          {parsed && (
            <div className="rounded-lg border border-white/10 bg-[#0B0D11] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#F3F4F6]">
                  Analyzed {parsed.totalEntriesParsed} play entries
                </span>
                <span className="text-[#E5A93C]">Ready to apply</span>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-[#9CA3AF] font-medium mb-1">
                    Top Favorite Artists ({parsed.favoriteArtists.length})
                  </p>
                  <p className="text-[#E5E7EB] leading-relaxed">
                    {parsed.favoriteArtists.join(' · ') || 'None detected'}
                  </p>
                </div>
                <div>
                  <p className="text-[#9CA3AF] font-medium mb-1">
                    Overplayed Exclusions ({parsed.overplayedSongs.length})
                  </p>
                  <p className="text-[#E5E7EB] leading-relaxed line-clamp-3">
                    {parsed.overplayedSongs.slice(0, 5).join(' · ') || 'None'}
                  </p>
                </div>
              </div>

              {parsed.rarelyPlayedPool.length > 0 && (
                <div className="text-xs pt-2 border-t border-white/[0.06]">
                  <p className="text-[#9CA3AF] font-medium mb-1">
                    Single-Play Rarely Heard Gems ({parsed.rarelyPlayedPool.length})
                  </p>
                  <p className="text-[#D1D5DB] line-clamp-2">
                    {parsed.rarelyPlayedPool.slice(0, 4).join(' · ')}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>

          {!parsed ? (
            <button
              type="button"
              onClick={() => runParse(rawText)}
              disabled={isParsing || !rawText.trim()}
              className="px-4 py-2 rounded-lg bg-[#E5A93C] hover:bg-[#EEB854] disabled:opacity-50 text-[#0B0D11] text-xs font-semibold transition-colors cursor-pointer"
            >
              {isParsing ? 'Analyzing...' : 'Analyze History'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onApplySummary(parsed);
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-[#E5A93C] hover:bg-[#EEB854] text-[#0B0D11] text-xs font-semibold transition-colors cursor-pointer"
            >
              Apply to Taste Profile
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
