<script lang="ts">
  import { getApp } from '#lib/client/context.ts';
  const app = getApp();

  // 「改動講者與段落會讓已完成的分析作廢」的確認列（改候選人或換人點時，這一筆已經有分析才會出現）。
  // 浮在畫面下方：逐字稿很長，使用者通常捲在離頁首很遠的地方，放在頁首的話點了換人點像是沒有反應
</script>

{#if app.assignment.editConfirm}
  <div class="confirm floating" id="edit-confirm" role="alert">
    <span>改動講者與段落會讓已完成的分析作廢，要繼續嗎？</span>
    <button class="btn small primary" type="button" id="edit-ok" onclick={() => app.assignment.confirmEdit()}>繼續</button>
    <button class="btn small" type="button" id="edit-no" onclick={() => app.assignment.cancelEdit()}>取消</button>
  </div>
{/if}
