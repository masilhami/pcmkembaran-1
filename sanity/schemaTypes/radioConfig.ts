import { defineType, defineField, defineArrayMember } from 'sanity'
import RadioScheduleInput from '../components/RadioScheduleInput'
import { DAY_OPTIONS, MODE_OPTIONS, clockMinutes, dayLabel, durationLabel, formatClock, modeLabel, isAudioSource, isYoutubeSource, overlapWarnings, type AdminSlot } from '../radioAdmin'

const activePlaylist = (context:any) => {
  const key=context.path?.find((part:any)=>part && typeof part==='object' && '_key' in part)?._key
  const slot=context.document?.schedules?.find((item:any)=>item._key===key)
  return !slot || slot.broadcastMode==='playlist_mp3'
}

export default defineType({
  name:'radioConfig',
  title:'Radio Berkemajuan',
  type:'document',
  icon:()=> '📻',
  groups:[
    {name:'program',title:'Jadwal siaran',default:true},
    {name:'station',title:'Identitas radio'},
  ],
  fields:[
    defineField({
      name:'schedules',title:'Daftar acara siaran',description:'Susun kegiatan harian atau mingguan. Semua waktu menggunakan WIB (Asia/Jakarta). Buka acara untuk mengubahnya, atau tambah acara baru di bawah.',
      group:'program',type:'array',components:{input:RadioScheduleInput},
      validation:rule=>[
        rule.required().min(1).error('Tambahkan sedikitnya satu acara siaran.'),
        rule.custom(value=>overlapWarnings((value || []) as AdminSlot[]).length ? 'Ada acara dengan jam yang beririsan; periksa ringkasan jadwal.' : true).warning(),
      ],
      of:[defineArrayMember({
        type:'object',name:'radioSchedule',title:'Acara siaran',icon:()=> '🕒',
        fields:[
          defineField({name:'eventName',title:'Nama acara',type:'string',description:'Contoh: Kajian Subuh atau Murattal Al-Qur’an.',validation:r=>r.required().error('Nama acara wajib diisi.')}),
          defineField({name:'day',title:'Hari tayang',type:'string',description:'Pilih Setiap hari untuk acara berulang setiap hari.',options:{list:DAY_OPTIONS},initialValue:'everyday',validation:r=>r.required()}),
          defineField({name:'startTime',title:'Mulai (WIB)',type:'string',placeholder:'04:30',description:'Format jam 24 jam, contoh 04:30 atau 18:15.',validation:r=>r.required().custom(v=>clockMinutes(v)!==null || 'Masukkan jam valid, contoh 04:30.')}),
          defineField({name:'endTime',title:'Selesai (WIB)',type:'string',placeholder:'06:00',description:'Jika lebih kecil dari jam mulai, acara berlanjut sampai esok hari (contoh 23:00–01:00).',validation:r=>r.required().custom((v,c)=>{
            const end=clockMinutes(v),start=clockMinutes((c.parent as AdminSlot)?.startTime)
            return end===null?'Masukkan jam valid, contoh 06:00.':end===start?'Jam selesai harus berbeda dari jam mulai.':true
          })}),
          defineField({name:'speaker',title:'Narasumber / pengisi acara',type:'string',description:'Opsional; nama ustaz, qari, atau tim penyiar.',initialValue:'PCM Kembaran'}),
          defineField({name:'broadcastMode',title:'Jenis siaran',description:'Pilih rekaman untuk pemutaran otomatis, YouTube untuk video langsung, atau relay untuk menyambung radio lain.',type:'string',options:{list:MODE_OPTIONS,layout:'radio'},initialValue:'playlist_mp3',validation:r=>r.required()}),
          defineField({
            name:'youtubeVideoId',title:'Link atau ID YouTube Live',type:'string',placeholder:'https://www.youtube.com/watch?v=…',
            description:'Salin tautan video/live YouTube atau ID 11 karakter. Pastikan video publik dan mengizinkan pemutaran sematan.',
            hidden:({parent})=>parent?.broadcastMode!=='youtube_live',
            validation:r=>r.custom((v,c)=>(c.parent as any)?.broadcastMode!=='youtube_live' || isYoutubeSource(v) || 'Masukkan tautan atau ID video YouTube yang valid.'),
          }),
          defineField({
            name:'relayAudioUrl',title:'Alamat siaran radio (HTTPS)',type:'url',placeholder:'https://radio.example.org/stream',
            description:'Masukkan alamat stream audio langsung dari penyedia resmi. Bukan tautan halaman website atau tautan player.',
            hidden:({parent})=>parent?.broadcastMode!=='relay_stream',
            validation:r=>r.custom((v,c)=>(c.parent as any)?.broadcastMode!=='relay_stream' || isAudioSource(v) || isAudioSource((c.parent as any)?.relayUrl) || 'Masukkan URL siaran langsung HTTPS yang valid.'),
          }),
          defineField({
            name:'relayUrl',title:'Alamat relay lama (tersimpan)',type:'url',readOnly:true,description:'Data lama tetap dipertahankan. Isi alamat siaran baru di atas jika perlu mengganti sumber.',
            hidden:({parent})=>parent?.broadcastMode!=='relay_stream' || !parent?.relayUrl,
          }),
          defineField({
            name:'playlist',title:'Antrean rekaman audio',description:'Tambah rekaman sesuai urutan yang akan diputar. Jika antrean lebih pendek dari waktu acara, radio mengulang dari awal. Pastikan berkas boleh disiarkan.',
            type:'array',hidden:({parent})=>parent?.broadcastMode!=='playlist_mp3',
            validation:r=>r.custom((v,c)=>(c.parent as any)?.broadcastMode!=='playlist_mp3' || !!v?.length || 'Tambahkan minimal satu rekaman.'),
            of:[defineArrayMember({
              name:'track',title:'Rekaman audio',type:'object',icon:()=> '🎵',
              fields:[
                defineField({name:'trackTitle',title:'Judul rekaman',type:'string',description:'Judul yang terlihat di player radio.',validation:r=>r.custom((v,c)=>!activePlaylist(c)||!!v?.trim()||'Masukkan judul rekaman.').warning()}),
                defineField({name:'audioUrl',title:'Tautan langsung audio (HTTPS)',type:'url',placeholder:'https://archive.org/download/…/audio.mp3',description:'Gunakan tautan berkas langsung HTTPS dari sumber resmi atau penyimpanan yang diizinkan. Jangan masukkan tautan halaman pemutar.',validation:r=>r.custom((v,c)=>!activePlaylist(c)||isAudioSource(v)||!!(c.parent as any)?.audioFile?.asset?._ref||'Tautan audio HTTPS atau rekaman lama yang valid diperlukan.')}),
                defineField({name:'audioFile',title:'Berkas audio lama (tersimpan)',type:'file',readOnly:true,hidden:({parent})=>!parent?.audioFile?.asset?._ref,description:'Data lama tidak diubah. Untuk rekaman baru, gunakan tautan audio langsung.'}),
                defineField({name:'speaker',title:'Pengisi rekaman',type:'string',description:'Opsional; jika kosong, menggunakan pengisi acara.'}),
                defineField({name:'duration',title:'Durasi (detik)',type:'number',description:'Tulis total durasi dalam detik. 10 menit = 600, 30 menit = 1800, 1 jam = 3600. Durasi yang tepat menjaga urutan tetap sinkron.',validation:r=>r.custom((v,c)=>!activePlaylist(c)||(Number.isInteger(v)&&Number(v)>0)||((v===undefined||v===null)&&!!(c.parent as any)?.audioFile?.asset?._ref)||'Isi durasi positif berupa angka bulat dalam detik.')}),
              ],
              preview:{select:{title:'trackTitle',artist:'speaker',duration:'duration'},prepare({title,artist,duration}){return {title:title||'Rekaman tanpa judul',subtitle:[artist||'Pengisi acara',durationLabel(duration)].join(' • ')}}},
            })],
          }),
        ],
        preview:{
          select:{title:'eventName',start:'startTime',end:'endTime',mode:'broadcastMode',speaker:'speaker',day:'day'},
          prepare({title,start,end,mode,speaker,day}){
            const overnight=(clockMinutes(end)??1440)<(clockMinutes(start)??0)
            return {title:title||'Acara tanpa nama',subtitle:`${dayLabel(day)} • ${formatClock(start)}–${formatClock(end)} WIB${overnight?' (esok)':''} • ${modeLabel(mode)}${speaker?' • '+speaker:''}`}
          },
        },
      })],
    }),
    defineField({name:'radioName',title:'Nama radio',type:'string',group:'station',initialValue:'Radio Suara Berkemajuan',validation:r=>r.required().min(3).max(50)}),
    defineField({name:'stationTagline',title:'Slogan radio',type:'string',group:'station',initialValue:'Muhammadiyah Islamic Broadcast',validation:r=>r.required()}),
    defineField({name:'fallbackThumbnail',title:'Gambar radio umum',description:'Gambar saat acara tidak memiliki thumbnail khusus.',type:'image',group:'station',options:{hotspot:true}}),
  ],
  preview:{select:{title:'radioName',subtitle:'stationTagline',media:'fallbackThumbnail'},prepare({title,subtitle,media}){return {title:title||'Radio Berkemajuan',subtitle:subtitle||'Pengaturan siaran',media}}},
})
