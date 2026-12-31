'use client';

import YouTube from 'react-youtube';
import { useAudio } from '../context/AudioContext';

// A real, visible YouTube player instead of an off-screen muted 1px iframe.
// Only instantiate it when the listener asks to play a scheduled YouTube broadcast.
export default function YouTubeManager() {
  const { youtubeVideoId, youtubeRequested, isYouTubePlaying, reportYouTubeState,
    reportYouTubeError, toggleLivePlayback } = useAudio();
  if (!youtubeVideoId || !youtubeRequested) return null;

  return (
    <section className="fixed bottom-24 right-3 z-[10000] bg-slate-950 text-white rounded-xl p-3 shadow-2xl w-[min(380px,calc(100vw-24px))]" aria-label="Siaran video radio" >
      <div className="flex items-center justify-between mb-2 gap-2">
        <p className="text-xs font-bold">Radio Berkemajuan • YouTube</p>
        <button type="button" onClick={toggleLivePlayback} className="text-xs text-red-200 px-2 py-1 border border-red-400 rounded" aria-label="Hentikan siaran video">Tutup</button>
      </div>
      <YouTube videoId={youtubeVideoId} className="w-full min-w-0"
        iframeClassName="w-full h-[200px] rounded"
        opts={{width:'100%',height:'200',playerVars:{autoplay:1,playsinline:1,controls:1}}}
        onStateChange={event => reportYouTubeState(event.data === YouTube.PlayerState.PLAYING)}
        onError={reportYouTubeError}
      />
      {!isYouTubePlaying && <p className="text-xs mt-2 text-slate-300">Jika belum berputar, tekan tombol putar pada video.</p>}
    </section>
  );
}
