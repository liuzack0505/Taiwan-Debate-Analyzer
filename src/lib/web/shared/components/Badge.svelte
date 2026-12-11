<script lang="ts">
  import type { Who } from '../../util.ts';
  // 講者：圓形徽章（號次或「主持」）加名字，或只有一個色點加名字（表格、矩陣用）
  let {
    who,
    withName = true,
    variant = 'circle',
  }: { who: Who; withName?: boolean; variant?: 'circle' | 'sm' | 'dot' } = $props();
</script>

<span class="who">{#if variant === 'dot'}<span class="dot" style="--c:{who.color}"></span>{:else}<span class="badge" class:mod={who.role} class:sm={variant === 'sm'} style="--c:{who.color}">{who.short}</span>{/if}{#if withName}{who.displayName}{/if}</span>
