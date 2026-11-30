<script lang="ts">
  // 影片縮圖（YouTube 的圖片網址）。沒有影片或圖片載不進來就是中性的底圖
  let { videoId }: { videoId?: string | null } = $props();
  let broken = $state(false);
  $effect(() => {
    void videoId;
    broken = false;
  });
</script>

<span class="thumb">
  {#if videoId && !broken}<img src="https://i.ytimg.com/vi/{videoId}/hqdefault.jpg" alt="" onerror={() => (broken = true)} />{/if}
</span>
