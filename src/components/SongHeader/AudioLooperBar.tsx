import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Repeat,
  Upload,
  Trash2,
  ExternalLink,
  Search,
  Save,
  Video,
  VideoOff,
  AlertCircle,
  Music2,
  Disc3,
  HardDrive,
  Info,
  X,
  Copy,
  Check,
  LogOut,
  KeyRound,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { AudioLoop, AudioSourceMode, Song, SongSection } from '../../types/song';
import {
  buildSpotifySearchUrl,
  buildSpotifyTrackUrl,
  buildYouTubeSearchUrl,
  buildYouTubeWatchUrl,
  extractSpotifyTrackId,
  extractYouTubeVideoId,
  formatSeconds,
} from '../../lib/mediaLinks';
import {
  clearSpotifySession,
  getLoopbackSwitchUrl,
  getSpotifyRedirectUri,
  getValidSpotifyAccessToken,
  isLocalhostOrigin,
  loadSpotifyClientId,
  loadSpotifyTokens,
  playSpotifyTrackOnDevice,
  startSpotifyLogin,
} from '../../lib/spotifyAuth';
import { deleteSongAudio, getSongAudio, saveSongAudio } from '../../lib/storage';

/* -------------------------------------------------------------------------- */
/* Minimal global typings for YouTube, Spotify Embed & Web Playback SDK       */
/* -------------------------------------------------------------------------- */

interface YTPlayer {
  destroy: () => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setPlaybackRate: (rate: number) => void;
  getPlayerState: () => number;
  cueVideoById: (videoId: string) => void;
  loadVideoById: (videoId: string) => void;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement,
    options: {
      height?: string | number;
      width?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayer }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayer }) => void;
        onError?: (ev: { data: number }) => void;
      };
    },
  ) => YTPlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}

interface SpotifyEmbedController {
  loadUri: (uri: string) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  destroy: () => void;
  addListener: (
    event: string,
    cb: (ev: { data?: { isPaused?: boolean; position?: number; duration?: number } }) => void,
  ) => void;
}

interface SpotifyIframeApi {
  createController: (
    element: HTMLElement,
    options: { uri: string; width?: string | number; height?: string | number; theme?: number },
    callback: (controller: SpotifyEmbedController) => void,
  ) => void;
}

interface SpotifyWebPlaybackState {
  paused: boolean;
  position: number;
  duration: number;
  track_window?: {
    current_track?: {
      id?: string | null;
      uri?: string;
    };
  };
}

interface SpotifyWebPlayer {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  activateElement: () => Promise<void>;
  togglePlay: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  getCurrentState: () => Promise<SpotifyWebPlaybackState | null>;
  addListener: (event: string, cb: (payload: unknown) => void) => boolean;
}

interface SpotifyWebSdkNamespace {
  Player: new (options: {
    name: string;
    getOAuthToken: (cb: (token: string) => void) => void;
    volume?: number;
  }) => SpotifyWebPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
    onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
    __chordmapSpotifyApi?: SpotifyIframeApi;
    Spotify?: SpotifyWebSdkNamespace;
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;
function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT?.Player) resolve(window.YT);
    };

    const existing = document.querySelector('script[data-cm-yt-api="1"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.cmYtApi = '1';
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('YouTube IFrame API konnte nicht geladen werden.'));
      };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

let spotifyApiPromise: Promise<SpotifyIframeApi> | null = null;
function loadSpotifyIframeApi(): Promise<SpotifyIframeApi> {
  if (window.__chordmapSpotifyApi) return Promise.resolve(window.__chordmapSpotifyApi);
  if (spotifyApiPromise) return spotifyApiPromise;

  spotifyApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (api: SpotifyIframeApi) => {
      window.__chordmapSpotifyApi = api;
      prevReady?.(api);
      resolve(api);
    };

    const existing = document.querySelector('script[data-cm-spotify-api="1"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://open.spotify.com/embed/iframe-api/v1';
      script.async = true;
      script.dataset.cmSpotifyApi = '1';
      script.onerror = () => {
        spotifyApiPromise = null;
        reject(new Error('Spotify Embed API konnte nicht geladen werden.'));
      };
      document.head.appendChild(script);
    }
  });
  return spotifyApiPromise;
}

let spotifySdkPromise: Promise<SpotifyWebSdkNamespace> | null = null;
function loadSpotifyWebPlaybackSdk(): Promise<SpotifyWebSdkNamespace> {
  if (window.Spotify?.Player) return Promise.resolve(window.Spotify);
  if (spotifySdkPromise) return spotifySdkPromise;

  spotifySdkPromise = new Promise((resolve, reject) => {
    const prevReady = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      prevReady?.();
      if (window.Spotify?.Player) resolve(window.Spotify);
    };

    const existing = document.querySelector('script[data-cm-spotify-sdk="1"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      script.dataset.cmSpotifySdk = '1';
      script.onerror = () => {
        spotifySdkPromise = null;
        reject(new Error('Spotify Web Playback SDK konnte nicht geladen werden.'));
      };
      document.head.appendChild(script);
    }
  });
  return spotifySdkPromise;
}

export interface LoopRequest {
  sectionId: string;
  startSec: number;
  endSec: number;
  nonce: number;
}

interface AudioLooperBarProps {
  song: Song;
  source: AudioSourceMode;
  loopRequest: LoopRequest | null;
  spotifyAuthError: string | null;
  onClearSpotifyAuthError: () => void;
  onChangeSource: (source: AudioSourceMode) => void;
  onUpdateSongMedia: (patch: { youtubeUrl?: string; spotifyUrl?: string }) => void;
  onSaveSectionLoop: (sectionId: string, loop: AudioLoop) => void;
  onMp3StatusChange: (songId: string, hasMp3: boolean) => void;
  onClose: () => void;
}

export function AudioLooperBar({
  song,
  source,
  loopRequest,
  spotifyAuthError,
  onClearSpotifyAuthError,
  onChangeSource,
  onUpdateSongMedia,
  onSaveSectionLoop,
  onMp3StatusChange,
  onClose,
}: AudioLooperBarProps) {
  // Common transport & A/B loop state
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<0.5 | 0.75 | 1>(1);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStart, setLoopStart] = useState<number>(0);
  const [loopEnd, setLoopEnd] = useState<number>(0);
  const [assignSectionId, setAssignSectionId] = useState<string>(song.sections[0]?.id ?? '');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // YouTube state
  const [ytInput, setYtInput] = useState(song.youtubeUrl ?? '');
  const [ytError, setYtError] = useState<string | null>(null);
  const [showYtVideo, setShowYtVideo] = useState(true);
  const ytContainerRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const ytReadyRef = useRef(false);

  // Spotify state (Embed preview fallback + Web Playback SDK full version)
  const [spInput, setSpInput] = useState(song.spotifyUrl ?? '');
  const [spError, setSpError] = useState<string | null>(null);
  const [spClientId, setSpClientId] = useState<string>(() => loadSpotifyClientId());
  const [spConnected, setSpConnected] = useState<boolean>(() => Boolean(loadSpotifyTokens()));
  const [spDeviceId, setSpDeviceId] = useState<string | null>(null);
  const [spSdkStatus, setSpSdkStatus] = useState<'idle' | 'connecting' | 'ready' | 'error'>('idle');
  const [spLoadedTrackId, setSpLoadedTrackId] = useState<string | null>(null);
  const [spSetupOpen, setSpSetupOpen] = useState<boolean>(false);
  const [redirectCopied, setRedirectCopied] = useState<boolean>(false);

  const spContainerRef = useRef<HTMLDivElement>(null);
  const spControllerRef = useRef<SpotifyEmbedController | null>(null);
  const spWebPlayerRef = useRef<SpotifyWebPlayer | null>(null);

  // MP3 state
  const [mp3Name, setMp3Name] = useState<string | null>(null);
  const [mp3ObjectUrl, setMp3ObjectUrl] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const audioElRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Refs for latest loop values inside intervals/callbacks
  const loopEnabledRef = useRef(loopEnabled);
  const loopStartRef = useRef(loopStart);
  const loopEndRef = useRef(loopEnd);
  loopEnabledRef.current = loopEnabled;
  loopStartRef.current = loopStart;
  loopEndRef.current = loopEnd;

  const ytVideoId = extractYouTubeVideoId(song.youtubeUrl);
  const spTrackId = extractSpotifyTrackId(song.spotifyUrl);
  const redirectUri = getSpotifyRedirectUri();
  const isLocalhost = isLocalhostOrigin();

  // Keep connected status synchronized when returning from OAuth callback
  useEffect(() => {
    setSpConnected(Boolean(loadSpotifyTokens()));
  }, [spotifyAuthError]);

  // Reset local inputs when song changes
  useEffect(() => {
    setYtInput(song.youtubeUrl ?? '');
    setSpInput(song.spotifyUrl ?? '');
    setAssignSectionId(song.sections[0]?.id ?? '');
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setLoopEnabled(false);
    setLoopStart(0);
    setLoopEnd(0);
    setYtError(null);
    setSpError(null);
  }, [song.id, song.youtubeUrl, song.spotifyUrl, song.sections]);

  // Load persisted MP3 for song from IndexedDB
  useEffect(() => {
    let cancelled = false;
    let activeUrl: string | null = null;

    void getSongAudio(song.id).then((record) => {
      if (cancelled) return;
      if (record) {
        activeUrl = URL.createObjectURL(record.blob);
        setMp3Name(record.name);
        setMp3ObjectUrl(activeUrl);
        onMp3StatusChange(song.id, true);
      } else {
        setMp3Name(null);
        setMp3ObjectUrl(null);
        onMp3StatusChange(song.id, false);
      }
    });

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [song.id, onMp3StatusChange]);

  // Initialize / update YouTube Player when YouTube tab is active and videoId exists
  useEffect(() => {
    if (source !== 'youtube' || !ytVideoId) {
      if (ytPlayerRef.current) {
        ytPlayerRef.current.destroy();
        ytPlayerRef.current = null;
        ytReadyRef.current = false;
      }
      return;
    }

    let cancelled = false;
    setYtError(null);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !ytContainerRef.current) return;

        if (ytPlayerRef.current && ytReadyRef.current) {
          ytPlayerRef.current.cueVideoById(ytVideoId);
          return;
        }

        ytContainerRef.current.innerHTML = '';
        const mount = document.createElement('div');
        ytContainerRef.current.appendChild(mount);

        const player = new YT.Player(mount, {
          width: 224,
          height: 126,
          videoId: ytVideoId,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              ytReadyRef.current = true;
              const iframe = ytContainerRef.current?.querySelector('iframe');
              if (iframe) iframe.title = `YouTube Audio-Looper: ${song.title}`;
              const dur = ev.target.getDuration();
              if (dur > 0) setDuration(dur);
              ev.target.setPlaybackRate(playbackRate);
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const playing = ev.data === YT.PlayerState.PLAYING;
              setIsPlaying(playing);
              const dur = ev.target.getDuration();
              if (dur > 0) setDuration(dur);
            },
            onError: (ev) => {
              if (cancelled) return;
              setIsPlaying(false);
              if (ev.data === 101 || ev.data === 150) {
                setYtError(
                  'Dieses Video blockiert das Einbetten. Suche rechts nach einem Backing Track oder einer anderen Version.',
                );
              } else if (ev.data === 100) {
                setYtError('Video nicht gefunden oder entfernt.');
              } else {
                setYtError(`YouTube-Fehler (Code ${ev.data}). Bitte andere URL probieren.`);
              }
            },
          },
        });

        ytPlayerRef.current = player;
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setYtError(err instanceof Error ? err.message : 'YouTube API Fehler.');
        }
      });

    return () => {
      cancelled = true;
      if (ytPlayerRef.current) {
        ytPlayerRef.current.destroy();
        ytPlayerRef.current = null;
        ytReadyRef.current = false;
      }
    };
  }, [source, ytVideoId, song.title]);

  // Poll YouTube player time & enforce seamless A/B loop
  useEffect(() => {
    if (source !== 'youtube' || !ytVideoId) return;

    const timer = window.setInterval(() => {
      const player = ytPlayerRef.current;
      if (!player || !ytReadyRef.current) return;
      try {
        const time = player.getCurrentTime();
        const dur = player.getDuration();
        if (Number.isFinite(time)) setCurrentTime(time);
        if (Number.isFinite(dur) && dur > 0) setDuration(dur);

        if (
          loopEnabledRef.current &&
          loopEndRef.current > loopStartRef.current + 0.5 &&
          time >= loopEndRef.current
        ) {
          player.seekTo(loopStartRef.current, true);
          setCurrentTime(loopStartRef.current);
        }
      } catch {
        // Ignore transient player state errors
      }
    }, 120);

    return () => window.clearInterval(timer);
  }, [source, ytVideoId]);

  // Initialize Spotify Web Playback SDK when connected & Spotify tab is active
  useEffect(() => {
    if (source !== 'spotify' || !spConnected) {
      if (spWebPlayerRef.current) {
        spWebPlayerRef.current.disconnect();
        spWebPlayerRef.current = null;
      }
      setSpDeviceId(null);
      setSpLoadedTrackId(null);
      setSpSdkStatus('idle');
      return;
    }

    let cancelled = false;
    setSpSdkStatus('connecting');
    setSpError(null);

    loadSpotifyWebPlaybackSdk()
      .then(async (SpotifySdk) => {
        if (cancelled) return;
        const initialToken = await getValidSpotifyAccessToken();
        if (!initialToken) {
          if (!cancelled) {
            setSpConnected(false);
            setSpSdkStatus('idle');
            setSpError('Spotify-Sitzung abgelaufen. Bitte erneut verbinden.');
          }
          return;
        }

        const player = new SpotifySdk.Player({
          name: 'ChordMap Studio',
          getOAuthToken: (cb) => {
            void getValidSpotifyAccessToken().then((token) => {
              if (token) cb(token);
              else {
                setSpConnected(false);
                setSpSdkStatus('error');
                setSpError('Spotify-Token konnte nicht erneuert werden. Bitte neu verbinden.');
              }
            });
          },
          volume: 0.85,
        });

        player.addListener('ready', (payload) => {
          if (cancelled) return;
          const data = payload as { device_id: string };
          setSpDeviceId(data.device_id);
          setSpSdkStatus('ready');
          setSpError(null);
        });

        player.addListener('not_ready', () => {
          if (cancelled) return;
          setSpDeviceId(null);
        });

        player.addListener('player_state_changed', (payload) => {
          if (cancelled || !payload) return;
          const state = payload as SpotifyWebPlaybackState;
          setCurrentTime(state.position / 1000);
          if (state.duration > 0) setDuration(state.duration / 1000);
          setIsPlaying(!state.paused);
          const trackId = state.track_window?.current_track?.id ?? null;
          if (trackId) setSpLoadedTrackId(trackId);
        });

        player.addListener('initialization_error', (payload) => {
          if (cancelled) return;
          const msg = (payload as { message?: string }).message ?? 'Unbekannter Fehler';
          setSpSdkStatus('error');
          setSpError(`SDK-Initialisierung fehlgeschlagen: ${msg}`);
        });

        player.addListener('authentication_error', () => {
          if (cancelled) return;
          clearSpotifySession();
          setSpConnected(false);
          setSpSdkStatus('error');
          setSpError('Spotify-Authentifizierung fehlgeschlagen. Bitte erneut verbinden.');
        });

        player.addListener('account_error', () => {
          if (cancelled) return;
          setSpSdkStatus('error');
          setSpError('Spotify Premium wird für die volle Browser-Wiedergabe benötigt.');
        });

        player.addListener('playback_error', (payload) => {
          if (cancelled) return;
          const msg = (payload as { message?: string }).message ?? 'Wiedergabefehler';
          setSpError(`Spotify-Wiedergabefehler: ${msg}`);
        });

        spWebPlayerRef.current = player;
        const ok = await player.connect();
        if (!ok && !cancelled) {
          setSpSdkStatus('error');
          setSpError('Verbindung zum Spotify Web Playback SDK fehlgeschlagen.');
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSpSdkStatus('error');
          setSpError(err instanceof Error ? err.message : 'Spotify SDK konnte nicht geladen werden.');
        }
      });

    return () => {
      cancelled = true;
      if (spWebPlayerRef.current) {
        spWebPlayerRef.current.disconnect();
        spWebPlayerRef.current = null;
      }
      setSpDeviceId(null);
    };
  }, [source, spConnected]);

  // Poll Spotify Web Playback SDK position & enforce full-song A/B loop
  useEffect(() => {
    if (source !== 'spotify' || !spConnected || spSdkStatus !== 'ready') return;

    const timer = window.setInterval(() => {
      const player = spWebPlayerRef.current;
      if (!player) return;
      void player.getCurrentState().then((state) => {
        if (!state) return;
        const posSec = state.position / 1000;
        setCurrentTime(posSec);
        if (state.duration > 0) setDuration(state.duration / 1000);
        setIsPlaying(!state.paused);
        const trackId = state.track_window?.current_track?.id ?? null;
        if (trackId) setSpLoadedTrackId(trackId);

        if (
          !state.paused &&
          loopEnabledRef.current &&
          loopEndRef.current > loopStartRef.current + 0.5 &&
          posSec >= loopEndRef.current
        ) {
          void player.seek(Math.floor(loopStartRef.current * 1000));
        }
      });
    }, 150);

    return () => window.clearInterval(timer);
  }, [source, spConnected, spSdkStatus]);

  // Initialize Spotify Embed preview fallback when NOT connected via SDK
  useEffect(() => {
    if (source !== 'spotify' || spConnected || !spTrackId) {
      if (spControllerRef.current) {
        spControllerRef.current.destroy();
        spControllerRef.current = null;
      }
      return;
    }

    let cancelled = false;

    loadSpotifyIframeApi()
      .then((IFrameAPI) => {
        if (cancelled || !spContainerRef.current) return;

        const uri = `spotify:track:${spTrackId}`;
        if (spControllerRef.current) {
          spControllerRef.current.loadUri(uri);
          return;
        }

        spContainerRef.current.innerHTML = '';
        const mount = document.createElement('div');
        spContainerRef.current.appendChild(mount);

        IFrameAPI.createController(
          mount,
          { uri, width: '100%', height: 80, theme: 0 },
          (controller) => {
            if (cancelled) {
              controller.destroy();
              return;
            }
            spControllerRef.current = controller;
            const iframe = spContainerRef.current?.querySelector('iframe');
            if (iframe) iframe.title = `Spotify Vorschau-Player: ${song.title}`;

            controller.addListener('playback_update', (ev) => {
              const data = ev.data;
              if (!data) return;
              const posSec = (data.position ?? 0) / 1000;
              const durSec = (data.duration ?? 0) / 1000;
              setCurrentTime(posSec);
              if (durSec > 0) setDuration(durSec);
              setIsPlaying(!data.isPaused);

              if (
                loopEnabledRef.current &&
                loopEndRef.current > loopStartRef.current + 0.5 &&
                posSec >= loopEndRef.current
              ) {
                controller.seek(Math.floor(loopStartRef.current));
              }
            });
          },
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSpError(err instanceof Error ? err.message : 'Spotify Embed konnte nicht geladen werden.');
        }
      });

    return () => {
      cancelled = true;
      if (spControllerRef.current) {
        spControllerRef.current.destroy();
        spControllerRef.current = null;
      }
    };
  }, [source, spConnected, spTrackId, song.title]);

  // Apply playbackRate to active YouTube or MP3 player
  useEffect(() => {
    if (source === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.setPlaybackRate(playbackRate);
      } catch {
        // Ignore
      }
    }
    if (source === 'mp3' && audioElRef.current) {
      audioElRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, source]);

  const startSpotifySdkPlayback = useCallback(
    async (positionMs = 0) => {
      if (!spTrackId || !spDeviceId || !spWebPlayerRef.current) return;
      setSpError(null);
      await spWebPlayerRef.current.activateElement();
      const token = await getValidSpotifyAccessToken();
      if (!token) {
        setSpConnected(false);
        setSpError('Spotify-Sitzung abgelaufen. Bitte erneut verbinden.');
        return;
      }
      const res = await playSpotifyTrackOnDevice(token, spDeviceId, spTrackId, positionMs);
      if (!res.ok) {
        setSpError(res.error ?? 'Wiedergabe konnte nicht gestartet werden.');
      } else {
        setSpLoadedTrackId(spTrackId);
        setIsPlaying(true);
      }
    },
    [spTrackId, spDeviceId],
  );

  // Handle loop request triggered from a SectionCard or Song-DNA pill
  useEffect(() => {
    if (!loopRequest) return;
    setLoopStart(loopRequest.startSec);
    setLoopEnd(loopRequest.endSec);
    setLoopEnabled(true);
    setAssignSectionId(loopRequest.sectionId);

    if (source === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.seekTo(loopRequest.startSec, true);
      ytPlayerRef.current.playVideo();
      setIsPlaying(true);
    } else if (source === 'spotify') {
      if (spConnected && spDeviceId && spTrackId) {
        if (spLoadedTrackId === spTrackId && spWebPlayerRef.current) {
          void spWebPlayerRef.current.seek(Math.floor(loopRequest.startSec * 1000));
          void spWebPlayerRef.current.resume();
          setIsPlaying(true);
        } else {
          void startSpotifySdkPlayback(loopRequest.startSec * 1000);
        }
      } else if (spControllerRef.current) {
        spControllerRef.current.seek(Math.floor(loopRequest.startSec));
        spControllerRef.current.play();
        setIsPlaying(true);
      }
    } else if (source === 'mp3' && audioElRef.current) {
      audioElRef.current.currentTime = loopRequest.startSec;
      void audioElRef.current.play();
      setIsPlaying(true);
    }
  }, [loopRequest, source, spConnected, spDeviceId, spTrackId, spLoadedTrackId, startSpotifySdkPlayback]);

  const handleTogglePlay = useCallback(() => {
    if (source === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      if (isPlaying) ytPlayerRef.current.pauseVideo();
      else ytPlayerRef.current.playVideo();
      return;
    }
    if (source === 'spotify') {
      if (spConnected && spWebPlayerRef.current) {
        if (spLoadedTrackId === spTrackId) {
          void spWebPlayerRef.current.togglePlay();
        } else {
          void startSpotifySdkPlayback(currentTime * 1000);
        }
        return;
      }
      if (spControllerRef.current) {
        spControllerRef.current.togglePlay();
      }
      return;
    }
    if (source === 'mp3' && audioElRef.current) {
      if (audioElRef.current.paused) void audioElRef.current.play();
      else audioElRef.current.pause();
    }
  }, [source, isPlaying, spConnected, spLoadedTrackId, spTrackId, currentTime, startSpotifySdkPlayback]);

  const handleSeek = (sec: number) => {
    setCurrentTime(sec);
    if (source === 'youtube' && ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.seekTo(sec, true);
    } else if (source === 'spotify') {
      if (spConnected && spWebPlayerRef.current) {
        void spWebPlayerRef.current.seek(Math.floor(sec * 1000));
      } else if (spControllerRef.current) {
        spControllerRef.current.seek(Math.floor(sec));
      }
    } else if (source === 'mp3' && audioElRef.current) {
      audioElRef.current.currentTime = sec;
    }
  };

  const handleSaveYtUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ytInput.trim();
    if (!trimmed) {
      onUpdateSongMedia({ youtubeUrl: undefined });
      setYtError(null);
      return;
    }
    const id = extractYouTubeVideoId(trimmed);
    if (!id) {
      setYtError('Keine gültige YouTube-URL oder Video-ID erkannt.');
      return;
    }
    setYtError(null);
    onUpdateSongMedia({ youtubeUrl: trimmed });
  };

  const handleSaveSpUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = spInput.trim();
    if (!trimmed) {
      onUpdateSongMedia({ spotifyUrl: undefined });
      setSpError(null);
      return;
    }
    const id = extractSpotifyTrackId(trimmed);
    if (!id) {
      setSpError('Keine gültige Spotify-Track-URL oder spotify:track:-URI erkannt.');
      return;
    }
    setSpError(null);
    onUpdateSongMedia({ spotifyUrl: trimmed });
  };

  const handleSpotifyConnect = async () => {
    setSpError(null);
    onClearSpotifyAuthError();
    try {
      await startSpotifyLogin(spClientId);
    } catch (err) {
      setSpError(err instanceof Error ? err.message : 'Anmeldung konnte nicht gestartet werden.');
    }
  };

  const handleSpotifyDisconnect = () => {
    clearSpotifySession();
    if (spWebPlayerRef.current) {
      spWebPlayerRef.current.disconnect();
      spWebPlayerRef.current = null;
    }
    setSpConnected(false);
    setSpDeviceId(null);
    setSpLoadedTrackId(null);
    setSpSdkStatus('idle');
    setIsPlaying(false);
  };

  const handleCopyRedirectUri = () => {
    void navigator.clipboard.writeText(redirectUri).then(() => {
      setRedirectCopied(true);
      window.setTimeout(() => setRedirectCopied(false), 1800);
    });
  };

  const handleFileImport = async (file: File | undefined) => {
    if (!file) return;
    const saved = await saveSongAudio(song.id, file);
    if (mp3ObjectUrl) URL.revokeObjectURL(mp3ObjectUrl);
    const nextUrl = URL.createObjectURL(saved.blob);
    setMp3Name(saved.name);
    setMp3ObjectUrl(nextUrl);
    onMp3StatusChange(song.id, true);
  };

  const handleRemoveMp3 = async () => {
    await deleteSongAudio(song.id);
    if (mp3ObjectUrl) URL.revokeObjectURL(mp3ObjectUrl);
    setMp3Name(null);
    setMp3ObjectUrl(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    onMp3StatusChange(song.id, false);
  };

  const handleAssignLoopToSection = () => {
    if (!assignSectionId) return;
    const start = Math.max(0, Math.floor(loopStart));
    const end = Math.max(start + 1, Math.floor(loopEnd > start ? loopEnd : currentTime + 15));
    onSaveSectionLoop(assignSectionId, { startSec: start, endSec: end });
    setLoopEnd(end);
    setLoopEnabled(true);
    const sec = song.sections.find((s) => s.id === assignSectionId);
    setSavedNotice(`Loop ${formatSeconds(start)}–${formatSeconds(end)} → ${sec?.label ?? 'Sektion'}`);
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  const hasActiveMedia =
    (source === 'youtube' && Boolean(ytVideoId)) ||
    (source === 'spotify' && Boolean(spTrackId)) ||
    (source === 'mp3' && Boolean(mp3ObjectUrl));

  const displayedSpError = spError ?? spotifyAuthError;

  return (
    <div className="border-t border-studio-border bg-studio-bg/85 px-3 py-2 lg:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        {/* Source Tabs */}
        <div
          className="flex items-center gap-1 rounded-lg border border-studio-border bg-studio-surface p-0.5"
          role="tablist"
          aria-label="Audio-Quelle"
        >
          {(
            [
              ['youtube', 'YouTube', Music2],
              ['spotify', 'Spotify', Disc3],
              ['mp3', 'MP3', HardDrive],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = source === id;
            const connected =
              (id === 'youtube' && Boolean(ytVideoId)) ||
              (id === 'spotify' && Boolean(spTrackId)) ||
              (id === 'mp3' && Boolean(mp3ObjectUrl));
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeSource(id)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? id === 'spotify'
                      ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                      : id === 'youtube'
                        ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40'
                        : 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
                {connected && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {source === 'youtube' && (
            <>
              <a
                href={buildYouTubeSearchUrl(song.title, song.artist, false)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-studio-border bg-studio-surface px-2 py-1 text-[11px] text-slate-300 hover:border-studio-borderStrong hover:text-white"
              >
                <Search className="h-3 w-3" />
                YouTube suchen
              </a>
              <a
                href={buildYouTubeSearchUrl(song.title, song.artist, true)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
              >
                <ExternalLink className="h-3 w-3" />
                Backing Track
              </a>
            </>
          )}
          {source === 'spotify' && (
            <a
              href={buildSpotifySearchUrl(song.title, song.artist)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
            >
              <Search className="h-3 w-3" />
              In Spotify suchen
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Audio-Leiste einklappen"
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-studio-elevated hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* YouTube Source Panel */}
      {source === 'youtube' && (
        <div className="space-y-2">
          <form onSubmit={handleSaveYtUrl} className="flex flex-wrap items-center gap-1.5">
            <label htmlFor="yt-url-input" className="sr-only">
              YouTube-URL oder Video-ID
            </label>
            <input
              id="yt-url-input"
              type="text"
              value={ytInput}
              onChange={(e) => setYtInput(e.target.value)}
              placeholder="YouTube-Link oder Video-ID einfügen (z. B. youtube.com/watch?v=…)"
              className="min-w-[220px] flex-1 rounded-lg border border-studio-border bg-studio-surface px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-rose-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200 ring-1 ring-rose-400/35 hover:bg-rose-500/30"
            >
              Verknüpfen
            </button>
            {ytVideoId && (
              <>
                <button
                  type="button"
                  onClick={() => setShowYtVideo((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-surface px-2 py-1.5 text-xs text-slate-300 hover:text-white"
                  title="Video-Vorschau ein-/ausblenden"
                >
                  {showYtVideo ? <VideoOff className="h-3.5 w-3.5" /> : <Video className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{showYtVideo ? 'Video aus' : 'Video an'}</span>
                </button>
                <a
                  href={buildYouTubeWatchUrl(ytVideoId, loopStart)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-surface px-2 py-1.5 text-xs text-slate-300 hover:text-white"
                  title="Auf YouTube öffnen"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </>
            )}
          </form>

          {ytError && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{ytError}</span>
            </div>
          )}

          {ytVideoId && (
            <div className="flex flex-wrap items-center gap-3">
              <div
                ref={ytContainerRef}
                className={`overflow-hidden rounded-lg border border-studio-border bg-black ${
                  showYtVideo ? 'h-[126px] w-[224px] shrink-0' : 'h-0 w-0 overflow-hidden border-0 opacity-0'
                }`}
              />
              {hasActiveMedia && (
                <TransportAndLoopControls
                  currentTime={currentTime}
                  duration={duration}
                  isPlaying={isPlaying}
                  playbackRate={playbackRate}
                  showSpeedControls
                  loopEnabled={loopEnabled}
                  loopStart={loopStart}
                  loopEnd={loopEnd}
                  sections={song.sections}
                  assignSectionId={assignSectionId}
                  savedNotice={savedNotice}
                  onTogglePlay={handleTogglePlay}
                  onSeek={handleSeek}
                  onChangeRate={setPlaybackRate}
                  onSetLoopStart={() => setLoopStart(currentTime)}
                  onSetLoopEnd={() => {
                    const nextEnd = Math.max(loopStart + 1, currentTime);
                    setLoopEnd(nextEnd);
                    setLoopEnabled(true);
                  }}
                  onToggleLoop={() => setLoopEnabled((v) => !v)}
                  onChangeAssignSection={setAssignSectionId}
                  onSaveSectionLoop={handleAssignLoopToSection}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Spotify Source Panel */}
      {source === 'spotify' && (
        <div className="space-y-2">
          <form onSubmit={handleSaveSpUrl} className="flex flex-wrap items-center gap-1.5">
            <label htmlFor="sp-url-input" className="sr-only">
              Spotify-Track-URL
            </label>
            <input
              id="sp-url-input"
              type="text"
              value={spInput}
              onChange={(e) => setSpInput(e.target.value)}
              placeholder="Spotify-Track-Link einfügen (open.spotify.com/track/… oder spotify:track:…)"
              className="min-w-[220px] flex-1 rounded-lg border border-studio-border bg-studio-surface px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/35 hover:bg-emerald-500/30"
            >
              Verknüpfen
            </button>
            {spTrackId && (
              <a
                href={buildSpotifyTrackUrl(spTrackId)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-studio-border bg-studio-surface px-2.5 py-1.5 text-xs text-emerald-200 hover:text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                In App
              </a>
            )}
          </form>

          {/* Status & Connection Header */}
          {spConnected ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs">
              <div className="flex items-center gap-2 text-emerald-200">
                <span
                  className={`h-2 w-2 rounded-full ${
                    spSdkStatus === 'ready'
                      ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
                      : spSdkStatus === 'error'
                        ? 'bg-red-400'
                        : 'bg-amber-400 animate-pulse'
                  }`}
                />
                <span className="font-semibold">
                  {spSdkStatus === 'ready'
                    ? 'Spotify Premium SDK verbunden — voller Song & A/B-Loop aktiv'
                    : spSdkStatus === 'connecting'
                      ? 'Verbinde mit Spotify Web Playback SDK…'
                      : 'Spotify Premium SDK: Verbindung unterbrochen'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleSpotifyDisconnect}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-studio-bg/60 px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:text-white"
              >
                <LogOut className="h-3 w-3" />
                Trennen
              </button>
            </div>
          ) : (
            <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2 text-amber-100">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>
                    Moderne Browser blockieren Drittanbieter-Cookies im{' '}
                    <strong>Spotify-Embed</strong> — deshalb spielt die Vorschau trotz Anmeldung nur{' '}
                    <strong>30 Sekunden</strong>.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeSource('youtube')}
                    className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-200 ring-1 ring-rose-400/35 hover:bg-rose-500/30"
                  >
                    Zu YouTube (voller Song + 0,75× Speed)
                    <ArrowRight className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpSetupOpen((v) => !v)}
                    aria-expanded={spSetupOpen}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <KeyRound className="h-3 w-3" />
                    Spotify Premium verbinden
                    {spSetupOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>
                </div>
              </div>

              {spSetupOpen && (
                <div className="space-y-2.5 rounded-lg border border-studio-border bg-studio-surface/90 p-3">
                  {isLocalhost && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] text-amber-100">
                      <span>
                        Spotify lehnt <code className="font-mono">localhost</code> als Redirect-URI ab. Bitte öffne ChordMap über{' '}
                        <code className="font-mono">127.0.0.1</code>.
                      </span>
                      <a
                        href={getLoopbackSwitchUrl()}
                        className="rounded bg-amber-500 px-2 py-0.5 font-semibold text-slate-950 hover:bg-amber-400"
                      >
                        Zu 127.0.0.1 wechseln
                      </a>
                    </div>
                  )}

                  <ol className="list-decimal space-y-1 pl-4 text-[11px] text-slate-300">
                    <li>
                      Öffne das{' '}
                      <a
                        href="https://developer.spotify.com/dashboard"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-300 underline hover:text-emerald-200"
                      >
                        Spotify Developer Dashboard
                      </a>{' '}
                      und erstelle eine App (Haken bei <em>Web Playback SDK</em>).
                    </li>
                    <li>
                      Trage exakt diese <strong>Redirect URI</strong> ein:{' '}
                      <code className="rounded bg-studio-bg px-1.5 py-0.5 font-mono text-emerald-200">
                        {redirectUri}
                      </code>{' '}
                      <button
                        type="button"
                        onClick={handleCopyRedirectUri}
                        className="ml-1 inline-flex items-center gap-0.5 rounded border border-studio-border bg-studio-bg px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white"
                      >
                        {redirectCopied ? <Check className="h-2.5 w-2.5 text-emerald-400" /> : <Copy className="h-2.5 w-2.5" />}
                        {redirectCopied ? 'Kopiert' : 'Kopieren'}
                      </button>
                    </li>
                    <li>Füge die <strong>Client ID</strong> (kein Secret nötig, PKCE!) unten ein und klicke auf Verbinden.</li>
                  </ol>

                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="sp-client-id" className="sr-only">
                      Spotify Client ID
                    </label>
                    <input
                      id="sp-client-id"
                      type="text"
                      value={spClientId}
                      onChange={(e) => setSpClientId(e.target.value)}
                      placeholder="Spotify Client ID (32 Zeichen)"
                      className="min-w-[240px] flex-1 rounded-lg border border-studio-border bg-studio-bg px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSpotifyConnect()}
                      disabled={!spClientId.trim()}
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                    >
                      Mit Spotify Premium verbinden
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {displayedSpError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{displayedSpError}</span>
            </div>
          )}

          {/* Player Area */}
          {spTrackId && (
            <div className="space-y-2">
              {!spConnected && (
                <div ref={spContainerRef} className="min-h-[80px] overflow-hidden rounded-xl" />
              )}
              <TransportAndLoopControls
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                playbackRate={1}
                showSpeedControls={false}
                loopEnabled={loopEnabled}
                loopStart={loopStart}
                loopEnd={loopEnd}
                sections={song.sections}
                assignSectionId={assignSectionId}
                savedNotice={savedNotice}
                onTogglePlay={handleTogglePlay}
                onSeek={handleSeek}
                onChangeRate={setPlaybackRate}
                onSetLoopStart={() => setLoopStart(currentTime)}
                onSetLoopEnd={() => {
                  const nextEnd = Math.max(loopStart + 1, currentTime);
                  setLoopEnd(nextEnd);
                  setLoopEnabled(true);
                }}
                onToggleLoop={() => setLoopEnabled((v) => !v)}
                onChangeAssignSection={setAssignSectionId}
                onSaveSectionLoop={handleAssignLoopToSection}
              />
            </div>
          )}
        </div>
      )}

      {/* Optional Local MP3 Fallback Panel */}
      {source === 'mp3' && (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={(e) => void handleFileImport(e.target.files?.[0])}
            className="hidden"
          />

          {!mp3ObjectUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                void handleFileImport(e.dataTransfer.files?.[0]);
              }}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs transition-colors ${
                isDragOver
                  ? 'border-sky-400 bg-sky-500/10 text-sky-100'
                  : 'border-studio-borderStrong bg-studio-surface/60 text-slate-400'
              }`}
            >
              <span>Optional: Lokale MP3 / Audiodatei hierher ziehen (bleibt in IndexedDB gespeichert).</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
              >
                <Upload className="h-3.5 w-3.5" />
                Datei wählen
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <audio
                ref={audioElRef}
                src={mp3ObjectUrl}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  setCurrentTime(t);
                  if (loopEnabled && loopEnd > loopStart + 0.5 && t >= loopEnd) {
                    e.currentTarget.currentTime = loopStart;
                  }
                }}
                className="hidden"
              />
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-sky-200">{mp3Name}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded border border-studio-border bg-studio-surface px-2 py-0.5 text-[11px] text-slate-300 hover:text-white"
                  >
                    Ersetzen
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveMp3()}
                    aria-label="MP3 entfernen"
                    className="rounded border border-red-500/30 bg-red-500/10 p-1 text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <TransportAndLoopControls
                currentTime={currentTime}
                duration={duration}
                isPlaying={isPlaying}
                playbackRate={playbackRate}
                showSpeedControls
                loopEnabled={loopEnabled}
                loopStart={loopStart}
                loopEnd={loopEnd}
                sections={song.sections}
                assignSectionId={assignSectionId}
                savedNotice={savedNotice}
                onTogglePlay={handleTogglePlay}
                onSeek={handleSeek}
                onChangeRate={setPlaybackRate}
                onSetLoopStart={() => setLoopStart(currentTime)}
                onSetLoopEnd={() => {
                  const nextEnd = Math.max(loopStart + 1, currentTime);
                  setLoopEnd(nextEnd);
                  setLoopEnabled(true);
                }}
                onToggleLoop={() => setLoopEnabled((v) => !v)}
                onChangeAssignSection={setAssignSectionId}
                onSaveSectionLoop={handleAssignLoopToSection}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface TransportAndLoopControlsProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  playbackRate: 0.5 | 0.75 | 1;
  showSpeedControls: boolean;
  loopEnabled: boolean;
  loopStart: number;
  loopEnd: number;
  sections: SongSection[];
  assignSectionId: string;
  savedNotice: string | null;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onChangeRate: (rate: 0.5 | 0.75 | 1) => void;
  onSetLoopStart: () => void;
  onSetLoopEnd: () => void;
  onToggleLoop: () => void;
  onChangeAssignSection: (id: string) => void;
  onSaveSectionLoop: () => void;
}

function TransportAndLoopControls({
  currentTime,
  duration,
  isPlaying,
  playbackRate,
  showSpeedControls,
  loopEnabled,
  loopStart,
  loopEnd,
  sections,
  assignSectionId,
  savedNotice,
  onTogglePlay,
  onSeek,
  onChangeRate,
  onSetLoopStart,
  onSetLoopEnd,
  onToggleLoop,
  onChangeAssignSection,
  onSaveSectionLoop,
}: TransportAndLoopControlsProps) {
  const safeMax = duration > 0 ? duration : Math.max(60, loopEnd + 10);

  return (
    <div className="min-w-[260px] flex-1 space-y-2 rounded-lg border border-studio-border bg-studio-surface/90 p-2.5">
      {/* Play + Scrubber */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pausieren' : 'Abspielen'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-amber-500 text-slate-950 transition-colors hover:bg-amber-400"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
        </button>

        <span className="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums text-slate-200">
          {formatSeconds(currentTime)}
        </span>

        <input
          type="range"
          min={0}
          max={safeMax}
          step={0.5}
          value={Math.min(currentTime, safeMax)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Wiedergabeposition"
          className="cm-range h-1.5 flex-1 cursor-pointer"
        />

        <span className="w-9 shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
          {formatSeconds(duration)}
        </span>

        {showSpeedControls && (
          <div className="flex shrink-0 items-center rounded border border-studio-border bg-studio-bg p-0.5">
            {([0.5, 0.75, 1] as const).map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => onChangeRate(rate)}
                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums transition-colors ${
                  playbackRate === rate
                    ? 'bg-amber-500/25 text-amber-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {rate}×
              </button>
            ))}
          </div>
        )}
      </div>

      {/* A/B Loop controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onSetLoopStart}
          className="rounded border border-studio-border bg-studio-bg px-2 py-0.5 font-mono text-[11px] text-slate-200 hover:border-sky-400"
        >
          A: {formatSeconds(loopStart)}
        </button>
        <button
          type="button"
          onClick={onSetLoopEnd}
          className="rounded border border-studio-border bg-studio-bg px-2 py-0.5 font-mono text-[11px] text-slate-200 hover:border-sky-400"
        >
          B: {formatSeconds(loopEnd)}
        </button>
        <button
          type="button"
          onClick={onToggleLoop}
          aria-pressed={loopEnabled}
          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
            loopEnabled
              ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
              : 'border-studio-border bg-studio-bg text-slate-400 hover:text-slate-200'
          }`}
        >
          <Repeat className="h-3 w-3" />
          Loop {loopEnabled ? 'an' : 'aus'}
        </button>

        <div className="flex items-center gap-1 pl-1">
          <label htmlFor="assign-loop-sec" className="sr-only">
            Sektion für A/B-Loop wählen
          </label>
          <select
            id="assign-loop-sec"
            value={assignSectionId}
            onChange={(e) => onChangeAssignSection(e.target.value)}
            className="max-w-[140px] rounded border border-studio-border bg-studio-bg px-1.5 py-0.5 text-[11px] text-slate-200"
          >
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onSaveSectionLoop}
            className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
          >
            <Save className="h-3 w-3" />
            Merken
          </button>
        </div>

        {savedNotice && (
          <span className="text-[11px] font-medium text-emerald-300">{savedNotice}</span>
        )}
      </div>
    </div>
  );
}
