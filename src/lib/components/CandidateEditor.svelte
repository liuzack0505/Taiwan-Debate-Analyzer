<script lang="ts">
  import { tick } from 'svelte';
  import { app } from '../client/app.svelte.ts';

  // 轉錄前確認候選人（還沒轉錄，不建立紀錄）：可以改名字、號次、刪掉或自己加
  async function add() {
    if (!app.pre) return;
    app.pre.rows.push({ name: '', number: '' });
    await tick();
    [...document.querySelectorAll<HTMLInputElement>('#pre-rows .pre-name')].at(-1)?.focus();
  }
</script>

{#if app.pre}
  <div class="pre-cands" id="pre-cands">
    <h3>確認候選人</h3>
    <p class="hint">名字會當成關鍵字送給語音辨識，也會是之後「誰在說話」的候選人。可以改名字、號次，刪掉不對的，或自己加。</p>
    <div id="pre-rows">
      {#each app.pre.rows as row, i (row)}
        <div class="pre-row" data-i={i}>
          <input class="pre-name" type="text" maxlength="40" placeholder="姓名" aria-label="姓名" bind:value={row.name} autocomplete="off" />
          <input class="pre-num" type="number" min="1" max="99" placeholder="號次" aria-label="號次" bind:value={row.number} />
          <button class="btn small ghost" type="button" data-del={i} onclick={() => app.pre!.rows.splice(i, 1)}>刪除</button>
        </div>
      {/each}
    </div>
    <button class="btn small ghost" id="pre-add" type="button" onclick={add}>＋ 加入候選人</button>
    <label class="field pre-mod">
      <span>主持人（可不填）</span>
      <input id="pre-moderator" type="text" maxlength="40" autocomplete="off" bind:value={app.pre.moderator} />
    </label>
  </div>
{/if}
