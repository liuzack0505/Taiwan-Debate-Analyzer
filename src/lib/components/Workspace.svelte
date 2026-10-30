<script lang="ts">
  import { app } from '../client/app.svelte.ts';
  import AnalysisPanel from './AnalysisPanel.svelte';
  import Results from './Results.svelte';
  import RunList from './RunList.svelte';
  import SourceForm from './SourceForm.svelte';
  import SpeakersStep from './SpeakersStep.svelte';
</script>

<RunList />
<SourceForm />
{#if app.showSteps}
  <SpeakersStep />
  <AnalysisPanel />
  {#if app.showResults && app.labels.size}
    <Results />
  {/if}
{/if}
