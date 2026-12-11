<script lang="ts">
  import { fmtTime } from '#lib/rule/segment.ts';
  import { href } from '../lib/paths.ts';
  import type { IndexEntry } from '../lib/data.ts';

  // 公開首頁的一張卡：縮圖加長度、標題、候選人、發佈日期，連到 /a/<id>/
  let { entry }: { entry: IndexEntry } = $props();
  let broken = $state(false);
  const day = (t: string) =>
    `${new Date(t).toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' }).replaceAll('-', '/')} 發布`;
</script>

<a class="tile" href={href(`/a/${entry.id}/`)} aria-label={entry.title} data-id={entry.id}>
  <span class="tile-pic">
    {#if entry.videoId && !broken}<img src="https://i.ytimg.com/vi/{entry.videoId}/hqdefault.jpg" alt="" loading="lazy" onerror={() => (broken = true)} />{/if}
    <span class="len">{fmtTime(entry.duration)}</span>
  </span>
  <span class="tile-body">
    <span class="tile-title">{entry.title}</span>
    <span class="tile-meta">{entry.candidates.join('、')}</span>
    <span class="tile-meta small">{day(entry.publishedAt)}</span>
  </span>
</a>
