'use strict';
/* =============================================================================
   ДОСКА: нарисованная задача оживает

   Рисуете от руки — доска узнаёт фигуру и строит из неё модель механики:
     · круг                         → шар;
     · прямоугольник                → брусок;
     · треугольник                  → клин (наклонная плоскость, неподвижна);
     · прямая на пустом месте       → опора: пол, стена, горка;
     · зигзаг                       → пружина между тем, что у её концов;
     · прямая от тела в пустоту     → вектор в этой точке (g, a, F, v, E);
     · прямая от тела к телу/опоре  → связь: нить, пружина или жёсткая тяга;
     · маленький круг на опоре      → блок, через него перекидывается нить;
     · мелкие штрихи рядом с телом  → рукописная подпись (если доска знает
                                      ваш почерк — «Почерк» в меню).
   После фигуры всплывает подпись: «m = 2 кг», «F = 20 Н», «F = 2t Н»,
   «q = 5 мкКл», «k = 50 Н/м», «μ = 0,3». Род величины — по единице или букве.

   Физика — твёрдые тела на плоскости (шар, брусок, стержень), опоры и клинья
   неподвижны. Касания — последовательными импульсами с трением по Кулону,
   связи — импульсами (шарнир, тяга, нерастяжимая нить, нить через блок),
   пружины и сопротивление воздуха — силами. Шаг 1/480 с. Во время движения
   рисуются настоящие силы: тяжесть, реакции опор, трение, натяжение — с
   числами; у выбранного тела рядом графики и баланс энергии.

   Координаты — метры, ось y вверх. Лист двигается и масштабируется: двумя
   пальцами, колесом мыши или инструментом «Рука».
   ============================================================================= */
const BOARD={objs:[], undo:[], redo:[], tool:'pen', run:false, t:0, snap:null, mu:0.3, e:0.25,
  view:{ox:0,oy:0,ppm:80}, opts:{forces:true,trail:false,strobe:false,graph:true,hideNums:false,chalk:false,left:false},
  sel:[], focus:null, hist:[], pred:null, trails:{}, strobe:[], raf:0, ink:null, penSeen:false, name:'Моя доска', scene:null};
let bdW=800,bdH=600, bdId=1;
const BD_G=9.8, BD_K=8.988e9;

function boardOpen(){ const b=document.getElementById('board'); return !!b&&!b.classList.contains('hidden'); }
const bdCss=n=>{ if(BOARD.opts.chalk){ const ch={'--canvas':'#20372b','--panel':'#2a4535','--ink':'#f2f0e6','--ink-2':'#dcd9cc','--ink-3':'#a9b8a9','--line':'#3b5a48'}; if(ch[n]) return ch[n]; }
  return getComputedStyle(document.documentElement).getPropertyValue(n).trim()||'#888'; };
const bdNum=x=>BOARD.opts.hideNums?'?':String(+(+x).toFixed(3)).replace('.',',');
const bdNum2=x=>BOARD.opts.hideNums?'?':(Math.abs(x)>=100?String(Math.round(x)):String(+(+x).toFixed(2))).replace('.',',');

/* ---------------- вид: метры ↔ экран ---------------- */
const bdS=(x,y)=>{ const v=BOARD.view; return [x*v.ppm+v.ox, bdH-y*v.ppm+v.oy]; };
const bdM=(px,py)=>{ const v=BOARD.view; return [(px-v.ox)/v.ppm,(bdH-py+v.oy)/v.ppm]; };
const bdPx=()=>1/BOARD.view.ppm;          // метров в пикселе

/* ---------------- геометрия тел ---------------- */
const isBody=o=>o&&(o.type==='ball'||o.type==='rod'||o.type==='box');
function bdW2L(o,x,y){ const c=Math.cos(o.th||0), s=Math.sin(o.th||0), dx=x-o.x, dy=y-o.y; return [dx*c+dy*s,-dx*s+dy*c]; }
function bdL2W(o,lx,ly){ const c=Math.cos(o.th||0), s=Math.sin(o.th||0); return [o.x+c*lx-s*ly, o.y+s*lx+c*ly]; }
function bdInertia(o){ if(o.type==='ball') return 0.5*o.m*o.r*o.r; if(o.type==='rod') return o.m*o.L*o.L/12; return o.m*(o.bw*o.bw+o.bh*o.bh)/12; }
function bdRodEnds(o){ const c=Math.cos(o.th), s=Math.sin(o.th), h=o.L/2; return [o.x-c*h,o.y-s*h,o.x+c*h,o.y+s*h]; }
function bdBoxPts(o){ const hw=o.bw/2, hh=o.bh/2; return [[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]].map(p=>bdL2W(o,p[0],p[1])); }
function bdSegDist(px,py,x1,y1,x2,y2){
  const dx=x2-x1, dy=y2-y1, L2=dx*dx+dy*dy||1e-12; let t=((px-x1)*dx+(py-y1)*dy)/L2; t=Math.max(0,Math.min(1,t));
  const qx=x1+t*dx, qy=y1+t*dy; return {d:Math.hypot(px-qx,py-qy),t,qx,qy};
}
function bdDistTo(o,x,y){
  if(o.type==='ball') return Math.max(0,Math.hypot(x-o.x,y-o.y)-o.r);
  if(o.type==='rod'){ const e=bdRodEnds(o); return bdSegDist(x,y,e[0],e[1],e[2],e[3]).d; }
  if(o.type==='box'){ const l=bdW2L(o,x,y), dx=Math.max(0,Math.abs(l[0])-o.bw/2), dy=Math.max(0,Math.abs(l[1])-o.bh/2); return Math.hypot(dx,dy); }
  if(o.type==='line'||o.type==='el') return bdSegDist(x,y,o.x1,o.y1,o.x2,o.y2).d;
  if(o.type==='pulley') return Math.max(0,Math.hypot(x-o.x,y-o.y)-o.r);
  if(o.type==='vec'){ const h=bdVecPts(o); return h?bdSegDist(x,y,h[0],h[1],h[2],h[3]).d:1e9; }
  if(o.type==='link'){ const a=bdEnd(o.a), b=bdEnd(o.b); if(!a||!b) return 1e9; if(o.via!=null){ const p=BOARD.objs.find(q=>q.id===o.via); if(p) return Math.min(bdSegDist(x,y,a[0],a[1],p.x,p.y).d,bdSegDist(x,y,b[0],b[1],p.x,p.y).d); } return bdSegDist(x,y,a[0],a[1],b[0],b[1]).d; }
  if(o.type==='pin') { const p=bdEnd(o.a); return p?Math.hypot(x-p[0],y-p[1]):1e9; }
  if(o.type==='ink') return Math.min(...o.pts.map(p=>Math.hypot(p[0]-x,p[1]-y)));
  return 1e9;
}
function bdBodyAt(x,y,pad){ pad=pad||0.12; let best=null,bd=1e9; for(const o of BOARD.objs){ if(!isBody(o)) continue; const d=bdDistTo(o,x,y); if(d<pad&&d<bd){ bd=d; best=o; } } return best; }
function bdAnyAt(x,y,pad,skipInk){
  pad=pad||0.12; const b=bdBodyAt(x,y,pad*0.8); if(b) return b;
  let best=null,bd=1e9;
  for(const o of BOARD.objs){ if(isBody(o)||(skipInk&&o.type==='ink')) continue; const d=bdDistTo(o,x,y); if(d<pad&&d<bd){ bd=d; best=o; } }
  return best;
}
/* конец связи или вектора: {on, lx, ly} — точка тела, {x, y} — точка мира */
function bdEnd(e){ if(!e) return null; if(e.on!=null){ const o=BOARD.objs.find(q=>q.id===e.on); return o?bdL2W(o,e.lx||0,e.ly||0):null; } return [e.x,e.y]; }
function bdEndAt(x,y){
  const b=bdBodyAt(x,y,0.15); if(b){ const l=bdW2L(b,x,y);
    // точку держим внутри тела: на шаре — центр, на стержне — на оси
    if(b.type==='ball') return {on:b.id,lx:0,ly:0};
    if(b.type==='rod') return {on:b.id,lx:Math.max(-b.L/2,Math.min(b.L/2,l[0])),ly:0};
    return {on:b.id,lx:Math.max(-b.bw/2,Math.min(b.bw/2,l[0])),ly:Math.max(-b.bh/2,Math.min(b.bh/2,l[1]))}; }
  return null;
}
function bdVecPts(v){ const a=v.on!=null?bdEnd({on:v.on,lx:v.lx,ly:v.ly}):[v.x,v.y]; return a?[a[0],a[1],a[0]+v.dx,a[1]+v.dy]:null; }

/* ---------------- подписи ----------------
   «F = 20 Н», «F=2t Н», «F = 5 + 2t», «g=9,8 м/с²», «m 500 г», «q = 3 мкКл»,
   «E = 2000 В/м», «k = 50 Н/м», «μ = 0,3», «2 кг». */
function bdParse(txt){
  let s=String(txt||'').trim().replace(/\s+/g,' ').replace(/·/g,'*').replace(/−/g,'-'); if(!s) return null;
  const m=s.match(/^([A-Za-zА-Яа-яμαβγωθε][A-Za-z_₀-₉0-9]*)?\s*(?:=|:)?\s*(-?\d+(?:[.,]\d+)?)?\s*(?:([+-])?\s*(\d+(?:[.,]\d+)?)?\s*\*?\s*t)?\s*(.*)$/);
  if(!m) return null;
  const sym=m[1]||'', n=x=>parseFloat(String(x).replace(',','.'));
  let val=m[2]!=null?n(m[2]):NaN, rate=0;
  const hasT=/t\s*($|[^a-zа-я])/i.test(s.replace(/^[A-Za-zА-Яа-я]+\s*=?/,'').replace(/[A-Za-zА-Яа-я/²]+\s*$/,'') )&&/\dt|\+\s*t|\*\s*t|\d\s+t/.test(s);
  if(hasT){ if(m[4]!=null){ rate=n(m[4])*(m[3]==='-'?-1:1); if(!isFinite(val)) val=0; } else if(isFinite(val)){ rate=val; val=0; } }
  if(!isFinite(val)) return null;
  let unit=(m[5]||'').replace(/[\[\]]/g,'').trim().toLowerCase(), kind=null;
  if(/^м\/с(\^?2|²)$|^m\/s(\^?2|²)$/.test(unit)) kind='acc';
  else if(/^м\/с$|^m\/s$/.test(unit)) kind='vel';
  else if(/^н\/м$|^n\/m$/.test(unit)) kind='stiff';
  else if(/^в\/м$|^v\/m$|^н\/кл$/.test(unit)) kind='field';
  else if(/^(кл|мкл|мккл|нкл|c|μc|uc)$/.test(unit)){ kind='charge'; if(/мк|μ|u/.test(unit)) val*=1e-6; else if(/^н/.test(unit)) val*=1e-9; else if(/^мкл$/.test(unit)) val*=1e-3; }
  else if(/^(н|кн|n|kn)$/.test(unit)){ kind='force'; if(/^к|^k/.test(unit)){ val*=1000; rate*=1000; } }
  else if(/^(кг|г|kg)$/.test(unit)){ kind='mass'; if(unit==='г') val/=1000; }
  else if(/^(м|m)$/.test(unit)) kind='len';
  if(!kind){ const L=sym.replace(/[_₀-₉0-9]/g,'');
    if(/^(g|a|w)$/i.test(L)) kind='acc'; else if(/^(F|T|N|P|Q|R)$/.test(L)) kind='force';
    else if(/^(v|u)$/i.test(L)) kind='vel'; else if(/^(m|M)$/.test(L)) kind='mass';
    else if(/^q$/i.test(L)){ kind='charge'; val*=1e-6; } else if(/^E$/.test(L)) kind='field';
    else if(/^k$/.test(L)) kind='stiff'; else if(/^(μ|mu|f)$/i.test(L)) kind='mu'; else if(/^(L|l)$/.test(L)) kind='len'; }
  if(!kind&&!sym&&!unit) kind='mass';
  return kind?{sym:sym||({acc:'a',vel:'v',force:'F',mass:'m',charge:'q',field:'E',stiff:'k',mu:'μ',len:'L'}[kind]),val,rate,kind,unit}:null;
}
const BD_UNIT={acc:'м/с²',vel:'м/с',force:'Н',mass:'кг',charge:'мкКл',field:'В/м',stiff:'Н/м',mu:'',len:'м'};
function bdLabelText(l){
  if(!l) return 'подпишите';
  const v=l.kind==='charge'?l.val*1e6:l.val;
  const core=l.rate?(v?`${bdNum(v)} + ${bdNum(l.rate)}t`:`${bdNum(l.rate)}t`):bdNum(v);
  return `${l.sym} = ${core}${BD_UNIT[l.kind]?' '+BD_UNIT[l.kind]:''}`;
}

/* ---------------- распознавание штриха ---------------- */
function bdPathLen(pts){ let L=0; for(let i=1;i<pts.length;i++) L+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]); return L; }
function bdSimplify(pts,eps){            // Дуглас — Пейкер
  if(pts.length<3) return pts.slice();
  const a=pts[0], b=pts[pts.length-1]; let iMax=0, dMax=0;
  for(let i=1;i<pts.length-1;i++){ const d=bdSegDist(pts[i][0],pts[i][1],a[0],a[1],b[0],b[1]).d; if(d>dMax){ dMax=d; iMax=i; } }
  if(dMax>eps) return bdSimplify(pts.slice(0,iMax+1),eps).slice(0,-1).concat(bdSimplify(pts.slice(iMax),eps));
  return [a,b];
}
function bdRecognize(pts){
  if(pts.length<3) return {kind:'dot'};
  const len=bdPathLen(pts), a=pts[0], b=pts[pts.length-1], chord=Math.hypot(b[0]-a[0],b[1]-a[1]);
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const p of pts){ x0=Math.min(x0,p[0]); y0=Math.min(y0,p[1]); x1=Math.max(x1,p[0]); y1=Math.max(y1,p[1]); }
  const size=Math.max(x1-x0,y1-y0);
  if(len<12||size<8) return {kind:'dot'};
  if(chord>24){
    let dev=0; const ux=(b[0]-a[0])/chord, uy=(b[1]-a[1])/chord;
    for(const p of pts) dev=Math.max(dev,Math.abs((p[0]-a[0])*uy-(p[1]-a[1])*ux));
    if(dev<Math.max(7,0.07*chord)&&len<chord*1.25) return {kind:'line',a,b};
    // зигзаг: длинный путь при умеренном отклонении и частых поворотах вдоль хорды
    if(len>chord*1.45&&dev<0.45*chord){ let turns=0, prev=0;
      for(const p of pts){ const side=Math.sign((p[0]-a[0])*uy-(p[1]-a[1])*ux); if(side&&side!==prev){ turns++; prev=side; } }
      if(turns>=4) return {kind:'zigzag',a,b}; }
  }
  const closed=chord<Math.max(26,0.18*len);
  if(closed&&size>14){
    let cx=0,cy=0; for(const p of pts){ cx+=p[0]; cy+=p[1]; } cx/=pts.length; cy/=pts.length;
    const rs=pts.map(p=>Math.hypot(p[0]-cx,p[1]-cy)), r=rs.reduce((s,x)=>s+x,0)/rs.length, sd=Math.sqrt(rs.reduce((s,x)=>s+(x-r)*(x-r),0)/rs.length);
    // самый резкий поворот на 1/12 длины: у круга ~30°, у угла прямоугольника ~90°
    const N=48, rs2=[], step=len/N; let acc2=0, k2=1; rs2.push(pts[0]);
    for(let i=1;i<pts.length&&rs2.length<N;i++){ const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]); acc2+=d; while(acc2>=step*k2&&rs2.length<N){ const t=(step*k2-(acc2-d))/(d||1); rs2.push([pts[i-1][0]+t*(pts[i][0]-pts[i-1][0]),pts[i-1][1]+t*(pts[i][1]-pts[i-1][1])]); k2++; } }
    let maxTurn=0; const M=rs2.length;
    for(let i=0;i<M;i++){ const p0=rs2[(i-2+M)%M], p1=rs2[i], p2=rs2[(i+2)%M]; const a1=Math.atan2(p1[1]-p0[1],p1[0]-p0[0]), a2=Math.atan2(p2[1]-p1[1],p2[0]-p1[0]);
      let d=Math.abs(a2-a1); if(d>Math.PI) d=2*Math.PI-d; maxTurn=Math.max(maxTurn,d); }
    if(maxTurn<0.95&&sd/r<0.25) return {kind:'circle',cx,cy,r};
    const poly=bdSimplify(pts.concat([pts[0]]),Math.max(6,0.05*len));
    const corners=poly.length-1;
    if(corners===3) return {kind:'tri',pts:poly.slice(0,3)};
    if(corners===4||corners===5){
      // брусок: главные оси по разбросу точек
      let sxx=0,syy=0,sxy=0; for(const p of pts){ const dx=p[0]-cx, dy=p[1]-cy; sxx+=dx*dx; syy+=dy*dy; sxy+=dx*dy; }
      let ang=0.5*Math.atan2(2*sxy,sxx-syy); const c=Math.cos(ang), s=Math.sin(ang); let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;
      for(const p of pts){ const u=(p[0]-cx)*c+(p[1]-cy)*s, w=-(p[0]-cx)*s+(p[1]-cy)*c; a0=Math.min(a0,u); a1=Math.max(a1,u); b0=Math.min(b0,w); b1=Math.max(b1,w); }
      // почти ровный — ставим ровно
      const deg=ang*180/Math.PI, k=Math.round(deg/90)*90; if(Math.abs(deg-k)<8) ang=k*Math.PI/180;
      return {kind:'rect',cx:cx+((a0+a1)/2)*Math.cos(ang)-((b0+b1)/2)*Math.sin(ang),cy:cy+((a0+a1)/2)*Math.sin(ang)+((b0+b1)/2)*Math.cos(ang),w:a1-a0,h:b1-b0,ang};
    }
    if(sd/r<0.22) return {kind:'circle',cx,cy,r};
  }
  return {kind:'ink'};
}

/* ---------------- почерк: распознаватель $P по вашим образцам ---------------- */
const BD_GLYPHS=['0','1','2','3','4','5','6','7','8','9',',','=','m','g','F','v','a','q','E','k','μ','t','+'];
function bdCloud(strokes){
  let pts=[]; strokes.forEach((s,i)=>s.forEach(p=>pts.push([p[0],p[1],i])));
  if(pts.length<2) return null;
  const N=32, L=bdPathLen(pts.map(p=>[p[0],p[1]]))||1, I=L/(N-1), out=[pts[0].slice()]; let D=0;
  for(let i=1;i<pts.length;i++){ if(pts[i][2]!==pts[i-1][2]) continue; const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    if(D+d>=I&&d>0){ const t=(I-D)/d, q=[pts[i-1][0]+t*(pts[i][0]-pts[i-1][0]),pts[i-1][1]+t*(pts[i][1]-pts[i-1][1]),pts[i][2]]; out.push(q); pts.splice(i,0,q); D=0; } else D+=d; }
  while(out.length<N) out.push(pts[pts.length-1].slice());
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const p of out){ x0=Math.min(x0,p[0]); y0=Math.min(y0,p[1]); x1=Math.max(x1,p[0]); y1=Math.max(y1,p[1]); }
  const sc=Math.max(x1-x0,y1-y0)||1, cx=out.reduce((s,p)=>s+p[0],0)/out.length, cy=out.reduce((s,p)=>s+p[1],0)/out.length;
  const ar=(x1-x0)/((y1-y0)||1);
  return {p:out.slice(0,N).map(p=>[(p[0]-cx)/sc,(p[1]-cy)/sc]),ar};
}
function bdCloudDist(a,b){
  const n=a.length, step=Math.max(1,Math.floor(Math.sqrt(n))); let best=1e9;
  const one=(A,B,s)=>{ const used=new Array(n).fill(false); let sum=0, i=s;
    do{ let mi=-1, md=1e9; for(let j=0;j<n;j++){ if(used[j]) continue; const d=Math.hypot(A[i][0]-B[j][0],A[i][1]-B[j][1]); if(d<md){ md=d; mi=j; } }
      used[mi]=true; const w=1-((i-s+n)%n)/n; sum+=w*md; i=(i+1)%n; }while(i!==s); return sum; };
  for(let s=0;s<n;s+=step) best=Math.min(best,one(a,b,s),one(b,a,s));
  return best;
}
function bdGlyphs(){ return LS.get('bdGlyphs',{})||{}; }
function bdRecognizeGlyph(strokes){
  const c=bdCloud(strokes); if(!c) return null; const G=bdGlyphs(); let best=null, bd=1e9;
  for(const sym of Object.keys(G)) for(const t of G[sym]){ const d=bdCloudDist(c.p,t.p)+0.6*Math.abs(Math.log((c.ar+0.05)/(t.ar+0.05))); if(d<bd){ bd=d; best=sym; } }
  return bd<9?best:null;
}
/* слово из штрихов: делим на буквы по просветам по горизонтали */
function bdReadWord(strokes){
  const box=s=>{ let x0=1e9,x1=-1e9; for(const p of s){ x0=Math.min(x0,p[0]); x1=Math.max(x1,p[0]); } return [x0,x1]; };
  const items=strokes.map(s=>({s,b:box(s)})).sort((a,b)=>a.b[0]-b.b[0]), groups=[];
  for(const it of items){ const g=groups[groups.length-1];
    if(g&&it.b[0]<g.b[1]-0.25*Math.min(it.b[1]-it.b[0],g.b[1]-g.b[0])){ g.s.push(it.s); g.b[1]=Math.max(g.b[1],it.b[1]); } else groups.push({s:[it.s],b:it.b.slice()}); }
  let txt=''; for(const g of groups){ const ch=bdRecognizeGlyph(g.s); if(!ch) return null; txt+=ch; }
  return txt;
}

/* ---------------- построение и правка ---------------- */
function bdNewId(){ bdId=Math.max(bdId,...BOARD.objs.map(o=>(o.id||0)+1),1); return bdId++; }
function bdPush(){ BOARD.undo.push(JSON.stringify({objs:BOARD.objs})); if(BOARD.undo.length>80) BOARD.undo.shift(); BOARD.redo=[]; }
function bdUndo(){ bdStop(); const u=BOARD.undo.pop(); if(!u) return; BOARD.redo.push(JSON.stringify({objs:BOARD.objs})); BOARD.objs=JSON.parse(u).objs; BOARD.snap=null; BOARD.sel=[]; bdSave(); }
function bdRedo(){ bdStop(); const r=BOARD.redo.pop(); if(!r) return; BOARD.undo.push(JSON.stringify({objs:BOARD.objs})); BOARD.objs=JSON.parse(r).objs; BOARD.snap=null; bdSave(); }
function bdSave(){ try{ const all=LS.get('boards',{})||{}; all[BOARD.name]={objs:BOARD.snap?BOARD.snap.objs:BOARD.objs,mu:BOARD.mu,view:BOARD.view,t:Date.now()}; LS.set('boards',all); LS.set('boardCur',BOARD.name);
  LS.set('board',{objs:BOARD.snap?BOARD.snap.objs:BOARD.objs,mu:BOARD.mu}); }catch(_){} }
function bdLoad(data){ BOARD.objs=(data&&Array.isArray(data.objs))?JSON.parse(JSON.stringify(data.objs)):[]; if(data&&data.mu!=null) BOARD.mu=data.mu; if(data&&data.view) BOARD.view=Object.assign({ox:0,oy:0,ppm:80},data.view);
  bdUpgrade(); BOARD.snap=null; BOARD.t=0; BOARD.sel=[]; BOARD.hist=[]; BOARD.trails={}; BOARD.strobe=[]; BOARD.pred=null; BOARD.scene=data&&data.scene||null; }
/* доски, нарисованные 12.5: стержень с осью → шарнир, вектор с u → точка тела */
function bdUpgrade(){
  for(const o of BOARD.objs.slice()){
    if(o.type==='vec'&&o.u!=null&&o.lx==null){ o.lx=o.u; o.ly=0; delete o.u; }
    if(o.type==='vec'&&o.on!=null&&o.lx==null){ o.lx=0; o.ly=0; }
    if(o.type==='rod'&&o.pivot&&o.pivot!=='none'){ const l=bdW2L(o,o.px,o.py); BOARD.objs.push({id:bdNewId(),type:'pin',a:{on:o.id,lx:l[0],ly:0},x:o.px,y:o.py}); delete o.pivot; }
    if(o.type==='vec'&&o.label&&o.label.rate==null) o.label.rate=0;
    if(isBody(o)){ o.vx=o.vx||0; o.vy=o.vy||0; o.w=o.w||0; o.th=o.th||0; }
  }
}
/* концы линий цепляются к соседним концам, опорам и блокам; угол — к кратному 15° */
function bdSnapPt(x,y,skip){
  const r=14*bdPx(); let best=null, bd=r;
  for(const o of BOARD.objs){ if(o===skip) continue;
    const cand=o.type==='line'?[[o.x1,o.y1],[o.x2,o.y2]]:o.type==='pulley'?[[o.x,o.y]]:o.type==='pin'?[bdEnd(o.a)]:o.type==='rod'?(()=>{ const e=bdRodEnds(o); return [[e[0],e[1]],[e[2],e[3]]]; })():[];
    for(const p of cand){ if(!p) continue; const d=Math.hypot(p[0]-x,p[1]-y); if(d<bd){ bd=d; best=p; } } }
  return best?[best[0],best[1]]:[x,y];
}
function bdSnapAngle(x1,y1,x2,y2){
  const L=Math.hypot(x2-x1,y2-y1), a=Math.atan2(y2-y1,x2-x1), st=Math.PI/12, k=Math.round(a/st)*st;
  return Math.abs(a-k)<0.06?[x1+L*Math.cos(k),y1+L*Math.sin(k)]:[x2,y2];
}
function bdBodyCount(){ return BOARD.objs.filter(isBody).length; }

function bdStroke(pts,pres){
  if(BOARD.tool==='predict'){ BOARD.pred=pts.map(p=>bdM(p[0],p[1])); bdHint('Предсказание нарисовано. Нажмите «Оживить» — и сравните с тем, что получится'); bdSetTool('pen'); return; }
  const g=bdRecognize(pts);
  if(g.kind==='dot'){ const [x,y]=bdM(pts[0][0],pts[0][1]); const o=bdAnyAt(x,y,16*bdPx(),true); if(o) bdEdit(o); else bdWrite(pts,pres); return; }
  // мелкие каракули рядом с фигурой — возможно, подпись от руки
  if(g.kind==='ink'||(g.kind==='line'&&bdPathLen(pts)<40)||(g.kind==='circle'&&g.r<11)){ bdWrite(pts,pres); return; }
  bdPush(); BOARD.snap=null; BOARD.t=0;
  if(g.kind==='circle'){
    const [x,y]=bdM(g.cx,g.cy), r=g.r*bdPx();
    // маленький круг на опоре или рядом с её концом — блок
    const near=BOARD.objs.find(o=>o.type==='line'&&bdSegDist(x,y,o.x1,o.y1,o.x2,o.y2).d<r+0.1);
    if(near&&r<0.45){ const p={id:bdNewId(),type:'pulley',x,y,r}; BOARD.objs.push(p); bdEdit(p,true); }
    else { const o={id:bdNewId(),type:'ball',x,y,th:0,r,m:1,vx:0,vy:0,w:0}; BOARD.objs.push(o); bdEdit(o,true); }
  } else if(g.kind==='rect'){
    const [x,y]=bdM(g.cx,g.cy), o={id:bdNewId(),type:'box',x,y,th:-g.ang,bw:Math.max(0.12,g.w*bdPx()),bh:Math.max(0.12,g.h*bdPx()),m:1,vx:0,vy:0,w:0};
    BOARD.objs.push(o); bdEdit(o,true);
  } else if(g.kind==='tri'){
    const P=g.pts.map(p=>bdM(p[0],p[1])); for(let i=0;i<3;i++){ const a=P[i], b=P[(i+1)%3]; BOARD.objs.push({id:bdNewId(),type:'line',x1:a[0],y1:a[1],x2:b[0],y2:b[1],wedge:true}); }
    bdToast(`Клин: наклон ${bdWedgeAngle(P)}°`);
  } else if(g.kind==='zigzag'){
    const A=bdM(g.a[0],g.a[1]), B=bdM(g.b[0],g.b[1]);
    const ea=bdEndAt(A[0],A[1])||{x:bdSnapPt(A[0],A[1])[0],y:bdSnapPt(A[0],A[1])[1]}, eb=bdEndAt(B[0],B[1])||{x:bdSnapPt(B[0],B[1])[0],y:bdSnapPt(B[0],B[1])[1]};
    const L=Math.hypot(B[0]-A[0],B[1]-A[1]), o={id:bdNewId(),type:'link',kind:'spring',a:ea,b:eb,k:50,L0:L};
    BOARD.objs.push(o); bdEdit(o,true);
  } else if(g.kind==='line'){
    let A=bdM(g.a[0],g.a[1]), B=bdM(g.b[0],g.b[1]);
    const host=bdBodyAt(A[0],A[1],14*bdPx());
    if(host){
      const tgtBody=bdBodyAt(B[0],B[1],14*bdPx()), tgtPulley=BOARD.objs.find(o=>o.type==='pulley'&&Math.hypot(o.x-B[0],o.y-B[1])<o.r+0.15),
            tgtLine=BOARD.objs.find(o=>o.type==='line'&&bdSegDist(B[0],B[1],o.x1,o.y1,o.x2,o.y2).d<14*bdPx());
      const ea=bdEndAt(A[0],A[1]);
      if((tgtBody&&tgtBody!==host)||tgtPulley||tgtLine){
        const eb=tgtBody&&tgtBody!==host?bdEndAt(B[0],B[1]):tgtPulley?{pulley:tgtPulley.id}:{x:bdSnapPt(B[0],B[1])[0],y:bdSnapPt(B[0],B[1])[1]};
        if(eb.pulley!=null) bdRopeToPulley(ea,tgtPulley);
        else { const o={id:bdNewId(),type:'link',kind:'string',a:ea,b:eb,L:Math.hypot(B[0]-A[0],B[1]-A[1])}; BOARD.objs.push(o); bdEdit(o,true); }
      } else {
        const l=bdW2L(host,A[0],A[1]), lx=host.type==='ball'?0:host.type==='rod'?Math.max(-host.L/2,Math.min(host.L/2,l[0])):l[0], ly=host.type==='box'?l[1]:0;
        const v={id:bdNewId(),type:'vec',on:host.id,lx,ly,dx:B[0]-A[0],dy:B[1]-A[1],label:null};
        BOARD.objs.push(v); bdEdit(v,true);
      }
    } else {
      // от блока к телу — вторая половина нити через блок
      const fromPulley=BOARD.objs.find(o=>o.type==='pulley'&&Math.hypot(o.x-A[0],o.y-A[1])<o.r+0.15), toBody=bdBodyAt(B[0],B[1],14*bdPx());
      if(fromPulley&&toBody){ bdRopeToPulley(bdEndAt(B[0],B[1]),fromPulley); }
      else {
        A=bdSnapPt(A[0],A[1]); B=bdSnapPt(B[0],B[1]); B=bdSnapAngle(A[0],A[1],B[0],B[1]);
        const o={id:bdNewId(),type:'line',x1:A[0],y1:A[1],x2:B[0],y2:B[1]}; BOARD.objs.push(o); bdEdit(o,true);
      }
    }
  }
  bdSave();
}
function bdWedgeAngle(P){ let best=90; for(let i=0;i<3;i++){ const a=P[i], b=P[(i+1)%3], ang=Math.abs(Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI)%180, t=Math.min(ang,180-ang); if(t>2&&t<88) best=Math.min(best,Math.round(t)); } return best; }
/* длина нити через блок: от тел до точек схода с блока (полуокружность сверху не входит — она постоянна) */
function bdRopeLen(pa,pb,P){ const ta=[P.x+(pa[0]<P.x?-P.r:P.r),P.y], tb=[P.x+(pb[0]<P.x?-P.r:P.r),P.y]; return Math.hypot(ta[0]-pa[0],ta[1]-pa[1])+Math.hypot(tb[0]-pb[0],tb[1]-pb[1]); }
/* нить через блок: первая половина ждёт вторую, вторая их соединяет */
function bdRopeToPulley(end,p){
  const open=BOARD.objs.find(o=>o.type==='link'&&o.kind==='rope'&&o.via===p.id&&!o.b);
  if(open){ open.b=end; const A=bdEnd(open.a), B=bdEnd(end); open.L=bdRopeLen(A,B,p); bdToast('Нить через блок готова'); return; }
  BOARD.objs.push({id:bdNewId(),type:'link',kind:'rope',a:end,b:null,via:p.id,L:0}); bdToast('Теперь проведите нить от блока ко второму телу');
}

/* ---------------- рукописная подпись ---------------- */
let bdWriting={strokes:[],timer:0};
function bdWrite(pts,pres){
  const o={id:bdNewId(),type:'ink',pts:pts.map(p=>bdM(p[0],p[1])),color:BOARD.ink||null,wd:pres&&pres.length?1.2+3*pres.reduce((s,x)=>s+x,0)/pres.length:2.2};
  bdPush(); BOARD.objs.push(o); bdSave();
  if(Object.keys(bdGlyphs()).length<6) return;
  bdWriting.strokes.push({o,pts}); clearTimeout(bdWriting.timer);
  bdWriting.timer=setTimeout(bdReadPending,900);
}
function bdReadPending(){
  const items=bdWriting.strokes; bdWriting.strokes=[]; if(!items.length) return;
  const txt=bdReadWord(items.map(i=>i.pts)); if(!txt){ bdToast('Не разобрал почерк — подпишите в поле или добавьте образцы в «Почерк»'); return; }
  const lab=bdParse(txt.replace(/^([A-Za-zμ])(?=\d)/,'$1=')); if(!lab){ bdToast(`Прочитал «${txt}», но не понял, что это`); return; }
  // кому подпись: ближайшая фигура к центру надписи
  let cx=0,cy=0,n=0; for(const it of items) for(const p of it.o.pts){ cx+=p[0]; cy+=p[1]; n++; } cx/=n; cy/=n;
  let tgt=null, bd=1.6; for(const o of BOARD.objs){ if(o.type==='ink') continue; const d=bdDistTo(o,cx,cy); if(d<bd){ bd=d; tgt=o; } }
  if(!tgt){ bdToast(`Прочитал «${txt}», но рядом нет фигуры`); return; }
  if(bdApplyLabel(tgt,lab)){ BOARD.objs=BOARD.objs.filter(o=>!items.some(i=>i.o===o)); bdToast(`Подпись: ${bdLabelText(lab)}`); bdSave(); }
}
/* подпись к фигуре; возвращает текст ошибки или true */
function bdApplyLabel(o,p){
  if(o.type==='vec'){ if(p.kind==='mass'||p.kind==='mu'||p.kind==='stiff') return 'Это подписывается у тела или пружины, а не у стрелки'; o.label=p; return true; }
  if(isBody(o)){
    if(p.kind==='mass'){ if(p.val<=0) return 'Масса должна быть больше нуля'; o.m=p.val; return true; }
    if(p.kind==='charge'){ o.q=p.val; return true; }
    if(p.kind==='mu'){ o.mu=p.val; return true; }
    return 'Телу подпишите массу (m = 2 кг) или заряд (q = 5 мкКл). Силу и скорость рисуйте стрелкой от тела';
  }
  if(o.type==='line'){
    if(p.kind==='mu'){ o.mu=Math.max(0,p.val); return true; }
    if(p.kind==='mass'){ if(p.val<=0) return 'Масса должна быть больше нуля';
      const cx=(o.x1+o.x2)/2, cy=(o.y1+o.y2)/2, L=Math.hypot(o.x2-o.x1,o.y2-o.y1), th=Math.atan2(o.y2-o.y1,o.x2-o.x1);
      Object.assign(o,{type:'rod',x:cx,y:cy,L,th,m:p.val,vx:0,vy:0,w:0}); ['x1','y1','x2','y2','wedge'].forEach(k=>delete o[k]); return true; }
    return 'Опоре можно подписать трение μ = 0,3 или массу — тогда она станет стержнем';
  }
  if(o.type==='link'){
    if(p.kind==='stiff'){ o.kind='spring'; o.k=Math.max(0.1,p.val); if(o.L0==null) o.L0=o.L||1; return true; }
    if(p.kind==='len'){ if(o.kind==='spring') o.L0=p.val; else o.L=p.val; return true; }
    return 'Пружине подпишите жёсткость k = 50 Н/м или длину L = 1 м';
  }
  return 'Сюда подпись не нужна';
}

/* ---------------- окно подписи у фигуры ---------------- */
/* касание мимо окна подписи или меню закрывает их — и сразу срабатывает там, куда нажали */
document.addEventListener('pointerdown',e=>{ if(!boardOpen()||!e.target.closest) return;
  if(!e.target.closest('#bd-pop')) bdHidePop();
  if(!e.target.closest('#bd-menu-pop,#bd-menu,#bd-parts')) hideMenus(); },true);
/* окно подписи глушит нажатия первые 0,4 с: это второе касание двойного тапа, а не выбор */
document.addEventListener('click',e=>{ const p=e.target&&e.target.closest&&e.target.closest('#bd-pop'); if(e.isTrusted&&p&&p._openedAt&&performance.now()-p._openedAt<400){ e.stopPropagation(); e.preventDefault(); } },true);
function bdHidePop(){ const p=document.getElementById('bd-pop'); if(p) p.classList.add('hidden'); }
function bdEdit(o,fresh){
  if(o.type==='el'&&typeof bcEdit==='function'){ bcEdit(o); return; }
  const pop=document.getElementById('bd-pop'); if(!pop) return;
  BOARD.focus=isBody(o)?o.id:BOARD.focus;
  const chip=(t,extra)=>`<button class="bd-chip" data-c="${t}"${extra||''}>${t}</button>`;
  let head='', value='', chips=[], extra='', ph='';
  if(isBody(o)){
    head={ball:'Шар',rod:'Стержень',box:'Брусок'}[o.type]; value=fresh?'':`m = ${bdNum(o.m)} кг`; ph='m = 2 кг, q = 5 мкКл';
    chips=['m = 0,5 кг','m = 1 кг','m = 2 кг','m = 5 кг','m = 10 кг','q = 5 мкКл'];
    const pinned=BOARD.objs.find(q=>q.type==='pin'&&q.a&&q.a.on===o.id);
    extra=`<div class="bd-row"><span>Ось:</span>`+(o.type==='ball'?
      `<button class="bd-chip${pinned?' on':''}" data-pin="c">закрепить центр</button>`:
      `<button class="bd-chip" data-pin="c">в центре</button><button class="bd-chip" data-pin="a">на конце A</button><button class="bd-chip" data-pin="b">на конце B</button>`)+
      (pinned?'<button class="bd-chip" data-pin="none">убрать ось</button>':'')+`</div>`+
      `<div class="bd-row"><span>Сопротивление воздуха:</span>${[['0','нет'],['1','∝ v'],['2','∝ v²']].map(([k,t])=>`<button class="bd-chip${String(o.drag?o.drag.n:0)===k?' on':''}" data-drag="${k}">${t}</button>`).join('')}</div>`+
      `<div class="bd-row"><span>Удар:</span>${[['0','неупругий'],['0.5','средний'],['0.95','упругий']].map(([k,t])=>`<button class="bd-chip${String(o.e!=null?o.e:BOARD.e)===k?' on':''}" data-e="${k}">${t}</button>`).join('')}</div>`;
  } else if(o.type==='line'){
    head=o.wedge?'Клин':'Опора'; value=o.mu!=null?`μ = ${bdNum(o.mu)}`:''; ph='μ = 0,3 или m = 5 кг';
    chips=['μ = 0','μ = 0,2','μ = 0,5','m = 5 кг']; const ang=Math.abs(Math.atan2(o.y2-o.y1,o.x2-o.x1)*180/Math.PI)%180;
    extra=`<div class="bd-note">Неподвижна. Наклон ${Math.round(Math.min(ang,180-ang))}°, длина ${bdNum2(Math.hypot(o.x2-o.x1,o.y2-o.y1))} м, трение ${o.mu!=null?'своё':'как у всей доски'}. С массой станет стержнем.</div>`+
      `<div class="bd-row"><button class="bd-chip" data-field="1">это поле g = 9,8 м/с² для всех тел</button></div>`;
  } else if(o.type==='vec'){
    head=o.on==null?'Поле для всех тел':'Вектор'; value=o.label?bdLabelText(o.label):''; ph='F = 20 Н, g = 9,8 м/с², v = 3 м/с, F = 2t Н';
    chips=['g = 9,8 м/с²','a = 3 м/с²','F = 10 Н','F = 2t Н','v = 2 м/с','E = 1000 В/м'];
    const L=Math.hypot(o.dx,o.dy); extra=`<div class="bd-note">Направление — как нарисовано (${Math.round(Math.atan2(o.dy,o.dx)*180/Math.PI)}° к горизонту). Длина стрелки на расчёт не влияет.</div>`; void L;
  } else if(o.type==='link'){
    head={spring:'Пружина',string:'Нить',rope:'Нить через блок',bar:'Жёсткая тяга'}[o.kind]; value=o.kind==='spring'?`k = ${bdNum(o.k)} Н/м`:''; ph='k = 50 Н/м, L = 1 м';
    chips=o.kind==='spring'?['k = 10 Н/м','k = 50 Н/м','k = 200 Н/м']:['L = 1 м','L = 2 м'];
    extra=o.kind==='rope'?'':`<div class="bd-row"><span>Это:</span>${[['string','нить'],['spring','пружина'],['bar','тяга']].map(([k,t])=>`<button class="bd-chip${o.kind===k?' on':''}" data-lk="${k}">${t}</button>`).join('')}${o.a&&o.a.on!=null?'<button class="bd-chip" data-asvec="1">это вектор</button>':''}</div>`;
  } else if(o.type==='pulley'){ head='Блок'; extra='<div class="bd-note">Проведите нить от тела к блоку, потом от блока ко второму телу — получится машина Атвуда.</div><div class="bd-row"><button class="bd-chip" data-ball="1">это не блок, а шар</button></div>'; }
  else if(o.type==='pin'){ head='Шарнир'; extra='<div class="bd-note">Точка тела закреплена — тело может только поворачиваться вокруг неё.</div>'; }
  const noInput=o.type==='pulley'||o.type==='pin';
  pop.innerHTML=`<div class="bd-ph"><b>${head}</b><button class="bd-x" title="Готово">✓</button></div>`+
    (noInput?'':`<input class="bd-in" type="text" value="${String(value).replace(/"/g,'&quot;')}" placeholder="${ph}" autocomplete="off" spellcheck="false">
    <div class="bd-row">${chips.map(c=>chip(c)).join('')}</div>`)+extra+
    `<div class="bd-err hidden"></div><div class="bd-row bd-end"><button class="bd-del">Удалить</button></div>`;
  const anc=bdAnchorPt(o), [sx,sy]=bdS(anc[0],anc[1]), cvr=document.getElementById('bd-cv').getBoundingClientRect();
  pop.classList.remove('hidden'); const w=pop.offsetWidth, h=pop.offsetHeight;
  /* Окно — над фигурой, а если там тесно — под ней, но никогда не под пальцем,
     которым только что коснулись: второе касание «двойного тапа» иначе
     попадало в кнопку окна. И не поверх панели инструментов. */
  pop.style.left=Math.max(cvr.left+8,Math.min(cvr.left+sx-w/2,innerWidth-w-8))+'px';
  let top=cvr.top+sy-h-28; if(top<cvr.top+8) top=cvr.top+sy+34; pop.style.top=Math.max(cvr.top+8,Math.min(top,innerHeight-h-110))+'px';
  pop._openedAt=performance.now();
  const inp=pop.querySelector('.bd-in'), err=pop.querySelector('.bd-err');
  const touch=window.matchMedia&&matchMedia('(pointer:coarse)').matches;
  if(inp&&!touch) setTimeout(()=>inp.focus(),30);
  const fail=t=>{ err.textContent=t; err.classList.remove('hidden'); return false; };
  const apply=txt=>{
    txt=String(txt||'').trim(); if(!txt){ bdHidePop(); return true; }
    const p=bdParse(txt); if(!p) return fail('Не понял подпись. Примеры: m = 2 кг, F = 20 Н, g = 9,8 м/с², k = 50 Н/м, μ = 0,3');
    bdPush(); const r=bdApplyLabel(o,p); if(r!==true){ BOARD.undo.pop(); return fail(r); }
    bdSave(); bdHidePop(); return true;
  };
  if(inp) inp.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') apply(inp.value); if(e.key==='Escape') bdHidePop(); });
  pop.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ if(inp) inp.value=b.dataset.c; apply(b.dataset.c); });
  pop.querySelector('.bd-x').onclick=()=>apply(inp?inp.value:'');
  const del=pop.querySelector('.bd-del');
  del.onclick=()=>{ if(!del.classList.contains('sure')){ del.classList.add('sure'); del.textContent='Точно удалить?'; return; } bdPush(); bdRemove([o]); bdSave(); bdHidePop(); };
  pop.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{ bdPush(); BOARD.objs=BOARD.objs.filter(q=>!(q.type==='pin'&&q.a&&q.a.on===o.id));
    const k=b.dataset.pin; if(k!=='none'){ let lx=0; if(k==='a') lx=o.type==='rod'?-o.L/2:-o.bw/2; if(k==='b') lx=o.type==='rod'?o.L/2:o.bw/2; const p=bdL2W(o,lx,0);
      BOARD.objs.push({id:bdNewId(),type:'pin',a:{on:o.id,lx,ly:0},x:p[0],y:p[1]}); } bdSave(); bdEdit(o); });
  pop.querySelectorAll('[data-drag]').forEach(b=>b.onclick=()=>{ bdPush(); const n=+b.dataset.drag; o.drag=n?{n,k:n===1?0.5:0.05}:null; bdSave(); bdEdit(o); });
  pop.querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{ bdPush(); o.e=+b.dataset.e; bdSave(); bdEdit(o); });
  pop.querySelectorAll('[data-lk]').forEach(b=>b.onclick=()=>{ bdPush(); o.kind=b.dataset.lk; const A=bdEnd(o.a), B=bdEnd(o.b); const L=A&&B?Math.hypot(B[0]-A[0],B[1]-A[1]):1;
    if(o.kind==='spring'){ o.k=o.k||50; o.L0=o.L0||L; } else o.L=L; bdSave(); bdEdit(o); });
  const av=pop.querySelector('[data-asvec]'); if(av) av.onclick=()=>{ const A=bdEnd(o.a), B=bdEnd(o.b); bdPush();
    Object.assign(o,{type:'vec',on:o.a.on,lx:o.a.lx,ly:o.a.ly,dx:B[0]-A[0],dy:B[1]-A[1],label:null}); ['a','b','kind','k','L','L0'].forEach(k=>delete o[k]); bdSave(); bdEdit(o,true); };
  const fb=pop.querySelector('[data-field]'); if(fb) fb.onclick=()=>{ bdPush(); const dx=o.x2-o.x1, dy=o.y2-o.y1;
    Object.assign(o,{type:'vec',on:null,x:o.x1,y:o.y1,dx,dy,label:{sym:'g',val:9.8,rate:0,kind:'acc'}}); ['x1','y1','x2','y2','wedge','mu'].forEach(k=>delete o[k]); bdSave(); bdHidePop(); };
  const bb=pop.querySelector('[data-ball]'); if(bb) bb.onclick=()=>{ bdPush(); o.type='ball'; o.m=1; o.th=0; o.vx=0; o.vy=0; o.w=0; bdSave(); bdEdit(o,true); };
}
function bdAnchorPt(o){
  if(isBody(o)) return [o.x,o.y+(o.type==='ball'?o.r:o.type==='box'?o.bh/2:0)];
  if(o.type==='line'||o.type==='el') return [(o.x1+o.x2)/2,(o.y1+o.y2)/2];
  if(o.type==='vec'){ const h=bdVecPts(o); return h?[h[2],h[3]]:[0,0]; }
  if(o.type==='link'){ const a=bdEnd(o.a), b=bdEnd(o.b)||a; return a?[(a[0]+b[0])/2,(a[1]+b[1])/2]:[0,0]; }
  if(o.type==='pulley') return [o.x,o.y+o.r];
  if(o.type==='pin') return bdEnd(o.a)||[0,0];
  return [0,0];
}
/* ластик: стирает фигуру под точкой; рукописные штрихи — тоже, по одному */
function bdEraseAt(px,py){
  const [x,y]=bdM(px,py), o=bdAnyAt(x,y,16*bdPx()); if(!o) return false;
  bdRemove([o]); BOARD.t=0; return true;
}
/* удалить фигуры и всё, что к ним прицеплено */
function bdRemove(list){
  const ids=new Set(list.map(o=>o.id)); let grew=true;
  while(grew){ grew=false; for(const o of BOARD.objs){ if(ids.has(o.id)) continue;
    const dep=(o.on!=null&&ids.has(o.on))||(o.a&&o.a.on!=null&&ids.has(o.a.on))||(o.b&&o.b.on!=null&&ids.has(o.b.on))||(o.via!=null&&ids.has(o.via));
    if(dep){ ids.add(o.id); grew=true; } } }
  BOARD.objs=BOARD.objs.filter(o=>!ids.has(o.id)); BOARD.sel=BOARD.sel.filter(id=>!ids.has(id)); BOARD.snap=null;
}

/* ---------------- физика ---------------- */
function bdBodies(){ return BOARD.objs.filter(isBody); }
function bdPrepare(){
  for(const o of bdBodies()){ o.vx=o.vx||0; o.vy=o.vy||0; o.w=o.w||0; o.th=o.th||0; o.im=1/o.m; o.iI=1/bdInertia(o); o._F=o._F||{}; }
}
function bdGo(){
  bdHidePop();
  const bodies=bdBodies();
  if(!bodies.length&&typeof bcHas==='function'&&bcHas()){ if(!BOARD.snap){ BOARD.snap={objs:JSON.parse(JSON.stringify(BOARD.objs))}; BOARD.t=0; }
    BOARD.run=true; bdGoBtn(); bdHint(BOARD.objs.some(o=>o.kind==='sw'&&!o.on)?'Цепь собрана. Коснитесь ключа, чтобы замкнуть его':''); return; }
  if(!bodies.length){ bdHint('Сначала нарисуйте тело: круг — шар, прямоугольник — брусок, прямая с массой — стержень'); return; }
  const unl=BOARD.objs.filter(o=>o.type==='vec'&&!o.label);
  if(unl.length){ bdHint('Есть стрелка без подписи — нажмите на неё и подпишите (F = 20 Н, g = 9,8 м/с²)'); bdEdit(unl[0]); return; }
  const open=BOARD.objs.filter(o=>o.type==='link'&&o.kind==='rope'&&!o.b); if(open.length){ bdHint('Нить через блок не доведена до второго тела'); return; }
  if(!BOARD.snap){ BOARD.snap={objs:JSON.parse(JSON.stringify(BOARD.objs))}; BOARD.t=0; BOARD.hist=[]; BOARD.trails={}; BOARD.strobe=[]; }
  bdPrepare();
  if(BOARD.t===0) for(const v of BOARD.objs) if(v.type==='vec'&&v.label&&v.label.kind==='vel'&&v.on!=null){ const o=BOARD.objs.find(x=>x.id===v.on); if(!o) continue;
    const L=Math.hypot(v.dx,v.dy)||1; o.vx+=v.label.val*v.dx/L; o.vy+=v.label.val*v.dy/L; }
  if(BOARD.focus==null||!bodies.some(o=>o.id===BOARD.focus)) BOARD.focus=bodies[0].id;
  const pushes=BOARD.objs.some(v=>v.type==='vec'&&v.label&&v.label.kind!=='vel')||BOARD.objs.some(o=>o.type==='link'&&o.kind==='spring')||bodies.filter(o=>o.q).length>1||bodies.some(o=>Math.hypot(o.vx,o.vy)>0);
  bdHint(pushes?'':'Ни одной силы: тела будут стоять. Нарисуйте стрелку от тела и подпишите g = 9,8 м/с²');
  BOARD.E0=null; BOARD.run=true; bdGoBtn();
}
function bdStop(){ if(BOARD.run&&BOARD.pred) bdComparePred(); BOARD.run=false; bdGoBtn(); }
function bdReset(){ bdStop(); if(BOARD.snap){ BOARD.objs=BOARD.snap.objs; BOARD.snap=null; } BOARD.t=0; BOARD.hist=[]; BOARD.trails={}; BOARD.strobe=[]; if(typeof bcReset==='function') bcReset();
  for(const o of BOARD.objs) if(isBody(o)){ o.vx=0; o.vy=0; o.w=0; o._F={}; } bdSave(); }
function bdGoBtn(){ const b=document.getElementById('bd-go'); if(!b) return; b.classList.toggle('on',BOARD.run);
  b.querySelector('span').textContent=BOARD.run?'Пауза':(BOARD.snap&&BOARD.t>0?'Дальше':'Оживить');
  b.querySelector('svg').innerHTML=BOARD.run?'<path d="M7 6h3v12H7zM14 6h3v12h-3z"/>':'<path d="M7 5v14l11-7z"/>'; }
const BD_HINT='Круг — шар, прямоугольник — брусок, прямая — опора, зигзаг — пружина, линия от тела — вектор или нить.';
function bdHint(t){ const h=document.getElementById('bd-hint'); if(h) h.textContent=t||BD_HINT; }
function bdToast(t){ if(typeof toast==='function') toast(t); else bdHint(t); }

/* внешние нагрузки: возвращает список {kind, x, y, fx, fy} */
function bdLoads(o,out){
  const t=BOARD.t;
  for(const v of BOARD.objs){ if(v.type!=='vec'||!v.label) continue; const lab=v.label, L=Math.hypot(v.dx,v.dy)||1, ux=v.dx/L, uy=v.dy/L, val=lab.val+(lab.rate||0)*t;
    if(v.on==null){
      if(lab.kind==='acc') out.push({k:lab.sym==='g'?'mg':'ma',x:o.x,y:o.y,fx:o.m*val*ux,fy:o.m*val*uy});
      else if(lab.kind==='field'&&o.q) out.push({k:'qE',x:o.x,y:o.y,fx:o.q*val*ux,fy:o.q*val*uy});
      continue; }
    if(v.on!==o.id) continue;
    const p=bdL2W(o,v.lx||0,v.ly||0);
    if(lab.kind==='acc') out.push({k:lab.sym==='g'?'mg':'ma',x:o.x,y:o.y,fx:o.m*val*ux,fy:o.m*val*uy});
    else if(lab.kind==='force') out.push({k:lab.sym||'F',x:p[0],y:p[1],fx:val*ux,fy:val*uy});
    else if(lab.kind==='field'&&o.q) out.push({k:'qE',x:o.x,y:o.y,fx:o.q*val*ux,fy:o.q*val*uy});
  }
  if(o.drag){ const v=Math.hypot(o.vx,o.vy); if(v>1e-9){ const f=o.drag.k*Math.pow(v,o.drag.n); out.push({k:'Fсопр',x:o.x,y:o.y,fx:-f*o.vx/v,fy:-f*o.vy/v}); } }
  if(o.q) for(const b of bdBodies()){ if(b===o||!b.q) continue; const dx=o.x-b.x, dy=o.y-b.y, r2=Math.max(dx*dx+dy*dy,0.01), r=Math.sqrt(r2), F=BD_K*o.q*b.q/r2;
    out.push({k:'Fкул',x:o.x,y:o.y,fx:F*dx/r,fy:F*dy/r}); }
  return out;
}
function bdAddF(o,k,x,y,fx,fy){ const a=o._acc||(o._acc={}); const s=a[k]||(a[k]={fx:0,fy:0,mx:0,my:0,w:0}); s.fx+=fx; s.fy+=fy; const m=Math.hypot(fx,fy); s.mx+=x*m; s.my+=y*m; s.w+=m; }
function bdApplyImp(o,jx,jy,px,py){ if(!o) return; o.vx+=jx*o.im; o.vy+=jy*o.im; o.w+=((px-o.x)*jy-(py-o.y)*jx)*o.iI; }
function bdVelAt(o,px,py){ if(!o) return [0,0]; return [o.vx-o.w*(py-o.y), o.vy+o.w*(px-o.x)]; }
function bdKn(o,px,py,nx,ny){ if(!o) return 0; const rn=(px-o.x)*ny-(py-o.y)*nx; return o.im+rn*rn*o.iI; }
/* касание: тело A и тело B (или опора, B = null), нормаль n от B к A */
function bdContact(A,B,px,py,nx,ny,pen,mu,dt){
  const va=bdVelAt(A,px,py), vb=bdVelAt(B,px,py), rvx=va[0]-vb[0], rvy=va[1]-vb[1], vn=rvx*nx+rvy*ny;
  const kn=bdKn(A,px,py,nx,ny)+bdKn(B,px,py,nx,ny); if(kn<=0) return;
  const e=Math.min(A.e!=null?A.e:BOARD.e, B&&B.e!=null?B.e:BOARD.e), bias=pen>0.004?0.15*(pen-0.004)/dt:0;
  let jn=0;
  if(vn<bias){ jn=Math.max(0,(-(1+(Math.abs(vn)<0.4?0:e))*vn+bias)/kn); bdApplyImp(A,jn*nx,jn*ny,px,py); bdApplyImp(B,-jn*nx,-jn*ny,px,py); }
  if(jn<=0) return;
  const tx=-ny, ty=nx, va2=bdVelAt(A,px,py), vb2=bdVelAt(B,px,py), vt=(va2[0]-vb2[0])*tx+(va2[1]-vb2[1])*ty;
  const kt=bdKn(A,px,py,tx,ty)+bdKn(B,px,py,tx,ty); let jt=-vt/kt; const lim=mu*jn; jt=Math.max(-lim,Math.min(lim,jt));
  bdApplyImp(A,jt*tx,jt*ty,px,py); bdApplyImp(B,-jt*tx,-jt*ty,px,py);
  bdAddF(A,'N',px,py,jn*nx/dt,jn*ny/dt); if(Math.abs(jt)>1e-9) bdAddF(A,'Fтр',px,py,jt*tx/dt,jt*ty/dt);
  if(B){ bdAddF(B,'N',px,py,-jn*nx/dt,-jn*ny/dt); if(Math.abs(jt)>1e-9) bdAddF(B,'Fтр',px,py,-jt*tx/dt,-jt*ty/dt); }
}
/* связь вдоль n между точками pa (тела A) и pb (тела B или мира): impulse λ тянет A по +n */
function bdPull(A,pa,B,pb,nx,ny,C,unilateral,dt,acc,kind){
  const va=bdVelAt(A,pa[0],pa[1]), vb=bdVelAt(B,pb[0],pb[1]);
  const cdot=-((va[0]-vb[0])*nx+(va[1]-vb[1])*ny);       // скорость удлинения
  const k=bdKn(A,pa[0],pa[1],nx,ny)+bdKn(B,pb[0],pb[1],nx,ny); if(k<=0) return 0;
  if(unilateral&&C<-0.002&&cdot<=0) return 0;
  let lam=(cdot+0.2*C/dt)/k;
  if(unilateral&&lam<0) lam=0;
  bdApplyImp(A,lam*nx,lam*ny,pa[0],pa[1]); bdApplyImp(B,-lam*nx,-lam*ny,pb[0],pb[1]);
  if(A&&kind) bdAddF(A,kind,pa[0],pa[1],lam*nx/dt,lam*ny/dt); if(B&&kind) bdAddF(B,kind,pb[0],pb[1],-lam*nx/dt,-lam*ny/dt);
  return lam;
}
function bdPinSolve(A,lpt,B,lptB,wx,wy,dt){
  const pa=bdL2W(A,lpt[0],lpt[1]), pb=B?bdL2W(B,lptB[0],lptB[1]):[wx,wy];
  for(const [nx,ny] of [[1,0],[0,1]]){ const C=(pa[0]-pb[0])*nx+(pa[1]-pb[1])*ny;
    const va=bdVelAt(A,pa[0],pa[1]), vb=bdVelAt(B,pb[0],pb[1]), cv=(va[0]-vb[0])*nx+(va[1]-vb[1])*ny;
    const k=bdKn(A,pa[0],pa[1],nx,ny)+bdKn(B,pb[0],pb[1],nx,ny); if(k<=0) continue;
    const lam=-(cv+0.2*C/dt)/k; bdApplyImp(A,lam*nx,lam*ny,pa[0],pa[1]); bdApplyImp(B,-lam*nx,-lam*ny,pb[0],pb[1]);
    bdAddF(A,'Rоси',pa[0],pa[1],lam*nx/dt,lam*ny/dt); }
}
/* точки тела, которыми оно касается опор: шар — центр с радиусом, стержень — концы, брусок — углы */
function bdCollide(dt){
  const bodies=bdBodies(), lines=BOARD.objs.filter(o=>o.type==='line'), mu0=BOARD.mu, TH=0.03;
  for(const o of bodies){
    for(const l of lines){ const mu=Math.min(l.mu!=null?l.mu:mu0,o.mu!=null?o.mu:9);
      const lx=l.x2-l.x1, ly=l.y2-l.y1, ll=Math.hypot(lx,ly)||1;
      const side=(px,py)=>{ let nx=-ly/ll, ny=lx/ll; if(nx*(o.x-l.x1)+ny*(o.y-l.y1)<0){ nx=-nx; ny=-ny; } return [nx,ny]; };
      if(o.type==='ball'){ const q=bdSegDist(o.x,o.y,l.x1,l.y1,l.x2,l.y2); if(q.d<o.r){ let nx,ny; if(q.t>0.001&&q.t<0.999){ [nx,ny]=side(); } else { nx=(o.x-q.qx)/(q.d||1e-9); ny=(o.y-q.qy)/(q.d||1e-9); }
        const sd=(o.x-q.qx)*nx+(o.y-q.qy)*ny; bdContact(o,null,o.x-nx*o.r,o.y-ny*o.r,nx,ny,o.r-sd,mu,dt); } continue; }
      const pts=o.type==='rod'?(()=>{ const e=bdRodEnds(o); return [[e[0],e[1]],[e[2],e[3]]]; })():bdBoxPts(o), th=o.type==='rod'?TH:0.005;
      for(const [px,py] of pts){ const q=bdSegDist(px,py,l.x1,l.y1,l.x2,l.y2);
        if(q.t>0.001&&q.t<0.999){ const [nx,ny]=side(); const sd=(px-q.qx)*nx+(py-q.qy)*ny; if(sd<th&&sd>-0.3) bdContact(o,null,px,py,nx,ny,th-sd,mu,dt); }
        else if(q.d<th){ const nx=(px-q.qx)/(q.d||1e-9), ny=(py-q.qy)/(q.d||1e-9); bdContact(o,null,px,py,nx,ny,th-q.d,mu,dt); } }
      // свободный край опоры упирается в стержень или грань бруска (угол стены — не свободный)
      for(const [px,py] of [[l.x1,l.y1],[l.x2,l.y2]]){
        if(lines.some(m=>m!==l&&bdSegDist(px,py,m.x1,m.y1,m.x2,m.y2).d<0.06)) continue;
        if(o.type==='rod'){ const e=bdRodEnds(o), q=bdSegDist(px,py,e[0],e[1],e[2],e[3]); if(q.d<TH&&q.t>0.02&&q.t<0.98){ const nx=(q.qx-px)/(q.d||1e-9), ny=(q.qy-py)/(q.d||1e-9); bdContact(o,null,q.qx,q.qy,nx,ny,TH-q.d,mu,dt); } }
        else if(o.type==='box'){ const l2=bdW2L(o,px,py), ex=o.bw/2-Math.abs(l2[0]), ey=o.bh/2-Math.abs(l2[1]);
          if(ex>0&&ey>0){ const c=Math.cos(o.th), s=Math.sin(o.th); let nx,ny,pen; if(ex<ey){ nx=-Math.sign(l2[0])*c; ny=-Math.sign(l2[0])*s; pen=ex; } else { nx=Math.sign(l2[1])*s; ny=-Math.sign(l2[1])*c; pen=ey; } bdContact(o,null,px,py,nx,ny,pen,mu,dt); } }
      }
    }
  }
  // тело о тело
  for(let i=0;i<bodies.length;i++) for(let j=i+1;j<bodies.length;j++) bdPair(bodies[i],bodies[j],dt);
}
function bdPair(a,b,dt){
  const mu=Math.min(a.mu!=null?a.mu:BOARD.mu,b.mu!=null?b.mu:BOARD.mu);
  if(a.type==='ball'&&b.type==='ball'){ const dx=a.x-b.x, dy=a.y-b.y, d=Math.hypot(dx,dy); if(d<a.r+b.r&&d>1e-9){ const nx=dx/d, ny=dy/d; bdContact(a,b,b.x+nx*b.r,b.y+ny*b.r,nx,ny,a.r+b.r-d,mu,dt); } return; }
  if(a.type!=='ball'&&b.type==='ball') return bdPair(b,a,dt);
  if(a.type==='ball'){
    if(b.type==='rod'){ const e=bdRodEnds(b), q=bdSegDist(a.x,a.y,e[0],e[1],e[2],e[3]), r=a.r+0.03; if(q.d<r&&q.d>1e-9){ const nx=(a.x-q.qx)/q.d, ny=(a.y-q.qy)/q.d; bdContact(a,b,q.qx,q.qy,nx,ny,r-q.d,mu,dt); } return; }
    if(b.type==='box'){ const l=bdW2L(b,a.x,a.y), cx=Math.max(-b.bw/2,Math.min(b.bw/2,l[0])), cy=Math.max(-b.bh/2,Math.min(b.bh/2,l[1])), p=bdL2W(b,cx,cy), dx=a.x-p[0], dy=a.y-p[1], d=Math.hypot(dx,dy);
      if(d<a.r&&d>1e-9){ bdContact(a,b,p[0],p[1],dx/d,dy/d,a.r-d,mu,dt); } return; }
  }
  // уголки/концы одного внутри другого
  const corners=o=>o.type==='rod'?(()=>{ const e=bdRodEnds(o); return [[e[0],e[1]],[e[2],e[3]]]; })():bdBoxPts(o);
  const inside=(o,px,py)=>{ if(o.type==='box'){ const l=bdW2L(o,px,py), ex=o.bw/2-Math.abs(l[0]), ey=o.bh/2-Math.abs(l[1]); if(ex>0&&ey>0){ const c=Math.cos(o.th), s=Math.sin(o.th);
        return ex<ey?{nx:Math.sign(l[0])*c,ny:Math.sign(l[0])*s,pen:ex}:{nx:-Math.sign(l[1])*s,ny:Math.sign(l[1])*c,pen:ey}; } return null; }
      const e=bdRodEnds(o), q=bdSegDist(px,py,e[0],e[1],e[2],e[3]); if(q.d<0.05&&q.t>0.01&&q.t<0.99){ return {nx:(px-q.qx)/(q.d||1e-9),ny:(py-q.qy)/(q.d||1e-9),pen:0.05-q.d}; } return null; };
  for(const [px,py] of corners(a)){ const c=inside(b,px,py); if(c) bdContact(a,b,px,py,c.nx,c.ny,c.pen,mu,dt); }
  for(const [px,py] of corners(b)){ const c=inside(a,px,py); if(c) bdContact(b,a,px,py,c.nx,c.ny,c.pen,mu,dt); }
}
function bdLinks(dt,forcesOnly){
  for(const L of BOARD.objs){ if(L.type!=='link'||!L.b&&L.kind!=='rope') continue;
    if(L.kind==='rope'&&!L.b) continue;
    const A=L.a.on!=null?BOARD.objs.find(o=>o.id===L.a.on):null, B=L.b.on!=null?BOARD.objs.find(o=>o.id===L.b.on):null;
    const pa=bdEnd(L.a), pb=bdEnd(L.b); if(!pa||!pb) continue;
    if(L.kind==='spring'){ if(!forcesOnly) continue; const dx=pb[0]-pa[0], dy=pb[1]-pa[1], d=Math.hypot(dx,dy)||1e-9, nx=dx/d, ny=dy/d;
      const va=bdVelAt(A,pa[0],pa[1]), vb=bdVelAt(B,pb[0],pb[1]), dd=(vb[0]-va[0])*nx+(vb[1]-va[1])*ny;
      const F=L.k*(d-L.L0)+0.02*Math.sqrt(L.k)*dd; L._F=F;
      if(A){ A._ext.push({k:'Fупр',x:pa[0],y:pa[1],fx:F*nx,fy:F*ny}); } if(B){ B._ext.push({k:'Fупр',x:pb[0],y:pb[1],fx:-F*nx,fy:-F*ny}); } continue; }
    if(forcesOnly) continue;
    if(L.kind==='rope'){ const P=BOARD.objs.find(o=>o.id===L.via); if(!P) continue;
      const ta=[P.x+(pa[0]<P.x?-P.r:P.r),P.y], tb=[P.x+(pb[0]<P.x?-P.r:P.r),P.y];
      const da=Math.hypot(ta[0]-pa[0],ta[1]-pa[1])||1e-9, db=Math.hypot(tb[0]-pb[0],tb[1]-pb[1])||1e-9;
      const C=da+db-L.L; if(C<-0.002) continue;
      const na=[(ta[0]-pa[0])/da,(ta[1]-pa[1])/da], nb=[(tb[0]-pb[0])/db,(tb[1]-pb[1])/db];
      const va=bdVelAt(A,pa[0],pa[1]), vb=bdVelAt(B,pb[0],pb[1]), cdot=-(va[0]*na[0]+va[1]*na[1])-(vb[0]*nb[0]+vb[1]*nb[1]);
      const k=bdKn(A,pa[0],pa[1],na[0],na[1])+bdKn(B,pb[0],pb[1],nb[0],nb[1]); if(k<=0) continue;
      let lam=(cdot+0.2*C/dt)/k; if(lam<0) lam=0;
      bdApplyImp(A,lam*na[0],lam*na[1],pa[0],pa[1]); bdApplyImp(B,lam*nb[0],lam*nb[1],pb[0],pb[1]);
      if(A) bdAddF(A,'T',pa[0],pa[1],lam*na[0]/dt,lam*na[1]/dt); if(B) bdAddF(B,'T',pb[0],pb[1],lam*nb[0]/dt,lam*nb[1]/dt);
      L._T=(L._T||0)+lam/dt; continue; }
    const dx=pb[0]-pa[0], dy=pb[1]-pa[1], d=Math.hypot(dx,dy)||1e-9, nx=dx/d, ny=dy/d, C=d-L.L;
    const lam=bdPull(A,pa,B,pb,nx,ny,C,L.kind==='string',dt,null,L.kind==='string'?'T':'Fтяги');
    L._T=(L._T||0)+lam/dt;
  }
  if(forcesOnly) return;
  for(const p of BOARD.objs){ if(p.type!=='pin') continue; const A=BOARD.objs.find(o=>o.id===p.a.on); if(!A) continue;
    const B=p.b&&p.b.on!=null?BOARD.objs.find(o=>o.id===p.b.on):null; bdPinSolve(A,[p.a.lx||0,p.a.ly||0],B,B?[p.b.lx||0,p.b.ly||0]:null,p.x,p.y,dt); }
}
function bdStep(dt){
  if(typeof bcStep==='function') bcStep(dt);
  const bodies=bdBodies(); if(!bodies.length){ BOARD.t+=dt; return; } bdPrepare();
  for(const o of bodies){ o._acc={}; o._ext=[]; bdLoads(o,o._ext); }
  for(const L of BOARD.objs) if(L.type==='link'){ L._T=0; }
  bdLinks(dt,true);
  for(const o of bodies){ let fx=0,fy=0,tq=0; for(const f of o._ext){ fx+=f.fx; fy+=f.fy; tq+=(f.x-o.x)*f.fy-(f.y-o.y)*f.fx; bdAddF(o,f.k,f.x,f.y,f.fx,f.fy); }
    o.vx+=fx*o.im*dt; o.vy+=fy*o.im*dt; o.w+=tq*o.iI*dt; }
  for(let it=0;it<8;it++){ bdLinks(dt,false); bdCollide(dt); }
  for(const o of bodies){ o.x+=o.vx*dt; o.y+=o.vy*dt; o.th+=o.w*dt;
    // скользящее среднее сил — для стрелок на рисунке, чтобы не дрожали
    const F=o._F||(o._F={}); for(const k of Object.keys(F)) if(!o._acc[k]) F[k].fx*=0.9,F[k].fy*=0.9;
    for(const k of Object.keys(o._acc)){ const s=o._acc[k], prev=F[k]||{fx:0,fy:0,x:o.x,y:o.y}, x=s.w?s.mx/s.w:o.x, y=s.w?s.my/s.w:o.y;
      F[k]={fx:prev.fx*0.85+s.fx*0.15,fy:prev.fy*0.85+s.fy*0.15,x:prev.x*0.7+x*0.3,y:prev.y*0.7+y*0.3}; } }
  BOARD.t+=dt;
}
/* энергия: кинетическая + в однородных полях + в пружинах */
function bdEnergy(o){
  const K=0.5*o.m*(o.vx*o.vx+o.vy*o.vy)+0.5*bdInertia(o)*o.w*o.w; let U=0;
  for(const v of BOARD.objs){ if(v.type!=='vec'||!v.label||v.label.kind!=='acc'||v.label.rate) continue; if(v.on!=null&&v.on!==o.id) continue;
    const L=Math.hypot(v.dx,v.dy)||1; U-=o.m*v.label.val*(v.dx/L*o.x+v.dy/L*o.y); }
  return {K,U};
}
function bdSpringEnergy(){ let E=0; for(const L of BOARD.objs) if(L.type==='link'&&L.kind==='spring'){ const a=bdEnd(L.a), b=bdEnd(L.b); if(a&&b){ const d=Math.hypot(b[0]-a[0],b[1]-a[1])-L.L0; E+=0.5*L.k*d*d; } } return E; }
function bdComparePred(){
  const o=BOARD.objs.find(x=>x.id===BOARD.focus), tr=BOARD.trails[BOARD.focus]; if(!o||!tr||tr.length<4||!BOARD.pred) return;
  let worst=0; for(const p of tr){ let m=1e9; for(const q of BOARD.pred) m=Math.min(m,Math.hypot(p[0]-q[0],p[1]-q[1])); worst=Math.max(worst,m); }
  bdToast(worst<0.3?`Предсказание сбылось: расхождение не больше ${bdNum2(worst)} м`:`Расхождение с предсказанием — до ${bdNum2(worst)} м. Посмотрите, где путь свернул не туда`);
}

/* ---------------- шаблоны задач ---------------- */
const BD_TEMPLATES={
  ladder:{t:'Лестница у стены',scene:['mech.statics','statics'],make(P){ const L=P.L||4, a=(P.ang||60)*Math.PI/180;
    return [{type:'line',x1:1,y1:1,x2:13,y2:1},{type:'line',x1:2,y1:1,x2:2,y2:7},
      {type:'rod',x:2.03+L/2*Math.cos(a),y:1.03+L/2*Math.sin(a),L,th:Math.PI-a,m:P.m||10},{type:'gfield'}]; },mu:0},
  atwood:{t:'Машина Атвуда',scene:['mech.rigid','rotor'],make(P){ return [{type:'line',x1:4,y1:7,x2:8,y2:7},{type:'pulley',x:6,y:6.6,r:0.35},
      {type:'box',x:5.65,y:3.6,bw:0.7,bh:0.7,m:P.m1||2},{type:'box',x:6.35,y:3.2,bw:0.7,bh:0.7,m:P.m2||3},{type:'rope2'},{type:'gfield'},{type:'line',x1:1,y1:0.6,x2:13,y2:0.6}]; }},
  incline:{t:'Брусок на наклонной',scene:['mech.dyn','incline'],make(P){ const a=(P.th||30)*Math.PI/180, Lb=7, h=Lb*Math.tan(a);
    return [{type:'line',x1:1,y1:1,x2:1+Lb,y2:1,wedge:true},{type:'line',x1:1+Lb,y1:1,x2:1+Lb,y2:1+h,wedge:true},{type:'line',x1:1,y1:1,x2:1+Lb,y2:1+h,wedge:true,mu:P.mus!=null?P.mus:0.2},
      {type:'box',x:1+Lb*0.75-0.35*Math.sin(a)+0.0,y:1+Lb*0.75*Math.tan(a)+0.36*Math.cos(a),bw:0.8,bh:0.6,th:a,m:P.m||1},{type:'line',x1:0,y1:1,x2:14,y2:1},{type:'gfield'}]; }},
  projectile:{t:'Бросок под углом',scene:['mech.2d','proj2d'],make(P){ const v=P.v01||12, a=(P.a01||45)*Math.PI/180;
    return [{type:'line',x1:0,y1:0.6,x2:16,y2:0.6},{type:'ball',x:1,y:0.6+0.25+(P.y01||0),r:0.25,m:1,vel:[v*Math.cos(a),v*Math.sin(a)]},{type:'gfield'}]; }},
  pendulum:{t:'Маятник',scene:['mech.osc','pendulum'],make(P){ const L=P.L||3, a=(P.th0||40)*Math.PI/180;
    return [{type:'line',x1:4.5,y1:7,x2:7.5,y2:7},{type:'ball',x:6+L*Math.sin(a),y:7-L*Math.cos(a),r:0.25,m:P.m||1},{type:'str',x:6,y:7,L},{type:'gfield'}]; }},
  spring:{t:'Груз на пружине',scene:['mech.osc','spring'],make(P){ return [{type:'line',x1:4.5,y1:7,x2:7.5,y2:7},{type:'box',x:6,y:4.2-(P.A||0.5),bw:0.7,bh:0.5,m:P.m||1},{type:'spr',k:P.k||40},{type:'gfield'}]; }},
  collision:{t:'Удар шаров',scene:['mech.momentum','momentum'],make(P){ return [{type:'line',x1:0,y1:1,x2:16,y2:1,mu:0},{type:'ball',x:2,y:1.4,r:0.4,m:P.m1||1,vel:[P.v1||3,0]},{type:'ball',x:8,y:1.4,r:0.4,m:P.m2||2},{type:'gfield'}]; }},
  rodforce:{t:'Стержень на оси и сила',scene:['mech.rigid','rotor'],make(){ return [{type:'rod',x:6,y:4,L:4,th:0,m:2},{type:'pinA'},{type:'forceB',val:5}]; }}
};
function bdTemplate(id,P){
  const T=BD_TEMPLATES[id]; if(!T) return; P=P||{};
  bdStop(); bdPush(); BOARD.objs=[]; BOARD.snap=null; BOARD.t=0; BOARD.view={ox:0,oy:0,ppm:Math.max(40,Math.min(80,bdW/15))};
  const add=o=>{ o.id=bdNewId(); BOARD.objs.push(o); return o; };
  let rod=null, last=null;
  for(const d of T.make(P)){
    if(d.type==='gfield'){ add({type:'vec',on:null,x:Math.max(3,bdW/BOARD.view.ppm-2.2),y:Math.max(3,bdH/BOARD.view.ppm-1.2),dx:0,dy:-1,label:{sym:'g',val:BD_G,rate:0,kind:'acc'}}); continue; }
    if(d.type==='rope2'){ const bs=BOARD.objs.filter(o=>o.type==='box'), p=BOARD.objs.find(o=>o.type==='pulley'); bdRopeToPulley({on:bs[0].id,lx:0,ly:bs[0].bh/2},p); bdRopeToPulley({on:bs[1].id,lx:0,ly:bs[1].bh/2},p); continue; }
    if(d.type==='str'){ add({type:'link',kind:'string',a:{on:last.id,lx:0,ly:0},b:{x:d.x,y:d.y},L:d.L}); continue; }
    if(d.type==='spr'){ add({type:'link',kind:'spring',a:{on:last.id,lx:0,ly:last.bh/2},b:{x:6,y:7},k:d.k,L0:1.6}); continue; }
    if(d.type==='pinA'){ add({type:'pin',a:{on:rod.id,lx:-rod.L/2,ly:0},x:rod.x-rod.L/2,y:rod.y}); continue; }
    if(d.type==='forceB'){ add({type:'vec',on:rod.id,lx:rod.L/2,ly:0,dx:0,dy:1,label:{sym:'F',val:d.val,rate:0,kind:'force'}}); continue; }
    const o=add(Object.assign({th:0,vx:0,vy:0,w:0},d)); delete o.vel;
    if(d.vel) add({type:'vec',on:o.id,lx:0,ly:0,dx:d.vel[0]/Math.hypot(d.vel[0],d.vel[1]),dy:d.vel[1]/Math.hypot(d.vel[0],d.vel[1]),label:{sym:'v',val:Math.hypot(d.vel[0],d.vel[1]),rate:0,kind:'vel'}});
    if(o.type==='rod') rod=o; if(isBody(o)) last=o;
  }
  if(T.mu!=null) BOARD.mu=T.mu;
  bdFitAll();
  BOARD.scene=T.scene||null; bdSceneBtn(); bdSave(); bdHint(T.t+': нажмите «Оживить». Любую фигуру можно двигать «Рукой» и переподписать касанием');
}

/* ---------------- окно, кнопки, жесты ---------------- */
function buildBoard(){
  let el=document.getElementById('board'); if(el) return el;
  el=document.createElement('div'); el.id='board'; el.className='board hidden'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Доска');
  const ic=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const T=(id,title,svg,extra)=>`<button class="bd-t" id="${id}" title="${title}" aria-label="${title}"${extra||''}>${ic(svg)}</button>`;
  el.innerHTML=`
    <div class="bd-top">
      <b class="bd-ttl" id="bd-name" title="Переименовать">Доска</b>
      <span class="bd-hint" id="bd-hint">${BD_HINT}</span>
      <button class="btn bd-scene hidden" id="bd-scene">Сцена курса</button>
      <label class="bd-mu" title="Трение о опоры, если у опоры своё не подписано">μ <input type="range" id="bd-mu" min="0" max="1" step="0.05"><output id="bd-muv"></output></label>
      ${T('bd-undo','Отменить (Ctrl+Z)','<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')}
      ${T('bd-redo','Вернуть (Ctrl+Y)','<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>')}
      ${T('bd-menu','Меню: шаблоны, файлы, вид','<path d="M4 6h16M4 12h16M4 18h16"/>')}
      ${T('bd-help','Как это работает','<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>')}
      ${T('bd-close','Закрыть доску (Esc)','<path d="M6 6l12 12M18 6 6 18"/>')}
    </div>
    <div class="bd-main">
      <div class="bd-pal" id="bd-pal">
        ${T('bd-pen','Перо (P)','<path d="M4 19l4-1 10-10-3-3L5 15z"/>',' data-tool="pen"')}
        ${T('bd-hand','Рука: двигать фигуры и лист (H)','<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.3 14a1.5 1.5 0 0 1 2.4-1.8L8 15"/>',' data-tool="hand"')}
        ${T('bd-selt','Рамка: выделить несколько (S)','<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M9 9h6v6H9z"/>',' data-tool="select"')}
        ${T('bd-er','Ластик (E)','<path d="M7 21h10M5 15l9-9 5 5-9 9H8z"/>',' data-tool="erase"')}
        <i class="bd-sep"></i>
        ${T('bd-o-forces','Силы на рисунке','<path d="M12 4v14M7 13l5 5 5-5"/>',' data-opt="forces"')}
        ${T('bd-o-graph','Графики выбранного тела','<path d="M4 20h16M4 20V4"/><path d="M6 16c3-8 6-8 8-3s4 3 5-1"/>',' data-opt="graph"')}
        ${T('bd-o-trail','След траектории','<path d="M4 18c4-10 10-12 16-12" stroke-dasharray="2 3"/><circle cx="20" cy="6" r="2"/>',' data-opt="trail"')}
        ${T('bd-o-strobe','Стробоскоп: тело каждые 0,2 с','<circle cx="5" cy="17" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="15" cy="9" r="2"/><circle cx="20" cy="8" r="2"/>',' data-opt="strobe"')}
        ${T('bd-pred','Предсказать: нарисуйте путь до запуска','<path d="M4 18c4-10 10-12 16-12"/><path d="M15 4l5 2-2 5"/>',' data-tool="predict"')}
        ${T('bd-parts','Детали: блок, грузы, нить, элементы цепи','<path d="M4 4h7v7H4z"/><circle cx="16.5" cy="7.5" r="3.5"/><path d="M4 17h4M16 17h4M8 15v4M16 15v4M10 17h4"/>')}
        <i class="bd-sep"></i>
        <span class="bd-ink" id="bd-ink"></span>
      </div>
      <canvas id="bd-cv"></canvas>
      <div class="bd-info" id="bd-info"></div>
      <canvas class="bd-graph hidden" id="bd-graph" width="300" height="150"></canvas>
      <div class="bd-gtabs hidden" id="bd-gtabs">${['x','y','v','E'].map(k=>`<button data-g="${k}"${k==='v'?' class="on"':''}>${k==='E'?'энергия':k+'(t)'}</button>`).join('')}</div>
      <div class="bd-selbar hidden" id="bd-selbar"><button data-s="copy">Копия</button><button data-s="rot">Повернуть 15°</button><button data-s="del">Удалить</button></div>
    </div>
    <div class="bd-pop hidden" id="bd-pop"></div>
    <div class="bd-menu-pop hidden" id="bd-menu-pop"></div>
    <div class="bd-dock">
      <button class="bd-small" id="bd-step" title="Шаг 1/30 с">${ic('<path d="M6 5v14M10 5l9 7-9 7z"/>')}</button>
      <button class="bd-big" id="bd-tool" aria-pressed="false">${ic('<path d="M4 19l4-1 10-10-3-3L5 15z"/>')}<span>Перо</span></button>
      <button class="bd-big go" id="bd-go">${ic('<path d="M7 5v14l11-7z"/>')}<span>Оживить</span></button>
      <button class="bd-small" id="bd-reset" title="Вернуть как было нарисовано">${ic('<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v5h5"/>')}</button>
    </div>
    <div class="bd-helpbox hidden" id="bd-helpbox">
      <h3>Как оживить рисунок</h3>
      <ol>
        <li><b>Круг</b> — шар, <b>прямоугольник</b> — брусок, <b>треугольник</b> — клин. Подпишите массу: <code>m = 2 кг</code>.</li>
        <li><b>Прямая на пустом месте</b> — опора. Подпишите трение <code>μ = 0,3</code> или массу — станет <b>стержнем</b>.</li>
        <li><b>Линия от тела в пустоту</b> — вектор: <code>g = 9,8 м/с²</code>, <code>F = 20 Н</code>, <code>F = 2t Н</code>, <code>v = 2 м/с</code>, <code>E = 1000 В/м</code>.</li>
        <li><b>Линия от тела к телу или опоре</b> — нить; в окне её можно сделать пружиной или тягой. <b>Зигзаг</b> — сразу пружина.</li>
        <li><b>Маленький круг на опоре</b> — блок: нить от тела к блоку, потом от блока ко второму телу.</li>
        <li><b>Касание фигуры</b> — подпись, ось, сопротивление воздуха, удар. <b>Рука</b> двигает фигуры и лист, двумя пальцами — масштаб.</li>
        <li>Со стилусом палец только двигает лист — ладонь не рисует. Кнопка на стилусе — ластик.</li>
        <li><b>Почерк</b> в меню: напишите буквы и цифры по два раза — и доска начнёт читать подписи от руки.</li>
        <li><b>Детали</b> (кнопка на панели): блок, груз и нить через блок — машина Атвуда за три касания; резистор, конденсатор, батарея, ключ, лампа и приборы — цепь, которую проводят от узла к узлу. Касание ключа во время работы замыкает его.</li>
      </ol>
      <button class="btn" id="bd-helpx">Понятно</button>
    </div>
    <div class="bd-glyphs hidden" id="bd-glyphs"></div>
    <input type="file" id="bd-file" accept=".json,application/json" style="display:none">`;
  document.body.append(el);
  bdAttach(el,el.querySelector('#bd-cv'));
  return el;
}
function openBoard(data){
  const el=buildBoard();
  if(typeof closeHome==='function'&&typeof homeOpen==='function'&&homeOpen()) closeHome();
  el.classList.remove('hidden'); document.documentElement.classList.add('board-on');
  try{ if(data) bdLoad(data);
    else if(!BOARD.objs.length){ const all=LS.get('boards',{})||{}, cur=LS.get('boardCur',null), old=LS.get('board',null);
      if(cur&&all[cur]){ BOARD.name=cur; bdLoad(all[cur]); } else if(old&&Array.isArray(old.objs)) bdLoad(old); } }catch(_){}
  BOARD.opts=Object.assign(BOARD.opts,LS.get('boardOpts',{})||{});
  el.querySelector('#bd-mu').value=BOARD.mu; el.querySelector('#bd-muv').textContent=String(BOARD.mu).replace('.',',');
  el.querySelector('#bd-name').textContent=BOARD.name;
  if(!LS.get('boardHelpSeen',false)){ el.querySelector('#bd-helpbox').classList.remove('hidden'); LS.set('boardHelpSeen',true); }
  bdPaint(); bdSetTool(BOARD.tool); bdSceneBtn(); requestAnimationFrame(()=>{ if(BOARD.fit) BOARD.fit(); }); bdLoop();
}
function closeBoard(){ const el=document.getElementById('board'); if(!el) return; bdStop(); bdSave(); el.classList.add('hidden'); document.documentElement.classList.remove('board-on'); }
function bdSetTool(t){ BOARD.tool=t; const el=document.getElementById('board'); if(!el) return;
  el.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
  const b=el.querySelector('#bd-tool'); const er=t==='erase'; b.classList.toggle('on',er); b.setAttribute('aria-pressed',String(er)); b.querySelector('span').textContent=er?'Ластик':'Перо';
  b.querySelector('svg').innerHTML=er?'<path d="M7 21h10M5 15l9-9 5 5-9 9H8z"/>':'<path d="M4 19l4-1 10-10-3-3L5 15z"/>';
  document.getElementById('bd-cv').style.cursor=t==='hand'?'grab':t==='erase'?'cell':'crosshair';
  if(t==='predict') bdHint('Нарисуйте путь, по которому, по-вашему, пойдёт выбранное тело');
  const pb=el.querySelector('#bd-parts'); if(pb) pb.classList.toggle('on',t==='wire'||t==='rope');
  if(t!=='rope') BOARD.ropeSel=null;
  if(t!=='select'){ BOARD.sel=[]; bdSelBar(); } }
function bdPaint(){ const el=document.getElementById('board'); if(!el) return;
  el.querySelectorAll('[data-opt]').forEach(b=>b.classList.toggle('on',!!BOARD.opts[b.dataset.opt]));
  el.classList.toggle('chalk',!!BOARD.opts.chalk); el.classList.toggle('lefty',!!BOARD.opts.left);
  el.querySelector('#bd-graph').classList.toggle('hidden',!BOARD.opts.graph); el.querySelector('#bd-gtabs').classList.toggle('hidden',!BOARD.opts.graph);
  const ink=el.querySelector('#bd-ink'); ink.innerHTML=[null,'#c23b22','#2563eb','#15803d','#b45309'].map(c=>`<button class="bd-sw${(BOARD.ink||null)===c?' on':''}" data-ink="${c||''}" style="--c:${c||'var(--ink-3)'}" title="Цвет пометок от руки"></button>`).join('');
  ink.querySelectorAll('[data-ink]').forEach(b=>b.onclick=()=>{ BOARD.ink=b.dataset.ink||null; bdPaint(); });
  LS.set('boardOpts',BOARD.opts); }
function bdSceneBtn(){ const b=document.getElementById('bd-scene'); if(!b) return; const sc=BOARD.scene;
  b.classList.toggle('hidden',!(sc&&typeof SIMS!=='undefined'&&SIMS[sc[1]])); }
function bdSelBar(){ const b=document.getElementById('bd-selbar'); if(b) b.classList.toggle('hidden',!BOARD.sel.length); }

/* перемещение фигуры целиком (с тем, что на ней «написано») */
function bdMoveObj(o,dx,dy){
  if(isBody(o)||o.type==='pulley'){ o.x+=dx; o.y+=dy; if(isBody(o)) for(const p of BOARD.objs) if(p.type==='pin'&&p.a.on===o.id){ p.x+=dx; p.y+=dy; } }
  else if(o.type==='line'||o.type==='el'){ o.x1+=dx; o.y1+=dy; o.x2+=dx; o.y2+=dy; }
  else if(o.type==='vec'&&o.on==null){ o.x+=dx; o.y+=dy; }
  else if(o.type==='ink') o.pts=o.pts.map(p=>[p[0]+dx,p[1]+dy]);
  else if(o.type==='link'){ for(const e of [o.a,o.b]) if(e&&e.on==null&&e.x!=null){ e.x+=dx; e.y+=dy; } }
  else if(o.type==='pin'){ o.x+=dx; o.y+=dy; }
}
function bdRotateObj(o,ang,cx,cy){
  const R=(x,y)=>{ const c=Math.cos(ang), s=Math.sin(ang), dx=x-cx, dy=y-cy; return [cx+dx*c-dy*s, cy+dx*s+dy*c]; };
  if(isBody(o)){ const p=R(o.x,o.y); o.x=p[0]; o.y=p[1]; o.th+=ang; }
  else if(o.type==='line'||o.type==='el'){ const a=R(o.x1,o.y1), b=R(o.x2,o.y2); o.x1=a[0]; o.y1=a[1]; o.x2=b[0]; o.y2=b[1]; }
  else if(o.type==='vec'){ const c=Math.cos(ang), s=Math.sin(ang), dx=o.dx, dy=o.dy; o.dx=dx*c-dy*s; o.dy=dx*s+dy*c; if(o.on==null){ const p=R(o.x,o.y); o.x=p[0]; o.y=p[1]; } }
  else if(o.type==='ink') o.pts=o.pts.map(p=>R(p[0],p[1]));
  else if(o.type==='pulley'){ const p=R(o.x,o.y); o.x=p[0]; o.y=p[1]; }
}
/* что под пальцем инструмента «Рука»: ручка конца, тело, фигура */
function bdGrabAt(px,py){
  const [x,y]=bdM(px,py), r=14*bdPx();
  for(const o of BOARD.objs){
    if(o.type==='line'){ if(Math.hypot(o.x1-x,o.y1-y)<r) return {o,h:'p1'}; if(Math.hypot(o.x2-x,o.y2-y)<r) return {o,h:'p2'}; }
    if(o.type==='rod'){ const e=bdRodEnds(o); if(Math.hypot(e[0]-x,e[1]-y)<r) return {o,h:'r1'}; if(Math.hypot(e[2]-x,e[3]-y)<r) return {o,h:'r2'}; }
    if(o.type==='vec'){ const h=bdVecPts(o); if(h&&Math.hypot(h[2]-x,h[3]-y)<r) return {o,h:'tip'}; }
  }
  const o=bdAnyAt(x,y,16*bdPx()); return o?{o,h:'move'}:null;
}
function bdAttach(el,cv){
  const ctx=cv.getContext('2d'); if(typeof SKETCH!=='undefined') SKETCH.wrap(ctx);
  const fit=()=>{ const r=cv.getBoundingClientRect(), d=Math.min(devicePixelRatio||1,2); if(!r.width) return; bdW=r.width; bdH=r.height;
    cv.width=Math.round(bdW*d); cv.height=Math.round(bdH*d); ctx.setTransform(d,0,0,d,0,0); };
  BOARD.fit=fit; BOARD.ctx=ctx; BOARD.cv=cv;
  addEventListener('resize',()=>{ if(boardOpen()) fit(); });
  const ptrs=new Map(); let g=null, pinch=null;
  const pos=e=>{ const r=cv.getBoundingClientRect(); return [e.clientX-r.left,e.clientY-r.top]; };
  cv.addEventListener('pointerdown',e=>{
    bdHidePop(); hideMenus();
    const [px,py]=pos(e); ptrs.set(e.pointerId,{x:px,y:py,type:e.pointerType});
    try{ cv.setPointerCapture(e.pointerId); }catch(_){}
    if(e.pointerType==='pen') BOARD.penSeen=true;
    // два пальца — двигаем и масштабируем лист, что бы ни было выбрано
    const touches=[...ptrs.values()].filter(p=>p.type==='touch');
    if(touches.length>=2){ g=null; BOARD.draft=null; const [a,b]=touches; pinch={d:Math.hypot(a.x-b.x,a.y-b.y),cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,v:Object.assign({},BOARD.view)}; return; }
    // со стилусом палец только двигает лист: ладонь не рисует
    const panOnly=e.pointerType==='touch'&&BOARD.penSeen;
    let tool=BOARD.tool; if(e.button===5||(e.buttons&32)||(e.pointerType==='pen'&&e.button===2)) tool='erase';
    if(e.button===1||e.button===2&&e.pointerType==='mouse') tool='pan';
    if(panOnly) tool='pan';
    if(tool!=='pan'&&typeof bcTapSwitch==='function'&&bcTapSwitch(px,py)) return;
    if(tool==='wire'){ g={k:'wire'}; bcWireStart(px,py); return; }
    if(tool==='rope'){ bcRopeTap(px,py); return; }
    if(BOARD.run&&tool!=='pan'&&tool!=='hand') bdStop();
    if(tool==='erase'){ bdPush(); g={k:'erase'}; bdEraseAt(px,py); return; }
    if(tool==='pan'){ g={k:'pan',x:px,y:py,v:Object.assign({},BOARD.view)}; return; }
    if(tool==='hand'){ const hit=bdGrabAt(px,py);
      if(hit){ if(BOARD.run) bdStop(); bdPush(); BOARD.snap=null; BOARD.t=0; g={k:'grab',hit,last:bdM(px,py),moved:false,x:px,y:py}; if(isBody(hit.o)) BOARD.focus=hit.o.id; }
      else g={k:'pan',x:px,y:py,v:Object.assign({},BOARD.view)}; return; }
    if(tool==='select'){ const [x,y]=bdM(px,py), on=BOARD.sel.length&&BOARD.objs.some(o=>BOARD.sel.includes(o.id)&&bdDistTo(o,x,y)<16*bdPx());
      if(on){ bdPush(); g={k:'selmove',last:[x,y]}; } else g={k:'band',x0:px,y0:py,x1:px,y1:py}; return; }
    g={k:'draw',pts:[[px,py]],pres:[e.pressure||0.5]};
  });
  cv.addEventListener('pointermove',e=>{
    if(BOARD.tool==='erase'||g&&g.k==='erase'){ const q=pos(e); BOARD.cursor=q; } else BOARD.cursor=null;
    if(!ptrs.has(e.pointerId)) return; const [px,py]=pos(e); const p=ptrs.get(e.pointerId); p.x=px; p.y=py;
    if(pinch){ const ts=[...ptrs.values()].filter(q=>q.type==='touch'); if(ts.length<2) return; const [a,b]=ts, d=Math.hypot(a.x-b.x,a.y-b.y), cx=(a.x+b.x)/2, cy=(a.y+b.y)/2;
      const k=Math.max(0.25,Math.min(5,d/(pinch.d||1))), v0=pinch.v, ppm=Math.max(15,Math.min(400,v0.ppm*k));
      // точка под центром пальцев остаётся под ними
      const wx=(pinch.cx-v0.ox)/v0.ppm, wy=(bdH-pinch.cy+v0.oy)/v0.ppm;
      BOARD.view={ppm,ox:cx-wx*ppm,oy:cy-bdH+wy*ppm}; return; }
    if(!g) return;
    if(g.k==='erase'){ bdEraseAt(px,py); return; }
    if(g.k==='wire'){ bcWireMove(px,py); return; }
    if(g.k==='pan'){ BOARD.view.ox=g.v.ox+(px-g.x); BOARD.view.oy=g.v.oy+(py-g.y); return; }
    if(g.k==='band'){ g.x1=px; g.y1=py; BOARD.band=g; return; }
    if(g.k==='selmove'){ const [x,y]=bdM(px,py), dx=x-g.last[0], dy=y-g.last[1]; g.last=[x,y]; for(const o of BOARD.objs) if(BOARD.sel.includes(o.id)) bdMoveObj(o,dx,dy); return; }
    if(g.k==='grab'){ const [x,y]=bdM(px,py), dx=x-g.last[0], dy=y-g.last[1]; g.last=[x,y]; if(Math.hypot(px-g.x,py-g.y)>4) g.moved=true; const {o,h}=g.hit;
      if(h==='p1'){ const s=bdSnapPt(x,y,o); o.x1=s[0]; o.y1=s[1]; }
      else if(h==='p2'){ const s=bdSnapPt(x,y,o); o.x2=s[0]; o.y2=s[1]; }
      else if(h==='r1'||h==='r2'){ const e2=bdRodEnds(o), fx=h==='r1'?e2[2]:e2[0], fy=h==='r1'?e2[3]:e2[1]; const s=bdSnapPt(x,y,o); const nx=h==='r1'?s[0]:fx, ny=h==='r1'?s[1]:fy, mx=h==='r1'?fx:s[0], my=h==='r1'?fy:s[1];
        o.x=(nx+mx)/2; o.y=(ny+my)/2; o.L=Math.max(0.1,Math.hypot(mx-nx,my-ny)); o.th=Math.atan2(my-ny,mx-nx); }
      else if(h==='tip'){ const hh=bdVecPts(o); o.dx=x-hh[0]; o.dy=y-hh[1]; }
      else bdMoveObj(o,dx,dy);
      if(isBody(o)){ o.vx=0; o.vy=0; o.w=0; }
      return; }
    if(g.k==='draw'){ const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e]; for(const q of evs){ const r=cv.getBoundingClientRect(); g.pts.push([q.clientX-r.left,q.clientY-r.top]); g.pres.push(q.pressure||0.5); } BOARD.draft=g.pts; }
  });
  const end=e=>{
    ptrs.delete(e.pointerId); if(pinch){ if([...ptrs.values()].filter(q=>q.type==='touch').length<2) pinch=null; return; }
    const s=g; g=null; BOARD.draft=null; BOARD.band=null; if(!s) return;
    if(s.k==='erase'){ bdSave(); return; }
    if(s.k==='wire'){ bcWireEnd(); return; }
    if(s.k==='grab'){ if(!s.moved) bdEdit(s.hit.o); bdSave(); return; }
    if(s.k==='selmove'){ bdSave(); return; }
    if(s.k==='band'){ const a=bdM(Math.min(s.x0,s.x1),Math.max(s.y0,s.y1)), b=bdM(Math.max(s.x0,s.x1),Math.min(s.y0,s.y1));
      BOARD.sel=BOARD.objs.filter(o=>{ const p=bdAnchorPt(o); return p[0]>=a[0]&&p[0]<=b[0]&&p[1]>=a[1]&&p[1]<=b[1]; }).map(o=>o.id); bdSelBar(); return; }
    if(s.k==='draw') bdStroke(s.pts,s.pres);
  };
  cv.addEventListener('pointerup',end); cv.addEventListener('pointercancel',e=>{ ptrs.delete(e.pointerId); g=null; pinch=null; BOARD.draft=null; });
  cv.addEventListener('pointerleave',()=>{ BOARD.cursor=null; });
  cv.addEventListener('wheel',e=>{ e.preventDefault(); const [px,py]=pos(e), v=BOARD.view, k=Math.exp(-e.deltaY*0.0015), ppm=Math.max(15,Math.min(400,v.ppm*k));
    const wx=(px-v.ox)/v.ppm, wy=(bdH-py+v.oy)/v.ppm; BOARD.view={ppm,ox:px-wx*ppm,oy:py-bdH+wy*ppm}; },{passive:false});
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  const $b=id=>el.querySelector(id);
  $b('#bd-close').onclick=closeBoard; $b('#bd-undo').onclick=bdUndo; $b('#bd-redo').onclick=bdRedo;
  $b('#bd-help').onclick=()=>$b('#bd-helpbox').classList.toggle('hidden'); $b('#bd-helpx').onclick=()=>$b('#bd-helpbox').classList.add('hidden');
  $b('#bd-tool').onclick=()=>bdSetTool(BOARD.tool==='erase'?'pen':'erase');
  el.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>bdSetTool(b.dataset.tool));
  el.querySelectorAll('[data-opt]').forEach(b=>b.onclick=()=>{ BOARD.opts[b.dataset.opt]=!BOARD.opts[b.dataset.opt]; bdPaint(); });
  $b('#bd-go').onclick=()=>BOARD.run?bdStop():bdGo();
  $b('#bd-reset').onclick=bdReset;
  $b('#bd-step').onclick=()=>{ if(BOARD.run) bdStop(); if(!BOARD.snap){ bdGo(); bdStop(); } bdPrepare(); for(let i=0;i<16;i++) bdStep(1/480); bdRecord(); bdGoBtn(); };
  $b('#bd-scene').onclick=()=>{ const sc=BOARD.scene; if(!sc) return; closeBoard(); if(typeof openTopic==='function') openTopic(sc[0]); if(typeof openSim==='function') openSim(sc[1]); };
  $b('#bd-name').onclick=()=>{ const n=prompt('Имя доски',BOARD.name); if(n&&n.trim()){ const all=LS.get('boards',{})||{}; if(all[BOARD.name]){ all[n.trim()]=all[BOARD.name]; delete all[BOARD.name]; LS.set('boards',all); } BOARD.name=n.trim(); $b('#bd-name').textContent=BOARD.name; bdSave(); } };
  const mu=$b('#bd-mu'); mu.oninput=()=>{ BOARD.mu=+mu.value; $b('#bd-muv').textContent=String(BOARD.mu).replace('.',','); bdSave(); };
  el.querySelectorAll('#bd-gtabs [data-g]').forEach(b=>b.onclick=()=>{ BOARD.gk=b.dataset.g; el.querySelectorAll('#bd-gtabs [data-g]').forEach(x=>x.classList.toggle('on',x===b)); });
  el.querySelectorAll('#bd-selbar [data-s]').forEach(b=>b.onclick=()=>{ const sel=BOARD.objs.filter(o=>BOARD.sel.includes(o.id)); if(!sel.length) return; bdPush();
    if(b.dataset.s==='del'){ bdRemove(sel); }
    else if(b.dataset.s==='copy'){ const map={}, copies=JSON.parse(JSON.stringify(sel)); copies.forEach(c=>{ map[c.id]=bdNewId(); c.id=map[c.id]; });
      copies.forEach(c=>{ if(c.on!=null&&map[c.on]) c.on=map[c.on]; for(const k of ['a','b']) if(c[k]&&c[k].on!=null&&map[c[k].on]) c[k].on=map[c[k].on]; bdMoveObj(c,0.5,-0.5); BOARD.objs.push(c); }); BOARD.sel=copies.map(c=>c.id); }
    else if(b.dataset.s==='rot'){ let cx=0,cy=0; sel.forEach(o=>{ const p=bdAnchorPt(o); cx+=p[0]; cy+=p[1]; }); cx/=sel.length; cy/=sel.length; sel.forEach(o=>bdRotateObj(o,Math.PI/12,cx,cy)); }
    bdSelBar(); bdSave(); });
  $b('#bd-menu').onclick=e=>{ e.stopPropagation(); bdMenu(); };
  $b('#bd-parts').onclick=e=>{ e.stopPropagation(); const m=$b('#bd-menu-pop'); if(!m.classList.contains('hidden')&&m.classList.contains('bd-parts')){ m.classList.add('hidden'); return; } bcPartsMenu(); };
  $b('#bd-file').onchange=()=>{ const f=$b('#bd-file').files[0]; if(!f) return; const rd=new FileReader(); rd.onload=()=>{ try{ const d=JSON.parse(rd.result); bdPush(); bdLoad(d); BOARD.name=d.name||f.name.replace(/\.json$/,''); $b('#bd-name').textContent=BOARD.name; bdSave(); bdToast('Доска открыта из файла'); }catch(_){ bdToast('Это не файл доски'); } }; rd.readAsText(f); $b('#bd-file').value=''; };
  el.addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea')) return;
    const k=e.key.toLowerCase();
    if(e.key==='Escape'){ e.preventDefault(); if(!$b('#bd-pop').classList.contains('hidden')) bdHidePop(); else closeBoard(); }
    else if((e.ctrlKey||e.metaKey)&&k==='z'){ e.preventDefault(); e.shiftKey?bdRedo():bdUndo(); }
    else if((e.ctrlKey||e.metaKey)&&k==='y'){ e.preventDefault(); bdRedo(); }
    else if(k===' '){ e.preventDefault(); BOARD.run?bdStop():bdGo(); }
    else if(k==='p') bdSetTool('pen'); else if(k==='h') bdSetTool('hand'); else if(k==='s') bdSetTool('select'); else if(k==='e') bdSetTool('erase');
    else if((k==='delete'||k==='backspace')&&BOARD.sel.length){ bdPush(); bdRemove(BOARD.objs.filter(o=>BOARD.sel.includes(o.id))); bdSelBar(); bdSave(); }
    e.stopPropagation(); });
  el.tabIndex=-1;
  document.addEventListener('keydown',e=>{ if(boardOpen()&&!e.target.closest('#board')){ if(e.key==='Escape'){ e.preventDefault(); closeBoard(); } } },true);
  requestAnimationFrame(fit);
}
function hideMenus(){ const m=document.getElementById('bd-menu-pop'); if(m) m.classList.add('hidden'); }
function bdMenu(){
  const m=document.getElementById('bd-menu-pop'); if(!m.classList.contains('hidden')&&!m.classList.contains('bd-parts')){ m.classList.add('hidden'); return; }
  m.classList.remove('bd-parts'); m.style.left=''; m.style.top=''; m.style.right='';
  const boards=Object.keys(LS.get('boards',{})||{});
  m.innerHTML=`<div class="bd-mh">Шаблоны задач</div><div class="bd-mgrid">${Object.keys(BD_TEMPLATES).map(k=>`<button data-tpl="${k}">${BD_TEMPLATES[k].t}</button>`).join('')}</div>
    <div class="bd-mh">Цепи</div><div class="bd-mgrid">${typeof BC_TEMPLATES!=='undefined'?Object.keys(BC_TEMPLATES).map(k=>`<button data-ct="${k}">${BC_TEMPLATES[k].t}</button>`).join(''):''}</div>
    <div class="bd-mh">Доски</div>
    <div class="bd-mrow"><button data-m="new">Новая</button><button data-m="dup">Копия этой</button>${boards.length>1?`<select data-m="open"><option value="">Открыть…</option>${boards.map(n=>`<option${n===BOARD.name?' selected':''}>${n.replace(/</g,'&lt;')}</option>`).join('')}</select>`:''}</div>
    <div class="bd-mrow"><button data-m="png">Картинка PNG</button><button data-m="json">В файл</button><button data-m="load">Из файла</button><button data-m="link">Ссылка</button></div>
    <div class="bd-mh">Вид</div>
    <div class="bd-mrow">${[['chalk','Школьная доска'],['hideNums','Скрыть числа (учителю)'],['left','Панель для левши']].map(([k,t])=>`<button data-o="${k}" class="${BOARD.opts[k]?'on':''}">${t}</button>`).join('')}<button data-m="fitall">Показать всё</button></div>
    <div class="bd-mh">Почерк</div>
    <div class="bd-mrow"><button data-m="glyphs">Научить доску моему почерку</button><span class="bd-mnote">${Object.keys(bdGlyphs()).length} знаков из ${BD_GLYPHS.length}</span></div>`;
  m.classList.remove('hidden');
  const close=()=>m.classList.add('hidden');
  m.querySelectorAll('[data-tpl]').forEach(b=>b.onclick=()=>{ close(); bdTemplate(b.dataset.tpl); });
  m.querySelectorAll('[data-ct]').forEach(b=>b.onclick=()=>{ close(); bcTemplate(b.dataset.ct); });
  m.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{ BOARD.opts[b.dataset.o]=!BOARD.opts[b.dataset.o]; bdPaint(); b.classList.toggle('on'); });
  const sel=m.querySelector('select[data-m="open"]'); if(sel) sel.onchange=()=>{ const all=LS.get('boards',{})||{}; if(all[sel.value]){ bdSave(); BOARD.name=sel.value; bdLoad(all[sel.value]); document.getElementById('bd-name').textContent=BOARD.name; close(); } };
  m.querySelectorAll('button[data-m]').forEach(b=>b.onclick=()=>{ const k=b.dataset.m; close();
    if(k==='new'){ bdSave(); const all=LS.get('boards',{})||{}; let i=1; while(all['Доска '+i]) i++; BOARD.name='Доска '+i; bdLoad({objs:[]}); document.getElementById('bd-name').textContent=BOARD.name; bdSave(); }
    else if(k==='dup'){ bdSave(); BOARD.name=BOARD.name+' (копия)'; document.getElementById('bd-name').textContent=BOARD.name; bdSave(); bdToast('Сделана копия доски'); }
    else if(k==='png'){ const a=document.createElement('a'); a.download=BOARD.name+'.png'; a.href=BOARD.cv.toDataURL('image/png'); a.click(); }
    else if(k==='json'){ const blob=new Blob([JSON.stringify({name:BOARD.name,objs:BOARD.snap?BOARD.snap.objs:BOARD.objs,mu:BOARD.mu,view:BOARD.view},null,1)],{type:'application/json'}), a=document.createElement('a'); a.download=BOARD.name+'.json'; a.href=URL.createObjectURL(blob); a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); }
    else if(k==='load') document.getElementById('bd-file').click();
    else if(k==='link'){ const s=JSON.stringify({objs:BOARD.snap?BOARD.snap.objs:BOARD.objs,mu:BOARD.mu}), url=location.href.split('#')[0]+'#board='+btoa(unescape(encodeURIComponent(s)));
      if(navigator.clipboard) navigator.clipboard.writeText(url).then(()=>bdToast('Ссылка на доску скопирована'),()=>prompt('Ссылка на доску',url)); else prompt('Ссылка на доску',url); }
    else if(k==='fitall') bdFitAll();
    else if(k==='glyphs') bdGlyphDialog();
  });
}
function bdFitAll(){
  const pts=[]; for(const o of BOARD.objs){ if(o.type==='vec'&&o.on==null) continue; pts.push(bdAnchorPt(o)); if(o.type==='line'||o.type==='el') pts.push([o.x1,o.y1],[o.x2,o.y2]); if(isBody(o)) pts.push([o.x,o.y]); }
  if(!pts.length) return; let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(const p of pts){ x0=Math.min(x0,p[0]); y0=Math.min(y0,p[1]); x1=Math.max(x1,p[0]); y1=Math.max(y1,p[1]); }
  // свободная часть листа: снизу кнопки и график, сверху таблица сил
  const top=110, bottom=BOARD.opts.graph?220:120, H=Math.max(120,bdH-top-bottom), W=Math.max(120,bdW-40);
  const ppm=Math.max(15,Math.min(140,0.9*Math.min(W/Math.max(1,x1-x0),H/Math.max(1,y1-y0))));
  const cxs=bdW/2, cys=top+H/2;
  BOARD.view={ppm,ox:cxs-(x0+x1)/2*ppm,oy:cys-bdH+(y0+y1)/2*ppm};
  // поле g — в правый верхний угол видимой части
  for(const o of BOARD.objs) if(o.type==='vec'&&o.on==null){ const p=bdM(bdW-230,top+10); o.x=p[0]; o.y=p[1]; }
}
/* обучение почерку: каждый знак — по два образца */
function bdGlyphDialog(){
  const box=document.getElementById('bd-glyphs'); const G=bdGlyphs(); let i=0;
  const next=()=>{ const sym=BD_GLYPHS[i]; const have=(G[sym]||[]).length;
    box.innerHTML=`<h3>Почерк: ${i+1} из ${BD_GLYPHS.length}</h3><p>Напишите в рамке знак <b class="bd-gsym">${sym}</b> — так, как пишете в тетради. Образцов: ${have}.</p>
      <canvas id="bd-gcv" width="260" height="200"></canvas>
      <div class="bd-mrow"><button data-g="clear">Стереть</button><button data-g="save" class="pri">Запомнить</button><button data-g="skip">Дальше</button><button data-g="done">Готово</button>${have?'<button data-g="forget">Забыть этот знак</button>':''}</div>`;
    box.classList.remove('hidden');
    const cv=box.querySelector('#bd-gcv'), c=cv.getContext('2d'); let strokes=[], cur=null;
    const draw=()=>{ c.clearRect(0,0,260,200); c.strokeStyle=bdCss('--line'); c.strokeRect(0.5,0.5,259,199); c.strokeStyle=bdCss('--ink'); c.lineWidth=4; c.lineCap='round'; c.lineJoin='round';
      for(const s of strokes){ c.beginPath(); s.forEach((p,k)=>k?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])); c.stroke(); } };
    draw();
    cv.onpointerdown=e=>{ const r=cv.getBoundingClientRect(); cur=[[e.clientX-r.left,e.clientY-r.top]]; strokes.push(cur); try{ cv.setPointerCapture(e.pointerId); }catch(_){} };
    cv.onpointermove=e=>{ if(!cur) return; const r=cv.getBoundingClientRect(); cur.push([e.clientX-r.left,e.clientY-r.top]); draw(); };
    cv.onpointerup=()=>{ cur=null; };
    box.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{ const k=b.dataset.g;
      if(k==='clear'){ strokes=[]; draw(); }
      else if(k==='save'){ if(!strokes.length) return; const cl=bdCloud(strokes); if(cl){ (G[sym]=G[sym]||[]).push(cl); LS.set('bdGlyphs',G); } if((G[sym]||[]).length>=2) i=(i+1)%BD_GLYPHS.length; next(); }
      else if(k==='skip'){ i=(i+1)%BD_GLYPHS.length; next(); }
      else if(k==='forget'){ delete G[sym]; LS.set('bdGlyphs',G); next(); }
      else { box.classList.add('hidden'); bdToast(`Доска знает ${Object.keys(G).length} знаков. Пишите подписи рядом с фигурами`); } }); };
  next();
}

/* ---------------- запись и рисунок ---------------- */
function bdRecord(){
  const o=BOARD.objs.find(x=>x.id===BOARD.focus);
  if(o){ const E=bdEnergy(o); BOARD.hist.push({t:BOARD.t,x:o.x,y:o.y,v:Math.hypot(o.vx,o.vy),K:E.K,U:E.U,S:bdSpringEnergy()}); if(BOARD.hist.length>2400) BOARD.hist.splice(0,BOARD.hist.length-2400); }
  for(const b of bdBodies()){ const tr=BOARD.trails[b.id]||(BOARD.trails[b.id]=[]); tr.push([b.x,b.y]); if(tr.length>1500) tr.shift(); }
  if(BOARD.opts.strobe&&(!BOARD._lastStrobe||BOARD.t-BOARD._lastStrobe>=0.2-1e-9)){ BOARD._lastStrobe=BOARD.t; BOARD.strobe.push(bdBodies().map(b=>JSON.parse(JSON.stringify({type:b.type,x:b.x,y:b.y,th:b.th,r:b.r,L:b.L,bw:b.bw,bh:b.bh})))); if(BOARD.strobe.length>40) BOARD.strobe.shift(); }
}
function bdLoop(){
  if(BOARD.raf) return; let prev=performance.now(), acc=0;
  const tick=now=>{
    BOARD.raf=0; if(!boardOpen()) return;
    const dt=Math.min(0.05,(now-prev)/1000); prev=now;
    if(BOARD.run){ const n=Math.max(1,Math.round(dt*480)); for(let i=0;i<n;i++) bdStep(dt/n); acc+=dt; if(acc>=1/30){ acc=0; bdRecord(); }
      const vw=bdW/BOARD.view.ppm, vh=bdH/BOARD.view.ppm;
      if(bdBodies().length&&bdBodies().every(o=>{ const s=bdS(o.x,o.y); return s[0]<-bdW*2||s[0]>bdW*3||s[1]<-bdH*2||s[1]>bdH*3; })) bdStop(); void vw; void vh; }
    bdDraw(); BOARD.raf=requestAnimationFrame(tick);
  };
  BOARD.raf=requestAnimationFrame(tick);
}
function bdArrow(ctx,ax,ay,bx,by,col,wd){
  ctx.strokeStyle=col; ctx.fillStyle=col; ctx.lineWidth=wd||2.5; ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
  const a=Math.atan2(by-ay,bx-ax), h=Math.min(12,Math.hypot(bx-ax,by-ay)*0.5); ctx.beginPath(); ctx.moveTo(bx,by); ctx.lineTo(bx-h*Math.cos(a-0.4),by-h*Math.sin(a-0.4)); ctx.lineTo(bx-h*Math.cos(a+0.4),by-h*Math.sin(a+0.4)); ctx.closePath(); ctx.fill();
}
function bdShapePath(ctx,b){
  if(b.type==='ball'){ const c=bdS(b.x,b.y); ctx.beginPath(); ctx.arc(c[0],c[1],b.r*BOARD.view.ppm,0,7); }
  else if(b.type==='box'){ const pts=bdBoxPts(b).map(p=>bdS(p[0],p[1])); ctx.beginPath(); pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx.closePath(); }
  else { const e=bdRodEnds(b), a=bdS(e[0],e[1]), c=bdS(e[2],e[3]); ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(c[0],c[1]); }
}
function bdDraw(){
  const ctx=BOARD.ctx; if(!ctx) return; const ppm=BOARD.view.ppm;
  const ink=bdCss('--ink'), ink2=bdCss('--ink-2'), ink3=bdCss('--ink-3'), line=bdCss('--line'), acc=bdCss('--accent'), meas=bdCss('--measure'), dang=bdCss('--danger'), sec=bdCss('--second'), ok=bdCss('--ok');
  const chalk=BOARD.opts.chalk;
  ctx.fillStyle=bdCss('--canvas'); ctx.fillRect(0,0,bdW,bdH);
  // сетка: шаг подстраивается под масштаб
  let st=1; while(st*ppm<40) st*=2; while(st*ppm>160) st/=2;
  const [wx0,wy1]=bdM(0,0), [wx1,wy0]=bdM(bdW,bdH);
  ctx.strokeStyle=line; ctx.globalAlpha=.55; ctx.lineWidth=1;
  for(let x=Math.ceil(wx0/st)*st;x<=wx1;x+=st){ const s=bdS(x,0)[0]; ctx.beginPath(); ctx.moveTo(Math.round(s)+.5,0); ctx.lineTo(Math.round(s)+.5,bdH); ctx.stroke(); }
  for(let y=Math.ceil(wy0/st)*st;y<=wy1;y+=st){ const s=bdS(0,y)[1]; ctx.beginPath(); ctx.moveTo(0,Math.round(s)+.5); ctx.lineTo(bdW,Math.round(s)+.5); ctx.stroke(); }
  ctx.globalAlpha=1; ctx.fillStyle=ink3; ctx.font='11px ui-monospace,monospace'; ctx.textAlign='right'; ctx.fillText(`клетка — ${String(st).replace('.',',')} м`,bdW-12,18); ctx.textAlign='left';
  const font=(px,b)=>`${b?'600 ':''}${px}px ${chalk?'"Comic Sans MS",cursive,':''}ui-sans-serif,system-ui,sans-serif`;
  const S=bdS, sel=new Set(BOARD.sel);
  // предсказание и следы
  if(BOARD.pred){ ctx.strokeStyle=meas; ctx.setLineDash([7,6]); ctx.lineWidth=2.5; ctx.beginPath(); BOARD.pred.forEach((p,i)=>{ const q=S(p[0],p[1]); i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]); }); ctx.stroke(); ctx.setLineDash([]); }
  if(BOARD.opts.trail) for(const id of Object.keys(BOARD.trails)){ const tr=BOARD.trails[id]; ctx.strokeStyle=acc; ctx.globalAlpha=.5; ctx.lineWidth=1.6; ctx.beginPath(); tr.forEach((p,i)=>{ const q=S(p[0],p[1]); i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]); }); ctx.stroke(); ctx.globalAlpha=1; }
  if(BOARD.opts.strobe) for(const fr of BOARD.strobe) for(const b of fr){ ctx.strokeStyle=ink3; ctx.globalAlpha=.35; ctx.lineWidth=b.type==='rod'?4:1.5; bdShapePath(ctx,b); ctx.stroke(); ctx.globalAlpha=1; }
  for(const o of BOARD.objs){
    const hl=sel.has(o.id);
    if(o.type==='ink'){ ctx.strokeStyle=o.color||ink2; ctx.lineWidth=o.wd||2.2; ctx.lineCap='round'; ctx.lineJoin='round'; ctx.beginPath(); o.pts.forEach((p,i)=>{ const q=S(p[0],p[1]); i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]); }); ctx._skOff=true; ctx.stroke(); ctx._skOff=false; }
    else if(o.type==='line'){ const a=S(o.x1,o.y1), b=S(o.x2,o.y2);
      ctx.strokeStyle=hl?acc:ink; ctx.lineWidth=3; ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
      const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1, ux=(b[0]-a[0])/L, uy=(b[1]-a[1])/L; ctx.lineWidth=1.2; ctx.strokeStyle=ink3;
      if(!o.wedge) for(let s=6;s<L;s+=12){ const x=a[0]+ux*s, y=a[1]+uy*s; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+uy*8-ux*6,y-ux*8-uy*6); ctx.stroke(); }
      if(o.mu!=null){ ctx.fillStyle=ink3; ctx.font=font(11); ctx.fillText(`μ = ${bdNum(o.mu)}`,(a[0]+b[0])/2+6,(a[1]+b[1])/2-6); } }
    else if(o.type==='pulley'){ const c=S(o.x,o.y), r=o.r*ppm; ctx.strokeStyle=hl?acc:ink; ctx.lineWidth=2.5; ctx.beginPath(); ctx.arc(c[0],c[1],r,0,7); ctx.stroke(); ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(c[0],c[1],3,0,7); ctx.fill(); }
  }
  // связи
  for(const L of BOARD.objs){ if(L.type!=='link') continue; const a=bdEnd(L.a), b=L.b?bdEnd(L.b):null; if(!a) continue; const pa=S(a[0],a[1]), hl=sel.has(L.id);
    if(L.kind==='rope'){ const P=BOARD.objs.find(o=>o.id===L.via); if(!P) continue; const sides=[a].concat(b?[b]:[]);
      ctx.strokeStyle=hl?acc:ink2; ctx.lineWidth=1.8; for(const e of sides){ const t=[P.x+(e[0]<P.x?-P.r:P.r),P.y], pe=S(e[0],e[1]), pt=S(t[0],t[1]); ctx.beginPath(); ctx.moveTo(pe[0],pe[1]); ctx.lineTo(pt[0],pt[1]); ctx.stroke(); }
      if(b){ const c=S(P.x,P.y); ctx.beginPath(); ctx.arc(c[0],c[1],P.r*ppm,Math.PI,2*Math.PI); ctx.stroke(); }
      continue; }
    if(!b) continue; const pb=S(b[0],b[1]);
    if(L.kind==='spring'){ const n=12, dx=pb[0]-pa[0], dy=pb[1]-pa[1], d=Math.hypot(dx,dy)||1, ux=dx/d, uy=dy/d, wv=7; ctx.strokeStyle=hl?acc:sec; ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(pa[0],pa[1]);
      for(let i=1;i<n;i++){ const s=i/n*d, o2=(i%2?1:-1)*wv; ctx.lineTo(pa[0]+ux*s-uy*o2,pa[1]+uy*s+ux*o2); } ctx.lineTo(pb[0],pb[1]); ctx.stroke();
      ctx.fillStyle=sec; ctx.font=font(11); ctx.fillText(`k = ${bdNum(L.k)} Н/м`,(pa[0]+pb[0])/2+10,(pa[1]+pb[1])/2); }
    else { ctx.strokeStyle=hl?acc:L.kind==='bar'?ink:ink2; ctx.lineWidth=L.kind==='bar'?4:1.8; ctx.beginPath(); ctx.moveTo(pa[0],pa[1]); ctx.lineTo(pb[0],pb[1]); ctx.stroke(); }
    for(const [e,p] of [[L.a,pa],[L.b,pb]]) if(e&&e.on==null&&e.x!=null){ ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(p[0],p[1],3.5,0,7); ctx.fill(); }
    if(BOARD.opts.forces&&BOARD.t>0&&L.kind!=='spring'&&Math.abs(L._T)>0.01){ ctx.fillStyle=ink2; ctx.font=font(12,true); ctx.fillText(`T = ${bdNum2(Math.abs(L._T))} Н`,(pa[0]+pb[0])/2+8,(pa[1]+pb[1])/2); } }
  // тела
  for(const o of bdBodies()){ const hl=sel.has(o.id)||o.id===BOARD.focus&&BOARD.opts.graph;
    if(o.type==='rod'){ const e=bdRodEnds(o), a=S(e[0],e[1]), b=S(e[2],e[3]); ctx.strokeStyle=hl?acc:sec; ctx.lineWidth=7; ctx.lineCap='round'; ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
      ctx.fillStyle=ink3; ctx.font=font(11); ctx.fillText('A',a[0]-14,a[1]-6); ctx.fillText('B',b[0]+6,b[1]-6); }
    else { ctx.fillStyle=o.q?(o.q>0?dang:acc):acc; ctx.globalAlpha=.18; bdShapePath(ctx,o); ctx.fill(); ctx.globalAlpha=1; ctx.strokeStyle=hl?meas:acc; ctx.lineWidth=hl?3:2.5; ctx.stroke();
      if(o.type==='ball'&&o.r*ppm>12){ const c=S(o.x,o.y), r=o.r*ppm; ctx.strokeStyle=acc; ctx.globalAlpha=.6; ctx.lineWidth=1.2; ctx.beginPath(); ctx.moveTo(c[0],c[1]); ctx.lineTo(c[0]+r*Math.cos(-o.th),c[1]+r*Math.sin(-o.th)); ctx.stroke(); ctx.globalAlpha=1; } }
    const c=S(o.x,o.y); ctx.fillStyle=ink; ctx.font=font(12,true); ctx.textAlign='center';
    ctx.fillText(`${bdNum(o.m)} кг${o.q?` · ${o.q>0?'+':''}${bdNum(o.q*1e6)} мкКл`:''}`,c[0],o.type==='rod'?c[1]-12:c[1]+4); ctx.textAlign='left'; }
  // шарниры
  for(const p of BOARD.objs){ if(p.type!=='pin') continue; const q=bdEnd(p.a); if(!q) continue; const s=S(q[0],q[1]);
    ctx.fillStyle=bdCss('--canvas'); ctx.strokeStyle=ink; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(s[0],s[1],6,0,7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s[0]-8,s[1]+14); ctx.lineTo(s[0],s[1]+5); ctx.lineTo(s[0]+8,s[1]+14); ctx.stroke(); }
  // нарисованные векторы
  for(const v of BOARD.objs){ if(v.type!=='vec') continue; const h=bdVecPts(v); if(!h) continue;
    const a=S(h[0],h[1]), b=S(h[2],h[3]), kind=v.label&&v.label.kind, col=kind==='force'?dang:kind==='vel'?ok:kind==='acc'?meas:kind==='field'?sec:ink3;
    if(!v.label){ ctx.setLineDash([6,5]); } bdArrow(ctx,a[0],a[1],b[0],b[1],sel.has(v.id)?acc:col,2.5); ctx.setLineDash([]);
    ctx.fillStyle=col; ctx.font=font(13,true); ctx.fillText(bdLabelText(v.label)+(v.on==null&&v.label?' (все тела)':''),b[0]+8,b[1]+(b[1]>a[1]?14:-6)); }
  // настоящие силы во время движения
  if(BOARD.opts.forces&&(BOARD.run||BOARD.t>0)){
    const colOf={mg:meas,ma:meas,N:ok,'Fтр':dang,T:ink2,'Fупр':sec,'Fсопр':ink3,'Fкул':acc,qE:acc,'Rоси':ink2,'Fтяги':ink2};
    for(const o of bdBodies()){ const F=o._F||{}, keys=Object.keys(F).filter(k=>Math.hypot(F[k].fx,F[k].fy)>1e-3); if(!keys.length) continue;
      const mx=Math.max(...keys.map(k=>Math.hypot(F[k].fx,F[k].fy))), sc=Math.min(80/mx,90)/ppm;
      for(const k of keys){ const f=F[k], m=Math.hypot(f.fx,f.fy); if(m<mx*0.02) continue; const p=S(f.x,f.y), e=S(f.x+f.fx*sc,f.y+f.fy*sc);
        bdArrow(ctx,p[0],p[1],e[0],e[1],colOf[k]||dang,2); ctx.fillStyle=colOf[k]||dang; ctx.font=font(11,true); ctx.fillText(`${k} ${bdNum2(m)}`,e[0]+4,e[1]-4); } } }
  // кольцо ластика: что попадёт в него, то и сотрётся
  if(BOARD.cursor&&BOARD.tool==='erase'){ const c=BOARD.cursor; ctx.strokeStyle=dang; ctx.lineWidth=1.5; ctx.setLineDash([4,3]); ctx.beginPath(); ctx.arc(c[0],c[1],16,0,7); ctx.stroke(); ctx.setLineDash([]);
    const [x,y]=bdM(c[0],c[1]), o=bdAnyAt(x,y,16*bdPx()); if(o){ ctx.save(); ctx.globalAlpha=.35; ctx.strokeStyle=dang; ctx.lineWidth=8; if(isBody(o)){ bdShapePath(ctx,o); ctx.stroke(); } else if(o.type==='line'){ const a=S(o.x1,o.y1), b=S(o.x2,o.y2); ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke(); } ctx.restore(); } }
  // рамка выделения и черновик штриха
  if(BOARD.band){ const g=BOARD.band; ctx.strokeStyle=acc; ctx.setLineDash([5,4]); ctx.lineWidth=1.2; ctx.strokeRect(Math.min(g.x0,g.x1),Math.min(g.y0,g.y1),Math.abs(g.x1-g.x0),Math.abs(g.y1-g.y0)); ctx.setLineDash([]); }
  if(BOARD.draft){ ctx.strokeStyle=BOARD.tool==='predict'?meas:(BOARD.ink||ink); ctx.lineWidth=2.5; ctx.lineCap='round'; ctx.lineJoin='round'; ctx.beginPath(); BOARD.draft.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1])); ctx._skOff=true; ctx.stroke(); ctx._skOff=false;
    // пока ведёте прямую — длина и угол
    const d=BOARD.draft, a=d[0], b=d[d.length-1]; if(d.length>4){ const A=bdM(a[0],a[1]), B=bdM(b[0],b[1]), L=Math.hypot(B[0]-A[0],B[1]-A[1]);
      if(L>0.3){ ctx.fillStyle=ink3; ctx.font=font(11); ctx.fillText(`${bdNum2(L)} м · ${Math.round(Math.atan2(B[1]-A[1],B[0]-A[0])*180/Math.PI)}°`,b[0]+10,b[1]+16); } } }
  if(typeof bcDraw==='function') bcDraw(ctx);
  bdInfo(); if(BOARD.opts.graph) bdGraph();
}
function bdInfo(){
  const info=document.getElementById('bd-info'); if(!info) return;
  const o=BOARD.objs.find(x=>x.id===BOARD.focus);
  if(!(BOARD.t>0||BOARD.run)||!o||!isBody(o)){ info.innerHTML=''; return; }
  const v=Math.hypot(o.vx,o.vy), F=o._F||{}, E=bdEnergy(o);
  let sx=0,sy=0; const rows=Object.keys(F).filter(k=>Math.hypot(F[k].fx,F[k].fy)>1e-3).map(k=>{ sx+=F[k].fx; sy+=F[k].fy; return `<span>${k} = ${bdNum2(Math.hypot(F[k].fx,F[k].fy))} Н</span>`; });
  info.innerHTML=`<b>t = ${BOARD.t.toFixed(2).replace('.',',')} с · ${{ball:'шар',rod:'стержень',box:'брусок'}[o.type]} ${bdNum(o.m)} кг</b>`+
    `<span>v = ${bdNum2(v)} м/с${o.type!=='ball'||o.w?`, ω = ${bdNum2(o.w)} рад/с`:''}</span>`+
    `<span>K = ${bdNum2(E.K)} Дж, U = ${bdNum2(E.U)} Дж</span>`+
    (rows.length?`<em>силы:</em>${rows.join('')}<span>ΣF = ${bdNum2(Math.hypot(sx,sy))} Н ≈ m·a</span>`:'');
}
function bdGraph(){
  const cv=document.getElementById('bd-graph'); if(!cv) return; const c=cv.getContext('2d'), W=cv.width, H=cv.height, k=BOARD.gk||'v', h=BOARD.hist;
  c.fillStyle=bdCss('--panel'); c.fillRect(0,0,W,H); c.strokeStyle=bdCss('--line'); c.strokeRect(0.5,0.5,W-1,H-1);
  c.fillStyle=bdCss('--ink-3'); c.font='11px ui-monospace,monospace';
  if(!bdBodies().length&&typeof bcGraphInto==='function'&&bcGraphInto(c,W,H)) return;
  if(h.length<2){ c.fillText('графики — после «Оживить»',12,H/2); return; }
  const series=k==='E'?[['K',r=>r.K,bdCss('--accent')],['U',r=>r.U,bdCss('--measure')],['K+U+пружины',r=>r.K+r.U+r.S,bdCss('--ink-2')]]:[[k,r=>r[k],bdCss('--accent')]];
  let lo=1e9,hi=-1e9; for(const r of h) for(const s of series){ const y=s[1](r); lo=Math.min(lo,y); hi=Math.max(hi,y); } if(hi-lo<1e-6){ hi+=1; lo-=1; }
  const t0=h[0].t, t1=h[h.length-1].t||1, X=t=>8+(W-16)*(t-t0)/((t1-t0)||1), Y=y=>H-16-(H-30)*(y-lo)/(hi-lo);
  series.forEach(([n,f,col],i)=>{ c.strokeStyle=col; c.lineWidth=1.8; c.beginPath(); h.forEach((r,j)=>{ const x=X(r.t), y=Y(f(r)); j?c.lineTo(x,y):c.moveTo(x,y); }); c.stroke();
    c.fillStyle=col; c.fillText(n,10+i*60,12); });
  c.fillStyle=bdCss('--ink-3'); c.fillText(bdNum2(hi),W-50,12); c.fillText(bdNum2(lo),W-50,H-4); c.fillText(`${bdNum2(t1)} с`,10,H-4);
}

/* ---------------- задача → доска ---------------- */
const BD_FROM_SIM={incline:'incline',proj2d:'projectile',pendulum:'pendulum',spring:'spring',momentum:'collision',impact:'collision',rotor:'atwood',statics:'ladder'};
function boardTemplateFor(sim){ return BD_FROM_SIM[sim]||null; }
function openBoardFor(sim,setup){
  const id=boardTemplateFor(sim); if(!id) return;
  let P={}; try{ if(typeof SIMS!=='undefined'&&SIMS[sim]) for(const p of SIMS[sim].params||[]) if(p.key) P[p.key]=p.default; }catch(_){}
  Object.assign(P,setup||{});
  openBoard(); BOARD.name='Задача: '+BD_TEMPLATES[id].t; document.getElementById('bd-name').textContent=BOARD.name;
  requestAnimationFrame(()=>{ if(BOARD.fit) BOARD.fit(); bdTemplate(id,P); });
}
/* ссылка «#board=…» открывает присланную доску */
setTimeout(()=>{ try{ if(/^#board=/.test(location.hash)){ const d=JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(7))))); history.replaceState(null,'',location.href.split('#')[0]); BOARD.name='Присланная доска'; openBoard(d); } }catch(_){} },1600);
