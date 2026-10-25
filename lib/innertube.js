import { Innertube, Log } from 'youtubei.js';

// 解析器遇到不認得的節點會狂印堆疊，與字幕無關
Log.setLevel(Log.Level.NONE);

let innertube;
export function getInnertube() {
  innertube ||= Innertube.create({ retrieve_player: false }).catch((e) => {
    innertube = null;
    throw e;
  });
  return innertube;
}
