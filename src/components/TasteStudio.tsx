import React, { useState } from 'react';
import { Check, Plus, Upload, X } from 'lucide-react';
import type { SessionContext, TasteProfile } from '../types';
import { TASTE_PRESETS } from '../data/presets';

interface TasteStudioProps {
  profile: TasteProfile;
  isGenerating: boolean;
  onChangeProfile: (updated: TasteProfile) => void;
  onSelectPreset: (preset: TasteProfile) => void;
  onOpenImport: () => void;
  onSubmitCurate: () => void;
}

export const TasteStudio: React.FC<TasteStudioProps> = ({
  profile,
  isGenerating,
  onChangeProfile,
  onSelectPreset,
  onOpenImport,
  onSubmitCurate,
}) => {
  const [artistInput, setArtistInput] = useState('');
  const [overplayedInput, setOverplayedInput] = useState('');

  const handleAddArtist = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = artistInput.trim();
    if (!trimmed) return;
    if (
      profile.favoriteArtists.some(
        (a) => a.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setArtistInput('');
      return;
    }
    onChangeProfile({
      ...profile,
      favoriteArtists: [...profile.favoriteArtists, trimmed],
    });
    setArtistInput('');
  };

  const handleRemoveArtist = (artist: string) => {
    onChangeProfile({
      ...profile,
      favoriteArtists: profile.favoriteArtists.filter((a) => a !== artist),
    });
  };

  const handleAddOverplayed = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = overplayedInput.trim();
    if (!trimmed) return;
    if (
      profile.overplayedSongs.some(
        (s) => s.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setOverplayedInput('');
      return;
    }
    onChangeProfile({
      ...profile,
      overplayedSongs: [trimmed, ...profile.overplayedSongs],
    });
    setOverplayedInput('');
  };

  const handleRemoveOverplayed = (song: string) => {
    onChangeProfile({
      ...profile,
      overplayedSongs: profile.overplayedSongs.filter((s) => s !== song),
    });
  };

  const setContext = (context: SessionContext) => {
    onChangeProfile({ ...profile, context });
  };

  return (
    <aside className="w-full lg:w-[390px] xl:w-[410px] shrink-0 rounded-xl border border-white/[0.08] bg-[#12151C] p-5 sm:p-6 h-fit">
      {/* Header & Import Trigger */}
      <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#F3F4F6]">
            Listening Profile
          </h2>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Define your sound, favorite artists, and tracks to skip.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenImport}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#E5E7EB] bg-[#191D26] hover:bg-[#222834] border border-white/10 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-[#E5A93C]" />
          Import Log
        </button>
      </div>

      {/* Taste Presets */}
      <div className="py-5 border-b border-white/[0.08]">
        <label className="block text-xs font-medium text-[#9CA3AF] mb-2.5">
          Starting Taste Profiles
        </label>
        <div className="grid grid-cols-2 gap-2">
          {TASTE_PRESETS.map((preset) => {
            const active = profile.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`text-left px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer truncate ${
                  active
                    ? 'bg-[#E5A93C]/12 border-[#E5A93C]/50 text-[#F8D486]'
                    : 'bg-[#171B24] border-white/[0.06] text-[#D1D5DB] hover:border-white/20 hover:text-white'
                }`}
                title={preset.name}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Session Context */}
      <div className="py-5 border-b border-white/[0.08]">
        <label className="block text-xs font-medium text-[#9CA3AF] mb-2.5">
          Session Mode
        </label>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
          {(
            [
              { id: 'drive', label: 'Night Drive' },
              { id: 'focus', label: 'Deep Focus' },
              { id: 'hybrid', label: 'Balanced' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setContext(item.id)}
              className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                profile.context === item.id
                  ? 'bg-[#1D222D] text-[#F3F4F6]'
                  : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Listening Vibe */}
      <div className="py-5 border-b border-white/[0.08]">
        <label
          htmlFor="vibe-input"
          className="block text-xs font-medium text-[#9CA3AF] mb-2"
        >
          Usual Listening Vibe
        </label>
        <textarea
          id="vibe-input"
          rows={3}
          value={profile.vibeDescription}
          onChange={(e) =>
            onChangeProfile({ ...profile, vibeDescription: e.target.value })
          }
          placeholder="Describe textures, tempo, mood, instrumentation..."
          className="w-full rounded-lg bg-[#0B0D11] border border-white/10 px-3 py-2.5 text-sm text-[#F3F4F6] placeholder:text-[#6B7280] focus:outline-none focus:border-[#E5A93C] resize-none leading-relaxed"
        />
      </div>

      {/* Favorite Artists */}
      <div className="py-5 border-b border-white/[0.08]">
        <div className="flex items-center justify-between mb-2">
          <label
            htmlFor="artist-input"
            className="text-xs font-medium text-[#9CA3AF]"
          >
            Favorite Artists ({profile.favoriteArtists.length})
          </label>
          <span className="text-[11px] text-[#6B7280]">
            No back-to-back repeats
          </span>
        </div>

        <form onSubmit={handleAddArtist} className="flex gap-2 mb-3">
          <input
            id="artist-input"
            type="text"
            value={artistInput}
            onChange={(e) => setArtistInput(e.target.value)}
            placeholder="Add an artist (e.g. Bonobo)"
            className="flex-1 min-w-0 rounded-lg bg-[#0B0D11] border border-white/10 px-3 py-2 text-sm text-[#F3F4F6] placeholder:text-[#6B7280] focus:outline-none focus:border-[#E5A93C]"
          />
          <button
            type="submit"
            aria-label="Add favorite artist"
            className="px-3 py-2 rounded-lg bg-[#191D26] hover:bg-[#232936] border border-white/10 text-[#F3F4F6] transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        {profile.favoriteArtists.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {profile.favoriteArtists.map((artist) => (
              <button
                key={artist}
                type="button"
                onClick={() => handleRemoveArtist(artist)}
                title={`Remove ${artist}`}
                className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#171B24] hover:bg-[#1F2430] border border-white/[0.08] text-xs text-[#E5E7EB] transition-colors cursor-pointer"
              >
                <span className="truncate max-w-[160px]">{artist}</span>
                <X className="w-3 h-3 text-[#6B7280] group-hover:text-[#F87171]" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#6B7280]">
            Add artists you enjoy to anchor deep-cut selection.
          </p>
        )}
      </div>

      {/* Overplayed Songs to Exclude */}
      <div className="py-5 border-b border-white/[0.08]">
        <div className="flex items-center justify-between mb-2">
          <label
            htmlFor="overplayed-input"
            className="text-xs font-medium text-[#9CA3AF]"
          >
            Overplayed Tracks to Exclude ({profile.overplayedSongs.length})
          </label>
        </div>

        <form onSubmit={handleAddOverplayed} className="flex gap-2 mb-3">
          <input
            id="overplayed-input"
            type="text"
            value={overplayedInput}
            onChange={(e) => setOverplayedInput(e.target.value)}
            placeholder="Song to exclude (e.g. Space Song)"
            className="flex-1 min-w-0 rounded-lg bg-[#0B0D11] border border-white/10 px-3 py-2 text-sm text-[#F3F4F6] placeholder:text-[#6B7280] focus:outline-none focus:border-[#E5A93C]"
          />
          <button
            type="submit"
            aria-label="Exclude song"
            className="px-3 py-2 rounded-lg bg-[#191D26] hover:bg-[#232936] border border-white/10 text-[#F3F4F6] transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        {profile.overplayedSongs.length > 0 ? (
          <div className="max-h-[120px] overflow-y-auto space-y-1 pr-1">
            {profile.overplayedSongs.map((song) => (
              <div
                key={song}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#0B0D11]/70 border border-white/[0.05] text-xs text-[#9CA3AF]"
              >
                <span className="truncate">{song}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveOverplayed(song)}
                  aria-label={`Remove ${song} from exclusion list`}
                  className="text-[#6B7280] hover:text-[#F87171] shrink-0 cursor-pointer p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#6B7280]">
            Major radio singles are already skipped automatically.
          </p>
        )}
      </div>

      {/* Steady Energy & Length */}
      <div className="py-5 border-b border-white/[0.08] space-y-4">
        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              htmlFor="energy-range"
              className="text-xs font-medium text-[#9CA3AF]"
            >
              Steady Energy Center
            </label>
            <span className="font-mono-tabular text-xs font-medium text-[#E5A93C]">
              {profile.targetEnergy}% ({Math.max(30, profile.targetEnergy - 12)}–
              {Math.min(92, profile.targetEnergy + 12)}%)
            </span>
          </div>
          <input
            id="energy-range"
            type="range"
            min={42}
            max={80}
            value={profile.targetEnergy}
            onChange={(e) =>
              onChangeProfile({
                ...profile,
                targetEnergy: Number(e.target.value),
              })
            }
            className="w-full accent-[#E5A93C] cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-[#6B7280] mt-1">
            <span>Calm Drift</span>
            <span>Steady Cruise</span>
            <span>Upbeat Pulse</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#9CA3AF]">
            Playlist Length
          </span>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
            {[10, 12, 16].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => onChangeProfile({ ...profile, trackCount: count })}
                className={`px-3 py-1 text-xs font-mono-tabular rounded-md transition-colors cursor-pointer ${
                  profile.trackCount === count
                    ? 'bg-[#1D222D] text-[#F3F4F6]'
                    : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
                }`}
              >
                {count}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Guardrails Summary & Submit */}
      <div className="pt-5 space-y-4">
        <ul className="space-y-1.5 text-xs text-[#9CA3AF]">
          <li className="flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
            <span>Rarely or never played deep cuts only</span>
          </li>
          <li className="flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
            <span>Upbeat grooves balanced with chill transitions</span>
          </li>
          <li className="flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
            <span>No consecutive back-to-back artists</span>
          </li>
        </ul>

        <button
          type="button"
          onClick={onSubmitCurate}
          disabled={isGenerating}
          className="w-full py-3 px-4 rounded-lg bg-[#E5A93C] hover:bg-[#EEB854] disabled:opacity-60 text-[#0B0D11] text-sm font-semibold transition-colors cursor-pointer"
        >
          {isGenerating ? 'Digging for Deep Cuts...' : 'Build Deep-Cut Playlist'}
        </button>
      </div>
    </aside>
  );
};
