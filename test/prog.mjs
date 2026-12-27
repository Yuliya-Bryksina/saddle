const G=await import('./geo.out.mjs');import {TAC} from './fix.mjs';
const L=TAC[1],ob=[...L,...L.slice(0,-1).reverse()],c=G.cumulative(ob);let near=null,k=0;
for(let d=0;d<=c.at(-1);d+=40){const p=G.pointAt(ob,c,d);const n=G.nearest(ob,c,[p[0]+3e-5,p[1]],near);if(Math.abs(n.along-d)>150&&k++<6)console.log('d',d,'along',n.along|0,'off',n.off|0,'near',near|0);near=n.along;}
