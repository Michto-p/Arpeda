'use strict';

// ════════════════════════════════════════════════════════════════
//  VOLUMES NF C 15-100 EN GÉOMÉTRIE RÉELLE (RA)
//  Au lieu d'un nuage de petits cubes, chaque volume est un solide :
//    baignoire / balnéo : V0 = la cuve, V1 = prisme au-dessus jusqu'à 2,25 m,
//                         V2 = 60 cm autour, aux coins arrondis (distance au rectangle)
//    douche italienne   : V0 = receveur (10 cm), V1 = cylindre de 1,20 m autour du pommeau,
//                         V2 = couronne jusqu'à 1,80 m
//  Les solides sont coupés aux faces intérieures des murs (pièce convexe).
//  Ce module ne dessine rien : il fabrique des maillages en coordonnées du plan (x, hauteur, y).
// ════════════════════════════════════════════════════════════════
const VZ_H = 2.25;
const VZ_TINT = {0:[1.00,0.30,0.30], 1:[1.00,0.58,0.12], 2:[0.25,0.55,1.00]};
const VZ_ALPHA = {0:0.34, 1:0.22, 2:0.15};
const VZ_EDGE = {0:[1.00,0.42,0.42,0.95], 1:[1.00,0.72,0.28,0.85], 2:[0.50,0.74,1.00,0.75]};

function vzArea(poly){ let a=0; for(let i=0;i<poly.length;i++){ const j=(i+1)%poly.length; a+=poly[i].x*poly[j].y-poly[j].x*poly[i].y; } return a/2; }

// Rectangle d'une emprise (tournée), élargi de m avec des coins arrondis de rayon m
function vzRoundRect(s, c, m){
  const hw=c.w/2, hd=c.d/2, cs=Math.cos(s.rot||0), sn=Math.sin(s.rot||0), out=[];
  const put=(lx,ly)=>out.push({x:s.x+lx*cs-ly*sn, y:s.y+lx*sn+ly*cs});
  if(m<=0.001){ put(-hw,-hd); put(hw,-hd); put(hw,hd); put(-hw,hd); return out; }
  const N=10, corners=[[hw,hd,0],[-hw,hd,Math.PI/2],[-hw,-hd,Math.PI],[hw,-hd,Math.PI*1.5]];
  for(const [cx,cy,a0] of corners) for(let i=0;i<=N;i++){ const a=a0+(i/N)*Math.PI/2; put(cx+m*Math.cos(a), cy+m*Math.sin(a)); }
  return out;
}
function vzCircle(cx, cy, r, n=64){
  const out=[]; for(let i=0;i<n;i++){ const a=i/n*Math.PI*2; out.push({x:cx+r*Math.cos(a), y:cy+r*Math.sin(a)}); }
  return out;
}

function vzIsConvex(poly){
  let sg=0;
  for(let i=0;i<poly.length;i++){
    const a=poly[i], b=poly[(i+1)%poly.length], c=poly[(i+2)%poly.length];
    const cr=(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
    if(Math.abs(cr)<1e-9) continue;
    const s=cr>0?1:-1; if(sg===0) sg=s; else if(s!==sg) return false;
  }
  return true;
}

// Sutherland–Hodgman : poly coupé par un polygone convexe (clip)
function vzClip(poly, clip){
  if(!clip) return poly;
  const sg=vzArea(clip)>=0?1:-1;
  let out=poly;
  for(let i=0;i<clip.length && out.length;i++){
    const a=clip[i], b=clip[(i+1)%clip.length], inp=out; out=[];
    const inside=p=>sg*((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))>=-1e-9;
    const cross=(p,q)=>{
      const dx=q.x-p.x, dy=q.y-p.y, ex=b.x-a.x, ey=b.y-a.y, den=dx*ey-dy*ex;
      if(Math.abs(den)<1e-12) return {x:p.x,y:p.y};
      const t=((a.x-p.x)*ey-(a.y-p.y)*ex)/den; return {x:p.x+dx*t, y:p.y+dy*t};
    };
    for(let j=0;j<inp.length;j++){
      const cur=inp[j], prev=inp[(j+inp.length-1)%inp.length], ci=inside(cur), pi=inside(prev);
      if(ci){ if(!pi) out.push(cross(prev,cur)); out.push(cur); } else if(pi) out.push(cross(prev,cur));
    }
  }
  return out;
}

// Contour intérieur de la pièce (faces des murs), seulement s'il est convexe
function vzRoom(){
  const w=SC.walls.find(x=>x.closed && x.pts.length>=3); if(!w) return null;
  const ring=(typeof stInnerRing==='function') ? stInnerRing(w) : w.pts;
  return vzIsConvex(ring) ? ring : null;
}

// Prisme : parois verticales (normales vers l'extérieur) + couvercle ; sommets [x,y,z, r,g,b, nx,ny,nz]
function vzExtrude(poly, y0, y1){
  if(poly.length<3 || y1<=y0+1e-4) return null;
  const sg=vzArea(poly)>=0?1:-1, v=[], idx=[];
  const push=(x,y,z,nx,ny,nz)=>{ v.push(x,y,z,1,1,1,nx,ny,nz); return v.length/9-1; };
  for(let i=0;i<poly.length;i++){
    const a=poly[i], b=poly[(i+1)%poly.length], dx=b.x-a.x, dz=b.y-a.y, l=Math.hypot(dx,dz)||1;
    const nx=sg*dz/l, nz=-sg*dx/l;
    const k=push(a.x,y0,a.y,nx,0,nz); push(b.x,y0,b.y,nx,0,nz); push(b.x,y1,b.y,nx,0,nz); push(a.x,y1,a.y,nx,0,nz);
    idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  let cx=0,cz=0; for(const p of poly){ cx+=p.x; cz+=p.y; } cx/=poly.length; cz/=poly.length;
  const c0=push(cx,y1,cz,0,1,0), first=v.length/9;
  for(const p of poly) push(p.x,y1,p.y,0,1,0);
  for(let i=0;i<poly.length;i++) idx.push(c0, first+i, first+(i+1)%poly.length);
  return {v, i:idx};
}

// Arêtes (boucles haute et basse) : paires de points
function vzLoops(poly, y0, y1){
  const l=[];
  for(let i=0;i<poly.length;i++){ const a=poly[i], b=poly[(i+1)%poly.length];
    l.push(a.x,y0,a.y,b.x,y0,b.y, a.x,y1,a.y,b.x,y1,b.y); }
  return l;
}

// Construit les volumes : parts triées V2 → V1 → V0 (dessin des plus larges aux plus internes)
function vzBuild(){
  const room=vzRoom(), parts=[], labels=[];
  const rc = room ? room.reduce((a,p)=>({x:a.x+p.x/room.length,y:a.y+p.y/room.length}),{x:0,y:0}) : null;
  const add=(zone, poly, y0, y1)=>{
    const clipped=vzClip(poly, room); if(clipped.length<3) return;
    const mesh=vzExtrude(clipped,y0,y1); if(!mesh) return;
    parts.push({zone, mesh, edges:vzLoops(clipped,y0,y1)});
  };
  const towardRoom=(from, dist, fallbackAng)=>{          // point à dist de from, en direction du centre de la pièce
    let dx=rc?rc.x-from.x:Math.cos(fallbackAng), dy=rc?rc.y-from.y:Math.sin(fallbackAng); const l=Math.hypot(dx,dy)||1;
    return {x:from.x+dx/l*dist, y:from.y+dy/l*dist};
  };
  for(const s of SC.sanitaires){
    const c=CAT_SAN[s.type]; if(!c||!c.genZone) continue;
    if(s.type==='douche_it'){
      const pp=pommeauPos(s);
      add(2, vzCircle(pp.x,pp.y,1.8), 0, VZ_H);
      add(1, vzCircle(pp.x,pp.y,1.2), 0, VZ_H);
      add(0, vzRoundRect(s,c,0), 0, 0.10);
      const l1=towardRoom(pp,1.0,0), l2=towardRoom(pp,1.55,0);
      labels.push({zone:0,text:'V0',x:s.x,y:s.y,h:0.14},{zone:1,text:'V1 · 1,20 m',x:l1.x,y:l1.y,h:1.5},{zone:2,text:'V2 · +60 cm',x:l2.x,y:l2.y,h:1.0});
    } else {
      const h=sanH(s);
      add(2, vzRoundRect(s,c,0.60), 0, VZ_H);
      add(1, vzRoundRect(s,c,0), h, VZ_H);
      add(0, vzRoundRect(s,c,0), 0, h);
      const cs=Math.cos(s.rot||0), sn=Math.sin(s.rot||0);
      // face de la cuve la plus proche du centre de la pièce : emplacement de l'étiquette V2
      const cand=[[0,c.d/2+0.38],[0,-c.d/2-0.38],[c.w/2+0.38,0],[-c.w/2-0.38,0]].map(([lx,ly])=>({x:s.x+lx*cs-ly*sn,y:s.y+lx*sn+ly*cs}));
      const l2=rc ? cand.sort((a,b)=>Math.hypot(a.x-rc.x,a.y-rc.y)-Math.hypot(b.x-rc.x,b.y-rc.y))[0] : cand[0];
      const at=(lx,ly)=>({x:s.x+lx*cs-ly*sn, y:s.y+lx*sn+ly*cs}), a0=at(-c.w*0.27,0), a1=at(c.w*0.27,0);   // étiquettes écartées le long de la cuve
      labels.push({zone:0,text:'V0',x:a0.x,y:a0.y,h:h+0.06},{zone:1,text:'V1 · 2,25 m',x:a1.x,y:a1.y,h:1.45},{zone:2,text:'V2 · +60 cm',x:l2.x,y:l2.y,h:1.0});
    }
  }
  parts.sort((a,b)=>b.zone-a.zone);
  return {parts, labels};
}
