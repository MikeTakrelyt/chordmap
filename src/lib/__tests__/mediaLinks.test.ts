import { describe, expect, it } from 'vitest';
import {
  extractSpotifyTrackId,
  extractYouTubeVideoId,
  formatSeconds,
} from '../mediaLinks';

describe('mediaLinks', () => {
  it('extracts YouTube video IDs from common URL formats and raw IDs', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123')).toBe(
      'dQw4w9WgXcQ',
    );
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('not-a-valid-url')).toBeNull();
  });

  it('extracts Spotify track IDs from URLs and spotify: URIs', () => {
    expect(
      extractSpotifyTrackId('https://open.spotify.com/track/40riOy7x9W7GXjyGp4pjAv?si=abc'),
    ).toBe('40riOy7x9W7GXjyGp4pjAv');
    expect(
      extractSpotifyTrackId('https://open.spotify.com/intl-de/track/40riOy7x9W7GXjyGp4pjAv'),
    ).toBe('40riOy7x9W7GXjyGp4pjAv');
    expect(extractSpotifyTrackId('spotify:track:40riOy7x9W7GXjyGp4pjAv')).toBe(
      '40riOy7x9W7GXjyGp4pjAv',
    );
    expect(extractSpotifyTrackId('https://open.spotify.com/artist/123')).toBeNull();
  });

  it('formats seconds cleanly as m:ss', () => {
    expect(formatSeconds(0)).toBe('0:00');
    expect(formatSeconds(52)).toBe('0:52');
    expect(formatSeconds(125.9)).toBe('2:05');
  });
});
