<script lang="ts">
  import type { Who } from '../../util.ts';
  let {
    who,
    withName = true,
    variant = 'circle',
  }: { who: Who; withName?: boolean; variant?: 'circle' | 'sm' | 'dot' } = $props();
</script>

<span class="who">{#if variant === 'dot'}<span class="dot" style="--c:{who.color}"></span>{:else}<span class="badge" class:mod={who.role} class:sm={variant === 'sm'} style="--c:{who.color}">{who.short}</span>{/if}{#if withName}{who.displayName}{/if}</span>
