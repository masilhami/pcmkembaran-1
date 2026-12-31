import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRAYER_NAMES, parseMyQuran, parseEQuran, prayerSeconds, prayerWindows, adzanFromSchedule } from '../lib/prayerSchedule.ts';
import { resolveRadio } from '../lib/radioSchedule.ts';

const date = '2026-12-31';
const row = {subuh:'04:06',dzuhur:'11:49',ashar:'15:15',maghrib:'18:06',isya:'19:21'};
const my = {status:true,data:{id:1402,lokasi:'KAB. BANYUMAS',daerah:'JAWA TENGAH',jadwal:{...row,date}}};
const eq = {code:200,data:{provinsi:'Jawa Tengah',kabkota:'Kab. Banyumas',jadwal:[{...row,tanggal_lengkap:date}]}};
const schedule = parseMyQuran(my,date);
const config = {radioName:'PCM',schedules:[{day:'everyday',startTime:'00:00',endTime:'23:59',broadcastMode:'playlist_mp3',playlist:[{audioUrl:'https://example.invalid/test.mp3',duration:600}]}]};
const meta = {...resolveRadio(new Date(date+'T12:00:00+07:00'),config),prayer_schedule:schedule};

test('both verified providers match Banyumas date and five times',()=>{
  assert.deepEqual(parseMyQuran(my,date)?.times,row);
  assert.deepEqual(parseEQuran(eq,date)?.times,row);
});
test('wrong city, region, date, invalid or missing times never accepted',()=>{
  assert.equal(parseMyQuran({...my,data:{...my.data,id:1301}},date),null);
  assert.equal(parseMyQuran(my,'2027-01-01'),null);
  assert.equal(parseEQuran({...eq,data:{...eq.data,kabkota:'Kota Jakarta'}},date),null);
  assert.equal(parseEQuran(eq,'2027-01-01'),null);
  for (const times of [{...row,isya:'25:00'},{...row,ashar:undefined},{...row,maghrib:'03:06'}])
    assert.equal(parseMyQuran({...my,data:{...my.data,jadwal:{...times,date}}},date),null);
});
test('all five WIB boundaries interrupt and then resume scheduled programme',()=>{
  const windows=prayerWindows(schedule);
  assert.equal(windows.length,5);
  for(const [i,w] of windows.entries()) {
    assert.equal(w.name,PRAYER_NAMES[i]);
    assert.equal(resolveRadio(new Date(w.start-1000),config,prayerSeconds(schedule)).type,'playlist_mp3');
    const entered=resolveRadio(new Date(w.start),config,prayerSeconds(schedule));
    assert.equal(entered.type,'adzan');
    assert.equal(entered.elapsed_seconds,0);
    assert.equal(w.end-w.start,(w.name==='subuh'?188:204)*1000);
    assert.equal(entered.audio_url,w.name==='subuh'?'/audio/adzan-subuh.mp3':'/audio/adzan.mp3');
    assert.equal(entered.source_key,`adzan:${date}:${w.name}`);
    assert.equal(resolveRadio(new Date(w.start+10000),config,prayerSeconds(schedule)).elapsed_seconds,10);
    const final = resolveRadio(new Date(w.end-1000),config,prayerSeconds(schedule));
    assert.equal(final.audio_url,entered.audio_url);
    assert.equal(final.elapsed_seconds,(w.name==='subuh'?188:204)-1);
    assert.equal(adzanFromSchedule(new Date(w.end-1000),meta)?.audio_url,entered.audio_url);
    assert.equal(adzanFromSchedule(new Date(w.end-1000),meta)?.elapsed_seconds,final.elapsed_seconds);
    assert.equal(resolveRadio(new Date(w.end),config,prayerSeconds(schedule)).type,'playlist_mp3');
    assert.equal(adzanFromSchedule(new Date(w.start-1000),meta),null);
    assert.equal(adzanFromSchedule(new Date(w.start),meta)?.source_key,entered.source_key);
    assert.equal(adzanFromSchedule(new Date(w.start+10000),meta)?.elapsed_seconds,10);
    assert.equal(adzanFromSchedule(new Date(w.end),meta),null);
  }
});
test('missing or previous-day verified schedule does not trigger local adzan',()=>{
  assert.equal(prayerSeconds(null),null);
  assert.equal(adzanFromSchedule(new Date('2027-01-01T04:06:00+07:00'),meta),null);
  assert.equal(adzanFromSchedule(new Date(date+'T04:06:00+07:00'),{...meta,prayer_schedule:null}),null);
});

test('both supplied recordings have distinct versioned browser cache keys',async()=>{
  const {adzanAsset,versionedAdzanUrl}=await import('../lib/adzanAssets.mjs');
  assert.equal(Math.ceil(adzanAsset('subuh').measuredSeconds),188);
  assert.equal(Math.ceil(adzanAsset('isya').measuredSeconds),204);
  assert.equal(versionedAdzanUrl('/audio/adzan-subuh.mp3'),'/audio/adzan-subuh.mp3?v=106a7b2ca4e8');
  assert.equal(versionedAdzanUrl('/audio/adzan.mp3'),'/audio/adzan.mp3?v=43ade766272f');
});
