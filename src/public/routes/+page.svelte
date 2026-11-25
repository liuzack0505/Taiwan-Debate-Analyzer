<script lang="ts">
  import PublicHome from '../components/PublicHome.svelte';

  let { data } = $props();
</script>

<svelte:head><title>政見發表會逐句分析</title></svelte:head>
<PublicHome index={data.index} collections={data.collections} />
