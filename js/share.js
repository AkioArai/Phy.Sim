/* ===================== ССЫЛКА НА ОПЫТ =====================
   Учитель настроил симуляцию — угол, массу, скорость — и хочет, чтобы
   ученики открыли ровно её. «Ссылка на этот опыт» в меню «Ещё» собирает
   адрес вида  …/Phy.Sim/#sim=proj2d&topic=mech.2d&a01=60&v01=30 :
   в нём только параметры, отличные от исходных. Открыв ссылку, пособие
   само переходит к теме, открывает симуляцию и выставляет параметры.
   В приложении для телефона и компьютера своего адреса нет, поэтому там
   ссылка ведёт на сайт пособия. */
const SITE_URL='https://akioarai.github.io/Phy.Sim/';
// запоминаем сразу: разбор ссылки потом стирает её из адреса
const FROM_LINK=/(^#|&)sim=/.test(location.hash||'');

function experimentLink(){
  const a=A(); if(!a||!S.active) return null;
  const h=[];
  for(const p of a.def.params){
    if(p.type==='group'||p.key===undefined) continue;
    const v=a.params[p.key];
    if(p.default!==undefined&&String(v)===String(p.default)) continue;
    h.push(encodeURIComponent(p.key)+'='+encodeURIComponent(typeof v==='boolean'?(v?'1':'0'):String(v)));
  }
  const base=/^https?:$/.test(location.protocol)?location.origin+location.pathname:SITE_URL;
  const topic_=S.topic&&S.topic.id;
  return base+'#sim='+encodeURIComponent(S.active)+(topic_?'&topic='+encodeURIComponent(topic_):'')+(h.length?'&'+h.join('&'):'');
}

async function shareExperiment(){
  const url=experimentLink(); if(!url){ toast('Сначала откройте симуляцию'); return; }
  try{ if(navigator.clipboard&&navigator.clipboard.writeText){ await navigator.clipboard.writeText(url); toast('Ссылка на опыт скопирована'); return; } }catch(_){}
  try{ if(navigator.share){ await navigator.share({title:'Phy.Sim',url}); return; } }catch(_){ return; }
  window.prompt('Ссылка на опыт — скопируйте её:',url);
}

/* Открыть опыт по ссылке. Неизвестные ключи и значения вне диапазона
   молча отбрасываются: ссылку могли набрать руками или от старой версии. */
function openExperimentFromLink(){
  const h=String(location.hash||'').replace(/^#/,''); if(!/(^|&)sim=/.test(h)) return false;
  const q={}; for(const piece of h.split('&')){ const i=piece.indexOf('='); if(i<1) continue;
    try{ q[decodeURIComponent(piece.slice(0,i))]=decodeURIComponent(piece.slice(i+1)); }catch(_){} }
  const id=q.sim; if(!id||!SIMS[id]) return false;
  const linked=t=>[...(t.formulas||[]),...(t.problems||[]),...(t.explore||[])].some(x=>x.sim===id);
  const topic_=(q.topic&&ALL.find(t=>t.id===q.topic))||ALL.find(linked);
  if(typeof closeHome==='function') closeHome();
  if(topic_) openTopic(topic_.id);
  openSim(id);
  const a=A(); if(!a) return false;
  for(const p of a.def.params){
    if(p.type==='group'||!(p.key in q)) continue;
    const s=q[p.key];
    if(p.type==='check') a.params[p.key]=s==='1'||s==='true';
    else if(p.type==='select'){ const o=(p.options||[]).find(o=>String(o.v)===s); if(o) a.params[p.key]=o.v; }
    else { const v=parseFloat(s); if(isFinite(v)) a.params[p.key]=clamp(v,p.min,p.max); }
  }
  restart(a); fitView(); try{ pushUndo(a); }catch(_){}
  renderParams(); try{ buildGraphs(); }catch(_){}
  if(typeof isNarrow==='function'&&isNarrow()) openSimMobile();
  try{ history.replaceState(null,'',location.pathname+location.search); }catch(_){}
  toast('Открыт опыт по ссылке');
  return true;
}
