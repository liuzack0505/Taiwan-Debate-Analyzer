<script lang="ts">
  import { onMount } from 'svelte';
  import { getApp } from '../context.ts';
  import { api } from '../util.ts';
  const app = getApp();

  // 設定頁（依設計稿的「設定」）：API 金鑰、模型、流程參數三區，最後一列寫還有幾項沒存。
  // 有還沒存的變更（或存的時候出錯）時，這一列浮在視窗下面；沒有變更時只是頁面最後的一列，不佔畫面
  // 金鑰：伺服器只回「有沒有設定」和最後 4 個字；欄位空著就保留存好的金鑰，打了新的才換。
  // 存的時候伺服器寫進 .env、馬上生效（已經在跑的步驟用原本的值）
  interface Def {
    env: string;
    group: 'keys' | 'models' | 'pipeline' | 'advanced';
    label: string;
    desc: string;
    kind: 'key' | 'model' | 'int' | 'percent';
    default: string | number | null;
    unit?: string;
    min?: number;
    max?: number;
    link?: { label: string; href: string };
  }
  interface Value {
    value?: string | number;
    set?: boolean;
    last4?: string | null;
    default: string | number | null;
  }
  type Test = { state: 'ok' | 'invalid' | 'unreachable'; at: string; message?: string };

  let defs = $state<Def[]>([]);
  let saved = $state<Record<string, Value>>({});
  let edits = $state<Record<string, string | number>>({}); // 改過但還沒存的值（金鑰：打的新金鑰）
  let shown = $state<Record<string, boolean>>({});
  let test = $state<Test | null>(null);
  let testing = $state(false);
  let advanced = $state(false);
  let saving = $state(false);
  let error = $state('');
  let loadError = $state('');

  onMount(load);
  async function load() {
    try {
      const r = await api('GET', '/api/settings');
      defs = r.settings;
      saved = r.values;
    } catch (e) {
      loadError = `讀不到設定：${(e as Error).message}`;
    }
  }

  const group = (g: Def['group']) => defs.filter((d) => d.group === g);
  const current = (d: Def) => (d.env in edits ? edits[d.env] : saved[d.env]?.value);
  const keyName = (d: Def) => `${d.label.split('（')[0]} 金鑰`;
  // 和存好的值不一樣的才算變更；金鑰是打了東西才算
  let changed = $derived(
    defs.filter((d) => {
      if (!(d.env in edits)) return false;
      if (d.kind === 'key') return String(edits[d.env]).trim() !== '';
      return String(edits[d.env]).trim() !== String(saved[d.env]?.value ?? '');
    }),
  );
  const set = (d: Def, v: string | number) => {
    edits[d.env] = v;
    error = '';
  };
  const step = (d: Def, by: number) => set(d, Math.min(d.max!, Math.max(d.min!, Number(current(d)) + by)));
  // 儲存列要不要浮在視窗下面
  let floating = $derived(changed.length > 0 || Boolean(error));
  // 金鑰以外的設定和預設值不一樣的（包括還沒存的改動）
  let notDefault = $derived(defs.filter((d) => d.kind !== 'key' && String(current(d)) !== String(d.default)));
  // 全部恢復預設：金鑰以外的設定都改回預設值，打到一半的金鑰也清掉；和其他改動一樣要按「儲存設定」才會存
  function resetAll() {
    edits = Object.fromEntries(defs.filter((d) => d.kind !== 'key').map((d) => [d.env, d.default as string | number]));
    error = '';
  }
  async function save() {
    saving = true;
    error = '';
    try {
      const body = Object.fromEntries(
        changed.map((d) => [
          d.env,
          d.kind === 'int' || d.kind === 'percent' ? Number(edits[d.env]) : String(edits[d.env]).trim(),
        ]),
      );
      const r = await api('PUT', '/api/settings', body);
      saved = r.values;
      edits = {};
      shown = {};
      void app.loadConfig();
    } catch (e) {
      error = `沒有存：${(e as Error).message}`;
    } finally {
      saving = false;
    }
  }
  async function testKey() {
    testing = true;
    try {
      test = await api('POST', '/api/settings/test', {
        key: String(edits.OPENROUTER_API_KEY ?? '').trim() || undefined,
      });
    } catch (e) {
      test = { state: 'unreachable', at: new Date().toISOString(), message: (e as Error).message };
    } finally {
      testing = false;
    }
  }

  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
  // 金鑰卡片右上角的狀態
  function chip(d: Def): { text: string; tone: 'ok' | 'warn' | 'bad' } {
    if (d.env === 'OPENROUTER_API_KEY' && test)
      return test.state === 'ok'
        ? { text: '已連線', tone: 'ok' }
        : test.state === 'invalid'
          ? { text: '金鑰無效', tone: 'bad' }
          : { text: '連不上 OpenRouter', tone: 'bad' };
    return saved[d.env]?.set ? { text: '已設定', tone: 'ok' } : { text: '尚未設定', tone: 'warn' };
  }
  function note(d: Def): string {
    if (d.env === 'OPENROUTER_API_KEY' && test)
      return test.state === 'ok'
        ? `上次測試：${time(test.at)}，正常。`
        : `上次測試：${time(test.at)}，${test.state === 'invalid' ? '金鑰無效' : `連不上（${test.message ?? ''}）`}。`;
    if (saved[d.env]?.set) return `已存的金鑰最後 4 個字：…${saved[d.env].last4}。要換才需要填。`;
    if (d.env === 'TYPESAFE_API_KEY') return '沒有金鑰時，逐句分類用模擬模式（假的結果）。';
    return '填入金鑰後按「測試連線」，確認可以用再儲存。';
  }
  const toc = [
    { href: '#keys', label: 'API 金鑰' },
    { href: '#models', label: '模型' },
    { href: '#pipeline', label: '流程參數' },
  ];
</script>

{#snippet stepper(d: Def)}
  <div class="set-row" data-setting={d.env}>
    <div class="set-text">
      <p class="set-label">{d.label}</p>
      <p class="set-desc">{d.desc}</p>
    </div>
    <div class="stepper">
      <button type="button" aria-label="減少{d.label}" disabled={Number(current(d)) <= d.min!} onclick={() => step(d, -1)}>−</button>
      <span class="step-val">{current(d)}<span class="unit"> {d.unit}</span></span>
      <button type="button" aria-label="增加{d.label}" disabled={Number(current(d)) >= d.max!} onclick={() => step(d, 1)}>＋</button>
    </div>
  </div>
{/snippet}

<section class="step settings" id="settings">
  <h1>設定</h1>
  {#if loadError}<p class="status error" role="alert">{loadError}</p>{/if}

  <div class="settings-layout">
    <nav class="settings-toc" aria-label="設定項目">
      {#each toc as t (t.href)}<a href={t.href}>{t.label}</a>{/each}
    </nav>

    <div class="settings-body">
      <section id="keys" aria-labelledby="h-keys">
        <h2 id="h-keys">API 金鑰</h2>
        <p class="sec-sub">金鑰只存在這台電腦專案資料夾的 <code>.env</code></p>
        <div class="key-cards">
          {#each group('keys') as d (d.env)}
            {@const c = chip(d)}
            <article class="card key-card" data-key={d.env}>
              <div class="key-head">
                <div>
                  <h3>{d.label}</h3>
                  <p class="set-desc">{d.desc}</p>
                </div>
                <span class="key-chip {c.tone}" data-chip><span class="dot" aria-hidden="true"></span>{c.text}</span>
              </div>
              <div class="key-row">
                <input
                  type={shown[d.env] ? 'text' : 'password'}
                  aria-label="{d.label}金鑰"
                  placeholder={saved[d.env]?.set ? `已設定（…${saved[d.env].last4}），要換才填` : '貼上金鑰'}
                  autocomplete="off"
                  spellcheck="false"
                  value={edits[d.env] ?? ''}
                  oninput={(e) => set(d, e.currentTarget.value)}
                />
                <button class="btn" type="button" data-show onclick={() => (shown[d.env] = !shown[d.env])}>{shown[d.env] ? '隱藏' : '顯示'}</button>
                {#if d.env === 'OPENROUTER_API_KEY'}
                  <button class="btn" class:primary={!saved[d.env]?.set} type="button" data-test disabled={testing || (!saved[d.env]?.set && !String(edits[d.env] ?? '').trim())} onclick={testKey}>{testing ? '測試中…' : '測試連線'}</button>
                {/if}
              </div>
              <div class="key-foot">
                <span data-note>{note(d)}</span>
                {#if d.link}<a href={d.link.href} target="_blank" rel="noreferrer">{d.link.label}</a>{/if}
              </div>
            </article>
          {/each}
        </div>
      </section>

      <section id="models" aria-labelledby="h-models">
        <h2 id="h-models">模型</h2>
        <p class="sec-sub">填 OpenRouter 或 TypeSafe 的模型 id。</p>
        <div class="card set-list">
          {#each group('models') as d (d.env)}
            <div class="set-row" data-setting={d.env}>
              <div class="set-text">
                <p class="set-label">{d.label}</p>
                <p class="set-desc">{d.desc}</p>
              </div>
              <div class="model-field">
                <input type="text" aria-label={d.label} spellcheck="false" value={current(d) ?? ''} oninput={(e) => set(d, e.currentTarget.value)} />
                <button type="button" class="link-btn" data-reset disabled={current(d) === d.default} onclick={() => set(d, d.default as string)}>還原預設</button>
              </div>
            </div>
          {/each}
        </div>
      </section>

      <section id="pipeline" aria-labelledby="h-pipe">
        <h2 id="h-pipe">流程參數</h2>
        <p class="sec-sub">一般不需要改。改了之後，只有新開始的步驟會用新的值。</p>
        <div class="card set-list">
          {#each group('pipeline').filter((d) => d.kind === 'int') as d (d.env)}{@render stepper(d)}{/each}
          {#each group('pipeline').filter((d) => d.kind === 'percent') as d (d.env)}
            <div class="set-row slider-row" data-setting={d.env}>
              <div class="slider-head">
                <div class="set-text">
                  <p class="set-label">{d.label}</p>
                  <p class="set-desc">{d.desc}</p>
                </div>
                <span class="step-val">{current(d)}<span class="unit"> %</span></span>
              </div>
              <input type="range" min={d.min} max={d.max} value={current(d)} aria-label={d.label} oninput={(e) => set(d, Number(e.currentTarget.value))} />
              <div class="slider-ends"><span>0%（都不標）</span><span>100%（全部標）</span></div>
            </div>
          {/each}
          <div class="set-row">
            <div class="set-text">
              <p class="set-label">進階</p>
              <p class="set-desc">音訊切段長度、關鍵字上限等，通常不需要改。</p>
            </div>
            <button class="btn small" type="button" id="advanced-toggle" aria-expanded={advanced} aria-controls="advanced" onclick={() => (advanced = !advanced)}>{advanced ? '收起' : '展開'}</button>
          </div>
          {#if advanced}
            <div id="advanced">
              {#each group('advanced') as d (d.env)}{@render stepper(d)}{/each}
            </div>
          {/if}
        </div>
      </section>

      <div class="save-bar" class:floating role="region" aria-label="儲存設定" data-floating={floating}>
        <div class="save-row">
          <p id="save-summary">
            {#if error}<span class="status error" role="alert">{error}</span>
            {:else if changed.length}<strong>{changed.length} 項變更</strong>還沒儲存<span class="save-names">：{changed.map((d) => (d.kind === 'key' ? keyName(d) : d.label)).join('、')}。</span>
            {:else}沒有還沒儲存的變更。{/if}
          </p>
          <div class="save-acts">
            <button class="link-btn reset-all" type="button" id="settings-reset-all" disabled={!notDefault.length || saving} onclick={resetAll}>全部恢復預設</button>
            <button class="btn primary" type="button" id="settings-save" disabled={!changed.length || saving} onclick={save}>{saving ? '儲存中…' : '儲存設定'}</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<style>
  .settings { padding-bottom: 40px; }
  .settings-layout { margin-top: 48px; display: flex; gap: 48px; align-items: flex-start; flex-wrap: wrap; }
  .settings-toc { flex: 0 0 200px; position: sticky; top: 84px; display: flex; flex-direction: column; gap: 4px; }
  .settings-toc a { display: block; padding: 10px 16px; border-radius: 12px; text-decoration: none; font-size: var(--fs-m); color: var(--muted); }
  .settings-toc a:hover { background: var(--accent-tint); color: var(--ink); }
  .settings-body { flex: 1 1 640px; min-width: 0; display: flex; flex-direction: column; gap: 56px; }
  .settings-body > section { scroll-margin-top: 84px; }
  .settings-body h2 { margin: 0 0 6px; font-size: var(--fs-2xl); line-height: 1.2; letter-spacing: -0.015em; }
  .sec-sub { margin: 0 0 20px; font-size: var(--fs-m); color: var(--muted); max-width: 640px; }
  .sec-sub code { font-size: var(--fs-s); background: var(--line); padding: 1px 6px; border-radius: 6px; }
  .key-cards { display: flex; flex-direction: column; gap: 20px; }
  .key-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
  .key-head h3 { margin: 0; font-size: var(--fs-l); }
  .key-chip { display: inline-flex; align-items: center; gap: 8px; font-size: var(--fs-xs); padding: 3px 14px 3px 10px; border-radius: 999px; }
  .key-chip .dot { width: 8px; height: 8px; border-radius: 50%; }
  .key-chip.ok { background: var(--acclaim-tint); }
  .key-chip.ok .dot { background: var(--acclaim); }
  .key-chip.warn { background: var(--defense-tint); }
  .key-chip.warn .dot { background: var(--defense); }
  .key-chip.bad { background: var(--attack-tint); }
  .key-chip.bad .dot { background: var(--stamp); }
  .key-row { margin-top: 18px; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .key-row input { flex: 1 1 320px; min-width: 0; min-height: 48px; padding: 0 16px; border: 1px solid var(--rule); border-radius: 14px; font-size: var(--fs-m); background: var(--paper); color: var(--ink); letter-spacing: 0.04em; }
  .key-row .btn { min-height: 48px; }
  .key-foot { margin-top: 14px; display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: var(--fs-s); color: var(--muted); }
  .key-foot a { color: var(--accent); text-decoration: none; }
  .set-list { padding: 0; overflow: hidden; }
  .set-row { display: flex; justify-content: space-between; align-items: center; gap: 24px; padding: 20px 28px; flex-wrap: wrap; }
  .set-list > .set-row + .set-row, .set-list > .set-row + #advanced, #advanced > .set-row { border-top: 1px solid var(--line); }
  .set-text { flex: 1 1 300px; max-width: 460px; }
  .set-label { margin: 0; font-size: var(--fs-body); font-weight: 500; }
  .set-desc { margin: 2px 0 0; font-size: var(--fs-s); color: var(--muted); }
  .model-field { flex: 1 1 320px; display: flex; align-items: center; gap: 10px; justify-content: flex-end; }
  .model-field input { flex: 1 1 auto; min-width: 0; min-height: 44px; padding: 0 14px; border: 1px solid var(--rule); border-radius: 12px; font-size: var(--fs-m); background: var(--paper); color: var(--ink); }
  .link-btn { min-height: 36px; padding: 0 12px; border: 0; border-radius: 999px; background: transparent; color: var(--accent); font-size: var(--fs-xs); font-weight: 500; cursor: pointer; white-space: nowrap; }
  .link-btn:disabled { color: var(--muted); opacity: 0.6; cursor: default; }
  .stepper { display: flex; align-items: center; gap: 12px; }
  .stepper button { width: 44px; height: 44px; border-radius: 50%; border: 0; background: var(--line); color: var(--ink); font-size: var(--fs-xl); line-height: 1; cursor: pointer; }
  .stepper button:disabled { opacity: 0.4; cursor: default; }
  .step-val { min-width: 76px; text-align: center; font-size: var(--fs-l); font-weight: 700; font-variant-numeric: tabular-nums; }
  .unit { font-size: var(--fs-xs); font-weight: 400; color: var(--muted); }
  .slider-row { display: block; }
  .slider-head { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; flex-wrap: wrap; }
  .slider-row input { width: 100%; margin: 14px 0 0; accent-color: var(--accent); }
  .slider-ends { display: flex; justify-content: space-between; font-size: var(--fs-2xs); color: var(--muted); }
  /* 沒有變更：頁面最後的一列（平的，不浮）。有變更或出錯：浮在視窗下面 */
  .save-bar { position: static; }
  .save-row { padding: 12px 0; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; border-top: 1px solid var(--line); }
  .save-bar.floating { position: sticky; bottom: 0; z-index: 10; margin-top: -24px; padding-bottom: 20px; pointer-events: none; }
  .save-bar.floating .save-row { pointer-events: auto; padding: 12px 12px 12px 28px; background: color-mix(in srgb, var(--surface) 90%, transparent); backdrop-filter: saturate(160%) blur(20px); border: 1px solid var(--line); border-radius: 24px; box-shadow: var(--shadow); }
  .save-row p { margin: 0; min-width: 0; flex: 1 1 260px; font-size: var(--fs-m); color: var(--muted); }
  .save-row strong { color: var(--ink); font-weight: 500; }
  .save-acts { display: flex; align-items: center; gap: 10px; }
  .save-acts .btn { width: 136px; min-height: 48px; padding: 0; font-size: var(--fs-m); }
  .reset-all { min-height: 48px; padding: 0 16px; font-size: var(--fs-m); }
  @media (max-width: 980px) {
    .settings-toc { position: static; flex: 1 1 100%; flex-direction: row; flex-wrap: wrap; }
    .settings-toc a { padding: 8px 14px; font-size: var(--fs-m); }
  }
  /* 手機：浮著的列只有一行（變更的名稱藏起來，數目還在），按鈕小一點 */
  @media (max-width: 640px) {
    .save-bar.floating { padding-bottom: 8px; }
    .save-row { flex-wrap: nowrap; gap: 8px; }
    .save-bar.floating .save-row { padding: 6px 6px 6px 16px; border-radius: 18px; }
    .save-row p { flex: 1 1 auto; font-size: var(--fs-s); }
    .save-bar.floating .save-names { display: none; }
    .save-acts { flex: none; gap: 4px; }
    .save-acts .btn { width: auto; min-height: 44px; padding: 0 16px; font-size: var(--fs-m); }
    .reset-all { min-height: 44px; padding: 0 8px; font-size: var(--fs-xs); }
  }
</style>
