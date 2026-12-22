import { GoogleGenAI } from '@google/genai';
import type { Song } from '../types/song';
import { validateImportedJson } from './storage';

const GEMINI_API_KEY_STORAGE = 'chordmap_gemini_api_key';
export const GEMINI_MODEL = 'gemini-4-hydrogen';

export function loadGeminiApiKey(): string {
  try {
    return window.localStorage.getItem(GEMINI_API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      window.localStorage.setItem(GEMINI_API_KEY_STORAGE, trimmed);
    } else {
      window.localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearGeminiApiKey(): void {
  try {
    window.localStorage.removeItem(GEMINI_API_KEY_STORAGE);
  } catch {
    // Ignore storage errors
  }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Datei konnte nicht gelesen werden.'));
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error('Fehler beim Lesen der Datei.'));
    reader.readAsDataURL(file);
  });
}

const CHORDMAP_JSON_SCHEMA = {
  type: 'object',
  required: ['title', 'artist', 'key', 'sections'],
  properties: {
    title: { type: 'string' },
    artist: { type: 'string' },
    key: { type: 'string' },
    bpm: { type: 'number' },
    defaultCapo: { type: 'number' },
    tuning: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' } },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        required: ['type', 'label', 'bars', 'chords'],
        properties: {
          type: {
            type: 'string',
            enum: ['intro', 'verse', 'prechorus', 'chorus', 'bridge', 'solo', 'outro', 'break'],
          },
          label: { type: 'string' },
          bars: { type: 'string' },
          chords: { type: 'string' },
          roman: { type: 'string' },
          note: { type: 'string' },
          modulationSemitones: { type: 'number' },
          isDeviation: { type: 'boolean' },
        },
      },
    },
  },
} as const;

const SYSTEM_INSTRUCTION = `Du bist ein erfahrener Gitarrist, Musiktheoretiker und Arrangeur für die Lern-App "ChordMap".
Deine Aufgabe: Wandle Song-Eingaben (rohe Tabs, ChordPro, Lyrics mit Akkorden, PDFs, Screenshots oder Songname+Artist) in eine kompakte, lernbare ChordMap-Songstruktur um.

Regeln:
1. Chunking & Deduplizierung: Entferne alle Lyrics. Fasse identische Akkordzeilen innerhalb einer Sektion kompakt zusammen (z. B. chords: "Em - C - G - D", bars: "4x · 8 Takte").
2. Saubere Akkord-Schreibweise: Trenne Akkorde mit " - " (Slash-Chords wie "D/F#" ohne Leerzeichen um den Schrägstrich, keine unüblichen Enharmonik-Schreibweisen wie E# oder Cb).
3. Stufen (roman): Ergänze präzise Stufensymbole relativ zur Originaltonart key (z. B. "i - bVI - bIII - bVII" in Moll oder "I - V - vi - IV" in Dur).
4. Modulationen: Wenn der Song innerhalb einer Sektion die Tonart wechselt (z. B. Final Chorus +2 oder +3 HT höher), gib modulationSemitones (z. B. 3) an, setze isDeviation: true und halte die chords in dieser Sektion in der Ausgangstonart (ChordMap transponiert sie automatisch live mit).
5. Abweichungen & Merkhilfen: Wenn eine Sektion von einem wiederholten Muster abweicht (Stopp, Extra-Takt, geänderter Schlussakkord, Capo-Formen), setze isDeviation: true und schreibe eine sehr kurze, praxisnahe Gitarristen-Merkhilfe auf Deutsch in "note".
6. Halte die Sektionsliste chronologisch und realistisch (typisch 6–12 Sektionen).`;

export interface GeminiExtractOptions {
  apiKey: string;
  rawText?: string;
  songQuery?: { title: string; artist?: string };
  file?: { base64: string; mimeType: string; name: string };
}

export interface GeminiExtractResult {
  song: Song;
  warnings: string[];
}

export async function extractSongWithGemini(
  options: GeminiExtractOptions,
): Promise<GeminiExtractResult> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new Error('Bitte hinterlege zuerst deinen Gemini API-Key.');
  }

  const client = new GoogleGenAI({ apiKey });

  type InputBlock =
    | { type: 'text'; text: string }
    | { type: 'document'; data: string; mime_type: 'application/pdf' }
    | { type: 'image'; data: string; mime_type: 'image/png' | 'image/jpeg' | 'image/webp' };

  const blocks: InputBlock[] = [];
  const warnings: string[] = [];

  if (options.file) {
    const mime = options.file.mimeType.toLowerCase();
    if (mime === 'application/pdf') {
      blocks.push({
        type: 'document',
        data: options.file.base64,
        mime_type: 'application/pdf',
      });
      blocks.push({
        type: 'text',
        text: `Analysiere dieses Songsheet/PDF ("${options.file.name}") und erstelle die strukturierte ChordMap-JSON-Darstellung.`,
      });
    } else if (mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/webp') {
      blocks.push({
        type: 'image',
        data: options.file.base64,
        mime_type: mime,
      });
      blocks.push({
        type: 'text',
        text: `Analysiere dieses Bild/Screenshot eines Songsheets ("${options.file.name}") und erstelle die strukturierte ChordMap-JSON-Darstellung.`,
      });
    } else {
      throw new Error(`Dateityp "${options.file.mimeType}" wird nicht unterstützt (erlaubt: PDF, PNG, JPEG, WebP).`);
    }
  } else if (options.rawText && options.rawText.trim()) {
    blocks.push({
      type: 'text',
      text: `Extrahiere und bereinige die folgende Song-Vorlage in eine kompakte ChordMap-Struktur:\n\n${options.rawText.trim()}`,
    });
  } else if (options.songQuery && options.songQuery.title.trim()) {
    const queryLabel = [options.songQuery.title.trim(), options.songQuery.artist?.trim()]
      .filter(Boolean)
      .join(' – ');
    blocks.push({
      type: 'text',
      text: `Erstelle eine realistische, strukturierte ChordMap-Übersicht (Originaltonart, ggf. typischer Capo, BPM, Sektionen, Abweichungen & kurze Merkhilfen) für den Song: "${queryLabel}".`,
    });
    warnings.push('KI-Entwurf aus Songname – bitte Akkorde, Capo und Tonart kurz gegenprüfen.');
  } else {
    throw new Error('Bitte gib Text, eine Datei (PDF/Bild) oder einen Songnamen an.');
  }

  const interaction = await client.interactions.create({
    model: GEMINI_MODEL,
    store: false,
    system_instruction: SYSTEM_INSTRUCTION,
    input: blocks,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: CHORDMAP_JSON_SCHEMA as unknown as Record<string, unknown>,
    },
  });

  const outputText = interaction.output_text?.trim();
  if (!outputText) {
    throw new Error('Gemini hat keine verwertbare Antwort zurückgegeben.');
  }

  const validated = validateImportedJson(outputText);
  if (validated.songs.length === 0) {
    throw new Error(
      validated.errors[0] ?? 'Die KI-Antwort entsprach nicht dem erwarteten ChordMap-JSON-Format.',
    );
  }

  const song = validated.songs[0];
  song.id = `song-${Date.now().toString(36)}`;
  song.mastery = 'new';
  song.sections = song.sections.map((sec, idx) => ({
    ...sec,
    id: `ai-${Date.now().toString(36)}-${idx}`,
  }));

  return {
    song,
    warnings: [...warnings, ...validated.errors],
  };
}
