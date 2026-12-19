'use strict';
/* ===================== ДОСКА: ДЕТАЛИ И ЦЕПИ (13.0) =====================
   Два конструктора поверх доски (js/board.js).

   1. Машина Атвуда из деталей. «Детали» → блок (с креплением к потолку),
      груз, стол, поле тяжести. Инструмент «Нить через блок»: коснитесь
      груза, блока и второго груза — нить готова. Физика — та же, что у
      нарисованных от руки тел.

   2. Электрические цепи. Выберите элемент — провод, резистор, конденсатор,
      батарею, ключ, лампу, амперметр, вольтметр — и проведите его от узла
      к узлу (узлы прилипают к сетке через 0,5 м). Касание элемента —
      значение; касание ключа во время работы — замкнуть или разомкнуть.
      «Оживить» считает цепь методом узловых потенциалов: конденсатор —
      проводимость C/dt с источником тока по прошлому напряжению (неявный
      Эйлер, устойчив при любом шаге), батарея — ЭДС с внутренним
      сопротивлением (эквивалент Нортона). Ток показан бегущими точками,
      рядом — U и I, в углу — график U(t) и I(t) выбранного элемента.

   Элемент цепи — объект доски {type:'el', kind, x1,y1,x2,y2, val, …}: его
   сохраняют, отменяют, стирают и двигают так же, как остальные фигуры.     */

const BC_KINDS={
  wire:{t:'Провод',      unit:'',    def:0},
  R:   {t:'Резистор',    unit:'Ом',  def:10,  sym:'R'},
  C:   {t:'Конденсатор', unit:'мкФ', def:1000,sym:'C'},
  bat: {t:'Батарея',     unit:'В',   def:6,   sym:'ℰ'},
  sw:  {t:'Ключ',        unit:'',    def:0},
  lamp:{t:'Лампа',       unit:'Ом',  def:12,  sym:'R'},
  amm: {t:'Амперметр',   unit:'',    def:0},
  volt:{t:'Вольтметр',   unit:'',    def:0}
};
const BC_STEP=0.5;                       // шаг узлов, м
const bcSnap=v=>Math.round(v/BC_STEP)*BC_STEP;
const bcKey=(x,y)=>Math.round(x*100)+','+Math.round(y*100);
function bcEls(){ return BOARD.objs.filter(o=>o.type==='el'); }
function bcHas(){ return BOARD.objs.some(o=>o.type==='el'&&o.kind!=='wire'); }
const bcFmt=(x,u)=>{ const a=Math.abs(x); let s; if(a>=100) s=String(Math.round(x)); else if(a>=10) s=x.toFixed(1); else if(a>=0.01) s=x.toFixed(2); else if(a<1e-4) s='0'; else s=x.toExponential(1);
  return s.replace('.',',')+(u?' '+u:''); };

/* ---------------- расчёт ---------------- */
function bcSolve(dt){
  const els=bcEls(); if(!els.length) return;
  const idx=new Map(); const nodeOf=(x,y)=>{ const k=bcKey(x,y); if(!idx.has(k)) idx.set(k,idx.size); return idx.get(k); };
  for(const o of els){ o._a=nodeOf(o.x1,o.y1); o._b=nodeOf(o.x2,o.y2); }
  const n=idx.size; if(n<2) return;
  const G=Array.from({length:n},()=>new Float64Array(n)), I=new Float64Array(n);
  const stamp=(a,b,g)=>{ G[a][a]+=g; G[b][b]+=g; G[a][b]-=g; G[b][a]-=g; };
  const src=(a,b,i)=>{ I[b]+=i; I[a]-=i; };              // ток i втекает в узел b
  for(let i=0;i<n;i++) G[i][i]+=1e-9;                      // утечка: висящий узел не ломает систему
  for(const o of els){
    const a=o._a,b=o._b;
    if(o.kind==='wire'||o.kind==='amm'||(o.kind==='sw'&&o.on)) stamp(a,b,1e3);
    else if(o.kind==='volt') stamp(a,b,1e-7);
    else if(o.kind==='R'||o.kind==='lamp') stamp(a,b,1/Math.max(1e-3,o.val));
    else if(o.kind==='C'){ const g=Math.max(1e-12,o.val*1e-6)/dt; stamp(a,b,g); src(b,a,g*(o.u||0)); }
    else if(o.kind==='bat'){ const r=Math.max(0.01,o.r!=null?o.r:0.5), g=1/r; stamp(a,b,g); src(a,b,o.val*g); }
  }
  // земля — узел 0: решаем остальные (Гаусс с выбором главного)
  const m=n-1, A=[]; for(let i=0;i<m;i++){ const row=new Float64Array(m+1); for(let j=0;j<m;j++) row[j]=G[i+1][j+1]; row[m]=I[i+1]; A.push(row); }
  for(let c=0;c<m;c++){ let p=c; for(let r=c+1;r<m;r++) if(Math.abs(A[r][c])>Math.abs(A[p][c])) p=r;
    if(p!==c){ const t=A[p]; A[p]=A[c]; A[c]=t; } const d=A[c][c]; if(Math.abs(d)<1e-300) continue;
    for(let r=c+1;r<m;r++){ const k=A[r][c]/d; if(!k) continue; for(let j=c;j<=m;j++) A[r][j]-=k*A[c][j]; } }
  const V=new Float64Array(n); for(let i=m-1;i>=0;i--){ let s=A[i][m]; for(let j=i+1;j<m;j++) s-=A[i][j]*V[j+1]; V[i+1]=Math.abs(A[i][i])>1e-300?s/A[i][i]:0; }
  for(const o of els){
    const u=V[o._a]-V[o._b]; let i=0;
    if(o.kind==='wire'||o.kind==='amm'||(o.kind==='sw'&&o.on)) i=u*1e3;
    else if(o.kind==='R'||o.kind==='lamp') i=u/Math.max(1e-3,o.val);
    else if(o.kind==='C'){ const g=Math.max(1e-12,o.val*1e-6)/dt; i=g*(u-(o.u||0)); o.u=u; }
    else if(o.kind==='bat'){ const r=Math.max(0.01,o.r!=null?o.r:0.5); i=(u+o.val)/r; }
    else if(o.kind==='volt') i=u*1e-7;
    o._u=u; o._i=i;                                      // i — ток от конца 1 к концу 2
    o._ph=((o._ph||0)+Math.max(-3,Math.min(3,i))*dt*1.2)%1;
  }
}
function bcStep(dt){
  if(!BOARD.objs.some(o=>o.type==='el')) return;
  bcSolve(dt);
  const f=bcFocus(); BOARD.ct=(BOARD.ct||0)+dt;
  if(f){ const h=BOARD.chist||(BOARD.chist=[]); if(!h.length||BOARD.ct-h[h.length-1][0]>=1/60){ h.push([BOARD.ct,f._u||0,f._i||0]); if(h.length>900) h.shift(); } }
}
function bcFocus(){ const els=bcEls(); return els.find(o=>o.id===BOARD.focusEl)||els.find(o=>o.kind==='C')||els.find(o=>o.kind==='lamp'||o.kind==='R')||null; }
function bcReset(){ for(const o of bcEls()){ o.u=0; o._u=0; o._i=0; o._ph=0; } BOARD.chist=[]; BOARD.ct=0; }

/* ---------------- рисунок ---------------- */
function bcDraw(ctx){
  const els=bcEls(); if(!els.length&&!BOARD.wireDraft) return;
  const ink=bdCss('--ink'), ink3=bdCss('--ink-3'), acc=bdCss('--accent'), meas=bdCss('--measure'), ppm=BOARD.view.ppm;
  const font=(px,b)=>`${b?'700 ':''}${px}px Neucha,"IBM Plex Sans",system-ui,sans-serif`;
  const deg=new Map(); for(const o of els){ for(const k of [bcKey(o.x1,o.y1),bcKey(o.x2,o.y2)]) deg.set(k,(deg.get(k)||0)+1); }
  const running=BOARD.run||(BOARD.ct||0)>0;
  for(const o of els){
    const A=bdS(o.x1,o.y1), B=bdS(o.x2,o.y2), dx=B[0]-A[0], dy=B[1]-A[1], L=Math.hypot(dx,dy)||1, ux=dx/L, uy=dy/L, nx=-uy, ny=ux;
    const hl=BOARD.sel.includes(o.id)||o.id===BOARD.focusEl, col=hl?acc:ink;
    const P=(t,s)=>[A[0]+ux*t+nx*s, A[1]+uy*t+ny*s];
    const seg=(t0,t1)=>{ const p=P(t0,0), q=P(t1,0); ctx.beginPath(); ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); ctx.stroke(); };
    ctx.strokeStyle=col; ctx.fillStyle=col; ctx.lineWidth=2; ctx.lineCap='round';
    const w=Math.min(L*0.42,0.9*ppm), h=Math.min(0.32*ppm,18), m0=L/2-w/2, m1=L/2+w/2;
    if(o.kind==='wire') seg(0,L);
    else if(o.kind==='R'){ seg(0,m0); seg(m1,L); const c=P(m0,-h/2); ctx.save(); ctx.translate(c[0],c[1]); ctx.rotate(Math.atan2(uy,ux)); ctx.strokeRect(0,0,w,h); ctx.restore(); }
    else if(o.kind==='C'){ const g=Math.max(5,h*0.45); seg(0,L/2-g/2); seg(L/2+g/2,L); for(const t of [L/2-g/2,L/2+g/2]){ const p=P(t,-h*0.9), q=P(t,h*0.9); ctx.beginPath(); ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); ctx.lineWidth=3; ctx.stroke(); ctx.lineWidth=2; }
      // заряд: плюсы и минусы у пластин
      const q=(o.u||0); if(Math.abs(q)>0.05){ ctx.font=font(12,true); const sa=q>0?'+':'−', sb=q>0?'−':'+'; const pa=P(L/2-g/2-9,-h*1.25), pb=P(L/2+g/2+9,-h*1.25); ctx.textAlign='center'; ctx.fillText(sa,pa[0],pa[1]+4); ctx.fillText(sb,pb[0],pb[1]+4); ctx.textAlign='left'; } }
    else if(o.kind==='bat'){ const g=Math.max(6,h*0.5); seg(0,L/2-g/2); seg(L/2+g/2,L);
      // минус (короткая толстая) — у конца 1, плюс (длинная тонкая) — у конца 2
      let p=P(L/2-g/2,-h*0.5), q=P(L/2-g/2,h*0.5); ctx.lineWidth=4; ctx.beginPath(); ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); ctx.stroke();
      p=P(L/2+g/2,-h*1.05); q=P(L/2+g/2,h*1.05); ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); ctx.stroke();
      ctx.font=font(12,true); const pp=P(L/2+g/2+8,-h*1.1); ctx.fillText('+',pp[0],pp[1]); }
    else if(o.kind==='sw'){ seg(0,m0); seg(m1,L); const p=P(m0,0), q=o.on?P(m1,0):P(m1-w*0.08,-w*0.45);
      ctx.beginPath(); ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); ctx.stroke(); for(const t of [m0,m1]){ const c=P(t,0); ctx.beginPath(); ctx.arc(c[0],c[1],3,0,7); ctx.fill(); } }
    else if(o.kind==='lamp'||o.kind==='amm'||o.kind==='volt'){ const r=Math.min(h*0.85,L*0.22), c=P(L/2,0); seg(0,L/2-r); seg(L/2+r,L);
      if(o.kind==='lamp'&&running){ const p=(o._i||0)**2*o.val, k=Math.min(1,p/3); if(k>0.01){ ctx.save(); ctx.globalAlpha=0.15+0.5*k; ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(c[0],c[1],r*(1+1.4*k),0,7); ctx.fill(); ctx.restore(); } }
      ctx.beginPath(); ctx.arc(c[0],c[1],r,0,7); ctx.stroke();
      if(o.kind==='lamp'){ const d=r*0.7; ctx.beginPath(); ctx.moveTo(c[0]-d,c[1]-d); ctx.lineTo(c[0]+d,c[1]+d); ctx.moveTo(c[0]+d,c[1]-d); ctx.lineTo(c[0]-d,c[1]+d); ctx.stroke(); }
      else { ctx.font=font(Math.round(r*1.1),true); ctx.textAlign='center'; ctx.fillText(o.kind==='amm'?'A':'V',c[0],c[1]+r*0.38); ctx.textAlign='left'; } }
    // ток: бегущие точки по проводу (кроме вольтметра и разомкнутого ключа)
    if(running&&o.kind!=='volt'&&!(o.kind==='sw'&&!o.on)&&Math.abs(o._i||0)>1e-4){
      const step=0.45*ppm, off=((o._ph||0)%1+1)%1*step; ctx.fillStyle=meas;
      for(let t=off;t<L;t+=step){ const p=P(t,0); ctx.beginPath(); ctx.arc(p[0],p[1],2.4,0,7); ctx.fill(); } }
    // подписи
    const lab=[]; const K=BC_KINDS[o.kind];
    if(o.kind==='R'||o.kind==='lamp') lab.push(`R = ${bcFmt(o.val,'Ом')}`);
    if(o.kind==='C') lab.push(`C = ${bcFmt(o.val,'мкФ')}`);
    if(o.kind==='bat') lab.push(`ℰ = ${bcFmt(o.val,'В')}`+((o.r!=null?o.r:0.5)?`, r = ${bcFmt(o.r!=null?o.r:0.5,'Ом')}`:''));
    if(o.kind==='sw') lab.push(o.on?'замкнут':'разомкнут');
    if(running){ if(o.kind==='amm') lab.push(`I = ${bcFmt(Math.abs(o._i||0),'А')}`);
      else if(o.kind==='volt') lab.push(`U = ${bcFmt(Math.abs(o._u||0),'В')}`);
      else if(o.kind!=='wire'&&o.kind!=='sw'){ lab.push(`U = ${bcFmt(Math.abs(o._u||0),'В')}, I = ${bcFmt(Math.abs(o._i||0),'А')}`); } }
    if(lab.length&&K){ const side=Math.abs(nx)>0.5?(nx>0?1:-1):-1, c=P(L/2,0), off=h*1.4+8;
      ctx.fillStyle=hl?acc:ink3; ctx.font=font(13); ctx.textAlign=Math.abs(ux)>0.5?'center':(side*nx>0?'left':'right');
      lab.forEach((s,k)=>ctx.fillText(s,c[0]+nx*side*off,c[1]+ny*side*off+(Math.abs(ux)>0.5?(side*ny>0?12:-4):4)+(side*ny>0?k*15:-k*15)));
      ctx.textAlign='left'; }
  }
  // узлы: где сходятся три и больше проводов — точка
  ctx.fillStyle=ink;
  for(const [k,d] of deg){ if(d<3) continue; const [x,y]=k.split(',').map(v=>+v/100), p=bdS(x,y); ctx.beginPath(); ctx.arc(p[0],p[1],3.6,0,7); ctx.fill(); }
  // черновик элемента
  if(BOARD.wireDraft){ const d=BOARD.wireDraft, A=bdS(d[0],d[1]), B=bdS(d[2],d[3]); ctx.strokeStyle=acc; ctx.setLineDash([6,5]); ctx.lineWidth=2; ctx.beginPath(); ctx.moveTo(A[0],A[1]); ctx.lineTo(B[0],B[1]); ctx.stroke(); ctx.setLineDash([]);
    for(const p of [A,B]){ ctx.beginPath(); ctx.arc(p[0],p[1],4,0,7); ctx.fillStyle=acc; ctx.fill(); }
    ctx.fillStyle=ink3; ctx.font=font(13); ctx.fillText(BC_KINDS[BOARD.ckind||'wire'].t,B[0]+10,B[1]-10); }
}
/* график U(t) и I(t) выбранного элемента — в окне графиков доски (bdGraph) */
function bcGraphInto(c,W,H){
  const f=bcFocus(), h=BOARD.chist; if(!f||!h||h.length<2) return false;
  const ink=bdCss('--ink'), ink3=bdCss('--ink-3');
  c.fillStyle=bdCss('--panel'); c.fillRect(0,0,W,H); c.strokeStyle=bdCss('--line'); c.strokeRect(0.5,0.5,W-1,H-1);
  const t0=h[0][0], t1=h[h.length-1][0], mu=Math.max(1e-6,...h.map(r=>Math.abs(r[1]))), mi=Math.max(1e-9,...h.map(r=>Math.abs(r[2])));
  const X=t=>8+(W-16)*(t-t0)/Math.max(1e-6,t1-t0), Y=(v,m)=>H-16-(H-34)*Math.abs(v)/m;
  c.lineWidth=1.8; c.strokeStyle=ink; c.beginPath(); h.forEach((r,i)=>{ const x=X(r[0]), y=Y(r[1],mu); i?c.lineTo(x,y):c.moveTo(x,y); }); c.stroke();
  c.setLineDash([5,4]); c.strokeStyle=ink3; c.beginPath(); h.forEach((r,i)=>{ const x=X(r[0]), y=Y(r[2],mi); i?c.lineTo(x,y):c.moveTo(x,y); }); c.stroke(); c.setLineDash([]);
  c.font='11px ui-monospace,monospace'; c.fillStyle=ink; c.fillText(`${BC_KINDS[f.kind].t}: U — линия, I — пунктир`,10,12);
  c.fillStyle=ink3; c.fillText(`U до ${bcFmt(mu,'В')}, I до ${bcFmt(mi,'А')}`,10,H-4); c.fillText(bcFmt(t1-t0,'с'),W-48,H-4);
  return true;
}

/* ---------------- ввод ---------------- */
function bcElAt(x,y,pad){ let best=null,bd=pad||14*bdPx(); for(const o of bcEls()){ const d=bdSegDist(x,y,o.x1,o.y1,o.x2,o.y2).d; if(d<bd){ bd=d; best=o; } } return best; }
function bcWireStart(px,py){ const [x,y]=bdM(px,py), X=bcSnap(x), Y=bcSnap(y); BOARD.wireDraft=[X,Y,X,Y]; }
function bcWireMove(px,py){ const d=BOARD.wireDraft; if(!d) return; const [x,y]=bdM(px,py); d[2]=bcSnap(x); d[3]=bcSnap(y); }
function bcWireEnd(){
  const d=BOARD.wireDraft; BOARD.wireDraft=null; if(!d) return;
  if(Math.hypot(d[2]-d[0],d[3]-d[1])<BC_STEP*0.9){ const o=bcElAt(d[0],d[1],0.3); if(o) bcEdit(o); return; }
  const kind=BOARD.ckind||'wire', K=BC_KINDS[kind];
  bdPush(); const o={id:bdNewId(),type:'el',kind,x1:d[0],y1:d[1],x2:d[2],y2:d[3],val:K.def};
  if(kind==='sw') o.on=false; if(kind==='bat') o.r=0.5;
  BOARD.objs.push(o); BOARD.snap=null; bcReset(); bdSave();
  if(kind!=='wire'&&kind!=='amm'&&kind!=='volt') bdHint(`${K.t}: коснитесь его, чтобы задать значение`);
}
function bcEdit(o){
  const pop=document.getElementById('bd-pop'); if(!pop) return;
  BOARD.focusEl=o.id; BOARD.chist=[];
  const K=BC_KINDS[o.kind], hasVal=!!K.unit;
  pop.innerHTML=`<div class="bd-ph"><b>${K.t}</b></div>
    ${hasVal?`<label class="bd-row">${K.sym} = <input class="bd-in" id="bc-val" type="number" step="any" min="0" value="${o.val}"> ${K.unit}</label>`:''}
    ${o.kind==='bat'?`<label class="bd-row">r = <input class="bd-in" id="bc-r" type="number" step="any" min="0" value="${o.r!=null?o.r:0.5}"> Ом <small>внутреннее</small></label>`:''}
    ${o.kind==='sw'?`<button class="bd-chip" id="bc-sw">${o.on?'Разомкнуть':'Замкнуть'}</button>`:''}
    <div class="bd-row">${o.kind==='bat'?'<button class="bd-chip" id="bc-flip">Сменить полярность</button>':''}
      <button class="bd-chip bd-del" id="bc-del">Удалить</button></div>`;
  const s=bdS((o.x1+o.x2)/2,(o.y1+o.y2)/2), cv=BOARD.cv.getBoundingClientRect();
  pop.classList.remove('hidden'); const h=pop.offsetHeight||120, w=pop.offsetWidth||240;
  pop.style.left=Math.max(cv.left+8,Math.min(cv.left+s[0]-w/2,innerWidth-w-8))+'px';
  let top=cv.top+s[1]-h-34; if(top<cv.top+8) top=cv.top+s[1]+34; pop.style.top=Math.max(cv.top+8,Math.min(top,innerHeight-h-110))+'px';
  pop._openedAt=performance.now();
  const v=pop.querySelector('#bc-val'); if(v) v.oninput=()=>{ const x=parseFloat(String(v.value).replace(',','.')); if(isFinite(x)&&x>=0){ o.val=x; bdSave(); } };
  const r=pop.querySelector('#bc-r'); if(r) r.oninput=()=>{ const x=parseFloat(String(r.value).replace(',','.')); if(isFinite(x)&&x>=0){ o.r=x; bdSave(); } };
  const sw=pop.querySelector('#bc-sw'); if(sw) sw.onclick=()=>{ o.on=!o.on; sw.textContent=o.on?'Разомкнуть':'Замкнуть'; bdSave(); };
  const fl=pop.querySelector('#bc-flip'); if(fl) fl.onclick=()=>{ bdPush(); [o.x1,o.y1,o.x2,o.y2]=[o.x2,o.y2,o.x1,o.y1]; bdSave(); };
  const del=pop.querySelector('#bc-del'); del.onclick=()=>{ if(!del.classList.contains('sure')){ del.classList.add('sure'); del.textContent='Точно удалить?'; return; }
    bdPush(); bdRemove([o]); bdHidePop(); bdSave(); };
}
/* касание ключа во время работы — замкнуть или разомкнуть сразу */
function bcTapSwitch(px,py){
  if(!BOARD.run&&!((BOARD.ct||0)>0)) return false;
  const [x,y]=bdM(px,py), o=bcElAt(x,y,16*bdPx()); if(!o||o.kind!=='sw') return false;
  o.on=!o.on; bdHint(o.on?'Ключ замкнут':'Ключ разомкнут'); return true;
}

/* ---------------- нить через блок: три касания ---------------- */
function bcRopeTap(px,py){
  const [x,y]=bdM(px,py), st=BOARD.ropeSel||(BOARD.ropeSel={body:null,p:null});
  const body=bdBodyAt(x,y,16*bdPx()), p=BOARD.objs.find(o=>o.type==='pulley'&&Math.hypot(o.x-x,o.y-y)<o.r+16*bdPx());
  // точка крепления: груз сбоку от блока — за бок, груз под блоком — за верх
  const endOf=(b,pl)=>{ if(b.type==='box'&&Math.abs(pl.y-b.y)<b.bh) return {on:b.id,lx:Math.sign(pl.x-b.x)*b.bw/2,ly:0};
    return {on:b.id,lx:0,ly:b.type==='box'?b.bh/2:b.type==='ball'?b.r:0}; };
  if(p&&st.body&&!st.p){ bdPush(); bdRopeToPulley(endOf(st.body,p),p); st.p=p; bdHint('Теперь коснитесь второго груза'); return; }
  if(body&&st.p){ if(body.id===st.body.id){ bdHint('Это тот же груз — коснитесь второго'); return; }
    bdRopeToPulley(endOf(body,st.p),st.p); BOARD.ropeSel=null; BOARD.snap=null; bdSave(); bdHint('Нить готова. Нажмите «Оживить» или проведите ещё одну'); return; }
  if(body){ st.body=body; st.p=null; bdHint('Теперь коснитесь блока'); return; }
  bdHint('Нить через блок: коснитесь груза, потом блока, потом второго груза');
}

/* ---------------- детали ---------------- */
function bcCenter(){ const [x0,y1]=bdM(0,0), [x1,y0]=bdM(bdW,bdH); return [(x0+x1)/2,(y0+y1)/2,x0,x1,y0,y1]; }
function bcEnsureG(){ if(BOARD.objs.some(o=>o.type==='vec'&&o.on==null&&o.label&&o.label.kind==='acc')) return;
  const [,,x0,x1,y0,y1]=bcCenter(); BOARD.objs.push({id:bdNewId(),type:'vec',on:null,x:x1-2.2,y:y1-1.2,dx:0,dy:-1,label:{sym:'g',val:BD_G,rate:0,kind:'acc'}}); bdToast('Добавлено поле тяжести g = 9,8 м/с²'); }
function bcPart(kind){
  const [cx,cy]=bcCenter(); bdStop(); bdPush(); BOARD.snap=null; BOARD.t=0;
  const id=()=>bdNewId();
  const n=BOARD.objs.filter(o=>o.type==='box').length;
  const tp=BOARD.objs.find(o=>o.type==='pulley'&&o.table);
  if(kind==='pulley'){ const y=bcSnap(cy+2.5); BOARD.objs.push({id:id(),type:'line',x1:cx-1,y1:y+0.4,x2:cx+1,y2:y+0.4}); BOARD.objs.push({id:id(),type:'pulley',x:cx,y,r:0.35}); bdHint('Блок на потолке. Добавьте грузы и проведите «Нить через блок»'); }
  else if(kind==='box'){ const p=BOARD.objs.filter(o=>o.type==='pulley').pop();
    // у стола первый груз — на столе, второй — под блоком; у блока на потолке — по обе стороны
    let x=cx+n*0.9, y=cy;
    if(tp&&n===0){ x=tp.x-2.2; y=tp.y; } else if(tp){ x=tp.x+tp.r; y=tp.y-2.2; }
    else if(p){ x=p.x+(n%2?p.r:-p.r); y=p.y-2.4-0.3*n; }
    BOARD.objs.push({id:id(),type:'box',x,y,bw:0.7,bh:0.7,m:1,th:0,vx:0,vy:0,w:0}); bcEnsureG(); bdHint('Груз 1 кг. Коснитесь его «Рукой», чтобы изменить массу'); }
  else if(kind==='table'){ const y=bcSnap(cy); BOARD.objs.push({id:id(),type:'line',x1:cx-4,y1:y,x2:cx+1,y2:y}); BOARD.objs.push({id:id(),type:'pulley',x:cx+1.35,y:y+0.35,r:0.35,table:true}); bdHint('Стол с блоком на краю: груз на стол, второй — под блок, и нить через блок'); }
  else if(kind==='g'){ bcEnsureG(); }
  bdSave();
}
const BC_TEMPLATES={
  rc:{t:'Зарядка конденсатора',els:[['bat',0,0,0,3,6],['wire',0,3,2,3],['sw',2,3,4,3],['R',4,3,6,3,100],['wire',6,3,6,2],['C',6,2,6,0,1000],['wire',6,0,0,0],['volt',7.5,2,7.5,0],['wire',6,2,7.5,2],['wire',6,0,7.5,0]]},
  rdis:{t:'Разрядка конденсатора через лампу',els:[['bat',0,0,0,3,9],['sw',0,3,1.5,3],['R',1.5,3,3,3,100],['wire',3,3,3,2.5],['C',3,2.5,3,0.5,20000],['wire',3,0.5,3,0],['wire',3,0,0,0],['wire',3,3,6,3],['sw',6,3,6,1.5],['lamp',6,1.5,6,0,50],['wire',6,0,3,0]]},
  ohm:{t:'Закон Ома: R1 и R2 последовательно',els:[['bat',0,0,0,3,12],['wire',0,3,1,3],['amm',1,3,3,3],['R',3,3,5,3,20],['R',5,3,5,0,40],['wire',5,0,0,0],['volt',3,1.5,5,1.5],['wire',3,3,3,1.5],['wire',5,3,5,1.5]]}
};
function bcTemplate(id){
  const T=BC_TEMPLATES[id]; if(!T) return; bdStop(); bdPush(); BOARD.objs=[]; BOARD.snap=null; BOARD.t=0; bcReset();
  const [cx,cy]=[0,0]; for(const e of T.els){ const o={id:bdNewId(),type:'el',kind:e[0],x1:e[1]+cx,y1:e[2]+cy,x2:e[3]+cx,y2:e[4]+cy,val:e[5]!=null?e[5]:BC_KINDS[e[0]].def}; if(o.kind==='sw') o.on=false; if(o.kind==='bat') o.r=0.5; BOARD.objs.push(o); }
  if(typeof bdFitAll==='function') bdFitAll(); BOARD.scene=null; if(typeof bdSceneBtn==='function') bdSceneBtn(); bdSave();
  bdHint(T.t+': нажмите «Оживить», затем коснитесь ключа');
}
/* окно «Детали»: механика и цепи */
function bcPartsMenu(){
  const pop=document.getElementById('bd-menu-pop'); if(!pop) return;
  const b=(attr,t,s)=>`<button ${attr}>${t}${s?`<small>${s}</small>`:''}</button>`;
  pop.innerHTML=`<div class="bd-mh">Механика</div><div class="bd-mgrid bd-parts-g">
    ${b('data-part="pulley"','Блок','на потолке')}${b('data-part="table"','Стол с блоком','груз на столе')}${b('data-part="box"','Груз','1 кг')}
    ${b('data-btool="rope"','Нить через блок','груз → блок → груз')}${b('data-part="g"','Поле тяжести','g = 9,8 м/с²')}</div>
    <div class="bd-mh">Цепь: проведите от узла к узлу</div><div class="bd-mgrid bd-parts-g">
    ${Object.keys(BC_KINDS).map(k=>b(`data-ck="${k}"`,BC_KINDS[k].t)).join('')}</div>
    <div class="bd-mh">Готовые цепи</div><div class="bd-mgrid">
    ${Object.keys(BC_TEMPLATES).map(k=>b(`data-ct="${k}"`,BC_TEMPLATES[k].t)).join('')}</div>`;
  pop.classList.remove('hidden'); pop.classList.add('bd-parts');
  const anchor=document.getElementById('bd-parts'), r=anchor?anchor.getBoundingClientRect():{right:60,top:80};
  pop.style.left=(r.right+8)+'px'; pop.style.top=Math.max(8,Math.min(r.top,innerHeight-pop.offsetHeight-12))+'px'; pop.style.right='auto';
  pop.querySelectorAll('[data-part]').forEach(x=>x.onclick=()=>{ pop.classList.add('hidden'); bcPart(x.dataset.part); });
  pop.querySelectorAll('[data-btool]').forEach(x=>x.onclick=()=>{ pop.classList.add('hidden'); BOARD.ropeSel=null; bdSetTool('rope'); bdHint('Нить через блок: коснитесь груза, потом блока, потом второго груза'); });
  pop.querySelectorAll('[data-ck]').forEach(x=>x.onclick=()=>{ pop.classList.add('hidden'); BOARD.ckind=x.dataset.ck; bdSetTool('wire'); bdHint(`${BC_KINDS[BOARD.ckind].t}: проведите от узла к узлу. Касание элемента — его значение`); });
  pop.querySelectorAll('[data-ct]').forEach(x=>x.onclick=()=>{ pop.classList.add('hidden'); bcTemplate(x.dataset.ct); });
}
