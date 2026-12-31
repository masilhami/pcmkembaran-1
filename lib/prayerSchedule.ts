import type { RadioMetadata } from './radioSchedule';
import { adzanAsset } from './adzanAssets.mjs';
// Validated daily Kembaran/Banyumas prayer schedule. No approximate times.
export const PRAYER_NAMES = ['subuh','dzuhur','ashar','maghrib','isya'] as const;
export type PrayerName = typeof PRAYER_NAMES[number];
export type PrayerTimes = Record<PrayerName, string>;
export type PrayerSchedule = {
  date: string;
  location: 'Kab. Banyumas, Jawa Tengah';
  timezone: 'Asia/Jakarta';
  source: 'myquran' | 'equran';
  times: PrayerTimes;
};
const clockFormat = /^([01]\d|2[0-3]):[0-5]\d$/;
const formatLocation = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g,' ') : '';
export function prayerSeconds(schedule: PrayerSchedule | null | undefined): Record<PrayerName,number> | null {
  if (!schedule) return null;
  return Object.fromEntries(PRAYER_NAMES.map(name => {
    const [hour,minute] = schedule.times[name].split(':').map(Number);
    return [name, hour * 3600 + minute * 60];
  })) as Record<PrayerName,number>;
}
function validateSchedule(row: any, date: string, source: PrayerSchedule['source']): PrayerSchedule | null {
  if (!row || !PRAYER_NAMES.every(name => typeof row[name] === 'string' && clockFormat.test(row[name]))) return null;
  const times = Object.fromEntries(PRAYER_NAMES.map(name => [name,row[name]])) as PrayerTimes;
  const sorted = PRAYER_NAMES.every((name,index) => index === 0 || times[name] > times[PRAYER_NAMES[index-1]]);
  if (!sorted) return null;
  return {date, location:'Kab. Banyumas, Jawa Tengah', timezone:'Asia/Jakarta', source, times};
}
export function parseMyQuran(json: any, date: string): PrayerSchedule | null {
  const data = json?.data;
  if (json?.status !== true || Number(data?.id) !== 1402 ||
      formatLocation(data?.lokasi) !== 'kab. banyumas' || formatLocation(data?.daerah) !== 'jawa tengah' ||
      data?.jadwal?.date !== date) return null;
  return validateSchedule(data.jadwal,date,'myquran');
}
export function parseEQuran(json: any, date: string): PrayerSchedule | null {
  const data = json?.data;
  if (Number(json?.code) !== 200 || formatLocation(data?.kabkota) !== 'kab. banyumas' ||
      formatLocation(data?.provinsi) !== 'jawa tengah' || !Array.isArray(data?.jadwal)) return null;
  const row = data.jadwal.find((item:any) => item?.tanggal_lengkap === date);
  return validateSchedule(row,date,'equran');
}
export function prayerWindows(schedule: PrayerSchedule | null | undefined) {
  if (!schedule) return [];
  return PRAYER_NAMES.map(name => {
    const start = Date.parse(`${schedule.date}T${schedule.times[name]}:00+07:00`);
    const asset = adzanAsset(name);
    return { name,start,end:start+asset.duration*1000, asset };
  }).filter(window => Number.isFinite(window.start));
}

// Local interruption uses only verified absolute WIB prayer windows.
export function adzanFromSchedule(now: Date, meta: RadioMetadata): RadioMetadata | null {
  const schedule = meta.prayer_schedule;
  const active = prayerWindows(schedule).find(w => now.getTime()>=w.start && now.getTime()<w.end);
  if (!active || !schedule) return null;
  return {
    ...meta, active:true, type:'adzan', audio_url:active.asset.path, youtube_video_id:null,
    title:`Panggilan Adzan - Waktu ${active.name.toUpperCase()}`, artist:'PCM Kembaran',
    program_title:'Adzan Otomatis Wilayah Banyumas',
    elapsed_seconds:Math.floor((now.getTime()-active.start)/1000),
    source_key:`adzan:${schedule.date}:${active.name}`,
  };
}
