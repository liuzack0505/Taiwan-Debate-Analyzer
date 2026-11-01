<script lang="ts">
  import { tick } from 'svelte';
  import { app } from '../client/app.svelte.ts';
  import { PALETTE } from '../client/util.ts';
  import { RowDrag } from '../client/rowdrag.svelte.ts';
  import { moveCandidate, nextNumber } from '../shared/candidates.ts';

  // 轉錄前確認候選人（還沒轉錄，不建立紀錄）：可以改名字、號次、刪掉或自己加；主持人在最下面
  // 號次自動補：新加的一列拿還沒有人用的最小號次；抓住號次圓圈拖到另一列，號次跟著順序走
  const drag = new RowDrag((from, to) => app.pre && (app.pre.rows = moveCandidate(app.pre.rows, from, to)));
  async function add() {
    if (!app.pre) return;
    app.pre.rows.push({ name: '', number: nextNumber(app.pre.rows.map((r) => r.number)) ?? '' });
    await tick();
    [...document.querySelectorAll<HTMLInputElement>('#pre-rows .pre-name')].at(-1)?.focus();
  }
</script>

{#if app.pre}
  <div class="pre-cands" id="pre-cands">
    <div id="pre-rows" class="pre-rows">
      {#each app.pre.rows as row, i (row)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="pre-row" class:dragging={drag.from === i} class:drop-here={drag.over === i && drag.from !== i} data-i={i} ondragenter={(e) => drag.enter(e, i)} ondragover={(e) => drag.enter(e, i)} ondrop={(e) => drag.drop(e, i)}>
          <span
            class="cbadge grip"
            style="--c:{PALETTE[i % PALETTE.length]}"
            role="button"
            tabindex="0"
            draggable="true"
            aria-label="第 {i + 1} 位，拖曳或按上下鍵可以調整順序"
            title="拖曳可以調整順序"
            ondragstart={(e) => drag.start(e, i)}
            ondragend={drag.end}
            onkeydown={(e) => drag.key(e, i, app.pre!.rows.length)}>{row.number === '' || row.number == null ? i + 1 : row.number}</span
          >
          <input class="pre-name" type="text" maxlength="40" placeholder="姓名" aria-label="姓名" bind:value={row.name} autocomplete="off" />
          <input class="pre-num" type="number" min="1" max="99" placeholder="號次" aria-label="號次" bind:value={row.number} />
          <button class="round" type="button" data-del={i} aria-label="刪除這位候選人" onclick={() => app.pre!.rows.splice(i, 1)}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none" /></svg>
          </button>
        </div>
      {/each}
    </div>
    <button class="btn dashed" id="pre-add" type="button" style="align-self: flex-start" onclick={add}>加入候選人</button>
    <label class="pre-mod">主持人：<input id="pre-moderator" type="text" maxlength="40" autocomplete="off" aria-label="主持人" bind:value={app.pre.moderator} /></label>
  </div>
{/if}
