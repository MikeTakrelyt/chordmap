export type SectionType =
  | 'intro'
  | 'verse'
  | 'prechorus'
  | 'chorus'
  | 'bridge'
  | 'solo'
  | 'outro'
  | 'break';

export type MasteryLevel = 'new' | 'learning' | 'solid';

export interface AudioLoop {
  startSec: number;
  endSec: number;
}

export interface SongSection {
  id: string;
  type: SectionType;
  label: string;           // z. B. "Verse 1", "Final Chorus (+3 HT)"
  bars: string;            // z. B. "4x", "8 Takte", "Loop"
  chords: string;          // z. B. "Em - C - G - D/F#"
  roman?: string;          // z. B. "i - bVI - bIII - bVII"
  note?: string;           // Merkhilfe / Abweichung ("Letzter Takt Stop auf V!")
  modulationSemitones?: number; // z. B. +2 oder +3 bei Tonartwechsel innerhalb des Songs
  isDeviation?: boolean;   // Hebt eine Abweichung gegenüber dem Standard-Pattern hervor
  audioLoop?: AudioLoop;   // Optionaler Zeitbereich in YouTube / Spotify / MP3
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  key: string;             // Originaltonart, z. B. "Em", "F#", "Bm"
  bpm?: number;
  defaultCapo?: number;    // 0..9
  tuning?: string;         // Standard: "Standard (E)"
  tags?: string[];         // z. B. Setlist-Namen ("Coverband", "Gigs 2026")
  mastery: MasteryLevel;
  lastPracticedAt?: string;
  updatedAt?: string;      // ISO-Zeitstempel für Konfliktfreien Cloud-Sync
  youtubeUrl?: string;     // Optionale YouTube-URL oder Video-ID für A/B-Section-Looper
  spotifyUrl?: string;     // Optionale Spotify-Track-URL oder URI für Spotify-Embed
  sections: SongSection[];
}

export type PracticeMode = 'learn' | 'anchor' | 'blind' | 'walkthrough';
export type ChordDisplayMode = 'chords' | 'roman' | 'dual';
export type CardDensity = 'compact' | 'standard';
export type AudioSourceMode = 'youtube' | 'spotify' | 'mp3';

export interface AppSettings {
  displayMode: ChordDisplayMode;
  density: CardDensity;
  sidebarOpen: boolean;
  audioSource: AudioSourceMode;
  audioBarOpen: boolean;
}
