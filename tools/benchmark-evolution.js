#!/usr/bin/env node
// Simulation only: no claims about GPU/mobile FPS. Run reproducibly with Node.
require('../js/core.js');require('../js/sim.js');const P=global.P;
const per=[],runs=[],before=process.memoryUsage();
const seeds=[9,25,192,505,911];
for(const seed of seeds){
 const G=P.createGame({mode:'evolution',seed,events:false}),bot=P.makeBot({delay:.35,err:.3,gap:.14},seed+1),start=process.hrtime.bigint();let peak=0;
 while(!G.over&&G.tick<7201){const q=bot(G),t=process.hrtime.bigint();P.step(G,q);per.push(Number(process.hrtime.bigint()-t)/1e6);peak=Math.max(peak,G.orbs.length);}
 const elapsed=Number(process.hrtime.bigint()-start)/1e6;
 const R=P.runReplay(P.makeReplay(G));if(R.score!==G.score||R.tick!==G.tick)throw Error('replay mismatch');
 runs.push({seed,ticks:G.tick,elapsedMs:+elapsed.toFixed(2),peakOrbs:peak,score:G.score});
}
per.sort((a,b)=>a-b);const p=q=>+per[Math.min(per.length-1,Math.floor(per.length*q))].toFixed(4),after=process.memoryUsage();
console.log(JSON.stringify({node:process.version,arch:process.arch,unit:'ms',samples:per.length,p50:p(.50),p95:p(.95),p99:p(.99),max:p(1),runs,rssBeforeMiB:+(before.rss/1048576).toFixed(2),rssAfterMiB:+(after.rss/1048576).toFixed(2),scope:'CPU simulation only, not a frame budget measurement'},null,2));
