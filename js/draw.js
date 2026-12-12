/* ===================== НАБОР РИСОВАНИЯ СЦЕН (ART) =====================
   Всё, чем сцены рисуют общие вещи: сосуды, жидкость, струи, цилиндр с
   поршнем, нагреватель и холодильник, приборы; панели с заголовком, абзацы
   с переносом, пунктир, дуги углов, цвет света по длине волны, растровые
   поля и случайность с зерном. Подписи, стрелки и текст — VIEW (app/canvas.js).

   Стиль: плоские заливки цветами темы, тонкие линии, штриховка опор; без
   градиентов, бликов и «настоящего» пламени. Предмет узнаётся по форме.

   Все функции работают в мировых координатах сцены (y вверх). Цвета берутся
   из токенов темы (--accent, --second, --danger, --ink-2, --ink-3, --line),
   поэтому сами подстраиваются под тёмный фон и под выбранную тему.        */
globalThis.ART={
  /* токены темы — с коротким кэшем: getComputedStyle на каждую линию дорог */
  _t:null, _solid:0,
  term(name_){ const now=Date.now();
    if(!this._t||now-this._solid>400){ this._t={}; this._solid=now; }
    if(!(name_ in this._t)){ let c=''; try{ c=typeof css==='function'?css(name_):''; }catch(_){} this._t[name_]=this.rgb(c)||[90,90,90]; }
    return this._t[name_]; },
  darkOne(){
    try{
      if(typeof prefGet==='function'&&prefGet('bgStyle')==='dark') return true;
      const rgb=this.term('--canvas'); return (0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2])/255<0.42;
    }catch(_){ return false; }
  },
  rgb(c){
    c=String(c||'').trim();
    let m=/^#([0-9a-f]{3})$/i.exec(c); if(m) return m[1].split('').map(h=>parseInt(h+h,16));
    m=/^#([0-9a-f]{6})/i.exec(c); if(m) return [0,2,4].map(i=>parseInt(m[1].slice(i,i+2),16));
    m=/rgba?\(([^)]+)\)/.exec(c); if(m) return m[1].split(',').slice(0,3).map(x=>+x);
    return null;
  },
  cc_(rgb,a){ return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${a})`; },
  mixOf(a,b,k){ return [0,1,2].map(i=>a[i]+(b[i]-a[i])*k); },
  px(){ return 1/(typeof ppm==='function'?ppm():40); },

  /* тон жидкости — один цвет: вода и спирт — второй цвет темы, масла —
     охра, ртуть — графит, кровь — красный темы */
  tone(name_){
    if(name_==='ртуть') return this.term('--ink-3');
    if(name_==='кровь') return this.term('--danger');
    if(name_==='масло'||name_==='глицерин'||name_==='мёд'||name_==='касторка') return name_==='мёд'?[184,120,24]:[176,138,46];
    return this.term('--second');
  },
  liquidFill(name_,k){ return this.cc_(this.tone(name_),(this.darkOne()?0.26:0.18)*(k||1)); },
  liquidLine(name_){ return this.cc_(this.tone(name_),0.9); },

  /* толща жидкости [x0,x1]×[y0, верх(x) или y1]: заливка и линия зеркала */
  liquid(ctx,x0,y0,x1,y1,opts){
    opts=opts||{}; const topOf=opts.topOf, N=topOf?48:1, px=this.px();
    ctx.save(); ctx.fillStyle=this.liquidFill(opts.tone,opts.dens); ctx.beginPath(); ctx.moveTo(x0,y0);
    for(let i=0;i<=N;i++){ const x=x0+(x1-x0)*i/N; ctx.lineTo(x,topOf?topOf(x):y1); }
    ctx.lineTo(x1,y0); ctx.closePath(); ctx.fill();
    if(opts.glint!==false){ ctx.strokeStyle=this.liquidLine(opts.tone); ctx.lineWidth=1.2*px; ctx.beginPath();
      for(let i=0;i<=N;i++){ const x=x0+(x1-x0)*i/N, y=topOf?topOf(x):y1; i?ctx.lineTo(x,y):ctx.moveTo(x,y); } ctx.stroke(); }
    ctx.restore();
  },
  /* сосуд: стенки и дно одной линией цвета чернил */
  beaker(ctx,x0,x1,yb,yt,tw,opts){
    opts=opts||{}; const px=this.px();
    ctx.save(); ctx.strokeStyle=this.cc_(this.term('--ink-2'),1); ctx.lineWidth=(opts.lw||1.8)*px; ctx.lineJoin='miter';
    ctx.beginPath();
    if(opts.bottomOf===false){ ctx.moveTo(x0,yt); ctx.lineTo(x0,yb); ctx.moveTo(x1,yb); ctx.lineTo(x1,yt); }
    else { ctx.moveTo(x0,yt); ctx.lineTo(x0,yb); ctx.lineTo(x1,yb); ctx.lineTo(x1,yt); }
    ctx.stroke(); ctx.restore();
  },
  /* пол: линия и штриховка под ней, как на чертеже */
  floor(ctx,x0,x1,y,step_,color_){
    const px=this.px();
    ctx.save(); ctx.strokeStyle=color_||this.cc_(this.term('--ink-3'),1); ctx.lineWidth=1.4*px;
    ctx.beginPath(); ctx.moveTo(x0,y); ctx.lineTo(x1,y); ctx.stroke();
    ctx.globalAlpha=0.6; ctx.lineWidth=1*px; ctx.beginPath();
    for(let x=x0+step_;x<=x1;x+=step_){ ctx.moveTo(x,y); ctx.lineTo(x-step_*0.7,y-step_*0.7); }
    ctx.stroke(); ctx.restore();
  },
  /* лента вдоль ломаной pts с полушириной hw[i] */
  ribbon(ctx,pts,hw,fill2){
    const n=pts.length; if(n<2) return;
    const L=[],R=[];
    for(let i=0;i<n;i++){
      const a=pts[Math.max(0,i-1)], b=pts[Math.min(n-1,i+1)];
      let nx=-(b[1]-a[1]), ny=b[0]-a[0]; const d=Math.hypot(nx,ny)||1; nx/=d; ny/=d;
      L.push([pts[i][0]+nx*hw[i],pts[i][1]+ny*hw[i]]); R.push([pts[i][0]-nx*hw[i],pts[i][1]-ny*hw[i]]);
    }
    ctx.fillStyle=fill2; ctx.beginPath(); ctx.moveTo(L[0][0],L[0][1]);
    for(const q of L) ctx.lineTo(q[0],q[1]);
    for(let i=n-1;i>=0;i--) ctx.lineTo(R[i][0],R[i][1]);
    ctx.closePath(); ctx.fill();
  },
  /* струя: плоская лента цвета жидкости */
  jetOf(ctx,pts,hw,tone){ ctx.save(); this.ribbon(ctx,pts,hw,this.cc_(this.tone(tone),0.75)); ctx.restore(); },
  dropOf(ctx,x,y,r,tone,a){
    ctx.save(); ctx.fillStyle=this.cc_(this.tone(tone),0.8*(a==null?1:a)); ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); ctx.restore();
  },
  /* шар: плоский круг с тонким контуром */
  ball(ctx,x,y,r,rgb,outline){
    rgb=rgb||this.term('--accent');
    ctx.save(); ctx.fillStyle=this.cc_(rgb,1); ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill();
    ctx.strokeStyle=outline||this.cc_(this.mixOf(rgb,[0,0,0],0.35),1); ctx.lineWidth=this.px(); ctx.stroke();
    ctx.restore();
  },
  /* твёрдая деталь (поршень, стенка, станина): плоский графит */
  metalArt(ctx,x,y,w,h,opts){
    opts=opts||{}; const c=opts.rgb||this.term('--ink-2');
    ctx.save(); ctx.fillStyle=this.cc_(c,opts.rgb?0.9:0.82); ctx.fillRect(x,y,w,h); ctx.restore();
  },
  /* цвет газа по температуре: холодный — синий темы, около 300 К — нейтральный,
     горячий — красный темы. Насыщенность умеренная: это оттенок, не картинка */
  colorT(T){
    const cold_=this.term('--accent'), hot=this.term('--danger'), neutral=this.term('--ink-3');
    if(T<=300) return this.mixOf(cold_,neutral,clamp((T-120)/180,0,1));
    return this.mixOf(neutral,hot,clamp((T-300)/700,0,1));
  },
  gas(ctx,x,y,w,h,T,dens){
    const a=(this.darkOne()?0.2:0.13)*(dens==null?1:clamp(dens,0.3,2.2));
    ctx.save(); ctx.fillStyle=this.cc_(this.colorT(T),a); ctx.fillRect(x,y,w,h); ctx.restore();
  },
  /* прямая стрелка (теплота, поток): тонкая линия и треугольник */
  arrowOf(ctx,x0,y0,x1,y1,color_,widthOf){
    const L=Math.hypot(x1-x0,y1-y0); if(L<1e-9) return;
    const px=this.px(), ux=(x1-x0)/L, uy=(y1-y0)/L, hl=Math.min(L*0.4,8*px), hw=hl*0.45;
    ctx.save(); ctx.strokeStyle=color_; ctx.fillStyle=color_; ctx.lineWidth=widthOf||1.4*px;
    ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1-ux*hl,y1-uy*hl); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x1-ux*hl-uy*hw,y1-uy*hl+ux*hw); ctx.lineTo(x1-ux*hl+uy*hw,y1-uy*hl-ux*hw); ctx.closePath(); ctx.fill();
    ctx.restore();
  },
  heat(ctx,x0,y0,x1,y1,color_,t,widthOf){ this.arrowOf(ctx,x0,y0,x1,y1,color_,widthOf); },
  /* нагреватель и холодильник: плоские плиты цвета теплоты */
  burner(ctx,x,y,w,t,force){
    if(!(force>0.02)) return; const h=Math.max(4*this.px(),w*0.08);
    ctx.save(); ctx.fillStyle=this.cc_(this.term('--danger'),0.85); ctx.fillRect(x-w/2,y-h,w,h); ctx.restore();
  },
  cold(ctx,x,y,w,h,active){
    ctx.save(); ctx.fillStyle=this.cc_(this.term('--accent'),active?0.75:0.3); ctx.fillRect(x,y+h*0.5,w,Math.max(4*this.px(),h*0.5)); ctx.restore();
  },
  /* Вертикальный цилиндр с поршнем сверху: газ снизу, шток вверх.
     о = {x, низ, ш, H, верхГаза, T, мол:[{x,y}] в долях, тепло:'нагрев'|'холод'|'изол'|null, плотн} */
  cylinderOf(ctx,o,v){
    const px=this.px(), x0=o.x-o.ww_/2, x1=o.x+o.ww_/2, y0=o.bottomPart, yg=o.gasTop, ink=this.cc_(this.term('--ink-2'),1);
    const plate=Math.max(5*px,o.ww_*0.07);
    if(o.heat==='heating'){ ctx.fillStyle=this.cc_(this.term('--danger'),0.85); ctx.fillRect(x0-plate,y0-2.2*plate,o.ww_+2*plate,plate*1.2); }
    else if(o.heat==='cold'){ ctx.fillStyle=this.cc_(this.term('--accent'),0.8); ctx.fillRect(x0-plate,y0-2.2*plate,o.ww_+2*plate,plate*1.2); }
    this.gas(ctx,x0,y0,o.ww_,yg-y0,o.T,o.dens);
    if(o.molOf){ ctx.fillStyle=this.cc_(this.term('--ink-2'),0.75);
      for(const m of o.molOf){ ctx.beginPath(); ctx.arc(x0+0.04*o.ww_+m.x*o.ww_*0.92,y0+0.04*o.ww_+m.y*Math.max(0,yg-y0-0.08*o.ww_),Math.max(1.8*px,o.ww_*0.012),0,7); ctx.fill(); } }
    ctx.save(); ctx.strokeStyle=ink; ctx.lineWidth=2*px; ctx.beginPath();
    ctx.moveTo(x0,y0+o.H); ctx.lineTo(x0,y0); ctx.lineTo(x1,y0); ctx.lineTo(x1,y0+o.H); ctx.stroke();
    if(o.heat==='insulation'){ ctx.lineWidth=1*px; ctx.globalAlpha=0.55; ctx.beginPath();
      const s=Math.max(6*px,o.ww_*0.06);
      for(let y=y0-s;y<y0+o.H;y+=s){ ctx.moveTo(x0,y+s); ctx.lineTo(x0-s,y); ctx.moveTo(x1,y+s); ctx.lineTo(x1+s,y); }
      for(let x=x0;x<x1+s;x+=s){ ctx.moveTo(x,y0); ctx.lineTo(x-s,y0-s); }
      ctx.stroke(); ctx.globalAlpha=1; }
    ctx.restore();
    const hp=Math.max(o.ww_*0.08,5*px);
    this.metalArt(ctx,x0,yg,o.ww_,hp);
    ctx.save(); ctx.strokeStyle=ink; ctx.lineWidth=2*px; ctx.beginPath(); ctx.moveTo(o.x,yg+hp); ctx.lineTo(o.x,y0+o.H+o.ww_*0.3); ctx.stroke(); ctx.restore();
    if(o.heat==='heating'||o.heat==='cold'){ const c=this.cc_(this.term(o.heat==='heating'?'--danger':'--accent'),0.9), h=Math.min(o.ww_*0.32,(yg-y0)*0.5);
      for(const f of [0.3,0.7]){ const xx=x0+o.ww_*f;
        if(o.heat==='heating') this.arrowOf(ctx,xx,y0-plate*0.6,xx,y0+h,c); else this.arrowOf(ctx,xx,y0+h,xx,y0-plate*0.6,c); } }
    return {hp};
  },
  /* термометр: тонкий контур, столбик цвета теплоты */
  thermometerOf(ctx,x,y,h,shareOf,px){
    px=px||this.px(); const w=3*px, r=5*px;
    ctx.save(); ctx.strokeStyle=this.cc_(this.term('--ink-3'),1); ctx.lineWidth=1*px;
    ctx.strokeRect(x-w,y,2*w,h); ctx.beginPath(); ctx.arc(x,y-r+1*px,r,0,7); ctx.stroke();
    ctx.fillStyle=this.cc_(this.term('--danger'),0.9); ctx.beginPath(); ctx.arc(x,y-r+1*px,r-2*px,0,7); ctx.fill();
    ctx.fillRect(x-w+1.5*px,y,2*w-3*px,clamp(shareOf,0,1)*h);
    ctx.restore();
  },
  /* дуговая шкала: дорожка и заполненная часть, без стрелки */
  meter(ctx,x,y,r,shareOf,px,accentColor){
    px=px||this.px(); const a0=Math.PI*1.25, a1=-Math.PI*0.25, a=a0+(a1-a0)*clamp(shareOf,0,1);
    ctx.save(); ctx.lineCap='butt'; ctx.lineWidth=Math.max(2*px,r*0.08);
    ctx.strokeStyle=this.cc_(this.term('--line'),1); ctx.beginPath(); ctx.arc(x,y,r,-a0,-a1,false); ctx.stroke();
    ctx.strokeStyle=accentColor||this.cc_(this.term('--accent'),1); ctx.beginPath(); ctx.arc(x,y,r,-a0,-a,false); ctx.stroke();
    ctx.restore();
  },
  /* размерная стрелка с засечками: от (x,y0) до (x,y1) по вертикали */
  sizeOf(ctx,x,y0,y1,color_,lw,counted){
    ctx.save(); ctx.strokeStyle=color_; ctx.fillStyle=color_; ctx.lineWidth=lw;
    ctx.beginPath(); ctx.moveTo(x,y0); ctx.lineTo(x,y1);
    ctx.moveTo(x-counted,y0); ctx.lineTo(x+counted,y0); ctx.moveTo(x-counted,y1); ctx.lineTo(x+counted,y1); ctx.stroke();
    const s=Math.sign(y1-y0)||1, h=counted*1.6;
    for(const [y,d] of [[y0,s],[y1,-s]]){ ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x-counted*0.7,y+d*h); ctx.lineTo(x+counted*0.7,y+d*h); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  },

  /* ---------- общие приёмы сцен: случайность с зерном, панели, абзацы, цвет света ---------- */
  /* генератор с зерном в состоянии сцены: картина повторяется от запуска к запуску */
  rnd(s){ let t=(s.seed=(s.seed+0x6D2B79F5)|0); t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; },
  gaussOf(s){ const u=Math.max(1e-12,this.rnd(s)), w=this.rnd(s); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*w); },
  /* фотон с центром в (x0,y0) — обёртка над VIEW.photon */
  packet(ctx,v,x0,y0,dir,lam,amp,sig,phase,color,lw){
    /* центр (x0,y0), длина 5σ: рисует общий фотон VIEW.photon */
    const L=5*sig; v.photon(ctx,x0+Math.cos(dir)*L/2,y0+Math.sin(dir)*L/2,dir,{len:L,lam,amp,phase,color,lw});
  },
  /* рамка-панель с заголовком: скруглённый прямоугольник (arcTo — roundRect есть не везде) */
  panel(ctx,v,x,y,w,h,title){
    const r=Math.min(0.18,w/4,h/4);
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
    ctx.fillStyle=v.c('--panel')||'#fff'; ctx.globalAlpha=.55; ctx.fill(); ctx.globalAlpha=1;
    ctx.strokeStyle=v.c('--line')||'#ccc'; ctx.lineWidth=v.lw(1); ctx.stroke();
    if(title){ // заголовок ужимается по ширине панели
      const wPx=w*(typeof ppm==='function'?ppm():40)-16, k=v.textK||1; let fs=11;
      while(fs>7&&String(title).length*fs*k*0.62>wPx) fs-=0.5;
      v.text(ctx,title,x+0.18,y+h-0.28,v.c('--ink-3'),fs,'left',true); }
  },
  dashed(ctx,v,x0,y0,x1,y1,color,alpha){
    ctx.save(); ctx.strokeStyle=color; ctx.globalAlpha=alpha==null?.45:alpha; ctx.lineWidth=v.lw(1.1);
    ctx.setLineDash([v.lw(4),v.lw(4)]); ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1); ctx.stroke(); ctx.restore();
  },
  /* дуга угла полилинией: у ctx.arc направление зеркалится из-за оси y сцены */
  arcOf(ctx,v,cx,cy,a0,a1,r,color){
    ctx.strokeStyle=color; ctx.lineWidth=v.lw(1.3); ctx.beginPath();
    for(let i=0;i<=30;i++){ const a=a0+(a1-a0)*i/30, x=cx+r*Math.cos(a), y=cy+r*Math.sin(a); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
    ctx.stroke();
  },
  /* цвет по длине волны (нм): видимая часть — радугой, за её краями — условные цвета */
  colorLambda(l){
    if(l<380) return '#7c5cc4'; if(l>750) return '#b3413a';
    let r=0,g=0,b=0;
    if(l<440){ r=(440-l)/60; b=1; } else if(l<490){ g=(l-440)/50; b=1; } else if(l<510){ g=1; b=(510-l)/20; }
    else if(l<580){ r=(l-510)/70; g=1; } else if(l<645){ r=1; g=(645-l)/65; } else r=1;
    const f=l<420?0.35+0.65*(l-380)/40:(l>700?0.35+0.65*(750-l)/50:1);
    const c=x=>Math.round(255*Math.pow(clamp(x*f,0,1),0.8));
    return `rgb(${c(r)},${c(g)},${c(b)})`;
  },
  /* абзац с переносом по ширине w (в единицах сцены): длинная строка сама
     ломается по словам, а не вылезает за панель в узком окне.
     Возвращает y под последней строкой. */
  paragraph(ctx,v,text,x,y,w,color,px,align,bold){
    px=px||10; const k=v.textK||1, step_=px*k*1.35/ppm(), widthOf=w*ppm();
    ctx.save(); ctx.font=(bold?'600 ':'')+sceneFont(px*k);
    const linesOf=[]; let cur='';
    for(const word of String(text).split(' ')){
      const t=cur?cur+' '+word:word;
      if(cur && ctx.measureText(noVectors(t)).width>widthOf){ linesOf.push(cur); cur=word; } else cur=t;
    }
    if(cur) linesOf.push(cur); ctx.restore();
    const ax=align==='center'?x+w/2:(align==='right'?x+w:x);
    linesOf.forEach((l,i)=>v.text(ctx,l,ax,y-i*step_,color,px,align||'left',bold));
    return y-linesOf.length*step_;
  },
  /* растровое поле в прямоугольнике сцены (x0, y0, w, h): f(x, y) → [r, g, b, a],
     a в 0…1. Считается в маленьком холсте и растягивается со сглаживанием —
     так интерференционная картина рисуется за один drawImage, а не тысячами
     прямоугольников. */
  fieldOf(ctx,x0,y0,w,h,W,H,f){
    const c=this._floor||(this._floor=document.createElement('canvas'));
    if(c.width!==W||c.height!==H){ c.width=W; c.height=H; this._img=null; }
    const g=c.getContext('2d'), img=this._img||(this._img=g.createImageData(W,H)), d=img.data;
    for(let j=0;j<H;j++){ const y=y0+(j+0.5)/H*h;
      for(let i=0;i<W;i++){ const x=x0+(i+0.5)/W*w, q=f(x,y), o=(j*W+i)*4;
        d[o]=q[0]; d[o+1]=q[1]; d[o+2]=q[2]; d[o+3]=Math.round(255*clamp(q[3],0,1)); } }
    g.putImageData(img,0,0);
    ctx.save(); ctx.imageSmoothingEnabled=true; ctx.drawImage(c,x0,y0,w,h); ctx.restore();   // строки идут снизу вверх: ось y сцены смотрит вверх
  },
  rgbλ(l){ const m=/rgb\((\d+),(\d+),(\d+)\)/.exec(this.colorLambda(l)); return m?[+m[1],+m[2],+m[3]]:[120,90,200]; },
  point(ctx,v,x,y,rpx,color){ ctx.fillStyle=color; ctx.beginPath(); ctx.arc(x,y,v.lw(rpx),0,7); ctx.fill(); },
  fitBox(vp,w,h,cx,cy){
    const W=(vp&&vp.W)||460,H=(vp&&vp.H)||320;
    return {x:cx||0,y:cy||0,scale:clamp(Math.min((W-16)/(w*PX_PER_M),(H-16)/(h*PX_PER_M)),0.002,30)};
  },

  /* ---------- схемы цепей ----------
     Элемент рисуется вдоль отрезка (x1,y1)–(x2,y2): провод подводится к его
     краям сам. Цвета — токены темы. Размеры в единицах сцены; сцены-схемы
     задают textRef, поэтому подписи ужимаются вместе с рисунком. */
  seg(x1,y1,x2,y2,len){ const L=Math.hypot(x2-x1,y2-y1)||1, ux=(x2-x1)/L, uy=(y2-y1)/L, h=Math.min(len,L)/2, cx=(x1+x2)/2, cy=(y1+y2)/2;
    return {L,ux,uy,nx:-uy,ny:ux,cx,cy,a:[cx-ux*h,cy-uy*h],b:[cx+ux*h,cy+uy*h]}; },
  wire(ctx,v,pts,col){ ctx.strokeStyle=col||v.c('--ink-2'); ctx.lineWidth=v.lw(2); ctx.lineJoin='round'; ctx.beginPath(); pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.stroke(); },
  node(ctx,v,x,y,col){ ctx.fillStyle=col||v.c('--ink-2'); ctx.beginPath(); ctx.arc(x,y,v.lw(3.6),0,7); ctx.fill(); },
  // подпись элемента сбоку от него: side = +1 слева по ходу, −1 справа
  elLabel(ctx,v,g,txt,col,side,off){ if(!txt) return; const d=(off||0.55)*(side||1); v.text(ctx,txt,g.cx+g.nx*d,g.cy+g.ny*d,col,11,Math.abs(g.nx)>0.7?(g.nx*(side||1)>0?'left':'right'):'center',true); },
  resistor(ctx,v,x1,y1,x2,y2,o){ o=o||{}; const g=this.seg(x1,y1,x2,y2,1.2), w=0.36, col=o.color||v.c('--accent');
    this.wire(ctx,v,[[x1,y1],g.a]); this.wire(ctx,v,[g.b,[x2,y2]]);
    const c=[[g.a[0]+g.nx*w/2,g.a[1]+g.ny*w/2],[g.b[0]+g.nx*w/2,g.b[1]+g.ny*w/2],[g.b[0]-g.nx*w/2,g.b[1]-g.ny*w/2],[g.a[0]-g.nx*w/2,g.a[1]-g.ny*w/2]];
    ctx.beginPath(); c.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1])); ctx.closePath();
    ctx.fillStyle=v.c('--canvas'); ctx.fill(); ctx.strokeStyle=col; ctx.lineWidth=v.lw(2); ctx.stroke();
    this.elLabel(ctx,v,g,o.label,col,o.side,0.5); return g; },
  capacitorSym(ctx,v,x1,y1,x2,y2,o){ o=o||{}; const g=this.seg(x1,y1,x2,y2,0.26), pl=o.plate||0.45, col=o.color||v.c('--second');
    this.wire(ctx,v,[[x1,y1],g.a]); this.wire(ctx,v,[g.b,[x2,y2]]);
    ctx.strokeStyle=col; ctx.lineWidth=v.lw(3); ctx.beginPath();
    for(const q of [g.a,g.b]){ ctx.moveTo(q[0]+g.nx*pl,q[1]+g.ny*pl); ctx.lineTo(q[0]-g.nx*pl,q[1]-g.ny*pl); } ctx.stroke();
    this.elLabel(ctx,v,g,o.label,col,o.side,0.7); return g; },
  // батарея: длинная черта — «+», со стороны (x1,y1)
  cell(ctx,v,x1,y1,x2,y2,o){ o=o||{}; const g=this.seg(x1,y1,x2,y2,0.3), col=o.color||v.c('--ink-2');
    this.wire(ctx,v,[[x1,y1],g.a]); this.wire(ctx,v,[g.b,[x2,y2]]);
    ctx.strokeStyle=col; ctx.lineWidth=v.lw(2.4); ctx.beginPath(); ctx.moveTo(g.a[0]+g.nx*0.5,g.a[1]+g.ny*0.5); ctx.lineTo(g.a[0]-g.nx*0.5,g.a[1]-g.ny*0.5); ctx.stroke();
    ctx.lineWidth=v.lw(4.5); ctx.beginPath(); ctx.moveTo(g.b[0]+g.nx*0.25,g.b[1]+g.ny*0.25); ctx.lineTo(g.b[0]-g.nx*0.25,g.b[1]-g.ny*0.25); ctx.stroke();
    const sgn=o.side||1;
    v.text(ctx,'+',g.a[0]-g.ux*0.25+g.nx*0.75*sgn,g.a[1]-g.uy*0.25+g.ny*0.75*sgn,v.c('--ink-3'),11,'center',true);
    v.text(ctx,'−',g.b[0]+g.ux*0.25+g.nx*0.75*sgn,g.b[1]+g.uy*0.25+g.ny*0.75*sgn,v.c('--ink-3'),11,'center',true);
    this.elLabel(ctx,v,g,o.label,o.labelColor||v.c('--danger'),-sgn,0.75); return g; },
  coil(ctx,v,x1,y1,x2,y2,o){ o=o||{}; const g=this.seg(x1,y1,x2,y2,o.len||1.4), n=o.turns||4, col=o.color||v.c('--second'), r=g.L>0?Math.min(g.L,o.len||1.4)/(2*n):0.15;
    this.wire(ctx,v,[[x1,y1],g.a]); this.wire(ctx,v,[g.b,[x2,y2]]);
    ctx.strokeStyle=col; ctx.lineWidth=v.lw(2); ctx.beginPath();
    for(let k=0;k<n;k++){ const cx=g.a[0]+g.ux*r*(2*k+1), cy=g.a[1]+g.uy*r*(2*k+1);
      for(let i=0;i<=16;i++){ const t=Math.PI*(1-i/16), px=cx+g.ux*r*Math.cos(t)+g.nx*r*Math.sin(t)*(o.side||1), py=cy+g.uy*r*Math.cos(t)+g.ny*r*Math.sin(t)*(o.side||1); (k===0&&i===0)?ctx.moveTo(px,py):ctx.lineTo(px,py); } }
    ctx.stroke(); this.elLabel(ctx,v,g,o.label,col,o.side,0.6); return g; },
  sourceAC(ctx,v,x1,y1,x2,y2,o){ o=o||{}; const g=this.seg(x1,y1,x2,y2,0.9), r=0.45, col=o.color||v.c('--ink-2');
    this.wire(ctx,v,[[x1,y1],g.a]); this.wire(ctx,v,[g.b,[x2,y2]]);
    ctx.fillStyle=v.c('--canvas'); ctx.strokeStyle=col; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.arc(g.cx,g.cy,r,0,7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); for(let i=0;i<=24;i++){ const t=i/24, px=g.cx-r*0.6+t*r*1.2, py=g.cy+0.18*Math.sin(t*2*Math.PI); i?ctx.lineTo(px,py):ctx.moveTo(px,py); } ctx.stroke();
    this.elLabel(ctx,v,g,o.label,o.labelColor||col,o.side,0.8); return g; },
  // прибор: кружок с буквой (A, V) и показанием под ним
  meterSym(ctx,v,x,y,letter,reading,o){ o=o||{}; const r=o.r||0.42, col=o.color||v.c('--ink-2');
    ctx.fillStyle=v.c('--canvas'); ctx.strokeStyle=col; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); ctx.stroke();
    v.text(ctx,letter,x,y,col,12,'center',true);
    if(reading) v.text(ctx,reading,x+(o.rx||0),y+(o.ry!=null?o.ry:-r-0.32),o.readColor||v.c('--measure'),11,o.align||'center',true); },
  lamp(ctx,v,x,y,glow,o){ o=o||{}; const r=o.r||0.4, col=v.c('--ink-2'), w=v.c('--measure');
    if(glow>0.02){ ctx.fillStyle=w; ctx.globalAlpha=Math.min(0.85,glow*0.85); ctx.beginPath(); ctx.arc(x,y,r*(1+0.6*glow),0,7); ctx.fill(); ctx.globalAlpha=1; }
    ctx.fillStyle=v.c('--canvas'); ctx.strokeStyle=col; ctx.lineWidth=v.lw(2); ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x-r*0.7,y-r*0.7); ctx.lineTo(x+r*0.7,y+r*0.7); ctx.moveTo(x-r*0.7,y+r*0.7); ctx.lineTo(x+r*0.7,y-r*0.7); ctx.stroke(); },
  /* ток: точки бегут по ломаной; phase растёт со временем пропорционально
     току, поэтому скорость точек — это и есть сила тока */
  flowDots(ctx,v,pts,phase,col,step){ step=step||1.15; let total=0; const seg=[];
    for(let i=0;i<pts.length-1;i++){ const d=Math.hypot(pts[i+1][0]-pts[i][0],pts[i+1][1]-pts[i][1]); seg.push(d); total+=d; }
    if(total<=0) return; ctx.fillStyle=col||v.c('--danger');
    const off=((phase%step)+step)%step;
    for(let d0=off; d0<total; d0+=step){ let dist=d0;
      for(let i=0;i<seg.length;i++){ if(dist<=seg[i]){ const t=dist/seg[i]; ctx.beginPath(); ctx.arc(pts[i][0]+(pts[i+1][0]-pts[i][0])*t,pts[i][1]+(pts[i+1][1]-pts[i][1])*t,v.lw(2.4),0,7); ctx.fill(); break; } dist-=seg[i]; } } },

  /* ---------- график прямо на сцене ----------
     o = {x, y, w, h — рамка в единицах сцены; x0, x1, y0, y1 — пределы;
          xl, yl — подписи осей; title; nx, ny — сколько делений;
          series: [{f(x) | pts:[[x,y]…], color, dash, width, label}];
          marks: [{x, color, label}] — вертикальные отметки;
          dots: [{x, y, color}]}
     Без рамки-панели: оси, несколько делений и подписи у концов осей. */
  plot(ctx,v,o){
    const ink3=v.c('--ink-3'), line=v.c('--line'), X=t=>o.x+o.w*(t-o.x0)/((o.x1-o.x0)||1), Y=t=>o.y+o.h*(t-o.y0)/((o.y1-o.y0)||1);
    const clipY=t=>Math.max(o.y,Math.min(o.y+o.h,t));
    ctx.strokeStyle=line; ctx.lineWidth=v.lw(1);
    const tk=(a,b,n)=>{ const span=Math.abs(b-a)||1, s0=span/(n||4), m=Math.pow(10,Math.floor(Math.log10(s0))), k=s0/m, st=(k<1.5?1:k<3.5?2:k<7.5?5:10)*m, out=[];
      for(let t=Math.ceil(Math.min(a,b)/st)*st;t<=Math.max(a,b)+st*1e-9;t+=st) out.push(Math.abs(t)<st*1e-9?0:t); return out; };
    const fmt=t=>{ const a=Math.abs(t); return a===0?'0':(a>=1e4||a<1e-2?numberOnScene(t,2):String(+t.toFixed(3)).replace('.',',')); };
    for(const t of tk(o.y0,o.y1,o.ny||3)){ const yy=Y(t); ctx.globalAlpha=.5; ctx.beginPath(); ctx.moveTo(o.x,yy); ctx.lineTo(o.x+o.w,yy); ctx.stroke(); ctx.globalAlpha=1;
      v.text(ctx,fmt(t),o.x-0.12,yy,ink3,9,'right'); }
    for(const t of tk(o.x0,o.x1,o.nx||4)){ const xx=X(t); v.text(ctx,fmt(t),xx,o.y-0.28,ink3,9,'center'); }
    ctx.strokeStyle=ink3; ctx.lineWidth=v.lw(1.2); ctx.beginPath(); ctx.moveTo(o.x,o.y+o.h); ctx.lineTo(o.x,o.y); ctx.lineTo(o.x+o.w,o.y); ctx.stroke();
    if(o.yl) v.text(ctx,o.yl,o.x,o.y+o.h+0.3,ink3,10,'left');
    if(o.xl) v.text(ctx,o.xl,o.x+o.w,o.y-0.62,ink3,10,'right');
    if(o.title) v.text(ctx,o.title,o.x,o.y+o.h+0.72,v.c('--ink-2'),11,'left',true);
    for(const m of o.marks||[]){ if(m.x<o.x0||m.x>o.x1) continue; ctx.save(); ctx.strokeStyle=m.color||ink3; ctx.globalAlpha=.7; ctx.setLineDash([v.lw(3),v.lw(3)]); ctx.lineWidth=v.lw(1.2);
      ctx.beginPath(); ctx.moveTo(X(m.x),o.y); ctx.lineTo(X(m.x),o.y+o.h); ctx.stroke(); ctx.restore(); if(m.label) v.text(ctx,m.label,X(m.x)+0.08,o.y+o.h-0.2,m.color||ink3,10,'left',true); }
    for(const sr of o.series||[]){ ctx.save(); ctx.strokeStyle=sr.color||v.c('--accent'); ctx.lineWidth=v.lw(sr.width||2); if(sr.dash) ctx.setLineDash([v.lw(5),v.lw(4)]);
      ctx.beginPath(); let started=false;
      const pts=sr.pts||Array.from({length:161},(_,i)=>{ const t=o.x0+(o.x1-o.x0)*i/160; return [t,sr.f(t)]; });
      for(const [a,b] of pts){ if(!isFinite(b)){ started=false; continue; } const xx=X(a), yy=clipY(Y(b)); started?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy); started=true; }
      ctx.stroke(); ctx.restore();
      if(sr.label){ const last=pts.filter(q=>isFinite(q[1])).pop(); if(last) v.text(ctx,sr.label,X(last[0])+0.1,clipY(Y(last[1])),sr.color,10,'left',true); } }
    for(const d of o.dots||[]){ if(!isFinite(d.y)||d.x<o.x0||d.x>o.x1) continue; ctx.fillStyle=d.color||v.c('--measure'); ctx.beginPath(); ctx.arc(X(d.x),clipY(Y(d.y)),v.lw(4.2),0,7); ctx.fill(); }
    return {X,Y};
  }
};

/* ===================== ИНСТРУМЕНТЫ МОДЕЛИ: РУЧКИ И ЗОНД =====================
   Два общих инструмента, из которых сцены собирают свои.

   РУЧКИ — перетаскиваемые точки прямо на рисунке: уровень воды, отверстие,
   поршень, вершина цикла на pV-диаграмме, край интервала скоростей. Сцена
   отдаёт список ручек: {id, x, y, имя, тянуть(т, wx, wy), клав:{ArrowUp:[ключ, шаг], …}}.
   Нажатие хватает ближайшую ручку в пределах 18 пикселей; стрелки
   клавиатуры двигают выбранную (с Shift — в десять раз крупнее).

   ЗОНД — щелчок в любую точку сцены показывает местные величины: давление
   на этой глубине, скорость в этом сечении, температуру в этой точке
   стержня. Сцена отдаёт функцию (p, s, wx, wy) → [строки] или null, если
   точка вне тела. Последний замер остаётся на рисунке, пока инструмент
   выбран: можно сравнить две точки, переставляя зонд.                     */
globalThis.HANDLES=function(opts){
  const listOf=t=>{ try{ return (opts.gripsOf(t.p,t.s)||[]).filter(h=>h&&isFinite(h.x)&&isFinite(h.y)); }catch(_){ return []; } };
  const screen_=(t,h)=>t.toScreen(h.x,h.y);
  return {id:opts.id||'grips', name:opts.name||'Ручки', cursor:'grab', listOf,
    icon:opts.icon||'<rect x="3.5" y="3.5" width="6" height="6"/><rect x="14.5" y="14.5" width="6" height="6"/><path d="M9.5 9.5l5 5"/>',
    hint:opts.hint||'тяните квадратные ручки на рисунке; стрелки клавиатуры двигают выбранную, с Shift — крупнее',
    down(t){ let better=null, d0=18;
      for(const h of listOf(t)){ const [sx,sy]=screen_(t,h), d=Math.hypot(sx-t.px,sy-t.py); if(d<d0){ d0=d; better=h; } }
      if(!better) return false; t.choice.grip=better.id; t.choice.startAt={wx:t.wx,wy:t.wy,p:Object.assign({},t.p),s:t.s}; return true; },
    /* старт — снимок в момент нажатия: ручки, у которых шкала рисунка сама
       зависит от тянущегося параметра, считают от него, а не от текущего
       кадра — иначе ручка «убегает» из-под курсора */
    move(t){ const h=listOf(t).find(x=>x.id===t.choice.grip); if(h&&h.drag_) h.drag_(t,t.wx,t.wy,t.choice.startAt||{wx:t.wx,wy:t.wy,p:t.p}); },
    key(k,t){ const h=listOf(t).find(x=>x.id===t.choice.grip)||listOf(t)[0]; if(!h||!h.keys_||!h.keys_[k]) return false;
      t.choice.grip=h.id; const [key_,step_]=h.keys_[k]; t.set(key_,(+t.p[key_])+step_*(t.shift?10:1)); return true; },
    overlay(o,t){ const px=1/t.ppm, ac=css('--accent');
      for(const h of listOf(t)){ const chosen=h.id===t.choice.grip, r=(chosen?5:4)*px;
        o.save(); o.fillStyle=chosen?ac:(css('--canvas')||'#fff'); o.strokeStyle=ac; o.lineWidth=1.4*px;
        o.fillRect(h.x-r,h.y-r,2*r,2*r); o.strokeRect(h.x-r,h.y-r,2*r,2*r); o.restore();
        if(chosen||listOf(t).length<=2) VIEW.label(o,typeof h.name_==='function'?h.name_(t.p,t.s):h.name_,h.x,h.y,10,-12,ac); } }};
};
globalThis.PROBE=function(opts){
  return {id:opts.id||'probe', name:opts.name||'Зонд', cursor:'crosshair',
    icon:opts.icon||'<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
    hint:opts.hint||'щёлкните в любую точку — местные величины; тяните, чтобы водить зондом',
    down(t){ t.choice.probeOf=[t.wx,t.wy]; return true; },
    move(t){ t.choice.probeOf=[t.wx,t.wy]; },
    overlay(o,t){ const z=t.choice.probeOf; if(!z) return; let str=null; try{ str=opts.measurement(t.p,t.s,z[0],z[1]); }catch(_){ str=null; }
      const px=1/t.ppm, c=css('--measure');
      o.save(); o.strokeStyle=c; o.lineWidth=1.2*px; o.beginPath();
      o.moveTo(z[0]-8*px,z[1]); o.lineTo(z[0]+8*px,z[1]); o.moveTo(z[0],z[1]-8*px); o.lineTo(z[0],z[1]+8*px); o.stroke();
      o.beginPath(); o.arc(z[0],z[1],3*px,0,7); o.stroke(); o.restore();
      (str||['вне тела — здесь мерить нечего']).forEach((s,i)=>VIEW.label(o,s,z[0],z[1],12,-12+i*14,c)); }};
};
/* РУЧКИ_П — короткая запись ручек, привязанных к параметрам. Каждая:
   {key, где:(p,s)→[x,y], ось:'x'|'y', k — изменение параметра на единицу
   сцены (линейно) или лог — на сколько единиц сцены параметр удваивается,
   знак, имя}. Если где() даёт точку, совпадающую с тем, что параметр и
   задаёт (уровень, конец нити), — укажите точно:true и set:(т,wx,wy) сами.
   Значение считается от снимка в момент нажатия, поэтому шкала рисунка,
   которая сама зависит от параметра, не уводит ручку из-под курсора.     */
globalThis.PARAM_HANDLES=function(opts){
  return HANDLES({name:opts.name, hint:opts.hint, gripsOf(p,s){ return opts.gripsOf.filter(h=>!h.showIf||h.showIf(p)).map(h=>{ const [x,y]=h.where(p,s);
    const step_=(h.step_!=null?h.step_:1);
    return {id:h.key+(h.id||''),x,y,name_:h.name_||(p=>`${h.subOf||h.key} = ${p[h.key]}`),
      drag_(t,wx,wy,stt){ if(h.set) return h.set(t,wx,wy,stt);
        const d=((h.axis==='y')?(wy-stt.wy):(wx-stt.wx))*(h.signOf||1), v0=+stt.p[h.key];
        t.set(h.key,h.logged?v0*Math.pow(2,d/h.logged):v0+d*h.k); },
      keys_:h.axis==='y'?{ArrowUp:[h.key,step_*(h.signOf||1)],ArrowDown:[h.key,-step_*(h.signOf||1)]}:{ArrowRight:[h.key,step_*(h.signOf||1)],ArrowLeft:[h.key,-step_*(h.signOf||1)]}}; }); }});
};
