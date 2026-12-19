'use strict';
/* ===================== КАРАНДАШ (13.0) =====================
   Стиль «Тетрадь»: всё будто нарисовано карандашом на чёрной бумаге.

   1. Холсты. SKETCH.wrap(ctx) подменяет у ОДНОГО контекста построение пути:
      линии, дуги и кривые запоминаются, а stroke() рисует их чуть
      дрожащими, в два прохода (основной и тонкий второй). Дрожь зависит от
      длины линии, а не от её места, поэтому движущееся тело не «кипит».
      Длинные ломаные (графики по тысячам точек) рисуются как есть.
   2. Рамки DOM. Кнопки и поля получают рамку-картинку (border-image) с
      неровным прямоугольником цвета текста темы; её пересобирает
      SKETCH.refresh() после смены темы.
   3. Движение: овал, который обводит нажатую кнопку; перелистывание при
      смене экрана; заставка, где улитка рисуется линией.
   Всё выключается настройкой «Карандашный стиль», анимации — «Анимации: нет». */

const SNAIL_D="M 450.2 197.2 C 448.4 198.9, 448.7 203.0, 450.7 205.2 C 452.3 207.0, 452.5 210.1, 452.5 238.8 C 452.5 279.8, 452.4 280.0, 442.6 287.4 C 428.8 297.8, 419.6 309.5, 407.6 332 C 395.1 355.4, 377.7 369.2, 340 385.1 C 329.5 389.5, 327.9 390.6, 322 396.8 C 292.2 427.9, 247.6 432.9, 213.5 409.1 L 207.9 405.2 198.7 408.0 C 175.5 415.0, 115 440.5, 115 443.1 C 115 444.6, 345.6 444.1, 355.0 442.6 C 377.3 438.9, 394.4 430.8, 408.5 417.0 C 422.3 403.6, 428.4 392.2, 442.6 354.5 C 453.8 324.8, 472.6 308.3, 491.3 311.8 C 495.5 312.6, 496.4 312.5, 498.1 310.8 C 502.1 306.8, 499.9 297.0, 492.9 288.8 C 490.7 286.2, 489 283.6, 489 282.9 C 489 280.1, 496.2 260.5, 500.0 252.8 C 508.4 236.0, 518.1 221, 520.5 221 C 521.3 221, 522.6 219.8, 523.5 218.5 C 525.1 216.1, 525.1 215.8, 523.5 213.5 C 520.6 208.9, 515 210.7, 515 216.1 C 515 217.9, 512.2 222.9, 506.9 230.7 C 502.4 237.1, 495.0 248.2, 490.3 255.2 C 481.9 267.7, 474.4 276, 471.5 276 C 466.4 276, 460.4 252.2, 457.8 222.1 C 456.8 211.1, 456.8 207.1, 457.8 204.6 C 458.4 202.8, 459 200.6, 459 199.7 C 459 196.5, 452.6 194.7, 450.2 197.2 M 269.7 231.1 C 230.0 235.1, 196.9 261.1, 184.6 298 C 180.0 311.7, 178.6 325.8, 180.4 339.6 C 181.9 351.5, 184.8 361.9, 188.8 369.6 C 190.5 373.1, 191.3 373.7, 193.2 373.2 C 198.4 372.0, 212 367.8, 212 367.4 C 212 367.1, 210.8 365.0, 209.3 362.7 C 202.2 351.5, 198.7 338.4, 198.7 323.6 C 198.8 310.7, 200.8 302.0, 206.6 290 C 210.6 281.7, 212.5 279.2, 220.8 271 C 235.9 256.1, 249.6 250.1, 270.5 249.4 C 297.1 248.5, 320.2 260.1, 334.7 281.6 C 338.7 287.5, 344 297.9, 344 299.9 C 344 300.5, 344.2 301, 344.5 301 C 345.3 301, 363.0 287.4, 366.5 284.2 C 372.6 278.4, 372.6 278.9, 366.1 270.8 C 343.0 242.0, 307.1 227.2, 269.7 231.1 M 386.3 234.9 C 372.6 243.3, 375.6 262.6, 391.2 266.1 C 398.2 267.7, 405.9 263.7, 409.7 256.5 C 411.7 252.6, 410.9 243.8, 408.3 240.2 C 403.0 233.1, 393.2 230.7, 386.3 234.9 M 353.5 236.0 C 350.2 236.5, 345.4 237.2, 343 237.7 L 338.5 238.5 341.2 240.4 C 343.9 242.1, 344.5 242.1, 354.4 240.6 C 360.1 239.7, 367.1 239, 369.8 239 C 374.3 239, 376 238.0, 376 235.4 C 376 234.7, 359.8 235.1, 353.5 236.0 M 392.6 238.6 C 392.3 239.0, 392 241.0, 392 243.1 C 392 246.9, 391.9 247, 388.1 247 C 380.7 247, 380.6 251.4, 388.0 252.1 C 391.2 252.4, 391.5 252.7, 391.8 256.3 C 392.0 259.5, 392.4 260.0, 394.3 259.8 C 396.0 259.5, 396.5 258.7, 396.8 255.8 C 397.1 252.2, 397.2 252.0, 401.3 251.8 C 404.7 251.5, 405.5 251.1, 405.5 249.5 C 405.5 247.8, 404.7 247.4, 401.2 247.1 C 397.1 246.8, 397 246.7, 397 243.6 C 397 239.5, 394.5 236.7, 392.6 238.6 M 380.7 277.3 C 370.8 288.2, 343.6 309.2, 325.2 320.0 C 319.9 323.1, 305.4 331.3, 297.5 335.7 C 286.9 341.5, 251.2 359, 249.9 359 C 249.3 359, 245.4 360.5, 241.1 362.5 C 234.0 365.8, 219.2 371.1, 204 375.8 C 195.8 378.3, 179.5 381.6, 171 382.5 C 164.6 383.2, 163.0 384.1, 163.0 386.8 C 162.9 388.6, 171.9 387.7, 186.0 384.5 L 195.9 382.3 197.6 384.9 C 198.5 386.3, 202.0 390.3, 205.3 393.7 C 232.8 422.4, 275.5 425.7, 307.5 401.7 C 314.0 396.7, 318.9 392, 317.3 392 C 316.8 392, 314.5 393.3, 312.2 395.0 C 299.6 404.2, 272.3 405.6, 248.5 398.2 C 236.7 394.6, 231.3 391.5, 223.7 384.1 C 215.8 376.6, 215.2 377.7, 230.8 371.6 L 241.5 367.4 246.5 370.1 C 268.1 382.0, 293.0 378.6, 310.4 361.6 C 319.3 352.9, 326 338.6, 326 328.2 C 326 325.2, 326.6 324.5, 336.0 318.4 C 341.6 314.7, 346.4 312.0, 346.7 312.3 C 347.0 312.6, 347.4 318.0, 347.7 324.2 C 348.5 343.0, 345.4 359.2, 338.0 373.8 C 336.3 377.2, 335.4 380, 335.9 380 C 338.3 380, 364.7 366.6, 372.6 361.4 C 382.0 355.2, 391.7 346.1, 396.8 338.7 C 402.6 330.2, 406.4 320.3, 402.9 322.5 C 400.8 323.8, 394.9 323.2, 393.0 321.5 C 391.9 320.5, 390.1 316.7, 388.9 313.1 C 387.7 309.4, 384.7 302.1, 382.2 296.7 L 377.7 287.0 385.0 279.3 C 392.3 271.6, 392.6 270.6, 387.9 270.0 C 387.5 270.0, 384.3 273.2, 380.7 277.3 M 258.5 272.8 C 223.8 282.8, 208.8 324.3, 229.1 354.1 C 233.0 359.7, 233.0 359.7, 239.9 356.6 L 245.1 354.3 241.4 349.9 C 224.2 329.5, 231.3 298.9, 256 287.1 C 263.1 283.6, 264.0 283.5, 273.5 283.5 C 282.7 283.6, 283.9 283.8, 289.8 286.8 C 301.1 292.6, 309.5 302.3, 312.1 312.5 C 313.8 319.3, 314.0 319.5, 319.9 316.5 C 326.1 313.3, 326.2 312.3, 320.4 300.4 C 309.5 277.7, 282.8 265.8, 258.5 272.8 M 251.0 316.2 C 245.3 319.1, 246.6 327.0, 253.0 328.3 C 258.2 329.3, 290.1 329.0, 294.2 327.9 C 300.0 326.3, 300.8 318.0, 295.4 315.9 C 291.5 314.4, 254.0 314.7, 251.0 316.2 M 158.7 330.2 C 145.6 343.1, 137.1 353.8, 138.3 355.8 C 139.5 357.7, 142.6 355.7, 145.4 351.1 C 147.0 348.6, 154.1 340.7, 161.1 333.7 C 169.2 325.7, 174 320.3, 174 319.0 C 174 317.9, 173.5 317, 173.0 317 C 172.5 317, 166.1 322.9, 158.7 330.2 M 482.4 318.0 C 476.2 318.8, 467.9 323.9, 462.7 329.9 C 457.4 336.1, 452.0 347.0, 444.6 366.5 C 429.1 407.4, 415.8 424.6, 389.0 438.3 L 379.5 443.2 391.5 442.6 C 411.2 441.7, 423.2 436.8, 435.1 424.9 C 445.4 414.5, 453.9 398.5, 459.5 379 C 469.9 342.7, 475.4 330.2, 485.0 321.6 C 489.5 317.4, 489.2 317.1, 482.4 318.0 M 300.5 339.1 C 294.4 342.4, 282.0 348.8, 273 353.2 L 256.5 361.3 260 362.9 C 262.4 364.0, 266.4 364.4, 273.5 364.4 C 282.8 364.4, 283.9 364.1, 290.2 361.0 C 294.8 358.8, 298.8 355.7, 302.4 351.8 C 308.7 345.0, 315.1 332.8, 312.2 333.0 C 311.8 333.0, 306.5 335.8, 300.5 339.1 M 132.5 363.1 C 125.6 366.9, 122 372.8, 122 380.0 C 122 401.0, 150.0 406.1, 157.5 386.4 C 160.5 378.5, 157.9 370.1, 150.8 364.9 C 147.3 362.4, 145.8 362.0, 140.6 362.0 C 137.2 362.0, 133.6 362.5, 132.5 363.1 M 138.7 369.6 C 138.3 370.0, 138 372.0, 138 374.1 L 138 378 133.4 378 C 130.2 378, 128.7 378.4, 128.3 379.6 C 127.5 381.7, 129.6 382.9, 134.2 382.9 C 137.9 383, 138 383.0, 138 387.0 C 138 389.8, 138.4 391.2, 139.6 391.6 C 141.6 392.4, 142.9 390.3, 142.9 386.2 C 142.9 383.1, 143.1 383, 146.8 383 C 150.9 383, 153.1 381.5, 152.3 379.3 C 151.9 378.5, 150.2 378, 147.4 378 L 143.1 378 142.8 373.7 C 142.5 369.7, 140.5 367.7, 138.7 369.6";
const SNAIL_VIEW='105 185 440 270';
function snailSVG(cls){ return `<svg class="${cls||''}" viewBox="${SNAIL_VIEW}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${SNAIL_D}"/></svg>`; }

const SKETCH={
  on:true,
  /* ---- шум: гладкая случайность по длине линии ---- */
  _h(n){ n=(n|0)^0x9e3779b9; n=Math.imul(n^(n>>>16),0x85ebca6b); n=Math.imul(n^(n>>>13),0xc2b2ae35); return ((n^(n>>>16))>>>0)/4294967296; },
  _noise(x,seed){ const i=Math.floor(x), f=x-i, u=f*f*(3-2*f);
    return (this._h(i*374761+seed)*(1-u)+this._h((i+1)*374761+seed)*u)*2-1; },

  /* ---- неровные фигуры для SVG (рамки, обводки) ---- */
  rectD(w,h,seed,a){
    a=a==null?1.6:a; const r=this, pts=[], per=2*(w+h), n=Math.max(12,Math.round(per/26));
    const at=t=>{ let s=t*per; if(s<w) return [s,0,0,-1]; s-=w; if(s<h) return [w,s,1,0]; s-=h; if(s<w) return [w-s,h,0,1]; s-=w; return [0,h-s,-1,0]; };
    let d='';
    for(let pass=0;pass<2;pass++){
      const sd=seed+pass*97, o=pass?0.012:0;
      for(let i=0;i<=n;i++){ const t=(i/n+o)%1, [x,y,nx,ny]=at(t), k=r._noise(i*0.7,sd)*a+(pass?0.6:0);
        d+=(i?'L':'M')+(x+nx*k).toFixed(1)+' '+(y+ny*k).toFixed(1); }
    }
    return d;
  },
  ellipseD(cx,cy,rx,ry,seed,a){
    a=a==null?2:a; let d=''; const n=28;
    for(let i=0;i<=n+3;i++){ const t=-0.4+i/n*Math.PI*2*1.08, k=1+this._noise(i*0.6,seed)*a/Math.max(rx,ry);
      const x=cx+Math.cos(t)*rx*k, y=cy+Math.sin(t)*ry*k*(1+0.06*i/n); d+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1); }
    return d;
  },
  underD(w,seed){ let d=''; const n=Math.max(4,Math.round(w/30));
    for(let i=0;i<=n;i++){ const x=w*i/n, y=3+this._noise(i*0.8,seed)*1.4+i/n*1.2; d+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1); } return d; },

  /* рамка-картинка для border-image: 120×60, неровный прямоугольник */
  _frame(col,sw,seed){
    const W=120,H=60,p=5;
    const d=this.rectD(W-2*p,H-2*p,seed,1.3);
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path transform="translate(${p} ${p})" d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")';
  },
  refresh(){
    const root=document.documentElement;
    this.on=root.classList.contains('sketch');
    if(!this.on) return;
    const cs=getComputedStyle(root), ink=(cs.getPropertyValue('--ink')||'#ececec').trim(), lead=(cs.getPropertyValue('--ink-3')||'#999').trim();
    root.style.setProperty('--sk-box',this._frame(ink,1.4,3));
    root.style.setProperty('--sk-box2',this._frame(ink,2.2,7));
    root.style.setProperty('--sk-lead',this._frame(lead,1.1,11));
    const img=(w,h,d,col,sw)=>'url("data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`)+'")';
    root.style.setProperty('--sk-under',img(200,8,this.underD(196,4).replace(/M0/,'M2'),ink,1.8));
    root.style.setProperty('--sk-under-lead',img(200,8,this.underD(196,9),lead,1.2));
    root.style.setProperty('--sk-oval',img(160,60,this.ellipseD(80,30,76,26,13,1.6),ink,1.8));
  },

  /* ---- холст: дрожащие линии ---- */
  wrap(ctx,opts){
    if(!ctx||ctx._sk) return ctx; opts=opts||{};
    const P=CanvasRenderingContext2D.prototype, sk=this, amp=opts.amp||1;
    let subs=[], cur=null, ops=[], pend=null;
    const start=(x,y)=>{ cur={p:[x,y],closed:false}; subs.push(cur); pend=null; };
    const add=(x,y)=>{ if(cur){ cur.p.push(x,y); return; } if(pend){ const q=pend; start(q[0],q[1]); cur.p.push(x,y); } else start(x,y); };
    ctx._sk=true;
    ctx.beginPath=function(){ subs=[]; cur=null; ops=[]; pend=null; return P.beginPath.call(this); };
    ctx.moveTo=function(x,y){ start(x,y); ops.push(['moveTo',x,y]); return P.moveTo.call(this,x,y); };
    ctx.lineTo=function(x,y){ add(x,y); ops.push(['lineTo',x,y]); return P.lineTo.call(this,x,y); };
    ctx.closePath=function(){ if(cur){ cur.closed=true; pend=[cur.p[0],cur.p[1]]; cur=null; }
      ops.push(['closePath']); return P.closePath.call(this); };
    ctx.rect=function(x,y,w,h){ start(x,y); cur.p.push(x+w,y,x+w,y+h,x,y+h); cur.closed=true; cur=null; pend=[x,y]; ops.push(['rect',x,y,w,h]); return P.rect.call(this,x,y,w,h); };
    const sampleArc=(cx,cy,rx,ry,rot,a0,a1,ccw)=>{
      let d=a1-a0; if(!ccw&&d<0) d+=Math.PI*2*Math.ceil(-d/(Math.PI*2)); if(ccw&&d>0) d-=Math.PI*2*Math.ceil(d/(Math.PI*2));
      if(Math.abs(a1-a0)>=Math.PI*2) d=(ccw?-1:1)*Math.PI*2;
      const t=this0.getTransform(), s=Math.sqrt(Math.abs(t.a*t.d-t.b*t.c))||1, n=Math.max(8,Math.min(96,Math.ceil(Math.abs(d)*Math.max(rx,ry)*s/7)));
      const cr=Math.cos(rot), sr=Math.sin(rot);
      for(let i=0;i<=n;i++){ const a=a0+d*i/n, x=Math.cos(a)*rx, y=Math.sin(a)*ry; add(cx+x*cr-y*sr, cy+x*sr+y*cr); }
    };
    const this0=ctx;
    ctx.arc=function(x,y,r,a0,a1,ccw){ sampleArc(x,y,r,r,0,a0,a1,!!ccw); ops.push(['arc',x,y,r,a0,a1,ccw]); return P.arc.call(this,x,y,r,a0,a1,ccw); };
    ctx.ellipse=function(x,y,rx,ry,rot,a0,a1,ccw){ sampleArc(x,y,rx,ry,rot,a0,a1,!!ccw); ops.push(['ellipse',x,y,rx,ry,rot,a0,a1,ccw]); return P.ellipse.call(this,x,y,rx,ry,rot,a0,a1,ccw); };
    const last=()=>cur&&cur.p.length?[cur.p[cur.p.length-2],cur.p[cur.p.length-1]]:null;
    ctx.quadraticCurveTo=function(cx,cy,x,y){ const l=last()||[cx,cy]; for(let i=1;i<=12;i++){ const t=i/12,u=1-t; add(u*u*l[0]+2*u*t*cx+t*t*x, u*u*l[1]+2*u*t*cy+t*t*y); }
      ops.push(['quadraticCurveTo',cx,cy,x,y]); return P.quadraticCurveTo.call(this,cx,cy,x,y); };
    ctx.bezierCurveTo=function(a,b,c,d,x,y){ const l=last()||[a,b]; for(let i=1;i<=16;i++){ const t=i/16,u=1-t; add(u*u*u*l[0]+3*u*u*t*a+3*u*t*t*c+t*t*t*x, u*u*u*l[1]+3*u*u*t*b+3*u*t*t*d+t*t*t*y); }
      ops.push(['bezierCurveTo',a,b,c,d,x,y]); return P.bezierCurveTo.call(this,a,b,c,d,x,y); };
    ctx.strokeRect=function(x,y,w,h){ if(!sk.on) return P.strokeRect.call(this,x,y,w,h);
      const s0=subs,c0=cur,o0=ops,p0=pend; this.beginPath(); this.rect(x,y,w,h); this.stroke(); subs=s0; cur=c0; ops=o0; pend=p0; replay(this); };
    const replay=(c)=>{ P.beginPath.call(c); for(const o of ops) P[o[0]].apply(c,o.slice(1)); };
    ctx.stroke=function(path){
      if(path) return P.stroke.call(this,path);
      if(!sk.on||this._skOff||!subs.length) return P.stroke.call(this);
      let total=0; for(const s of subs) total+=s.p.length/2;
      if(total>600) return P.stroke.call(this);
      const t=this.getTransform(), sc=Math.sqrt(Math.abs(t.a*t.d-t.b*t.c))||1;
      const lw=this.lineWidth*sc, A=Math.min(3,(1.3+lw*0.3))*amp/sc;      // амплитуда в единицах пути
      const lw0=this.lineWidth, al0=this.globalAlpha;
      for(let pass=0;pass<2;pass++){
        P.beginPath.call(this);
        for(let si=0;si<subs.length;si++){
          const s=subs[si], p=s.p.slice(); if(s.closed) p.push(p[0],p[1]);
          if(p.length<4){ continue; }
          // длина ломаной — для зерна и для шага шума
          let L=0; for(let i=2;i<p.length;i+=2) L+=Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]);
          const seed=(Math.round(L*sc/7)*131+si*17+pass*977)|0, step=28/sc;
          let acc=0;
          const emit=(x,y,nx,ny,first)=>{ const k=sk._noise(acc/step,seed)*A+(pass?A*0.45:0); const X=x+nx*k, Y=y+ny*k; first?P.moveTo.call(this,X,Y):P.lineTo.call(this,X,Y); };
          for(let i=0;i+2<p.length;i+=2){
            const x0=p[i],y0=p[i+1],x1=p[i+2],y1=p[i+3], dx=x1-x0, dy=y1-y0, len=Math.hypot(dx,dy)||1e-9, nx=-dy/len, ny=dx/len;
            const n=Math.min(8,Math.max(1,Math.floor(len/step)));
            for(let j=(i?1:0);j<=n;j++){ const f=j/n; if(j) acc+=len/n; emit(x0+dx*f,y0+dy*f,nx,ny,i===0&&j===0); }
          }
        }
        if(pass){ this.lineWidth=lw0*0.55; this.globalAlpha=al0*0.55; }
        P.stroke.call(this);
      }
      this.lineWidth=lw0; this.globalAlpha=al0;
      replay(this);
    };
    /* заливка — штриховкой карандаша: светлый тон под ней и косые линии
       внутри фигуры. Мелочь (наконечники стрелок, точки) и фон — как есть. */
    ctx.fill=function(a,b){
      if((a&&typeof a==='object')||!sk.on||this._skOff||!subs.length||typeof this.fillStyle!=='string') return P.fill.apply(this,arguments);
      const t=this.getTransform(); let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,total=0;
      for(const s of subs){ const p=s.p; total+=p.length/2; for(let i=0;i<p.length;i+=2){ const X=t.a*p[i]+t.c*p[i+1]+t.e, Y=t.b*p[i]+t.d*p[i+1]+t.f;
        if(X<x0)x0=X; if(X>x1)x1=X; if(Y<y0)y0=Y; if(Y>y1)y1=Y; } }
      const W=x1-x0, H=y1-y0, cv=this.canvas, d=(cv&&cv.width&&cv.clientWidth)?cv.width/cv.clientWidth:1;
      if(total>600||Math.min(W,H)<16*d||W*H>0.3*cv.width*cv.height||!sk._loud(this.fillStyle)) return P.fill.apply(this,arguments);
      const al=this.globalAlpha;
      this.globalAlpha=al*0.16; P.fill.apply(this,arguments); this.globalAlpha=al;
      P.save.call(this); P.clip.apply(this,arguments);
      this.setTransform(1,0,0,1,0,0);
      const gap=4.2*d, col=this.fillStyle; this.strokeStyle=col; this.lineWidth=1.05*d; this.setLineDash([]);
      // прозрачные заливки (жидкость, поле) штрихуем заметнее, чем залиты
      const m=/rgba?\(([^)]+)\)/.exec(col); if(m){ const v=m[1].split(','); if(v.length>3) this.globalAlpha=al*Math.min(1,(+v[3])*3); }
      P.beginPath.call(this);
      for(let k=x0-H;k<x1+gap;k+=gap){ P.moveTo.call(this,k,y1+1); P.lineTo.call(this,k+H+2,y0-1); }
      P.stroke.call(this);
      P.restore.call(this);
    };
    /* прямоугольники-тела (брусок, груз) тоже штрихуются; подложки подписей
       и панели — тёмные, близкие к фону, — остаются заливкой */
    ctx.fillRect=function(x,y,w,h){
      if(!sk.on||this._skOff||typeof this.fillStyle!=='string'||!sk._loud(this.fillStyle)) return P.fillRect.call(this,x,y,w,h);
      const t=this.getTransform(), sw=Math.hypot(t.a,t.b)*Math.abs(w), sh=Math.hypot(t.c,t.d)*Math.abs(h), cv=this.canvas, d=(cv&&cv.clientWidth)?cv.width/cv.clientWidth:1;
      if(Math.min(sw,sh)<26*d||sw*sh>0.3*cv.width*cv.height) return P.fillRect.call(this,x,y,w,h);
      const s0=subs,c0=cur,o0=ops,p0=pend; this.beginPath(); this.rect(x,y,w,h); this.fill(); subs=s0; cur=c0; ops=o0; pend=p0; replay(this);
    };
    return ctx;
  },
  /* заливка заметно светлее (или темнее) фона сцены — значит, это тело, а не подложка */
  _bgL:null,_bgAt:0,
  _lum(c){ let r,g,b; let m=/^#([0-9a-f]{6})/i.exec(c); if(m){ r=parseInt(m[1].slice(0,2),16); g=parseInt(m[1].slice(2,4),16); b=parseInt(m[1].slice(4,6),16); }
    else { m=/rgba?\(([^)]+)\)/.exec(c); if(!m) return null; [r,g,b]=m[1].split(',').map(Number); } return (0.2126*r+0.7152*g+0.0722*b)/255; },
  _loud(c){ const now=Date.now(); if(this._bgL==null||now-this._bgAt>1000){ this._bgAt=now; let v='#0b0b0b'; try{ v=getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim()||v; }catch(_){} this._bgL=this._lum(v); if(this._bgL==null) this._bgL=0.05; }
    const l=this._lum(c); return l!=null&&Math.abs(l-this._bgL)>0.3; },

  /* ---- движение ---- */
  motionOn(){ const m=document.documentElement.dataset.motion; return this.on&&m!=='off'; },
  /* овал, который обводит нажатую кнопку */
  circleAround(el){
    if(!this.motionOn()||!el||!el.getBoundingClientRect) return;
    const r=el.getBoundingClientRect(); if(r.width<8||r.width>520||r.height>160) return;
    const pad=7, w=r.width+pad*2, h=r.height+pad*2;
    const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
    s.setAttribute('class','sk-ring'); s.setAttribute('width',w+8); s.setAttribute('height',h+8);
    s.style.left=(r.left-pad-4)+'px'; s.style.top=(r.top-pad-4)+'px';
    s.innerHTML=`<path pathLength="1" d="${this.ellipseD(w/2+4,h/2+4,w/2,h/2,(Date.now()/97)|0,2.2)}"/>`;
    document.body.appendChild(s);
    setTimeout(()=>s.remove(),700);
  },
  /* перелистывание: новый экран «ложится» листом */
  turn(el){
    if(!this.motionOn()||!el) return;
    el.classList.remove('sk-turn'); void el.offsetWidth; el.classList.add('sk-turn');
    clearTimeout(el._skT); el._skT=setTimeout(()=>el.classList.remove('sk-turn'),520);
  }
};

/* обводка нажатых кнопок: по отпусканию, чтобы не мешать прокрутке */
document.addEventListener('pointerup',e=>{
  if(e.button>0) return;
  const b=e.target&&e.target.closest&&e.target.closest('button,.btn,a[href],[role=button],.sec-row');
  if(!b||b.disabled||b.closest('.sk-no')) return;
  SKETCH.circleAround(b);
},true);

/* улитка как маска для логотипа в верхней полосе (цвет — currentColor) */
document.documentElement.style.setProperty('--sk-snail','url("data:image/svg+xml,'+encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SNAIL_VIEW}"><path fill-rule="evenodd" d="${SNAIL_D}"/></svg>`)+'")');

/* перелистывание при смене экрана */
bus.on('topic',()=>SKETCH.turn(document.getElementById('content')));
bus.on('home',()=>SKETCH.turn(document.getElementById('home')));

/* «Карандашный стиль» выключен: снять класс до первого кадра приложения */
(function(){ let st={}; try{ st=JSON.parse(localStorage.getItem('physim.settings')||'{}')||{}; }catch(_){}
  if(st.sketch===false) document.documentElement.classList.remove('sketch'); })();
