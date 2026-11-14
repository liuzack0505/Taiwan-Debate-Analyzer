<script lang="ts">
  import PublicExplore from '../../../../components/PublicExplore.svelte';

  let { data } = $props();
</script>

<PublicExplore id={data.id} bundle={data.bundle} />
