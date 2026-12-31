import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeSchedule, jakartaClock, playlistTrack, playableAudioUrl, resolveRadio } from '../lib/radioSchedule.ts';

const a = 'https://example.invalid/a.mp3';
const b = 'https://example.invalid/b.mp3';
const config = {radioName:'PCM',schedules:[{
  day:'everyday',startTime:'08:00',endTime:'09:30',eventName:'Kajian',speaker:'Ustadz',
  broadcastMode:'playlist_mp3',playlist:[{trackTitle:'A',audioUrl:a,duration:60},{trackTitle:'B',audioFileUrl:b,duration:180}]
}]};
const time = iso => new Date(iso);

test('WIB date rolls over independently of server UTC',()=>{
  assert.equal(jakartaClock(time('2026-12-31T17:15:00Z')).date,'2027-01-01');
  assert.equal(jakartaClock(time('2026-12-31T17:15:00Z')).secondOfDay,900);
});

test('legacy CMS audioUrl and duration, plus asset tracks, preserve exact offset',()=>{
  const meta = resolveRadio(time('2026-12-31T01:01:10Z'),config);
  assert.equal(meta.audio_url,b);
  assert.equal(meta.elapsed_seconds,10);
  assert.equal(meta.artist,'Ustadz');
  assert.equal(meta.type,'playlist_mp3');
  assert.equal(playlistTrack(config.schedules[0].playlist,250).audio_url,a);
});

test('skips tracks with missing files and rejects unsafe URLs',()=>{
  assert.equal(playlistTrack([{trackTitle:'missing'}, {audioUrl:a,duration:60}], 65).elapsed_seconds,5);
  assert.equal(playableAudioUrl('http://example.invalid/relay'),null);
  assert.equal(playableAudioUrl('https://www.pcmkembaran.com/api/radio-stream'),null);
  assert.equal(playableAudioUrl('javascript:alert(1)'),null);
});

test('weekday overnight schedule applies from its start date',()=>{
  const schedule = {day:'Thursday',startTime:'23:00',endTime:'01:30'};
  assert.equal(activeSchedule([schedule],time('2026-12-31T17:30:00Z')).elapsed,5400);
  assert.equal(activeSchedule([schedule],time('2027-01-01T18:00:00Z')),null);
});

test('weekday-specific block wins over an everyday block',()=>{
  const general = config.schedules[0];
  const special = {...general,day:'Thursday',eventName:'Khusus'};
  assert.equal(activeSchedule([general,special],time('2026-12-31T01:15:00Z')).schedule.eventName,'Khusus');
});

test('subuh uses its dedicated local source and accurate length before station resumes',()=>{
  const prayers = {subuh:8*3600};
  const meta = resolveRadio(time('2026-12-31T01:01:00Z'),config,prayers);
  assert.equal(meta.type,'adzan');
  assert.equal(meta.audio_url,'/audio/adzan-subuh.mp3');
  assert.equal(meta.elapsed_seconds,60);
  assert.equal(resolveRadio(time('2026-12-31T01:03:08Z'),config,prayers).type,'playlist_mp3');
});

test('honest offline, user-configured filler and manual broadcast outside schedule',()=>{
  const now=time('2026-12-31T03:00:00Z');
  assert.equal(resolveRadio(now,null).active,false);
  assert.equal(resolveRadio(now,config).type,'filler');
  const manual={title:'Siaran operator',audio_url:a,start_time:time('2026-12-31T02:59:00Z'),duration:300};
  assert.equal(resolveRadio(now,config,null,manual).type,'main');
  assert.equal(resolveRadio(now,config,null,{...manual,start_time:time('2026-12-31T03:01:00Z')}).type,'filler');
});

test('relay schema is compatible with both existing field names and valid YouTube IDs',()=>{
  const now=time('2026-12-31T01:15:00Z');
  const relay={...config.schedules[0],broadcastMode:'relay_stream',relayAudioUrl:a};
  assert.equal(resolveRadio(now,{schedules:[relay]}).type,'relay_stream');
  assert.equal(resolveRadio(now,{schedules:[{...relay,relayAudioUrl:undefined,relayUrl:b}]}).audio_url,b);
  const yt={...relay,broadcastMode:'youtube_live',youtubeVideoId:'abcdefghijk'};
  assert.equal(resolveRadio(now,{schedules:[yt]}).youtube_video_id,'abcdefghijk');
  assert.equal(resolveRadio(now,{schedules:[yt]}).audio_url,null);
});

test('production CMS dotted time and lower-case weekdays are accepted',()=>{
  const block={...config.schedules[0], day:' thursday ',startTime:'08.00',endTime:'09.30'};
  assert.equal(activeSchedule([block],time('2026-12-31T01:01:00Z')).elapsed,60);
});

test('production CMS prefers explicitly configured direct URL over legacy upload',()=>{
  assert.equal(playlistTrack([{audioUrl:a,audioFileUrl:b,duration:90}],10).audio_url,a);
});
