import { Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { useShallow } from 'zustand/react/shallow';
import Select from '@/elements/input/Select.tsx';
import { useToast } from '@/providers/ToastProvider.tsx';
import { useTranslations } from '@/providers/TranslationProvider.tsx';
import { useFileManagerStore } from '@/stores/fileManager.ts';


interface FileImagePreviewProps {
  src: string;
  name: string;
}

export function FileImagePreview({ src, name }: FileImagePreviewProps) {
  const smoothing = useFileManagerStore((state) => state.imageViewerSmoothing);

  return (
    <div
      data-file-manager-image-preview
      className='flex h-full w-full min-w-0 items-center justify-center overflow-hidden'
    >
      <TransformWrapper minScale={0.5} centerOnInit>
        <TransformComponent wrapperClass='h-full! w-full! rounded-md'>
          <img
            src={src}
            alt={name}
            className='max-h-full max-w-full object-contain'
            style={{ imageRendering: smoothing ? undefined : 'pixelated' }}
          />
        </TransformComponent>
      </TransformWrapper>
    </div>
  );
}

interface FileAudioPreviewProps {
  src: string;
}

interface PitchAdjustableAudioElement extends HTMLAudioElement {
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
}

const playbackRates = [0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => ({
  value: String(rate),
  label: `${rate}x`,
}));

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = String(whole % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`;
}

export function FileAudioPreview({ src }: FileAudioPreviewProps) {
  const { t } = useTranslations();
  const { addToast } = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { volume, playbackRate, setVolume, setPlaybackRate } = useFileManagerStore(
    useShallow((state) => ({
      volume: state.audioPlayerVolume,
      playbackRate: state.audioPlayerPlaybackRate,
      setVolume: state.setAudioPlayerVolume,
      setPlaybackRate: state.setAudioPlayerPlaybackRate,
    })),
  );
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[]>([]);

  useEffect(() => {
    const audio = audioRef.current as PitchAdjustableAudioElement | null;
    if (!audio) return;
    // Calagopus intentionally links speed and pitch for file previews.
    audio.preservesPitch = false;
    audio.mozPreservesPitch = false;
    audio.webkitPreservesPitch = false;
    audio.volume = muted ? 0 : Math.min(1, Math.max(0, volume));
    audio.playbackRate = playbackRate;
  }, [src, volume, playbackRate, muted]);

  useEffect(() => {
    let cancelled = false;
    setPeaks([]);
    setCurrentTime(0);
    setDuration(0);
    setPlaying(false);
    (async () => {
      try {
        const response = await fetch(src);
        const buffer = await response.arrayBuffer();
        const context = new AudioContext();
        const decoded = await context.decodeAudioData(buffer);
        void context.close();
        const channel = decoded.getChannelData(0);
        const bars = 96;
        const blockSize = Math.max(1, Math.floor(channel.length / bars));
        const nextPeaks: number[] = [];
        for (let i = 0; i < bars; i += 1) {
          let max = 0;
          const start = i * blockSize;
          for (let j = start; j < Math.min(start + blockSize, channel.length); j += Math.max(1, Math.floor(blockSize / 64))) {
            const value = Math.abs(channel[j]);
            if (value > max) max = value;
          }
          nextPeaks.push(Math.max(0.04, Math.min(1, max)));
        }
        if (!cancelled) setPeaks(nextPeaks);
      } catch {
        if (!cancelled) setPeaks([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().catch((error: unknown) => {
        addToast(error instanceof Error ? error.message : 'Audio playback error', 'error');
      });
    } else {
      audio.pause();
    }
  };

  const seekTo = (time: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(time)) return;
    audio.currentTime = Math.min(Math.max(0, time), audio.duration || 0);
    setCurrentTime(audio.currentTime);
  };

  const skipBy = (seconds: number) => seekTo(currentTime + seconds);

  const handleWaveformClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || !duration) return;
    seekTo(((event.clientX - rect.left) / rect.width) * duration);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === ' ' || event.key === 'k') {
      event.preventDefault();
      togglePlay();
    } else if (event.key === 'm') {
      setMuted((value) => !value);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      skipBy(-5);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      skipBy(5);
    }
  };

  const controlButtonClass =
    'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground';

  return (
    <div
      ref={rootRef}
      data-file-manager-audio-preview
      className='flex h-full w-full min-w-0 items-center justify-center overflow-auto p-4'
    >
      <div
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className='w-full max-w-[42rem] rounded-lg border border-border bg-card p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/50'
      >
        <div
          className='relative flex h-[120px] cursor-pointer items-center gap-px overflow-hidden rounded-md bg-muted/40 px-2'
          onClick={handleWaveformClick}
          role='slider'
          aria-label={t('pages.server.files.tooltip.play', {})}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
        >
          {peaks.length > 0
            ? peaks.map((peak, index) => {
                const played = duration > 0 && index / peaks.length <= currentTime / duration;
                return (
                  <div key={index} className='flex h-full min-w-0 flex-1 items-center'>
                    <div
                      className={played ? 'w-full rounded-full bg-primary' : 'w-full rounded-full bg-muted-foreground/40'}
                      style={{ height: `${Math.max(3, peak * 100)}%` }}
                    />
                  </div>
                );
              })
            : null}
        </div>

        <div className='mt-3 flex flex-wrap items-center gap-1.5'>
          <button
            type='button'
            aria-label={t('pages.server.files.tooltip.back', { seconds: 15 })}
            title={t('pages.server.files.tooltip.back', { seconds: 15 })}
            className={controlButtonClass}
            onClick={() => skipBy(-15)}
          >
            <RotateCcw className='size-4.5' />
          </button>
          <button
            type='button'
            aria-label={playing ? t('pages.server.files.tooltip.pause', {}) : t('pages.server.files.tooltip.play', {})}
            title={playing ? t('pages.server.files.tooltip.pause', {}) : t('pages.server.files.tooltip.play', {})}
            className='inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90'
            onClick={togglePlay}
          >
            {playing ? <Pause className='size-5' /> : <Play className='size-5 translate-x-px' />}
          </button>
          <button
            type='button'
            aria-label={t('pages.server.files.tooltip.forward', { seconds: 15 })}
            title={t('pages.server.files.tooltip.forward', { seconds: 15 })}
            className={controlButtonClass}
            onClick={() => skipBy(15)}
          >
            <RotateCw className='size-4.5' />
          </button>
          <input
            type='range'
            min={0}
            max={duration || 0}
            step={0.1}
            value={currentTime}
            aria-label={t('pages.server.files.tooltip.forward', { seconds: 15 })}
            className='min-w-16 flex-1 cursor-pointer accent-primary'
            onChange={(event) => seekTo(Number(event.currentTarget.value))}
          />
          <span className='shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums'>
            {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
          </span>
          <button
            type='button'
            aria-label={muted ? t('pages.server.files.tooltip.unmute', {}) : t('pages.server.files.tooltip.mute', {})}
            title={muted ? t('pages.server.files.tooltip.unmute', {}) : t('pages.server.files.tooltip.mute', {})}
            className={controlButtonClass}
            onClick={() => setMuted((value) => !value)}
          >
            {muted || volume === 0 ? <VolumeX className='size-4.5' /> : <Volume2 className='size-4.5' />}
          </button>
          <input
            type='range'
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            aria-label={t('pages.server.files.tooltip.mute', {})}
            className='w-20 shrink-0 cursor-pointer accent-primary'
            onChange={(event) => {
              setMuted(false);
              setVolume(Number(event.currentTarget.value));
            }}
          />
          <Select
            aria-label={t('pages.server.files.tooltip.playbackRate', {})}
            value={playbackRate.toString()}
            onChange={(value) => setPlaybackRate(Number(value))}
            data={playbackRates}
            style={{ width: 80 }}
          />
        </div>

        <audio
          ref={audioRef}
          src={src}
          preload='metadata'
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
          onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onError={() => {
            const message = audioRef.current?.error?.message;
            addToast(message ?? 'Audio playback error', 'error');
          }}
        />
      </div>
    </div>
  );
}
