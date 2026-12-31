import { NextResponse } from 'next/server';
import { client } from './sanity.client';
import prisma from './prisma';
import { jakartaClock, resolveRadio, timeToSeconds, type RadioConfig } from './radioSchedule';

const RADIO_QUERY = `coalesce(*[_type == "radioConfig"][0], *[_type == "radioSchedule"][0]) {
  radioName, "thumbnail": fallbackThumbnail.asset->url,
  schedules[]{day,eventName,speaker,startTime,endTime,broadcastMode,youtubeVideoId,relayAudioUrl,relayUrl,
    playlist[]{trackTitle,speaker,audioUrl,
      "duration": coalesce(duration,audioFile.asset->metadata.duration),
      "originalFilename": audioFile.asset->originalFilename,
      "audioFileUrl": audioFile.asset->url}}
}`;

async function prayerTimes(now: Date) {
  const date = jakartaClock(now).date.replaceAll('-', '/');
  try {
    const response = await fetch(`https://api.myquran.com/v2/sholat/jadwal/1301/${date}`, {
      next: { revalidate: 3600 }, signal: AbortSignal.timeout(4000)
    });
    if (!response.ok) return null;
    const json = await response.json();
    const schedule = json?.data?.jadwal;
    if (!json?.status || !schedule) return null;
    return Object.fromEntries(['subuh','dzuhur','ashar','maghrib','isya'].flatMap(name => {
      const seconds = timeToSeconds(schedule[name]);
      return seconds === null ? [] : [[name,seconds]];
    }));
  } catch {
    // Never announce an approximate prayer time as an actual call to prayer.
    return null;
  }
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
  const [config, prayers] = await Promise.all([readRadioConfig(), prayerTimes(now)]);
  const scheduled = resolveRadio(now, config, prayers);
  // Avoid an unnecessary DB connection on every visitor while a scheduled block is valid.
  if (scheduled.active && scheduled.type !== 'filler') return scheduled;
  const manual = await readManualStream();
  return manual ? resolveRadio(now, config, prayers, manual) : scheduled;
}

export async function radioMetadataResponse() {
  const meta = await currentRadio();
  return NextResponse.json(meta, {headers: {'Cache-Control':meta.type === 'adzan' ? 'no-store, max-age=0' : 'public, max-age=0, s-maxage=5'}});
}
