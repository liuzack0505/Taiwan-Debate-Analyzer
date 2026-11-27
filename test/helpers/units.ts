// 測試用：跑完「切分單位」這一步（分析要先有單位）。模擬模式或沒有金鑰時是一句一個單位，馬上做完
export async function splitUnits(id: string): Promise<void> {
  const { startUnits } = await import('../../src/lib/server/units.ts');
  const { runningJob } = await import('../../src/lib/server/stage-jobs.ts');
  const runs = await import('../../src/lib/server/runs.ts');
  await startUnits(id);
  for (let i = 0; i < 400 && runningJob(id) === 'units'; i++) await new Promise((r) => setTimeout(r, 10));
  const st = (await runs.getRun(id)).run.stages.units;
  if (st.status !== 'done') throw new Error(`切分單位沒有做完：${st.status} ${st.error ?? ''}`);
}

// 同一件事，透過 HTTP（測試另外起的伺服器）
export async function splitUnitsOver(base: string, id: string): Promise<void> {
  const res = await fetch(`${base}/api/runs/${id}/units`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  if (res.status !== 202) throw new Error(`切分單位沒有開始：${res.status} ${await res.text()}`);
  for (let i = 0; i < 400; i++) {
    const st = (await (await fetch(`${base}/api/runs/${id}`)).json()).run.stages.units;
    if (st.status === 'done') return;
    if (st.status === 'failed') throw new Error(`切分單位失敗：${st.error}`);
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('等不到切分單位做完');
}
