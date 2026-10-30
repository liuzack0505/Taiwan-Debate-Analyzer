<script lang="ts">
  import type { Who } from '../client/util.ts';
  // 講者的圓形徽章（號次或「主持」）加上名字
  let { who, withName = true }: { who: Who; withName?: boolean } = $props();
</script>

<span class="who"><span class="badge" class:mod={who.mod} style="--c:{who.color}">{who.short}</span>{withName && !who.mod ? who.name || who.label : withName ? '主持人' : ''}</span>
