import { build } from 'esbuild'; import { TAC } from './fix.mjs'; import assert from 'assert';
await build({entryPoints:['src/geo.js'],outfile:'test/geo.out.mjs',format:'esm',bundle:true});
const G=await import('./geo.out.mjs');
const s=G.stitch(TAC);console.log('TAC',(s.len/1000).toFixed(2),'km side',s.side.length,'loop',s.loop,s.line[0],s.line.at(-1));
assert(s.len>15000&&!s.loop&&s.line[0][0]===175.581);
const [E,N]=G.nztm(175.64327576643313,-39.1398812224518);console.log('NZTM',E.toFixed(2),N.toFixed(2));assert(Math.abs(E-1828450)<6&&Math.abs(N-5664370)<6);
// shuffled, reversed pieces, and a 100 m gap
const L=TAC[1],cut=[L.slice(0,20),L.slice(19,40).reverse(),L.slice(40)];const m=G.stitch([cut[2],cut[1],cut[0]]);console.log('shuffled',(m.len/1000).toFixed(2),m.side.length);assert(Math.abs(m.len-s.len)<150);
const c=[174.93,-41.34],ring=Array.from({length:40},(_,i)=>[c[0]+.006*Math.cos(i/39*2*Math.PI),c[1]+.004*Math.sin(i/39*2*Math.PI)]);
const lo=G.stitch([ring]);assert(lo.loop===true);
const lol=G.stitch([ring,[[174.95,-41.34],[174.936,-41.34]]]);console.log('lollipop',lol.loop,(lol.len/1000).toFixed(2),(G.lengthOf(ring)/1000).toFixed(2));assert(lol.loop==='stem');
// out and back keeps progress
const ob=[...L,...L.slice(0,-1).reverse()],cu=G.cumulative(ob),tot=cu.at(-1);let near=null,maxJump=0,prev=0;
for(let d=0;d<=tot;d+=40){const p=G.pointAt(ob,cu,d);const n=G.nearest(ob,cu,[p[0]+3e-5,p[1]],near);maxJump=Math.max(maxJump,Math.abs(n.along-d));near=n.along;}
console.log('out-and-back worst error',maxJump.toFixed(0),'m');assert(maxJump<120);
console.log(G.climbOf([100,103,101,104,120,118,90]));
const MM=[[[174.9303,-41.349],[174.9329,-41.3497],[174.9394,-41.3468],[174.9413,-41.3475],[174.9452,-41.3431],[174.948,-41.3419],[174.9553,-41.3419],[174.9606,-41.3403],[174.9731,-41.3403],[174.9742,-41.3415],[174.9772,-41.3407]],[[174.9766,-41.3406],[174.9805,-41.3381],[174.9802,-41.3362],[174.9926,-41.3322],[174.9958,-41.3295],[175.0036,-41.3263]],[[175.0086,-41.3279],[175.0085,-41.3299],[175.0039,-41.3356],[175.0024,-41.3451],[175.0079,-41.3468],[175.0143,-41.352]]];
const mm=G.stitch(MM),mc=G.cumulative(mm.line);console.log('Mt Matthews',(mm.len/1000).toFixed(1),'km, gaps',mm.gaps.map(g=>Math.round(G.dist(...g))),mm.line.at(-1),G.gapSpans(mm.line.slice().reverse(),G.cumulative(mm.line.slice().reverse()),mm.gaps));
assert(mm.gaps.length===1&&mm.line.at(-1)[0]===175.0143&&mm.side.length===0);
await build({entryPoints:['src/data.js'],outfile:'test/data.out.mjs',format:'esm',bundle:true});const D=await import('./data.out.mjs');
for(const [t,h] of [['4 hr 30 min walk from Kaitoke',4.5],['Nov-Apr: 7-8 hr | May-Oct: 9 hr',7],['11 - 12 hr return',11],['1 hr 30 min return',1.5],['2.5 hr one way',2.5],['40 min - 1 hr',.667],['3 - 3 hr 30 min return',3],['3-4 days',null],['30 min',.5],['7 hrs to Wainuiomata',7],[null,null],['Powell Hut: 5 – 6 hr return, Mount',5]]){const r=D.docHours(t);assert(h===null?r===null:Math.abs(r.h-h)<.01,t+' '+JSON.stringify(r));}
const P=D.popular(['Kepler Track: Carpark to Rainbow Reach','Kepler Track','Routeburn Track: Key Summit Track','Routeburn Track','Mt Holdsworth - Jumbo Circuit','East Holdsworth Track'].map(name=>({name})),'walk').map(t=>t.name);console.log(P);assert(P.includes('Kepler Track')&&P.length===4);
for(const step of [6,25,69])for(const L of [[...mm.line,...mm.line.slice(0,-1).reverse()],ring,lol.line,ob]){const c=G.cumulative(L);let near=null,w=0;for(let d=0;d<c.at(-1)-5;d+=step){const p=G.pointAt(L,c,d),n=G.nearest(L,c,[p[0]+(Math.random()-.5)*8e-5,p[1]+(Math.random()-.5)*8e-5],near);w=Math.max(w,Math.abs(n.along-d));near=n.along;}console.log('follow error',Math.round(w),'m of',Math.round(c.at(-1)));assert(w<120);}
console.log('ok');
