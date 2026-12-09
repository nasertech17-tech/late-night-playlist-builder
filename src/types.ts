export type SessionContext = 'drive' | 'focus' | 'hybrid';

export type TrackRole = 'upbeat' | 'chill_transition';

export type FamiliarityStatus = 'never_played' | 'rarely_played';

export interface CuratedTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  year?: number;
  role: TrackRole;
  familiarity: FamiliarityStatus;
  energy: number;
  bpm: number;
  durationSec: number;
  vibeMatchNote: string;
  transitionNote: string;
  previewUrl?: string;
  artworkUrl?: string;
  externalUrl?: string;
}

export interface CuratedPlaylist {
  id: string;
  title: string;
  subtitle: string;
  context: SessionContext;
  targetEnergy: number;
  createdAt: string;
  tracks: CuratedTrack[];
}

export interface TasteProfile {
  id: string;
  name: string;
  vibeDescription: string;
  favoriteArtists: string[];
  overplayedSongs: string[];
  rarelyPlayedPool: string[];
  context: SessionContext;
  targetEnergy: number;
  trackCount: number;
}

export interface ParsedHistorySummary {
  favoriteArtists: string[];
  overplayedSongs: string[];
  rarelyPlayedPool: string[];
  totalEntriesParsed: number;
}
