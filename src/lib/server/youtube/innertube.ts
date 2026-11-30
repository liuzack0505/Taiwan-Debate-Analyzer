import { Innertube, Log } from 'youtubei.js';

// 解析器遇到不認得的節點會狂印堆疊，與字幕無關
Log.setLevel(Log.Level.NONE);

let innertube: Promise<Innertube> | null = null;
export function getInnertube(): Promise<Innertube> {
  innertube ||= Innertube.create({ retrieve_player: false }).catch((e: unknown) => {
    innertube = null;
    throw e;
  });
  return innertube;
}
