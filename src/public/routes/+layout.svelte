<script lang="ts">
  import '#lib/styles/app.css';
  import { page } from '$app/state';
  import { href } from '../lib/paths.ts';

  declare const __SITE_URL__: string;
  const siteUrl = typeof __SITE_URL__ === 'string' ? __SITE_URL__ : '';
  const ogImage = siteUrl ? `${siteUrl}${href('/og.png')}` : '';

  let { children } = $props();
  // 探索頁是全螢幕的畫布：沒有頁首
  let full = $derived(Boolean(page.route.id?.endsWith('/explore')));
</script>

<svelte:head>
  <link rel="icon" href={href('/favicon.svg')} type="image/svg+xml" />
  <link rel="apple-touch-icon" href={href('/apple-touch-icon.png')} />
  {#if ogImage}
    <meta property="og:type" content="website" />
    <meta property="og:image" content={ogImage} />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content={ogImage} />
  {/if}
</svelte:head>

{#if full}
  {@render children()}
{:else}
  <header class="site-head">
    <div class="wrap head-row">
      <a class="brand" href={href("/")}>Debate Analyzer</a>
    </div>
  </header>
  <main>{@render children()}</main>
{/if}
