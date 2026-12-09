import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Play,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type {
  CuratedPlaylist,
  CuratedTrack,
  ParsedHistorySummary,
  TasteProfile,
} from './types';
import {
  COVER_IMAGES,
  INITIAL_PLAYLIST,
  TASTE_PRESETS,
} from './data/presets';
import { TopBar } from './components/TopBar';
import { TasteStudio } from './components/TasteStudio';
import { EnergyFlowChart } from './components/EnergyFlowChart';
import {
  PlaylistTrackList,
  type TrackFilter,
} from './components/PlaylistTrackList';
import { HistoryImportModal } from './components/HistoryImportModal';
import { AudioDeck } from './components/AudioDeck';

const STORAGE_SAVED_KEY = 'nightline_saved_playlists_v1';
const STORAGE_PROFILE_KEY = 'nightline_taste_profile_v1';

function countBackToBackRepeats(tracks: CuratedTrack[]): number {
  let repeats = 0;
  for (let i = 1; i < tracks.length; i++) {
    const prev = tracks[i - 1].artist.toLowerCase().trim();
    const curr = tracks[i].artist.toLowerCase().trim();
    if (prev && curr && prev === curr) repeats++;
  }
  return repeats;
}

function formatTotalRuntime(tracks: CuratedTrack[]): string {
  const totalSec = tracks.reduce((acc, t) => acc + (t.durationSec || 0), 0);
  const mins = Math.round(totalSec / 60);
  return `${mins} min`;
}

export default function App() {
  const [profile, setProfile] = useState<TasteProfile>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PROFILE_KEY);
      if (raw) return JSON.parse(raw) as TasteProfile;
    } catch {
      // Ignore storage read failure
    }
    return TASTE_PRESETS[0];
  });

  const [playlist, setPlaylist] = useState<CuratedPlaylist>(INITIAL_PLAYLIST);
  const [savedPlaylists, setSavedPlaylists] = useState<CuratedPlaylist[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_KEY);
      if (raw) return JSON.parse(raw) as CuratedPlaylist[];
    } catch {
      // Ignore storage read failure
    }
    return [];
  });

  const [activeSection, setActiveSection] = useState<'curator' | 'library'>('curator');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [swappingIndex, setSwappingIndex] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<TrackFilter>('all');

  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [copiedTracklist, setCopiedTracklist] = useState(false);

  // Persist taste profile & saved mixes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage write failure
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(savedPlaylists));
    } catch {
      // Ignore storage write failure
    }
  }, [savedPlaylists]);

  // Enrich initial starter playlist tracks with real artwork & 30s previews
  useEffect(() => {
    let cancelled = false;
    fetch('/api/enrich-tracks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tracks: INITIAL_PLAYLIST.tracks }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tracks?: CuratedTrack[] } | null) => {
        if (!cancelled && data?.tracks && data.tracks.length > 0) {
          setPlaylist((prev) =>
            prev.id === INITIAL_PLAYLIST.id
              ? { ...prev, tracks: data.tracks! }
              : prev
          );
        }
      })
      .catch(() => {
        // Silent fallback: starter track metadata remains intact
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const showNotice = (msg: string) => {
    setNoticeMessage(msg);
    setTimeout(() => {
      setNoticeMessage((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const handleCurate = async (customProfile?: TasteProfile) => {
    const activeProfile = customProfile ?? profile;
    setIsGenerating(true);
    setErrorMessage(null);
    setActiveSection('curator');

    try {
      const res = await fetch('/api/curate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activeProfile),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to curate playlist.');
      }
      const curated = data.playlist as CuratedPlaylist;
      setPlaylist(curated);
      setFilter('all');
      if (curated.tracks.length > 0) {
        setActiveTrackId(curated.tracks[0].id);
        setIsPlaying(false);
      }
      showNotice(`Curated ${curated.tracks.length} deep cuts for ${activeProfile.context === 'focus' ? 'Deep Focus' : 'Late-Night Drive'}.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to curate playlist.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSwapTrack = async (index: number, markOverplayed: boolean) => {
    const targetTrack = playlist.tracks[index];
    if (!targetTrack) return;

    const updatedOverplayed = markOverplayed
      ? Array.from(
          new Set([
            `${targetTrack.title} — ${targetTrack.artist}`,
            ...profile.overplayedSongs,
          ])
        )
      : profile.overplayedSongs;

    if (markOverplayed) {
      setProfile((prev) => ({
        ...prev,
        overplayedSongs: updatedOverplayed,
      }));
    }

    setSwappingIndex(index);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/swap-track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vibeDescription: profile.vibeDescription,
          favoriteArtists: profile.favoriteArtists,
          overplayedSongs: updatedOverplayed,
          context: profile.context,
          targetEnergy: profile.targetEnergy,
          existingTracks: playlist.tracks,
          replaceIndex: index,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not replace track.');
      }

      const newTrack = data.track as CuratedTrack;
      setPlaylist((prev) => {
        const nextTracks = [...prev.tracks];
        nextTracks[index] = newTrack;
        return { ...prev, tracks: nextTracks };
      });
      if (activeTrackId === targetTrack.id) {
        setActiveTrackId(newTrack.id);
      }
      showNotice(
        markOverplayed
          ? `Excluded "${targetTrack.title}" and swapped in "${newTrack.title}".`
          : `Swapped in "${newTrack.title}" by ${newTrack.artist}.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to swap track.'
      );
    } finally {
      setSwappingIndex(null);
    }
  };

  const handleApplyHistorySummary = (summary: ParsedHistorySummary) => {
    setProfile((prev) => ({
      ...prev,
      id: 'custom-imported',
      name: 'Imported Listening Profile',
      favoriteArtists:
        summary.favoriteArtists.length > 0
          ? summary.favoriteArtists
          : prev.favoriteArtists,
      overplayedSongs:
        summary.overplayedSongs.length > 0
          ? summary.overplayedSongs
          : prev.overplayedSongs,
      rarelyPlayedPool: summary.rarelyPlayedPool,
    }));
    showNotice(
      `Applied ${summary.favoriteArtists.length} favorite artists and excluded ${summary.overplayedSongs.length} overplayed tracks.`
    );
  };

  const handlePlayTrack = (track: CuratedTrack) => {
    if (activeTrackId === track.id) {
      setIsPlaying((prev) => !prev);
    } else {
      setActiveTrackId(track.id);
      setIsPlaying(Boolean(track.previewUrl));
    }
  };

  const handlePlayAll = () => {
    const firstPlayable =
      playlist.tracks.find((t) => Boolean(t.previewUrl)) ?? playlist.tracks[0];
    if (!firstPlayable) return;
    setActiveTrackId(firstPlayable.id);
    setIsPlaying(Boolean(firstPlayable.previewUrl));
  };

  const isCurrentSaved = useMemo(
    () => savedPlaylists.some((p) => p.id === playlist.id),
    [savedPlaylists, playlist.id]
  );

  const handleToggleSave = () => {
    if (isCurrentSaved) {
      setSavedPlaylists((prev) => prev.filter((p) => p.id !== playlist.id));
      showNotice('Removed mix from Saved Mixes.');
    } else {
      setSavedPlaylists((prev) => [playlist, ...prev]);
      showNotice('Saved mix to your local library.');
    }
  };

  const handleCopyTracklist = async () => {
    const lines = playlist.tracks.map(
      (t, i) => `${i + 1}. ${t.title} — ${t.artist} (${t.album})`
    );
    try {
      await navigator.clipboard.writeText(
        `${playlist.title}\n${playlist.subtitle}\n\n${lines.join('\n')}`
      );
      setCopiedTracklist(true);
      setTimeout(() => setCopiedTracklist(false), 2000);
    } catch {
      setErrorMessage('Clipboard access was blocked by the browser.');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Position',
      'Title',
      'Artist',
      'Album',
      'Role',
      'Familiarity',
      'BPM',
      'Energy',
      'DurationSec',
    ];
    const rows = playlist.tracks.map((t, idx) => [
      String(idx + 1),
      `"${t.title.replace(/"/g, '""')}"`,
      `"${t.artist.replace(/"/g, '""')}"`,
      `"${t.album.replace(/"/g, '""')}"`,
      t.role,
      t.familiarity,
      String(t.bpm),
      String(t.energy),
      String(t.durationSec),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${playlist.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotice('Exported playlist as CSV.');
  };

  const avgEnergy = useMemo(() => {
    if (playlist.tracks.length === 0) return 0;
    const sum = playlist.tracks.reduce((acc, t) => acc + t.energy, 0);
    return Math.round(sum / playlist.tracks.length);
  }, [playlist.tracks]);

  const artistRepeatCount = useMemo(
    () => countBackToBackRepeats(playlist.tracks),
    [playlist.tracks]
  );

  const coverSrc = COVER_IMAGES[playlist.context] ?? COVER_IMAGES.drive;

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F3F4F6] pb-24">
      <TopBar
        activeSection={activeSection}
        savedCount={savedPlaylists.length}
        isGenerating={isGenerating}
        onSelectSection={setActiveSection}
        onOpenImport={() => setIsImportOpen(true)}
        onExportCsv={handleExportCsv}
        onQuickCurate={() => handleCurate()}
      />

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 pt-6 sm:pt-8">
        {/* Feedback Banners */}
        {errorMessage && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200 flex items-center justify-between gap-4"
          >
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs font-medium text-red-300 hover:text-white cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {noticeMessage && !errorMessage && (
          <div className="mb-6 rounded-xl border border-[#E5A93C]/30 bg-[#E5A93C]/10 px-4 py-3 text-sm text-[#F8D486] flex items-center justify-between gap-4">
            <span>{noticeMessage}</span>
          </div>
        )}

        {activeSection === 'library' ? (
          <section aria-label="Saved Mixes" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F3F4F6]">
                  Saved Mixes
                </h1>
                <p className="text-sm text-[#9CA3AF] mt-1">
                  Playlists stored locally in your browser for quick late-night or focus sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('curator')}
                className="px-4 py-2 rounded-lg bg-[#191D26] hover:bg-[#232936] border border-white/10 text-xs font-medium text-[#F3F4F6] transition-colors cursor-pointer"
              >
                Back to Curator Studio
              </button>
            </div>

            {savedPlaylists.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-12 text-center">
                <h2 className="font-display text-lg font-semibold text-[#F3F4F6]">
                  No saved mixes yet
                </h2>
                <p className="text-sm text-[#9CA3AF] mt-1.5 max-w-md mx-auto">
                  Curate a deep-cut playlist in the studio and save it here to revisit anytime.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSection('curator')}
                  className="mt-5 px-5 py-2.5 rounded-lg bg-[#E5A93C] hover:bg-[#EEB854] text-[#0B0D11] text-xs font-semibold transition-colors cursor-pointer"
                >
                  Open Curator Studio
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {savedPlaylists.map((saved) => (
                  <div
                    key={saved.id}
                    className="rounded-xl border border-white/[0.08] bg-[#12151C] p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-4">
                      <img
                        src={COVER_IMAGES[saved.context] ?? COVER_IMAGES.drive}
                        alt={saved.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-[#F3F4F6] truncate">
                          {saved.title}
                        </h3>
                        <p className="text-xs text-[#9CA3AF] mt-1 line-clamp-2">
                          {saved.subtitle}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-[#6B7280] mt-2 font-mono-tabular">
                          <span>{saved.tracks.length} tracks</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTotalRuntime(saved.tracks)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => {
                          setPlaylist(saved);
                          setActiveSection('curator');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#E5A93C] hover:bg-[#EEB854] text-[#0B0D11] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Load Mix
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSavedPlaylists((prev) =>
                            prev.filter((item) => item.id !== saved.id)
                          )
                        }
                        aria-label={`Delete ${saved.title}`}
                        className="p-2 rounded-lg text-[#9CA3AF] hover:text-red-400 hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <div className="flex flex-col lg:flex-row items-start gap-7">
            {/* Left Sidebar: Taste & Guardrails */}
            <TasteStudio
              profile={profile}
              isGenerating={isGenerating}
              onChangeProfile={setProfile}
              onSelectPreset={(preset) => {
                setProfile(preset);
                handleCurate(preset);
              }}
              onOpenImport={() => setIsImportOpen(true)}
              onSubmitCurate={() => handleCurate()}
            />

            {/* Right Main Viewport: Playlist Presentation, Energy Contour, Tracklist */}
            <section className="flex-1 min-w-0 w-full space-y-6">
              {/* Hero Playlist Card */}
              <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-5 sm:p-7">
                <div className="flex flex-col sm:flex-row items-start sm:items-stretch gap-6">
                  <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-lg overflow-hidden bg-[#191D26] border border-white/10 shrink-0">
                    <img
                      src={coverSrc}
                      alt={`${playlist.title} cover artwork`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#E5A93C] font-medium mb-1.5">
                        <span>
                          {playlist.context === 'focus'
                            ? 'Deep Focus Session'
                            : playlist.context === 'hybrid'
                              ? 'Focus & Late-Night Drive'
                              : 'Late-Night Drive'}
                        </span>
                        <span aria-hidden="true" className="text-white/25">
                          ·
                        </span>
                        <span className="text-[#9CA3AF]">
                          Deep Cuts &amp; Unplayed Gems
                        </span>
                      </div>

                      <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#F3F4F6] tracking-tight text-balance">
                        {playlist.title}
                      </h1>
                      <p className="text-sm text-[#9CA3AF] mt-2 leading-relaxed max-w-2xl">
                        {playlist.subtitle}
                      </p>

                      {/* Unboxed Metadata Strip */}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#9CA3AF] mt-3 font-mono-tabular">
                        <span className="text-[#E5E7EB]">
                          {playlist.tracks.length} tracks
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTotalRuntime(playlist.tracks)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{avgEnergy}% avg energy</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {artistRepeatCount} back-to-back repeats
                        </span>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={handlePlayAll}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E5A93C] hover:bg-[#EEB854] text-[#0B0D11] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Play Previews
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCurate()}
                        disabled={isGenerating}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#191D26] hover:bg-[#222834] border border-white/10 text-xs font-medium text-[#F3F4F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Shuffle className="w-3.5 h-3.5 text-[#E5A93C]" />
                        {isGenerating ? 'Refreshing...' : 'Remix Deep Cuts'}
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleSave}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-transparent hover:bg-white/5 border border-white/10 text-xs font-medium text-[#D1D5DB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Bookmark
                          className={`w-3.5 h-3.5 ${
                            isCurrentSaved ? 'fill-[#E5A93C] text-[#E5A93C]' : ''
                          }`}
                        />
                        {isCurrentSaved ? 'Saved' : 'Save Mix'}
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyTracklist}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-transparent hover:bg-white/5 border border-white/10 text-xs font-medium text-[#D1D5DB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedTracklist ? (
                          <Check className="w-3.5 h-3.5 text-[#E5A93C]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedTracklist ? 'Copied' : 'Copy List'}
                      </button>

                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-transparent hover:bg-white/5 border border-white/10 text-xs font-medium text-[#D1D5DB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Loading Skeleton or Live Energy & Tracklist */}
              {isGenerating ? (
                <div className="space-y-6" aria-busy="true">
                  <div className="h-[196px] rounded-xl border border-white/[0.08] bg-[#12151C] animate-pulse" />
                  <div className="rounded-xl border border-white/[0.08] bg-[#12151C] divide-y divide-white/[0.06]">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="px-5 py-4 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5 flex-1">
                          <div className="w-8 h-8 rounded-md bg-white/[0.05] animate-pulse" />
                          <div className="w-11 h-11 rounded-md bg-white/[0.05] animate-pulse" />
                          <div className="space-y-2 flex-1 max-w-md">
                            <div className="h-3.5 w-48 rounded bg-white/[0.07] animate-pulse" />
                            <div className="h-3 w-72 rounded bg-white/[0.04] animate-pulse" />
                          </div>
                        </div>
                        <div className="h-3.5 w-24 rounded bg-white/[0.05] animate-pulse" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <EnergyFlowChart
                    tracks={playlist.tracks}
                    targetEnergy={playlist.targetEnergy}
                    activeTrackId={activeTrackId}
                    onSelectTrack={handlePlayTrack}
                  />

                  <PlaylistTrackList
                    tracks={playlist.tracks}
                    filter={filter}
                    activeTrackId={activeTrackId}
                    isPlaying={isPlaying}
                    swappingIndex={swappingIndex}
                    onChangeFilter={setFilter}
                    onPlayTrack={handlePlayTrack}
                    onSwapTrack={handleSwapTrack}
                  />
                </>
              )}
            </section>
          </div>
        )}
      </main>

      <HistoryImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onApplySummary={handleApplyHistorySummary}
      />

      <AudioDeck
        tracks={playlist.tracks}
        activeTrackId={activeTrackId}
        isPlaying={isPlaying}
        onSetIsPlaying={setIsPlaying}
        onSelectTrack={(track) => setActiveTrackId(track.id)}
      />
    </div>
  );
}
