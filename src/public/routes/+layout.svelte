<script lang="ts">
  import '#lib/styles/app.css';
  import { href } from '../lib/paths.ts';

  let { children } = $props();
</script>

<header class="site-head">
  <div class="wrap head-row">
    <a class="brand" href={href("/")}>Debate Analyzer</a>
  </div>
</header>
<main>{@render children()}</main>
