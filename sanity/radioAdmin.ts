// Pure operator helpers; do not modify playback or stored documents.
export const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'] as const
const dayLabels: Record<string,string> = {everyday:'Setiap hari',Monday:'Senin',Tuesday:'Selasa',Wednesday:'Rabu',Thursday:'Kamis',Friday:'Jumat',Saturday:'Sabtu',Sunday:'Minggu'}
export const DAY_OPTIONS = Object.entries(dayLabels).map(([value,title])=>({value,title}))
export const MODE_OPTIONS = [
  {title:'Rekaman audio (playlist MP3)',value:'playlist_mp3'},
  {title:'Siaran langsung YouTube',value:'youtube_live'},
  {title:'Sambung siaran radio (relay)',value:'relay_stream'},
]
export const dayLabel = (day?:string) => dayLabels[day?.trim() || ''] || Object.entries(dayLabels).find(([key])=>key.toLowerCase()===day?.trim().toLowerCase())?.[1] || 'Hari belum ditentukan'
export const modeLabel = (mode?:string) => MODE_OPTIONS.find(item=>item.value===mode)?.title || 'Jenis belum ditentukan'
export function clockMinutes(value?:string) {
  if (typeof value!=='string') return null
  const match=value.trim().match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/)
  return match ? +match[1]*60 + +match[2] : null
}
export const formatClock = (value?:string) => {
  const mins=clockMinutes(value)
  return mins===null ? '—' : String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')
}
export const durationLabel = (seconds?:number) => {
  if (!Number.isFinite(seconds) || !seconds || seconds<0) return 'Durasi belum diisi'
  const s=Math.floor(seconds);return [Math.floor(s/3600)?Math.floor(s/3600)+' jam':'',Math.floor(s%3600/60)?Math.floor(s%3600/60)+' menit':'',s%60?s%60+' detik':''].filter(Boolean).join(' ')
}
export function isAudioSource(value?:string) {
  if (typeof value!=='string') return false
  try {
    const u=new URL(value.trim())
    return u.protocol==='https:' && !u.username && !u.password && !(['pcmkembaran.com','www.pcmkembaran.com'].includes(u.hostname) && (u.pathname.startsWith('/api/radio-') || u.pathname==='/api/get-current-radio' || u.pathname==='/radio/stream.php'))
  } catch {return false}
}
export function isYoutubeSource(value?:string) {
  if (typeof value!=='string') return false
  if (/^[\w-]{11}$/.test(value.trim())) return true
  try {
    const u=new URL(value.trim())
    if (u.protocol!=='https:' || u.username || u.password || !['youtube.com','www.youtube.com','youtu.be'].includes(u.hostname)) return false
    const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v') || u.pathname.split('/').pop()
    return !!id && /^[\w-]{11}$/.test(id)
  } catch {return false}
}
export type AdminSlot={_key?:string;day?:string;eventName?:string;startTime?:string;endTime?:string;broadcastMode?:string;playlist?:{duration?:number}[]}
type Range={day:number,start:number,end:number}
function intervals(item:AdminSlot):Range[]{
  const start=clockMinutes(item.startTime),end=clockMinutes(item.endTime)
  if(start===null || end===null || start===end)return []
  const key=item.day?.trim().toLowerCase()
  const days=key==='everyday'?[0,1,2,3,4,5,6]:DAYS.map(day=>day.toLowerCase()).indexOf(key || '')===-1?[]:[DAYS.map(day=>day.toLowerCase()).indexOf(key || '')]
  return days.flatMap(day=>end>start?[{day,start,end}]:[{day,start,end:1440},{day:(day+1)%7,start:0,end}])
}
export function overlapWarnings(items:AdminSlot[] = []) {
  const alerts:string[]=[]
  items.forEach((a,i)=>items.slice(i+1).forEach((b,j)=>{
    if(intervals(a).some(x=>intervals(b).some(y=>x.day===y.day && x.start<y.end && y.start<x.end))){
      alerts.push((a.eventName || 'Acara '+(i+1))+' & '+(b.eventName || 'Acara '+(i+j+2))+' beririsan.')
    }
  }))
  return alerts
}
