import React, { useEffect, useRef, useState } from 'react';
import {
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CuratedTrack } from '../types';

interface AudioDeckProps {
  tracks: CuratedTrack[];
  activeTrackId: string | null;
  isPlaying: boolean;
  onSetIsPlaying: (playing: boolean) => void;
  onSelectTrack: (track: CuratedTrack) => void;
}

function formatSec(val: number): string {
  const s = Math.max(0, Math.floor(val));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const AudioDeck: React.FC<AudioDeckProps> = ({
  tracks,
  activeTrackId,
  isPlaying,
  onSetIsPlaying,
  onSelectTrack,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30);
  const [isMuted, setIsMuted] = useState(false);

  const activeIndex = tracks.findIndex((t) => t.id === activeTrackId);
  const activeTrack = activeIndex >= 0 ? tracks[activeIndex] : null;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!activeTrack?.previewUrl) {
      audio.pause();
      audio.removeAttribute('src');
      setCurrentTime(0);
      return;
    }

    if (audio.src !== activeTrack.previewUrl) {
      audio.src = activeTrack.previewUrl;
      audio.load();
      setCurrentTime(0);
    }

    if (isPlaying) {
      audio.play().catch(() => {
        onSetIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, [activeTrack?.id, activeTrack?.previewUrl, isPlaying, onSetIsPlaying]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  const handleNext = () => {
    if (tracks.length === 0) return;
    const nextIdx = activeIndex >= 0 ? (activeIndex + 1) % tracks.length : 0;
    onSelectTrack(tracks[nextIdx]);
    onSetIsPlaying(true);
  };

  const handlePrev = () => {
    if (tracks.length === 0) return;
    const prevIdx =
      activeIndex > 0 ? activeIndex - 1 : Math.max(0, tracks.length - 1);
    onSelectTrack(tracks[prevIdx]);
    onSetIsPlaying(true);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
  };

  if (!activeTrack) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-[#0F1218]/95 backdrop-blur-md">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) =>
          setDuration(e.currentTarget.duration || 30)
        }
        onEnded={handleNext}
      />

      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 h-16">
        {/* Track Info */}
        <div className="flex items-center gap-3 min-w-0 w-1/3">
          <div className="w-10 h-10 rounded-md overflow-hidden bg-[#191D26] border border-white/10 shrink-0 flex items-center justify-center">
            {activeTrack.artworkUrl ? (
              <img
                src={activeTrack.artworkUrl}
                alt={activeTrack.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Disc3 className="w-4 h-4 text-[#6B7280]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#F3F4F6] truncate">
              {activeTrack.title}
            </p>
            <p className="text-xs text-[#9CA3AF] truncate">
              {activeTrack.artist}
              {!activeTrack.previewUrl && ' · Preview unavailable'}
            </p>
          </div>
        </div>

        {/* Transport & Progress */}
        <div className="flex flex-col items-center justify-center gap-1 flex-1 max-w-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous track"
              className="p-1.5 text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onSetIsPlaying(!isPlaying)}
              disabled={!activeTrack.previewUrl}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-8 h-8 rounded-full bg-[#E5A93C] hover:bg-[#EEB854] disabled:opacity-40 text-[#0B0D11] flex items-center justify-center transition-colors cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next track"
              className="p-1.5 text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 w-full">
            <span className="font-mono-tabular text-[11px] text-[#6B7280] w-8 text-right">
              {formatSec(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 30}
              step={0.1}
              value={currentTime}
              disabled={!activeTrack.previewUrl}
              onChange={handleScrub}
              aria-label="Audio preview progress"
              className="flex-1 h-1 accent-[#E5A93C] cursor-pointer"
            />
            <span className="font-mono-tabular text-[11px] text-[#6B7280] w-8">
              {formatSec(duration)}
            </span>
          </div>
        </div>

        {/* Volume */}
        <div className="hidden sm:flex items-center justify-end gap-3 w-1/3">
          <span className="text-xs font-mono-tabular text-[#9CA3AF]">
            {activeTrack.bpm} BPM · {activeTrack.energy}%
          </span>
          <button
            type="button"
            onClick={() => setIsMuted(!isMuted)}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="p-2 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
