import test from 'node:test'
import assert from 'node:assert/strict'
import {clockMinutes,formatClock,dayLabel,isAudioSource,isYoutubeSource,overlapWarnings,durationLabel} from '../sanity/radioAdmin.ts'

test('legacy dot times and short hours remain readable, invalid times rejected',()=>{
  assert.equal(formatClock('4.30'),'04:30')
  assert.equal(formatClock('18:05'),'18:05')
  assert.equal(clockMinutes('23:59'),1439)
  for(const x of ['24:00','05:60','abc','']) assert.equal(clockMinutes(x),null)
  assert.equal(dayLabel('friday'),'Jumat')
})
test('schedule warning catches daily and specific-day intersection but not adjacent slots',()=>{
  const slot=(name,day,startTime,endTime)=>({eventName:name,day,startTime,endTime})
  assert.deepEqual(overlapWarnings([slot('A','everyday','04:00','06:00'),slot('B','Friday','05:00','05:30')]),['A & B beririsan.'])
  assert.deepEqual(overlapWarnings([slot('A','everyday','04:00','06:00'),slot('B','everyday','06:00','07:00')]),[])
  assert.deepEqual(overlapWarnings([slot('A','Friday','23:00','01:00'),slot('B','Saturday','00:30','02:00')]),['A & B beririsan.'])
  assert.deepEqual(overlapWarnings([slot('A','Sunday','23:00','01:00'),slot('B','Monday','00:30','01:00')]),['A & B beririsan.'])
  assert.deepEqual(overlapWarnings([slot('A','Monday','04:00','05:00'),slot('B','Friday','04:00','05:00')]),[])
})
test('sources accept existing valid modes and reject recursive or insecure links',()=>{
  assert.equal(isAudioSource('https://archive.org/download/test/audio.mp3'),true)
  assert.equal(isAudioSource('https://www.pcmkembaran.com/api/radio-stream'),false)
  assert.equal(isAudioSource('http://radio.example.org/stream'),false)
  assert.equal(isAudioSource('https://u:p@radio.example.org/stream'),false)
  for(const value of ['abcdefghijk','https://www.youtube.com/watch?v=abcdefghijk','https://youtu.be/abcdefghijk','https://youtube.com/live/abcdefghijk'])assert.equal(isYoutubeSource(value),true)
  assert.equal(isYoutubeSource('https://example.org/watch?v=abcdefghijk'),false)
  assert.equal(durationLabel(4500),'1 jam 15 menit')
})
