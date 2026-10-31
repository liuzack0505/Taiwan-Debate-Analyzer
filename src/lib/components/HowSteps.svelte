<script lang="ts">
  import { STEP_IDS, STEP_LABEL } from '../client/util.ts';
</script>

<!-- 首頁的五個步驟：數字和名稱 -->
<ol class="how" id="how" aria-label="分析的五個步驟">
  {#each STEP_IDS as id, i (id)}
    <li><span class="n">{i + 1}</span><p>{STEP_LABEL[id]}</p></li>
  {/each}
</ol>
