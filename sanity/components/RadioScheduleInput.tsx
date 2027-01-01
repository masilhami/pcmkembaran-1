'use client'
import { Badge, Box, Card, Flex, Stack, Text } from '@sanity/ui'
import type { ArrayOfObjectsInputProps } from 'sanity'
import { clockMinutes, dayLabel, durationLabel, formatClock, modeLabel, overlapWarnings, type AdminSlot } from '../radioAdmin'

export default function RadioScheduleInput(props: ArrayOfObjectsInputProps) {
  const slots = (props.value || []) as AdminSlot[]
  const overlaps=overlapWarnings(slots)
  const sorted=slots.map((slot,index)=>({slot,index})).sort((a,b)=>(clockMinutes(a.slot.startTime) ?? 1440)-(clockMinutes(b.slot.startTime) ?? 1440))
  return <Stack space={4}>
    <Card padding={4} radius={3} border tone="primary">
      <Stack space={3}>
        <Text size={2} weight="semibold">Panduan operator Radio Berkemajuan</Text>
        <Text size={1}>1. Tambah atau buka acara di daftar bawah. 2. Isi hari dan waktu WIB. 3. Pilih jenis siaran dan lengkapi sumbernya. 4. Periksa ringkasan, lalu klik Publish (Terbitkan) agar perubahan berlaku.</Text>
        <Text size={1}>Azan otomatis mengikuti jadwal salat Banyumas; tidak perlu menambahkan acara azan manual. Siaran dengan hari tertentu mengalahkan acara setiap hari pada waktu yang sama.</Text>
        <Flex gap={3} wrap="wrap">
          <Text size={1}><a href="https://www.pcmkembaran.com/radio" target="_blank" rel="noreferrer">Buka radio publik ↗</a></Text>
          <Text size={1}><a href="https://www.pcmkembaran.com/jadwal-radio" target="_blank" rel="noreferrer">Lihat jadwal publik ↗</a></Text>
        </Flex>
      </Stack>
    </Card>
    <Card padding={3} radius={2} border>
      <Stack space={3}>
        <Flex align="center" gap={3} wrap="wrap"><Text size={2} weight="semibold">Ringkasan jadwal (WIB)</Text><Badge tone="primary">{slots.length} acara</Badge></Flex>
        <Text size={1} muted>Ringkasan mengikuti isian dokumen ini, bukan status siaran langsung. Daftar asli tetap dapat disunting di bawah.</Text>
        {sorted.length===0 && <Text size={1}>Belum ada acara. Tambahkan jadwal di bawah.</Text>}
        {sorted.map(({slot,index})=><Card key={slot._key || index} border radius={2} padding={3}>
          <Stack space={2}>
            <Flex align="center" gap={2} wrap="wrap"><Badge>{dayLabel(slot.day)}</Badge><Badge tone="primary">{formatClock(slot.startTime)}–{formatClock(slot.endTime)} WIB{(clockMinutes(slot.endTime) ?? 1440)<(clockMinutes(slot.startTime) ?? 0)?' (esok)':''}</Badge></Flex>
            <Text weight="semibold" size={1}>{slot.eventName || 'Acara tanpa nama'}</Text>
            <Text size={1} muted>{modeLabel(slot.broadcastMode)}{slot.broadcastMode==='playlist_mp3'?' • '+(slot.playlist?.length || 0)+' rekaman • '+durationLabel(slot.playlist?.reduce((total,track)=>total+(Number(track.duration)||0),0)):''}</Text>
          </Stack>
        </Card>)}
        {overlaps.length>0 && <Card padding={3} radius={2} tone="caution"><Stack space={2}><Text size={1} weight="semibold">Periksa jadwal yang bertumpuk</Text>{overlaps.slice(0,8).map((warning,index)=><Text size={1} key={index}>{warning}</Text>)}{overlaps.length>8 && <Text size={1}>Dan {overlaps.length-8} lainnya.</Text>}<Text size={1}>Pertindihan dapat disengaja sebagai acara khusus. Periksa sebelum menerbitkan.</Text></Stack></Card>}
      </Stack>
    </Card>
    <Box>{props.renderDefault(props)}</Box>
  </Stack>
}
