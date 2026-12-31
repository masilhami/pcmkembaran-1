import { NextResponse } from 'next/server';
import { client } from './sanity.client';
import prisma from './prisma';
import { jakartaClock, resolveRadio, ADZAN_DURATION, type RadioConfig } from './radioSchedule';
import { parseMyQuran, parseEQuran, prayerSeconds, prayerWindows, type PrayerSchedule } from './prayerSchedule';

const RADIO_QUERY = `coalesce(*[_type == "radioConfig"][0], *[_type == "radioSchedule"][0]) {
  radioName, "thumbnail": fallbackThumbnail.asset->url,
  schedules[]{day,eventName,speaker,startTime,endTime,broadcastMode,youtubeVideoId,relayAudioUrl,relayUrl,
    playlist[]{trackTitle,speaker,audioUrl,
      "duration": coalesce(duration,audioFile.asset->metadata.duration),
      "originalFilename": audioFile.asset->originalFilename,
      "audioFileUrl": audioFile.asset->url}}
}`;

export async function dailyPrayerSchedule(now: Date): Promise<PrayerSchedule | null> {
  const date = jakartaClock(now).date;
  const headers = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' };
  try {
    const response = await fetch(`https://api.myquran.com/v2/sholat/jadwal/1402/${date.replaceAll('-', '/')}`, {
      headers, next: { revalidate: 3600 }, signal: AbortSignal.timeout(3000)
    });
    if (response.ok) {
      const verified = parseMyQuran(await response.json(), date);
      if (verified) return verified;
    }
  } catch { /* Fall back to the date-specific Banyumas schedule. */ }
  try {
    const [year,month] = date.split('-');
    const params = new URLSearchParams({provinsi:'Jawa Tengah', kabkota:'Kab. Banyumas', bulan:String(Number(month)), tahun:year});
    const response = await fetch(`https://equran.id/api/v2/shalat?${params}`, {
      headers, next: { revalidate: 3600 }, signal: AbortSignal.timeout(3000)
    });
    if (response.ok) return parseEQuran(await response.json(),date);
  } catch { /* No verified schedule: never announce an estimated time. */ }
  return null;
}

async function readRadioConfig() {
  try {
    return await client.fetch<RadioConfig>(RADIO_QUERY, {}, { next: { revalidate: 15 } });
  } catch (err) {
    console.warn('Radio CMS unavailable:', err instanceof Error ? err.message : 'unknown error');
    return null;
  }
}

async function readManualStream() {
  // A missing database configuration must not block the CMS-based radio.
  if (!process.env.DATABASE_URL) return null;
  try {
    return await prisma.radioStream.findFirst({ orderBy: { start_time: 'desc' } });
  } catch {
    return null;
  }
}

export async function currentRadio(now = new Date()) {
  const [config, schedule] = await Promise.all([readRadioConfig(), dailyPrayerSchedule(now)]);
  const prayers = prayerSeconds(schedule);
  const decorate = (meta: ReturnType<typeof resolveRadio>) => ({...meta, prayer_schedule:schedule, generated_at:now.toISOString()});
  const scheduled = resolveRadio(now, config, prayers);
  // Avoid an unnecessary DB connection on every visitor while a scheduled block is valid.
  if (scheduled.active && scheduled.type !== 'filler') return decorate(scheduled);
  const manual = await readManualStream();
  return decorate(manual ? resolveRadio(now, config, prayers, manual) : scheduled);
}

export async function radioMetadataResponse() {
  const meta = await currentRadio();
  const nearAdzan = prayerWindows(meta.prayer_schedule, ADZAN_DURATION).some(w => Math.abs(w.start-Date.now()) < 30000 || Math.abs(w.end-Date.now()) < 30000);
  return NextResponse.json(meta, {headers: {'Cache-Control':meta.type === 'adzan' || nearAdzan ? 'no-store, max-age=0' : 'public, max-age=0, s-maxage=5'}});
}
