"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { type RadioMetadata } from "@/lib/radioSchedule";
import { prayerWindows, adzanFromSchedule } from "@/lib/prayerSchedule";
import { versionedAdzanUrl } from "@/lib/adzanAssets.mjs";

type AudioState = {
  metadata: { title: string; artist: string; art: string; audio_url?: string | null; elapsed_seconds?: number | null };
  isPlaying: boolean;
  isYouTubeLive: boolean;
  isYouTubePlaying: boolean;
  youtubeRequested: boolean;
  youtubeVideoId: string | null;
  requested: boolean;
  hasError: boolean;
  volume: number;
  setVolume: (value: number) => void;
  toggleLivePlayback: () => void;
  toggleYouTubeAudio: () => void;
  reportYouTubeState: (playing: boolean) => void;
  reportYouTubeError: () => void;
};
const Context = createContext<AudioState | null>(null);
const initialMetadata = {title:'Mencari sinyal…', artist:'Radio Berkemajuan', art:'/logo-md.png', audio_url:null, elapsed_seconds:0};

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const statusRef = useRef<RadioMetadata | null>(null);
  const intentRef = useRef(false);
  const sourceRef = useRef('');
  const requestRef = useRef(0);
  const clockOffsetRef = useRef(0);
  const [status, setStatus] = useState<RadioMetadata | null>(null);
  const [requested, setRequested] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [volume, setVolumeState] = useState(1);
  const volumeRef = useRef(1);
  const setVolume = useCallback((value: number) => {
    const next = Math.max(0, Math.min(1, value));
    volumeRef.current = next; setVolumeState(next);
    if (audioRef.current) audioRef.current.volume = next;
    if (jingleRef.current) jingleRef.current.volume = next;
  }, []);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isYouTubePlaying, setIsYouTubePlaying] = useState(false);
  const youTubeRequestRef = useRef(false);
  const jingleRef = useRef<HTMLAudioElement | null>(null);
  const lastJingleRef = useRef(Date.now());

  const stopJingle = useCallback(() => {
    jingleRef.current?.pause();
    if (audioRef.current) audioRef.current.volume = volumeRef.current;
  }, []);

  const stopAudio = useCallback(() => {
    stopJingle();
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      // Release network resources when not listening.
      audio.removeAttribute('src');
      audio.load();
    }
    sourceRef.current = '';
    setIsPlaying(false);
  }, [stopJingle]);

  const playSource = useCallback((meta: RadioMetadata, force=false) => {
    const audio = audioRef.current;
    if (!audio || !intentRef.current || !meta.active || !meta.audio_url || meta.type === 'youtube_live') return;
    if (sourceRef.current === meta.source_key && !audio.ended && !force) return;
    stopJingle();
    const sourceChanged = sourceRef.current !== meta.source_key;
    sourceRef.current = meta.source_key;
    const sourceKey = sourceRef.current;
    if (sourceChanged || !audio.getAttribute('src')) {
      audio.src = meta.type === 'adzan' ? versionedAdzanUrl(meta.audio_url) : meta.audio_url;
      audio.load();
    }

    const seek = () => {
      if (sourceRef.current !== sourceKey || !intentRef.current || meta.type === 'relay_stream') return;
      const latest = statusRef.current?.source_key === sourceKey ? statusRef.current : meta;
      const offset = Math.max(0, Number(latest.elapsed_seconds) || 0);
      if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
      try {
        // Real length may differ from an administrator's duration metadata.
        audio.currentTime = meta.type === 'adzan' ? Math.min(offset, Math.max(0,audio.duration - 0.1)) : offset % audio.duration;
      } catch { /* Live media can be unseekable. */ }
    };
    if (audio.readyState >= 1) seek();
    else audio.addEventListener('loadedmetadata', seek, {once:true});

    audio.play().catch((err) => {
      if (!intentRef.current || sourceRef.current !== sourceKey || err?.name === 'AbortError') return;
      intentRef.current = false;
      setRequested(false);
      setIsPlaying(false);
      setHasError(true);
    });
  }, [stopJingle]);

  const applyStatus = useCallback((next: RadioMetadata) => {
    // During the verified local adzan window, a cached pre-adzan reply must not interrupt it.
    const currentAdzan = adzanFromSchedule(new Date(Date.now()+clockOffsetRef.current), next);
    if (currentAdzan) next = currentAdzan;
    const prev = statusRef.current;
    statusRef.current = next;
    setStatus(next);

    if (!next.active) {
      stopAudio();
      youTubeRequestRef.current = false;
      setIsYouTubePlaying(false);
      if (intentRef.current) {
        intentRef.current = false;
        setRequested(false);
        setHasError(true);
      }
      return;
    }
    if (!intentRef.current) return;
    if (next.type === 'youtube_live') {
      if (prev?.type !== 'youtube_live') stopAudio();
      youTubeRequestRef.current = true;
      if (prev?.source_key !== next.source_key) setIsYouTubePlaying(false);
    } else {
      youTubeRequestRef.current = false;
      setIsYouTubePlaying(false);
      playSource(next);
    }
  }, [playSource, stopAudio]);

  const refreshStatus = useCallback(async () => {
    const requestId = ++requestRef.current;
    try {
      const res = await fetch('/api/radio-stream?type=metadata', {cache:'no-store', signal:AbortSignal.timeout(10000)});
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) throw new Error('Radio API tidak tersedia.');
      const next = await res.json() as RadioMetadata;
      if (requestRef.current !== requestId) return null;
      if (typeof next.active !== 'boolean' || !next.source_key) throw new Error('Status radio tidak valid.');
      if (next.active && !statusRef.current) setHasError(false);
      const serverMs = Date.parse(next.generated_at || '');
      if (Number.isFinite(serverMs)) {
        const delta = serverMs - Date.now();
        // Ignore normal network/cache age instead of skewing a synchronized device clock.
        clockOffsetRef.current = Math.abs(delta)>10000 ? delta : 0;
      }
      applyStatus(next);
      return next;
    } catch {
      if (requestRef.current === requestId) {
        setHasError(true);
        // Keep an existing source playing during a transient metadata outage.
        // If nothing is playing, leave the button ready for an explicit retry.
        if (!audioRef.current?.src && !youTubeRequestRef.current) {
          intentRef.current = false;
          setRequested(false);
        }
      }
      return null;
    }
  }, [applyStatus]);

  useEffect(() => {
    void refreshStatus();
    const timer = setInterval(refreshStatus, 15000);
    return () => { clearInterval(timer); ++requestRef.current; };
  }, [refreshStatus]);

  // A listener already on air can switch at the verified prayer boundary
  // rather than waiting up to 15 seconds for the next ordinary metadata poll.
  useEffect(() => {
    if (!requested || !status?.prayer_schedule) return;
    const now = Date.now()+clockOffsetRef.current;
    const boundaries = prayerWindows(status.prayer_schedule)
      .flatMap(w => [w.start,w.end]).filter(t=>t>now).sort((a,b)=>a-b);
    const when = boundaries[0];
    if (!when) return;
    const timer = setTimeout(() => {
      if (!intentRef.current) return;
      const latest = statusRef.current;
      const adzan = latest && adzanFromSchedule(new Date(Date.now()+clockOffsetRef.current),latest);
      if (adzan) applyStatus(adzan);
      // At the end, resume the scheduled programme through the authoritative API.
      void refreshStatus();
    }, Math.max(0,when-now)+30);
    return ()=>clearTimeout(timer);
  }, [requested,status,applyStatus,refreshStatus]);

  const stop = useCallback(() => {
    intentRef.current = false;
    youTubeRequestRef.current = false;
    setRequested(false);
    setIsYouTubePlaying(false);
    stopAudio();
  }, [stopAudio]);

  const toggleLivePlayback = useCallback(() => {
    if (intentRef.current) { stop(); return; }
    intentRef.current = true;
    lastJingleRef.current = Date.now();
    setRequested(true);
    setHasError(false);
    const current = statusRef.current;
    if (current?.active) {
      if (current.type === 'youtube_live') {
        stopAudio();
        youTubeRequestRef.current = true;
      } else {
        // Execute play in the user's click, not merely in a subsequent effect.
        playSource(current, true);
      }
    } else {
      void refreshStatus();
    }
  }, [playSource, refreshStatus, stop, stopAudio]);

  // The manager reports actual YouTube player state (not optimistic ON AIR).
  const reportYouTubeState = useCallback((playing: boolean) => {
    if (!intentRef.current || statusRef.current?.type !== 'youtube_live') return;
    setIsYouTubePlaying(playing);
    if (playing) setHasError(false);
  }, []);
  const reportYouTubeError = useCallback(() => {
    if (statusRef.current?.type !== 'youtube_live') return;
    stop();
    setHasError(true);
  }, [stop]);

  // Preserve the station's existing local jingle, only during a user-started MP3 broadcast.
  useEffect(() => {
    const timer = setInterval(() => {
      const audio = audioRef.current;
      if (!intentRef.current || !audio || audio.paused || ['adzan','youtube_live','offline'].includes(statusRef.current?.type || 'offline')) {
        lastJingleRef.current = Date.now();
        return;
      }
      if (Date.now()-lastJingleRef.current < 5*60*1000 || (jingleRef.current && !jingleRef.current.paused)) return;
      lastJingleRef.current = Date.now();
      if (!jingleRef.current) jingleRef.current = new Audio('/audio/jingle-pcm.mp3');
      const jingle = jingleRef.current;
      audio.volume = volumeRef.current * 0.1;
      jingle.volume = volumeRef.current;
      jingle.onended = jingle.onerror = () => { audio.volume = volumeRef.current; };
      jingle.currentTime = 0;
      jingle.play().catch(() => { audio.volume = volumeRef.current; });
    }, 1000);
    return () => { clearInterval(timer); stopJingle(); };
  }, [stopJingle]);

  const metadata = status ? {
    title:status.title, artist:status.artist, art:status.thumbnail,
    audio_url:status.audio_url, elapsed_seconds:status.elapsed_seconds
  } : initialMetadata;

  return (
    <Context.Provider value={{
      metadata, requested, hasError, isPlaying, isYouTubePlaying, volume, setVolume,
      isYouTubeLive:status?.type === 'youtube_live',
      youtubeVideoId:status?.youtube_video_id || null,
      youtubeRequested:requested && status?.type === 'youtube_live',
      toggleLivePlayback, toggleYouTubeAudio:toggleLivePlayback, reportYouTubeState, reportYouTubeError,
    }}>
      <audio
        ref={audioRef} preload="none" className="hidden"
        onPlaying={() => { if (intentRef.current) {setIsPlaying(true); setHasError(false);} }}
        onPause={() => setIsPlaying(false)}
        onError={() => {
          if (!intentRef.current || !audioRef.current?.getAttribute('src')) return;
          stopJingle();
          intentRef.current = false;
          setRequested(false); setIsPlaying(false); setHasError(true);
        }}
        onEnded={() => {
          setIsPlaying(false);
          if (!intentRef.current) return;
          void refreshStatus().then(next => {
            if (next?.active && next.type !== 'youtube_live' && intentRef.current && audioRef.current?.ended) {
              // Do not replay an ended adzan during the last fractional second of its window.
              if (next.type === 'adzan' && sourceRef.current === next.source_key) return;
              playSource(next, true);
            }
          });
        }}
      />
      {children}
    </Context.Provider>
  );
}

export function useAudio() {
  const value = useContext(Context);
  if (!value) throw new Error('useAudio harus di dalam AudioProvider');
  return value;
}
