import type { PrayerSchedule } from './prayerSchedule';
// Shared, pure scheduler. No media is fetched here.
export type Track = {
  trackTitle?: string; speaker?: string; duration?: number | string;
  audioFileUrl?: string; audioUrl?: string; originalFilename?: string;
};
export type Schedule = {
  day?: string; startTime?: string; endTime?: string; eventName?: string;
  speaker?: string; broadcastMode?: string; youtubeVideoId?: string;
  relayAudioUrl?: string; relayUrl?: string; playlist?: Track[];
};
export type RadioConfig = { radioName?: string; thumbnail?: string; schedules?: Schedule[] };
export type RadioMetadata = {
  active: boolean; type: 'adzan' | 'youtube_live' | 'relay_stream' | 'playlist_mp3' | 'main' | 'filler' | 'offline';
  title: string; artist: string; program_title: string; thumbnail: string;
  audio_url: string | null; elapsed_seconds: number; source_key: string;
  youtube_video_id: string | null;
  prayer_schedule?: PrayerSchedule | null;
  generated_at?: string;
};
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const DAY_SECONDS = 86400;
export const RADIO_THUMBNAIL = '/logo-md.png';
export const ADZAN_DURATION = 224; // Existing local recording: 223.571 s.
const stationDefault = 'Radio Berkemajuan';

export function jakartaClock(now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    weekday: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(now).map(({type,value}) => [type,value]));
  return {
    date: `${p.year}-${p.month}-${p.day}`, weekday: p.weekday,
    secondOfDay: Number(p.hour)*3600 + Number(p.minute)*60 + Number(p.second),
    previousDay: DAYS[(DAYS.indexOf(p.weekday)+6)%7]
  };
}

export function timeToSeconds(time?: string): number | null {
  if (!time) return null;
  time = time.trim().replace('.', ':');
  if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [h,m] = time.split(':').map(Number);
  return h*3600+m*60;
}

// Treat a block whose end is earlier than its start as crossing midnight.
// The weekday belongs to the day on which the block started.
export function activeSchedule(schedules: Schedule[], now: Date) {
  const clock = jakartaClock(now);
  return schedules.flatMap(schedule => {
    const start = timeToSeconds(schedule.startTime);
    const end = timeToSeconds(schedule.endTime);
    if (start === null || end === null || start === end) return [];
    const t = clock.secondOfDay;
    const overnight = end < start;
    const fromYesterday = overnight && t < end;
    const matchesTime = overnight ? t >= start || fromYesterday : t >= start && t < end;
    const day = fromYesterday ? clock.previousDay : clock.weekday;
    const normalizedDay = schedule.day?.trim().toLowerCase();
    const exactDay = normalizedDay === day.toLowerCase();
    const matchesDay = normalizedDay === 'everyday' || exactDay;
    return matchesTime && matchesDay ? [{
      schedule, elapsed: t - start + (fromYesterday ? DAY_SECONDS : 0),
      specificity: exactDay ? 1 : 0
    }] : [];
  }).sort((a,b) => b.specificity-a.specificity || a.elapsed-b.elapsed)[0] ?? null;
}

export function playableAudioUrl(value?: string | null): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const url = value.trim();
  // Existing local station assets and configured HTTPS sources only; no unrestricted proxy.
  if (/^\/audio\/[a-zA-Z0-9._-]+\.(mp3|m4a|aac|ogg|wav)$/i.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    if (['pcmkembaran.com','www.pcmkembaran.com'].includes(parsed.hostname) &&
      (parsed.pathname.startsWith('/api/radio-') || parsed.pathname === '/api/get-current-radio' || parsed.pathname === '/radio/stream.php')) return null;
    return url;
  } catch { return null; }
}

export function playlistTrack(tracks: Track[], elapsed: number, defaultSpeaker?: string) {
  const valid = tracks.flatMap(track => {
    // Older CMS items store audioUrl and duration directly. Modern items use file assets.
    const url = playableAudioUrl(track.audioUrl) || playableAudioUrl(track.audioFileUrl);
    const d = Number(track.duration);
    return url ? [{track, url, duration: Number.isFinite(d) && d > 0 ? Math.ceil(d) : 240}] : [];
  });
  const total = valid.reduce((n,t) => n+t.duration, 0);
  if (!total) return null;
  const seconds = Math.max(0, Math.floor(Number.isFinite(elapsed) ? elapsed : 0));
  let offset = seconds % total;
  for (const entry of valid) {
    if (offset < entry.duration) {
      return {
        title: entry.track.trackTitle || entry.track.originalFilename?.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') || 'Kajian Pilihan',
        artist: entry.track.speaker || defaultSpeaker || 'PCM Kembaran',
        audio_url: entry.url,
        elapsed_seconds: offset,
      };
    }
    offset -= entry.duration;
  }
  return null;
}

function youtubeId(value?: string): string | null {
  if (!value) return null;
  const id = value.trim();
  if (/^[\w-]{11}$/.test(id)) return id;
  try {
    const u = new URL(id);
    if (u.hostname !== 'youtu.be' && u.hostname !== 'youtube.com' && u.hostname !== 'www.youtube.com') return null;
    const candidate = u.hostname === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || u.pathname.split('/').pop();
    return candidate && /^[\w-]{11}$/.test(candidate) ? candidate : null;
  } catch { return null; }
}

export function resolveRadio(now: Date, config?: RadioConfig | null, prayerTimes?: Record<string, number> | null, manual?: {title:string; audio_url:string; start_time:Date; duration:number} | null): RadioMetadata {
  const station = config?.radioName || stationDefault;
  const thumb = config?.thumbnail || RADIO_THUMBNAIL;
  const base = { program_title: station, thumbnail: thumb, youtube_video_id: null };
  const clock = jakartaClock(now);
  const prayer = Object.entries(prayerTimes || {}).find(([, start]) => Number.isFinite(start) && clock.secondOfDay >= start && clock.secondOfDay < start+ADZAN_DURATION);
  if (prayer) return {
    ...base, active: true, type: 'adzan', audio_url: '/audio/adzan.mp3',
    title: `Panggilan Adzan - Waktu ${prayer[0].toUpperCase()}`, artist: 'PCM Kembaran',
    program_title: 'Adzan Otomatis Wilayah Banyumas', elapsed_seconds: clock.secondOfDay-prayer[1],
    source_key: `adzan:${clock.date}:${prayer[0]}`
  };

  const schedules = config?.schedules || [];
  const match = activeSchedule(schedules, now);
  if (match) {
    const {schedule, elapsed} = match;
    if (schedule.broadcastMode === 'youtube_live') {
      const id = youtubeId(schedule.youtubeVideoId);
      if (id) return { ...base, active:true, type:'youtube_live', audio_url:null, youtube_video_id:id,
        title:schedule.eventName || 'Live YouTube', artist:schedule.speaker || station,
        thumbnail:`https://img.youtube.com/vi/${id}/hqdefault.jpg`, elapsed_seconds:0, source_key:`youtube:${id}` };
    } else if (schedule.broadcastMode?.includes('relay')) {
      const url = playableAudioUrl(schedule.relayAudioUrl) || playableAudioUrl(schedule.relayUrl);
      if (url) return {...base, active:true, type:'relay_stream', title:schedule.eventName || 'Relay radio',
        artist:schedule.speaker || station, audio_url:url, elapsed_seconds:0, source_key:`relay:${url}`};
    } else {
      const track = playlistTrack(schedule.playlist || [], elapsed, schedule.speaker);
      if (track) return {...base, ...track, active:true, type:'playlist_mp3',
        program_title:schedule.eventName || station, source_key:`playlist:${track.audio_url}`};
    }
  }

  // Existing operator-triggered media is used only while its real time window is active.
  if (manual) {
    const url = playableAudioUrl(manual.audio_url);
    const elapsed = Math.floor((now.getTime()-new Date(manual.start_time).getTime())/1000);
    if (url && elapsed>=0 && elapsed<manual.duration) return {
      ...base, active:true, type:'main', title:manual.title, artist:'Kajian Pilihan',
      audio_url:url, elapsed_seconds:elapsed, source_key:`manual:${url}:${new Date(manual.start_time).getTime()}`
    };
  }

  // Only use the station's existing CMS playlist entries between scheduled programs.
  // No additional third-party audio is fetched or added by the scheduler.
  const existing = schedules.flatMap(s => (s.broadcastMode === 'playlist_mp3' ? s.playlist || [] : []).map(t => ({...t, speaker:t.speaker || s.speaker})));
  const filler = playlistTrack(existing, Math.floor(now.getTime()/1000));
  if (filler) return {...base, ...filler, active:true, type:'filler', program_title:'Siaran Ulang & Jeda', source_key:`filler:${filler.audio_url}`};
  return {...base, active:false, type:'offline', audio_url:null, elapsed_seconds:0, source_key:'offline',
    title:'Siaran sedang tidak tersedia', artist:station};
}
