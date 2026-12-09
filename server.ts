import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import type {
  CuratedPlaylist,
  CuratedTrack,
  FamiliarityStatus,
  ParsedHistorySummary,
  SessionContext,
  TasteProfile,
  TrackRole,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getPrimaryArtist(artist: string): string {
  const cleaned = artist
    .split(/\s+(?:feat\.?|ft\.?|featuring|with|x|&|,)\s+/i)[0]
    .trim();
  return normalizeText(cleaned || artist);
}

interface ItunesSearchResult {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
  trackTimeMillis?: number;
  releaseDate?: string;
}

async function lookupTrackMetadata(
  title: string,
  artist: string
): Promise<{
  previewUrl?: string;
  artworkUrl?: string;
  externalUrl?: string;
  durationSec?: number;
  album?: string;
  year?: number;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const query = encodeURIComponent(`${title} ${artist}`);
    const res = await fetch(
      `https://itunes.apple.com/search?term=${query}&entity=song&limit=5`,
      { signal: controller.signal }
    );
    if (!res.ok) return {};
    const data = (await res.json()) as { results?: ItunesSearchResult[] };
    const results = data.results ?? [];
    if (results.length === 0) return {};

    const normTitle = normalizeText(title);
    const normArtist = getPrimaryArtist(artist);

    const best =
      results.find((r) => {
        const rt = normalizeText(r.trackName ?? '');
        const ra = getPrimaryArtist(r.artistName ?? '');
        return (
          (rt.includes(normTitle) || normTitle.includes(rt)) &&
          (ra.includes(normArtist) || normArtist.includes(ra))
        );
      }) ??
      results.find((r) => {
        const ra = getPrimaryArtist(r.artistName ?? '');
        return ra.includes(normArtist) || normArtist.includes(ra);
      }) ??
      results[0];

    if (!best) return {};

    const artworkUrl = best.artworkUrl100
      ? best.artworkUrl100.replace('100x100bb', '300x300bb')
      : undefined;
    const durationSec = best.trackTimeMillis
      ? Math.round(best.trackTimeMillis / 1000)
      : undefined;
    const year = best.releaseDate
      ? Number(best.releaseDate.slice(0, 4)) || undefined
      : undefined;

    return {
      previewUrl: best.previewUrl,
      artworkUrl,
      externalUrl: best.trackViewUrl,
      durationSec,
      album: best.collectionName,
      year,
    };
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}

async function enrichTracks(tracks: CuratedTrack[]): Promise<CuratedTrack[]> {
  const BATCH_SIZE = 6;
  const enriched: CuratedTrack[] = [...tracks];

  for (let i = 0; i < enriched.length; i += BATCH_SIZE) {
    const batch = enriched.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((track) => lookupTrackMetadata(track.title, track.artist))
    );
    results.forEach((meta, idx) => {
      const target = enriched[i + idx];
      if (!target) return;
      enriched[i + idx] = {
        ...target,
        previewUrl: meta.previewUrl ?? target.previewUrl,
        artworkUrl: meta.artworkUrl ?? target.artworkUrl,
        externalUrl: meta.externalUrl ?? target.externalUrl,
        durationSec: meta.durationSec ?? target.durationSec,
        album: meta.album && target.album === 'Single' ? meta.album : target.album || meta.album || 'Album Track',
        year: target.year ?? meta.year,
      };
    });
  }
  return enriched;
}

function enforceSequencingConstraints(
  rawTracks: CuratedTrack[],
  overplayedSongs: string[]
): CuratedTrack[] {
  const blocked = new Set(overplayedSongs.map((s) => normalizeText(s)));
  const seenTracks = new Set<string>();

  const filtered: CuratedTrack[] = [];
  for (const track of rawTracks) {
    const titleNorm = normalizeText(track.title);
    const pairNorm = normalizeText(`${track.title} ${track.artist}`);
    const pairAlt = normalizeText(`${track.artist} ${track.title}`);
    if (blocked.has(titleNorm) || blocked.has(pairNorm) || blocked.has(pairAlt)) {
      continue;
    }
    const dedupeKey = `${titleNorm}::${getPrimaryArtist(track.artist)}`;
    if (seenTracks.has(dedupeKey)) continue;
    seenTracks.add(dedupeKey);
    filtered.push(track);
  }

  // Deterministically prevent back-to-back identical primary artists
  const result = [...filtered];
  for (let i = 1; i < result.length; i++) {
    const prevArtist = getPrimaryArtist(result[i - 1].artist);
    const currArtist = getPrimaryArtist(result[i].artist);
    if (prevArtist === currArtist) {
      let swapped = false;
      for (let j = i + 1; j < result.length; j++) {
        const candidateArtist = getPrimaryArtist(result[j].artist);
        const nextAfterJ = j + 1 < result.length ? getPrimaryArtist(result[j + 1].artist) : '';
        const prevBeforeJ = getPrimaryArtist(result[j - 1].artist);
        if (
          candidateArtist !== prevArtist &&
          (i + 1 >= result.length || candidateArtist !== getPrimaryArtist(result[i + 1].artist)) &&
          currArtist !== prevBeforeJ &&
          currArtist !== nextAfterJ
        ) {
          const temp = result[i];
          result[i] = result[j];
          result[j] = temp;
          swapped = true;
          break;
        }
      }
      if (!swapped) {
        for (let j = i + 1; j < result.length; j++) {
          if (getPrimaryArtist(result[j].artist) !== prevArtist) {
            const temp = result[i];
            result[i] = result[j];
            result[j] = temp;
            break;
          }
        }
      }
    }
  }

  return result;
}

function contextLabel(context: SessionContext): string {
  if (context === 'drive') return 'Late-Night Drive';
  if (context === 'focus') return 'Deep Focus';
  return 'Focus & Late-Night Drive';
}

const app = express();
app.use(express.json({ limit: '4mb' }));

app.post('/api/curate', async (req, res) => {
  try {
    const body = req.body as Partial<TasteProfile>;
    const vibeDescription = (body.vibeDescription ?? '').trim();
    const favoriteArtists = Array.isArray(body.favoriteArtists)
      ? body.favoriteArtists.map((a) => String(a).trim()).filter(Boolean)
      : [];
    const overplayedSongs = Array.isArray(body.overplayedSongs)
      ? body.overplayedSongs.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const rarelyPlayedPool = Array.isArray(body.rarelyPlayedPool)
      ? body.rarelyPlayedPool.map((s) => String(s).trim()).filter(Boolean)
      : [];
    const context: SessionContext =
      body.context === 'drive' || body.context === 'focus' || body.context === 'hybrid'
        ? body.context
        : 'drive';
    const targetEnergy = Math.min(88, Math.max(35, Number(body.targetEnergy) || 62));
    const requestedCount = Math.min(20, Math.max(8, Number(body.trackCount) || 12));

    if (!vibeDescription && favoriteArtists.length === 0) {
      res.status(400).json({
        error: 'Please provide at least a listening vibe description or one favorite artist.',
      });
      return;
    }

    const ai = getAiClient();

    const prompt = `Curate a ${requestedCount}-track playlist of REAL, verifiable released songs tailored to this listener:

LISTENER PROFILE:
- Session Context: ${contextLabel(context)}
- Usual Listening Vibe: ${vibeDescription || 'Warm, immersive, groove-forward electronic, soul, and nocturnal indie textures'}
- Favorite Artists: ${favoriteArtists.length > 0 ? favoriteArtists.join(', ') : 'Open to cohesive discovery'}
- Target Steady Energy: ${targetEnergy}/100 (keep every track within ${Math.max(30, targetEnergy - 13)} to ${Math.min(92, targetEnergy + 13)} so energy stays remarkably steady without jarring drops or aggressive spikes)

STRICT CURATION RULES:
1. RARELY OR NEVER PLAYED ONLY: Do NOT include the user's overplayed tracks (${overplayedSongs.length > 0 ? overplayedSongs.join(' | ') : 'none listed'}), and do NOT pick the obvious #1/#2 streaming hits from their favorite artists. Instead, select deep cuts, album tracks, B-sides, nocturnal remixes, collaborative features, and closely matching deep-cut tracks from sonic-kin artists the listener has likely never heard or only rarely played.
${rarelyPlayedPool.length > 0 ? `- Consider weaving 2–4 tracks from their rarely-played pool if they fit the steady energy curve: ${rarelyPlayedPool.slice(0, 20).join(' | ')}` : ''}
2. UPBEAT + CHILL TRANSITION PACING: Alternate smoothly between propulsive upbeat grooves (role: "upbeat") and atmospheric chill bridges (role: "chill_transition") — for example: 2 upbeat tracks followed by 1 chill transition, keeping momentum continuous and cohesive for ${contextLabel(context)}.
3. NO BACK-TO-BACK ARTIST REPEATS: Never place the same artist (or primary featured artist) in consecutive track positions. Include a healthy blend of deep cuts by the favorite artists and closely aligned discovery artists.
4. REAL SONGS ONLY: Every song title, artist name, and album must be an actual, real released recording. Provide accurate approximate BPM (e.g., 92–124) and duration in seconds (180–360).
5. Give the playlist an evocative, understated editorial title (3–5 words, no buzzwords or version numbers) and a 1-sentence subtitle.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a veteran late-night radio selector and crate-digging music curator. You prioritize deep cuts, album tracks, B-sides, and seamless tempo/harmonic transitions over obvious mainstream singles. Return strictly valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Concise evocative playlist title.' },
            subtitle: { type: Type.STRING, description: 'One sentence describing the sonic arc.' },
            tracks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  artist: { type: Type.STRING },
                  album: { type: Type.STRING },
                  year: { type: Type.INTEGER },
                  role: {
                    type: Type.STRING,
                    description: 'Must be either "upbeat" or "chill_transition".',
                  },
                  familiarity: {
                    type: Type.STRING,
                    description: 'Must be either "never_played" or "rarely_played".',
                  },
                  energy: {
                    type: Type.INTEGER,
                    description: 'Energy level from 1 to 100.',
                  },
                  bpm: {
                    type: Type.INTEGER,
                    description: 'Estimated tempo in BPM.',
                  },
                  durationSec: {
                    type: Type.INTEGER,
                    description: 'Track duration in seconds.',
                  },
                  vibeMatchNote: {
                    type: Type.STRING,
                    description: 'Brief 8-14 word note on why this deep cut matches the listener vibe.',
                  },
                  transitionNote: {
                    type: Type.STRING,
                    description: 'Brief 8-14 word DJ cue explaining how it flows from the previous track.',
                  },
                },
                required: [
                  'title',
                  'artist',
                  'album',
                  'role',
                  'familiarity',
                  'energy',
                  'bpm',
                  'durationSec',
                  'vibeMatchNote',
                  'transitionNote',
                ],
              },
            },
          },
          required: ['title', 'subtitle', 'tracks'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('Curator returned an empty response.');
    }

    const parsed = JSON.parse(rawText) as {
      title: string;
      subtitle: string;
      tracks: Array<{
        title: string;
        artist: string;
        album: string;
        year?: number;
        role: string;
        familiarity: string;
        energy: number;
        bpm: number;
        durationSec: number;
        vibeMatchNote: string;
        transitionNote: string;
      }>;
    };

    const normalizedTracks: CuratedTrack[] = (parsed.tracks ?? []).map((t, index) => {
      const role: TrackRole =
        t.role === 'chill_transition' ? 'chill_transition' : 'upbeat';
      const familiarity: FamiliarityStatus =
        t.familiarity === 'rarely_played' ? 'rarely_played' : 'never_played';
      return {
        id: `trk_${Date.now()}_${index}`,
        title: String(t.title || '').trim(),
        artist: String(t.artist || '').trim(),
        album: String(t.album || 'Album Track').trim(),
        year: t.year ? Number(t.year) : undefined,
        role,
        familiarity,
        energy: Math.min(98, Math.max(20, Math.round(Number(t.energy) || targetEnergy))),
        bpm: Math.min(180, Math.max(60, Math.round(Number(t.bpm) || 106))),
        durationSec: Math.min(600, Math.max(90, Math.round(Number(t.durationSec) || 225))),
        vibeMatchNote: String(t.vibeMatchNote || '').trim(),
        transitionNote: String(t.transitionNote || '').trim(),
      };
    });

    const sequenced = enforceSequencingConstraints(normalizedTracks, overplayedSongs).slice(
      0,
      requestedCount
    );
    const enriched = await enrichTracks(sequenced);

    const playlist: CuratedPlaylist = {
      id: `pl_${Date.now()}`,
      title: parsed.title || 'Afterhours Deep Cuts',
      subtitle:
        parsed.subtitle ||
        'Steady-energy deep cuts balancing propulsive grooves with calm nocturnal bridges.',
      context,
      targetEnergy,
      createdAt: new Date().toISOString(),
      tracks: enriched,
    };

    res.json({ playlist });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to curate playlist.';
    console.error('Curate error:', error);
    res.status(500).json({ error: message });
  }
});

app.post('/api/swap-track', async (req, res) => {
  try {
    const {
      vibeDescription,
      favoriteArtists,
      overplayedSongs,
      context,
      targetEnergy,
      existingTracks,
      replaceIndex,
    } = req.body as {
      vibeDescription: string;
      favoriteArtists: string[];
      overplayedSongs: string[];
      context: SessionContext;
      targetEnergy: number;
      existingTracks: CuratedTrack[];
      replaceIndex: number;
    };

    if (!Array.isArray(existingTracks) || replaceIndex < 0 || replaceIndex >= existingTracks.length) {
      res.status(400).json({ error: 'Invalid track swap request.' });
      return;
    }

    const currentTrack = existingTracks[replaceIndex];
    const prevArtist = replaceIndex > 0 ? existingTracks[replaceIndex - 1].artist : '';
    const nextArtist =
      replaceIndex < existingTracks.length - 1 ? existingTracks[replaceIndex + 1].artist : '';

    const avoidTracks = [
      ...overplayedSongs,
      ...existingTracks.map((t) => `${t.title} - ${t.artist}`),
    ];

    const ai = getAiClient();
    const prompt = `Suggest ONE replacement track for slot #${replaceIndex + 1} in a ${contextLabel(context)} playlist.

Context & Taste:
- Usual Vibe: ${vibeDescription}
- Favorite Artists: ${favoriteArtists.join(', ')}
- Needed Role: "${currentTrack.role}" (${currentTrack.role === 'upbeat' ? 'propulsive upbeat groove' : 'smooth chill transition bridge'})
- Target Energy: ~${currentTrack.energy || targetEnergy}/100
- MUST NOT repeat adjacent artists: "${prevArtist || 'none'}" or "${nextArtist || 'none'}"
- MUST NOT be any of these already-used or overplayed songs: ${avoidTracks.join(' | ')}
- Must be a real released song that the listener has rarely or never played (deep cut / discovery).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'You are a crate-digging music curator. Return exactly one real replacement song as JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            artist: { type: Type.STRING },
            album: { type: Type.STRING },
            year: { type: Type.INTEGER },
            role: { type: Type.STRING },
            familiarity: { type: Type.STRING },
            energy: { type: Type.INTEGER },
            bpm: { type: Type.INTEGER },
            durationSec: { type: Type.INTEGER },
            vibeMatchNote: { type: Type.STRING },
            transitionNote: { type: Type.STRING },
          },
          required: [
            'title',
            'artist',
            'album',
            'role',
            'familiarity',
            'energy',
            'bpm',
            'durationSec',
            'vibeMatchNote',
            'transitionNote',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<CuratedTrack>;
    const candidate: CuratedTrack = {
      id: `trk_${Date.now()}_swap`,
      title: String(parsed.title || '').trim(),
      artist: String(parsed.artist || '').trim(),
      album: String(parsed.album || 'Album Track').trim(),
      year: parsed.year ? Number(parsed.year) : undefined,
      role: currentTrack.role,
      familiarity:
        parsed.familiarity === 'rarely_played' ? 'rarely_played' : 'never_played',
      energy: Math.min(98, Math.max(20, Math.round(Number(parsed.energy) || currentTrack.energy))),
      bpm: Math.min(180, Math.max(60, Math.round(Number(parsed.bpm) || currentTrack.bpm))),
      durationSec: Math.min(600, Math.max(90, Math.round(Number(parsed.durationSec) || 220))),
      vibeMatchNote: String(parsed.vibeMatchNote || '').trim(),
      transitionNote: String(parsed.transitionNote || '').trim(),
    };

    const [enriched] = await enrichTracks([candidate]);
    res.json({ track: enriched });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to swap track.';
    console.error('Swap error:', error);
    res.status(500).json({ error: message });
  }
});

app.post('/api/enrich-tracks', async (req, res) => {
  try {
    const { tracks } = req.body as { tracks?: CuratedTrack[] };
    if (!Array.isArray(tracks) || tracks.length === 0) {
      res.json({ tracks: [] });
      return;
    }
    const enriched = await enrichTracks(tracks.slice(0, 24));
    res.json({ tracks: enriched });
  } catch (error) {
    console.error('Enrich error:', error);
    res.status(500).json({ error: 'Failed to load audio previews.' });
  }
});

app.post('/api/parse-history', (req, res) => {
  try {
    const { rawContent } = req.body as { rawContent?: string };
    const text = (rawContent ?? '').trim();
    if (!text) {
      res.status(400).json({ error: 'Paste or upload listening history first.' });
      return;
    }

    const artistCounts = new Map<string, number>();
    const trackStats = new Map<string, { label: string; count: number; totalMs: number }>();
    let totalEntriesParsed = 0;

    // Try JSON (Spotify StreamingHistory or Extended Streaming History)
    if (text.startsWith('[') || text.startsWith('{')) {
      try {
        const parsedJson = JSON.parse(text) as unknown;
        const rows = Array.isArray(parsedJson) ? parsedJson : [parsedJson];
        for (const row of rows) {
          if (!row || typeof row !== 'object') continue;
          const r = row as Record<string, unknown>;
          const artist = String(
            r.artistName ?? r.master_metadata_album_artist_name ?? r.artist ?? ''
          ).trim();
          const track = String(
            r.trackName ?? r.master_metadata_track_name ?? r.track ?? r.title ?? ''
          ).trim();
          const msPlayed = Number(r.msPlayed ?? r.ms_played ?? 180000);
          if (!artist || !track) continue;

          totalEntriesParsed++;
          artistCounts.set(artist, (artistCounts.get(artist) ?? 0) + 1);
          const key = `${normalizeText(track)}::${getPrimaryArtist(artist)}`;
          const prev = trackStats.get(key) ?? {
            label: `${track} — ${artist}`,
            count: 0,
            totalMs: 0,
          };
          prev.count += 1;
          prev.totalMs += Number.isFinite(msPlayed) ? msPlayed : 0;
          trackStats.set(key, prev);
        }
      } catch {
        // Fall through to text/CSV parsing
      }
    }

    // Fallback: CSV or plain text lines ("Track - Artist" or "Artist - Track" or "Track, Artist, Plays")
    if (totalEntriesParsed === 0) {
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.toLowerCase().startsWith('track,artist'));

      for (const line of lines) {
        let track = '';
        let artist = '';
        let plays = 1;

        if (line.includes(',')) {
          const parts = line.split(',').map((p) => p.trim().replace(/^"|"$/g, ''));
          if (parts.length >= 2) {
            track = parts[0];
            artist = parts[1];
            if (parts[2] && !Number.isNaN(Number(parts[2]))) {
              plays = Math.max(1, Number(parts[2]));
            }
          }
        } else if (line.includes(' - ') || line.includes(' — ')) {
          const parts = line.split(/\s+[—-]\s+/);
          if (parts.length >= 2) {
            track = parts[0].trim();
            artist = parts[1].trim();
          }
        }

        if (track && artist) {
          totalEntriesParsed++;
          artistCounts.set(artist, (artistCounts.get(artist) ?? 0) + plays);
          const key = `${normalizeText(track)}::${getPrimaryArtist(artist)}`;
          const prev = trackStats.get(key) ?? {
            label: `${track} — ${artist}`,
            count: 0,
            totalMs: 0,
          };
          prev.count += plays;
          trackStats.set(key, prev);
        }
      }
    }

    if (totalEntriesParsed === 0) {
      res.status(400).json({
        error:
          'Could not detect tracks. Use Spotify StreamingHistory JSON, CSV (track,artist,plays), or "Track - Artist" lines.',
      });
      return;
    }

    const sortedArtists = [...artistCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name]) => name);

    const sortedTracks = [...trackStats.values()].sort((a, b) => b.count - a.count);
    const overplayedSongs = sortedTracks
      .filter((t) => t.count >= 2)
      .slice(0, 20)
      .map((t) => t.label);

    const rarelyPlayedPool = sortedTracks
      .filter((t) => t.count === 1)
      .slice(0, 20)
      .map((t) => t.label);

    // If every entry was count === 1 (e.g. a pasted list of overplayed songs), treat them as overplayed exclusions
    const finalOverplayed =
      overplayedSongs.length > 0
        ? overplayedSongs
        : sortedTracks.slice(0, 15).map((t) => t.label);

    const summary: ParsedHistorySummary = {
      favoriteArtists: sortedArtists,
      overplayedSongs: finalOverplayed,
      rarelyPlayedPool: overplayedSongs.length > 0 ? rarelyPlayedPool : [],
      totalEntriesParsed,
    };

    res.json(summary);
  } catch (error) {
    console.error('History parse error:', error);
    res.status(500).json({ error: 'Failed to parse listening history.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nightline server listening on http://localhost:${PORT}`);
  });
}

startServer();
