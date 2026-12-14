import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import test from "node:test";

test("the kaval-inspired stereo phrase loops with quiet, finite samples", () => {
  const js=readFileSync(new URL("../web/assets/first-vibration-intro.v1.js",import.meta.url),"utf8");
  const flute=runInNewContext(js.slice(js.indexOf("  const ORIGIN_MUSIC_LEVEL="),js.indexOf("  function mount()"))+"\nstoneFlute");
  const chain={connect(to){this.output=to;return to;}};
  const master={...chain,gain:{setValueAtTime(v){this.start=v;},setTargetAtTime(v){this.target=v;}}};
  const source={...chain,start(){this.started=true;}};
  const c={currentTime:0,destination:{},createGain:()=>master,createBufferSource:()=>source,createBuffer:(n,length)=>{const tracks=Array.from({length:n},()=>new Float32Array(length));return {tracks,getChannelData:i=>tracks[i]};}};
  assert.equal(flute(c),master);
  assert.equal(master.output,c.destination);
  assert.equal(master.gain.start,0);
  assert.equal(master.gain.target,.56);
  assert.ok(source.loop&&source.started&&source.output===master);
  const [left,right]=source.buffer.tracks;
  assert.equal(left.length,36*24000);
  let peak=0;
  for(const x of left){assert.ok(Number.isFinite(x));peak=Math.max(peak,Math.abs(x));}
  assert.ok(peak>.06&&peak<.20);
  assert.ok(Math.abs(left[0]-left.at(-1))<.005);
  assert.notDeepEqual(left.slice(8000,8050),right.slice(8000,8050));
});
