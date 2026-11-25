<script lang="ts">
  import PublicAnalysis from '../../../components/PublicAnalysis.svelte';

  let { data } = $props();
</script>

<PublicAnalysis bundle={data.bundle} publishedAt={data.publishedAt} home={data.home} />
