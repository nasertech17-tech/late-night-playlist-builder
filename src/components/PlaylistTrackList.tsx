import React from 'react';
import {
  Ban,
  Disc3,
  ExternalLink,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { CuratedTrack } from '../types';

export type TrackFilter = 'all' | 'upbeat' | 'chill_transition' | 'never_played';

interface PlaylistTrackListProps {
  tracks: CuratedTrack[];
  filter: TrackFilter;
  activeTrackId: string | null;
  isPlaying: boolean;
  swappingIndex: number | null;
  onChangeFilter: (filter: TrackFilter) => void;
  onPlayTrack: (track: CuratedTrack) => void;
  onSwapTrack: (index: number, markOverplayed: boolean) => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const PlaylistTrackList: React.FC<PlaylistTrackListProps> = ({
  tracks,
  filter,
  activeTrackId,
  isPlaying,
  swappingIndex,
  onChangeFilter,
  onPlayTrack,
  onSwapTrack,
}) => {
  const filteredTracks = tracks
    .map((track, originalIndex) => ({ track, originalIndex }))
    .filter(({ track }) => {
      if (filter === 'upbeat') return track.role === 'upbeat';
      if (filter === 'chill_transition')
        return track.role === 'chill_transition';
      if (filter === 'never_played')
        return track.familiarity === 'never_played';
      return true;
    });

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#12151C] overflow-hidden">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0D11] border border-white/[0.06]">
          {(
            [
              { id: 'all', label: `All (${tracks.length})` },
              {
                id: 'upbeat',
                label: `Upbeat (${tracks.filter((t) => t.role === 'upbeat').length})`,
              },
              {
                id: 'chill_transition',
                label: `Chill Bridges (${tracks.filter((t) => t.role === 'chill_transition').length})`,
              },
              {
                id: 'never_played',
                label: `Never Played (${tracks.filter((t) => t.familiarity === 'never_played').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#1D222D] text-[#F3F4F6]'
                  : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-[#9CA3AF]">
          Click any track to audition 30s preview or swap deep cuts
        </span>
      </div>

      {/* Track Rows */}
      <div className="divide-y divide-white/[0.06]">
        {filteredTracks.map(({ track, originalIndex }) => {
          const isActive = track.id === activeTrackId;
          const isTrackPlaying = isActive && isPlaying;
          const isSwapping = swappingIndex === originalIndex;

          return (
            <div
              key={track.id}
              className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-3.5 transition-colors ${
                isActive ? 'bg-[#E5A93C]/[0.07]' : 'hover:bg-white/[0.025]'
              }`}
            >
              {/* Left: Index/Play + Artwork + Track Info */}
              <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onPlayTrack(track)}
                  aria-label={
                    isTrackPlaying
                      ? `Pause ${track.title}`
                      : `Play preview of ${track.title}`
                  }
                  className={`w-8 h-8 flex items-center justify-center rounded-md shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#E5A93C] text-[#0B0D11]'
                      : 'text-[#9CA3AF] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {isTrackPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : isActive ? (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  ) : (
                    <>
                      <span className="font-mono-tabular text-xs group-hover:hidden">
                        {String(originalIndex + 1).padStart(2, '0')}
                      </span>
                      <Play className="w-3.5 h-3.5 hidden group-hover:block fill-current ml-0.5" />
                    </>
                  )}
                </button>

                {/* Artwork thumbnail with zero-broken-image vinyl fallback */}
                <button
                  type="button"
                  onClick={() => onPlayTrack(track)}
                  className="relative w-11 h-11 rounded-md overflow-hidden bg-[#191D26] border border-white/[0.08] shrink-0 flex items-center justify-center cursor-pointer"
                >
                  {track.artworkUrl ? (
                    <img
                      src={track.artworkUrl}
                      alt={`${track.album} cover art`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Disc3 className="w-5 h-5 text-[#6B7280]" />
                  )}
                </button>

                {/* Title, Artist & Unboxed Metadata */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track)}
                      className={`text-sm font-medium truncate text-left cursor-pointer ${
                        isActive
                          ? 'text-[#E5A93C]'
                          : 'text-[#F3F4F6] hover:text-[#E5A93C]'
                      }`}
                    >
                      {track.title}
                    </button>
                  </div>

                  {/* Clean unboxed metadata with dot separators (Zero-Pill Discipline) */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#9CA3AF] mt-0.5">
                    <span className="text-[#D1D5DB] font-medium">
                      {track.artist}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[180px]">{track.album}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        track.role === 'upbeat'
                          ? 'text-[#E5A93C]'
                          : 'text-[#94A3B8]'
                      }
                    >
                      {track.role === 'upbeat'
                        ? 'Upbeat groove'
                        : 'Chill transition'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {track.familiarity === 'never_played'
                        ? 'Never played'
                        : 'Rare deep cut'}
                    </span>
                  </div>

                  <p className="text-xs text-[#6B7280] mt-1 line-clamp-1">
                    {track.transitionNote || track.vibeMatchNote}
                  </p>
                </div>
              </div>

              {/* Right: Metrics + Actions */}
              <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-5 pl-11 sm:pl-0 shrink-0">
                <div className="flex items-center gap-3 text-xs font-mono-tabular text-[#9CA3AF]">
                  <span title="Estimated Tempo">{track.bpm} BPM</span>
                  <span aria-hidden="true" className="text-white/15">
                    /
                  </span>
                  <span title="Energy Level">{track.energy}%</span>
                  <span aria-hidden="true" className="text-white/15">
                    /
                  </span>
                  <span className="w-9 text-right text-[#D1D5DB]">
                    {formatDuration(track.durationSec)}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={isSwapping}
                    onClick={() => onSwapTrack(originalIndex, false)}
                    title="Swap for another deep cut in this slot"
                    className="p-2 rounded-md text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/[0.06] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isSwapping ? 'animate-spin' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    disabled={isSwapping}
                    onClick={() => onSwapTrack(originalIndex, true)}
                    title="Already overplayed this — exclude & swap"
                    className="p-2 rounded-md text-[#9CA3AF] hover:text-[#F87171] hover:bg-white/[0.06] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                  </button>
                  {track.externalUrl && (
                    <a
                      href={track.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open track details"
                      className="p-2 rounded-md text-[#9CA3AF] hover:text-[#E5A93C] hover:bg-white/[0.06] transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {filteredTracks.length === 0 && (
          <div className="px-6 py-10 text-center text-sm text-[#9CA3AF]">
            No tracks match this filter in the current mix.
          </div>
        )}
      </div>
    </div>
  );
};
