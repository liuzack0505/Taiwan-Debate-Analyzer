<script lang="ts">
  import { STEP_IDS, STEP_LABEL } from '#lib/client/util.ts';

  // 首頁的五個步驟：只是說明（不是按鈕或連結，還沒有分析可以打開），所以是平的編號清單，沒有卡片、陰影或手指游標
  const NOTE: Record<string, string> = {
    source: '貼上網址、確認候選人，把影片轉成逐字稿。',
    speakers: '標出每一段是誰在說話，是申論、提問還是交叉詰問。',
    units: '把每一輪發言切成一個問題、一個主張或一個回答。',
    analysis: '每個單位分成自我宣揚、攻擊、防禦或其他。',
    summary: '整理每位候選人的政見方向。',
  };
</script>

<ol class="how" id="how" aria-label="分析的五個步驟">
  {#each STEP_IDS as id, i (id)}
    <li><span class="n" aria-hidden="true">{i + 1}</span><p>{STEP_LABEL[id]}</p><small>{NOTE[id] ?? ''}</small></li>
  {/each}
</ol>
