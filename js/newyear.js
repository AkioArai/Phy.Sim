'use strict';
/* ===================== НОВЫЙ ГОД =====================
   Тема «Новый год» (themes.js) — цвета. Здесь — украшения, которые
   не должны нагружать устройство:
   · снег только на главной, за карточками: до 70 снежинок, 30 кадров в
     секунду, цикл стоит, когда главная закрыта или вкладка не видна;
     при спокойной анимации снег рисуется один раз и не движется;
   · гирлянда под верхней панелью и шапка на логотипе — чистый CSS
     ([data-ptheme="newyear"] в style.css).
   Сцены физики не трогаем: снег поверх опыта мешал бы смотреть. */
const NY={cv:null,isAlive:false,flakes:[],W:0,H:0,prevRun:0};
function newYearOn(){ return document.documentElement.dataset.ptheme==='newyear'; }
function homeSnow(){
  const h=document.getElementById('home');
  if(!h||!newYearOn()||h.classList.contains('hidden')){ if(NY.cv) NY.cv.remove(); NY.cv=null; return; }
  if(!NY.cv||!h.contains(NY.cv)){
    NY.cv=document.createElement('canvas'); NY.cv.className='ny-snow'; NY.cv.setAttribute('aria-hidden','true');
    h.prepend(NY.cv); NY.flakes=[]; NY.W=0;
  }
  if(!NY.isAlive){ NY.isAlive=true; NY.prevRun=performance.now(); requestAnimationFrame(snowFrame); }
}
function snowSize(){
  /* холст «прилипает» к верху прокрутки главной и занимает ровно её окно:
     высота задаётся числом, а отрицательный нижний отступ того же размера
     кладёт карточки поверх снега, не сдвигая их */
  const cv=NY.cv, homeView=cv.parentNode, w=homeView.clientWidth, h=homeView.clientHeight; if(!w||!h) return false;
  if(cv.style.height!==h+'px'){ cv.style.height=h+'px'; cv.style.marginBottom=(-h)+'px'; }
  if(w!==NY.W||h!==NY.H){
    NY.W=w; NY.H=h; const dpr=Math.min(devicePixelRatio||1,1.5); cv.width=Math.round(w*dpr); cv.height=Math.round(h*dpr);
    const n=Math.min(70,Math.max(30,Math.round(w*h/16000)));
    while(NY.flakes.length<n) NY.flakes.push(newFlake(true));
    NY.flakes.length=n;
  }
  return true;
}
function newFlake(where){ return {x:Math.random()*(NY.W||1000), y:where?Math.random()*(NY.H||800):-6,
  r:1+Math.random()*1.8, v:14+Math.random()*30, ф:Math.random()*6.28, aa_:0.45+Math.random()*0.45}; }
function snowFrame(now){
  const cv=NY.cv, h=document.getElementById('home');
  if(!cv||!h||h.classList.contains('hidden')||!newYearOn()){ NY.isAlive=false; if(cv&&!newYearOn()){ cv.remove(); NY.cv=null; } return; }
  const quietly=document.documentElement.dataset.motion!=='full';
  if(document.visibilityState==='visible'&&now-NY.prevRun>=32&&snowSize()){
    const dt=Math.min(0.05,(now-NY.prevRun)/1000); NY.prevRun=now;
    const ctx=cv.getContext('2d'), k=cv.width/NY.W;
    ctx.setTransform(k,0,0,k,0,0); ctx.clearRect(0,0,NY.W,NY.H);
    ctx.fillStyle='#ffffff';
    for(const s of NY.flakes){
      if(!quietly){ s.y+=s.v*dt; s.ф+=dt*0.8; s.x+=Math.sin(s.ф)*8*dt;
        if(s.y>NY.H+4){ Object.assign(s,newFlake(false)); s.x=Math.random()*NY.W; } }
      ctx.globalAlpha=s.aa_; ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,6.283); ctx.fill();
    }
    ctx.globalAlpha=1;
    if(quietly){ NY.isAlive=false; return; }   // спокойный режим: один кадр
  }
  requestAnimationFrame(snowFrame);
}
/* главная перерисовывается при каждом открытии — снег подключается следом */
(function(){
  const i=window.openHome; if(typeof i!=='function') return;
  window.openHome=function(){ const r=i.apply(this,arguments); try{ homeSnow(); }catch(_){} return r; };
  // смена темы в настройках — включить или убрать снег без перезагрузки
  new MutationObserver(()=>{ try{ homeSnow(); }catch(_){} }).observe(document.documentElement,{attributes:true,attributeFilter:['data-ptheme','data-motion']});
  addEventListener('load',()=>{ try{ homeSnow(); }catch(_){} });
})();
