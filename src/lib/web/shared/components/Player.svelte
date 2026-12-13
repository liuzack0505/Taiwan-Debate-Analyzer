<script lang="ts" module>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type YTGlobal = any;
  let ytApi: Promise<YTGlobal> | null = null;
  function loadYtApi(): Promise<YTGlobal> {
    ytApi ||= new Promise<YTGlobal>((resolve, reject) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const w = window as any;
      if (w.YT?.Player) return resolve(w.YT);
      w.onYouTubeIframeAPIReady = () => resolve(w.YT);
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => reject(new Error('載入失敗'));
      document.head.append(s);
      setTimeout(() => reject(new Error('逾時')), 8000);
    }).catch((e) => {
      ytApi = null;
      throw e;
    });
    return ytApi;
  }
</script>

<script lang="ts">
  import { onDestroy } from 'svelte';

  let { videoId, onTime, onReady = () => {}, onUnavailable = () => {} }: { videoId: string; onTime: (t: number) => void; onReady?: () => void; onUnavailable?: (why: string) => void } = $props();

  let host: HTMLDivElement;
  let fallback = $state(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let player: any = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let token = 0;

  function destroy() {
    if (timer) clearInterval(timer);
    timer = null;
    try {
      player?.destroy();
    } catch {}
    player = null;
  }

  $effect(() => {
    const id = videoId;
    const t = ++token;
    destroy();
    fallback = false;
    const el = document.createElement('div');
    host.replaceChildren(el);
    loadYtApi()
      .then((YT) => {
        if (t !== token) return;
        player = new YT.Player(el, {
          videoId: id,
          playerVars: { rel: 0 },
          events: {
            onReady: () => {
              if (t !== token) return;
              timer = setInterval(() => {
                if (typeof player?.getCurrentTime === 'function') onTime(player.getCurrentTime());
              }, 250);
            },
          },
        });
        onReady();
      })
      .catch((e: Error) => {
        if (t !== token) return;
        host.replaceChildren();
        fallback = true;
        onUnavailable(e.message);
      });
  });
  onDestroy(() => {
    token++;
    destroy();
  });

  export function seek(t: number) {
    if (typeof player?.seekTo !== 'function') return false;
    player.seekTo(t, true);
    player.playVideo();
    return true;
  }
  export function pause() {
    if (typeof player?.pauseVideo === 'function') player.pauseVideo();
  }
  export const ready = () => typeof player?.seekTo === 'function';
</script>

<div class="ratio" id="player">
  <div bind:this={host} class="yt-host" hidden={fallback}></div>
  {#if fallback}
    <iframe src="https://www.youtube.com/embed/{encodeURIComponent(videoId)}?rel=0" title="影片" allow="autoplay; encrypted-media" allowfullscreen></iframe>
  {/if}
</div>
