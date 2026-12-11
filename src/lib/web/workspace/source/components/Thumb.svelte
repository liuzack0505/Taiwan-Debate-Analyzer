<script lang="ts">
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
