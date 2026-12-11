/* ===================== ПЕСОЧНИЦА САМОДЕЛЬНЫХ СИМУЛЯЦИЙ =====================
   Человек описывает сцену словами, ИИ пишет код по нашей инструкции, код
   вставляется в Мастерскую — и получается симуляция с параметрами,
   показаниями, графиками, ручками и зондом, как у встроенных.

   Чужой код нельзя выполнять в странице: у неё прогресс, заметки, настройки,
   а в приложении для Android — ещё и мост для сохранения файлов. Поэтому
   модель живёт в отдельном потоке (Web Worker), созданном из data:-адреса.
   У такого потока «непрозрачное» происхождение: ни localStorage, ни
   IndexedDB, ни кэша, ни DOM, ни моста — только сообщения. Сеть в нём
   дополнительно выключена. Повис — поток просто убивается по таймеру.

   Рисует модель не на холсте, а СПИСКОМ КОМАНД: «линия», «шар», «пружина»,
   «жидкость», «стрелка силы». Список исполняет страница — своими функциями
   и цветами темы. Отсюда строгий вид без усилий автора: градиент нарисовать
   просто нечем, а цвет задаётся именем («accent», «danger») и сам
   подстраивается под светлую и тёмную тему. Любой другой цвет («#ff0000»,
   «red») заменяется ближайшим цветом палитры.

   Хозяин держит «теневое» определение в SIMS: init/step/draw/readouts
   отвечают сразу, из последнего присланного кадра, а поток догоняет.
   Отставание — один кадр, его не видно.                                     */

const HOMEMADE_FORMAT=1;

/* ---------- 1. Код потока. На странице НЕ вызывается: его текст уходит в data:-адрес ---------- */
function workerSandbox(){
  'use strict';
  const post_=self.postMessage.bind(self);
  const codeLines=self.__lines|0, code=self.__code;
  /* сеть и прочие выходы наружу — выключены; хранилищ у data:-потока и так нет */
  for(const name_ of ['fetch','XMLHttpRequest','WebSocket','EventSource','importScripts','Worker','SharedWorker',
                    'BroadcastChannel','WebTransport','RTCPeerConnection','indexedDB','caches']){
    for(const o of [self, self.WorkerGlobalScope&&WorkerGlobalScope.prototype, self.DedicatedWorkerGlobalScope&&DedicatedWorkerGlobalScope.prototype]){
      if(!o) continue; try{ delete o[name_]; }catch(_){}
      try{ Object.defineProperty(o,name_,{value:undefined,writable:false,configurable:false}); }catch(_){} } }

  /* ---- помощники для автора модели (описаны в инструкции) ---- */
  const help={
    clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),
    lerp:(a,b,k)=>a+(b-a)*k,
    deg:Math.PI/180, g:9.81,
    /* шаг Рунге — Кутты 4-го порядка: f(t, y) → dy/dt, y — массив чисел */
    rk4(f,y,t,dt){
      const ad=(a,b,k)=>a.map((v,i)=>v+b[i]*k);
      const k1=f(t,y), k2=f(t+dt/2,ad(y,k1,dt/2)), k3=f(t+dt/2,ad(y,k2,dt/2)), k4=f(t+dt,ad(y,k3,dt));
      return y.map((v,i)=>v+dt*(k1[i]+2*k2[i]+2*k3[i]+k4[i])/6);
    },
    /* воспроизводимый случайный генератор: seeded(42)() → число в [0, 1) */
    seeded(seed){ let x=(seed>>>0)||1; return ()=>{ x^=x<<13; x>>>=0; x^=x>>>17; x^=x<<5; x>>>=0; return x/4294967296; }; }
  };
  Object.assign(self,help);
  let DEFINITIONS=null, callCount=0;
  self.simulation=self.симуляция=self.sim=function(d){ callCount++; DEFINITIONS=d; };

  /* ---- ошибки: строка в коде автора, а не в песочнице ---- */
  function lineFrom(e){
    const st=String(e&&e.stack||''), re=/model\.js:(\d+):(\d+)/g; let m;
    while((m=re.exec(st))){ const L=+m[1]-1; if(L>=1&&L<=codeLines) return L; }
    return null;
  }
  function error(where,e,extra){
    const r={where: where, msg:String(e&&e.message||e), line:lineFrom(e)};
    if(e&&e.name&&e.name!=='Error') r.msg=e.name+': '+r.msg;
    const m=/\bd\.(\w+) is not a function/.exec(r.msg);
    if(m) r.msg+=` — у d нет метода ${m[1]}; рисуйте только методами из инструкции (line, path, rect, circle, ball, block, spring, arrow, force, text, label…)`;
    if(/(document|window|canvas|fetch|require|setTimeout|setInterval|localStorage) is not defined/.test(r.msg)) r.msg+=' — в песочнице этого нет: модель общается с приложением только через simulation({...})';
    return Object.assign(r,extra||{});
  }
  class AuthorError extends Error{ constructor(where,e){ super(String(e&&e.message||e)); this.where=where; this.reason=e; } }
  /* методы зовём от самого определения: ИИ часто пишет this.помощник(s) */
  function call(where,f,...arg){ try{ return f.apply(M_&&M_.D||null,arg); }catch(e){ if(e instanceof AuthorError) throw e; throw new AuthorError(where,e); } }
  const outward=(e,extra)=>e instanceof AuthorError? error(e.where,e.reason,extra) : error('песочница',e,extra);

  /* ---- разбор определения ---- */
  const KNOWN=new Set(['title','name','params','presets','init','step','draw','readouts','graphs','view','dt','static','schema',
    'handles','probe','description','format','timeUnit']);
  const numer=v=>typeof v==='number'&&isFinite(v);
  let M_=null;                              // разобранное определение
  const warnings=[], errors=[], advices=[];        // советы — про качество, не про ошибки
  function parseText(D){
    if(!D||typeof D!=='object'){ errors.push({where:'simulation',msg:'simulation({...}) не вызвана или вызвана не с объектом'}); return null; }
    for(const k of Object.keys(D)) if(!KNOWN.has(k)) warnings.push({where:'simulation',msg:`неизвестное поле «${k}» — оно не используется`});
    for(const k of ['init','draw']) if(typeof D[k]!=='function') errors.push({where:k,msg:`нет функции ${k}(...)`});
    if(!D.static && typeof D.step!=='function') errors.push({where:'step',msg:'нет функции step(s, dt, p); у неподвижной сцены поставьте static: true'});
    const m={title:String(D.title||D.name||'Без названия').slice(0,90), params:[], visibilityOf:{}, presets:[], graphs:[],
      // короткое описание модели — допущения и формулы; показывается в Мастерской
      description:typeof D.description==='string'?D.description.trim().slice(0,600):'',
      static:!!D.static, schema:!!D.schema, dt:1/240, timeUnit:typeof D.timeUnit==='string'?D.timeUnit.slice(0,8):'с',
      handles:typeof D.handles==='function', probe:typeof D.probe==='function'};
    if(D.dt!=null){ if(numer(D.dt)&&D.dt>=1e-5&&D.dt<=0.1) m.dt=D.dt; else warnings.push({where:'dt',msg:'dt должен быть числом от 0.00001 до 0.1 с — взят 1/240'}); }
    const keysOf=new Set();
    if(D.params!=null&&!Array.isArray(D.params)) errors.push({where:'params',msg:'params должен быть массивом'});
    for(const [i,q0] of (Array.isArray(D.params)?D.params:[]).entries()){
      let q=q0||{}; const where=`params[${i}]`;
      if(q.type==='group'){ m.params.push({type:'group',label:String(q.label||'').slice(0,60)}); continue; }
      const key=String(q.key||'');
      if(!/^[A-Za-zА-Яа-яЁё_$][\wА-Яа-яЁё$]*$/.test(key)){ errors.push({where: where,msg:`у параметра нет ключа key (или в нём пробелы): ${JSON.stringify(q.key)}`}); continue; }
      if(keysOf.has(key)){ errors.push({where: where,msg:`ключ «${key}» повторяется`}); continue; } keysOf.add(key);
      const p={key,label:String(q.label||key).slice(0,80)};
      if(q.unit) p.unit=String(q.unit).slice(0,16);
      const cond_=q.if||q.visible; if(typeof cond_==='function'){ m.visibilityOf[key]=cond_; p.cond_=1; }
      if(q.default==null&&q.value!=null) q=Object.assign({},q,{default:q.value});
      if(q.type==='check'||q.type==='checkbox'||q.type==='bool'||q.type==='boolean'){ p.type='check'; p.default=!!q.default; }
      else if(q.type==='select'||Array.isArray(q.options)){
        p.type='select';
        p.options=(Array.isArray(q.options)?q.options:[]).map(o=>typeof o==='object'&&o?{v:String(o.v!=null?o.v:o.value),t:String(o.t!=null?o.t:(o.label!=null?o.label:(o.v!=null?o.v:o.value))).slice(0,60)}:{v:String(o),t:String(o)});
        if(!p.options.length){ errors.push({where: where,msg:`у выбора «${key}» нет options`}); continue; }
        p.default=p.options.some(o=>o.v===String(q.default))?String(q.default):p.options[0].v;
        if(q.default!=null&&String(q.default)!==p.default) warnings.push({where: where,msg:`default «${q.default}» нет среди options — взят «${p.default}»`});
      } else {
        let {min,max,step}=q, d=q.default!=null?q.default:q.value;
        if(!numer(min)||!numer(max)||min>=max){ errors.push({where: where,msg:`у «${key}» нужны числа min < max`}); continue; }
        if(!numer(step)||step<=0){ step=+((max-min)/100).toPrecision(1); }
        if(!numer(d)){ warnings.push({where: where,msg:`у «${key}» нет числа default — взят min`}); d=min; }
        if(d<min||d>max){ warnings.push({where: where,msg:`default у «${key}» вне [min, max] — подрезан`}); d=Math.min(max,Math.max(min,d)); }
        Object.assign(p,{min,max,step,default:d});
      }
      m.params.push(p);
    }
    const paramKey=new Set(m.params.filter(q=>q.key).map(q=>q.key));
    for(const [i,pr] of (Array.isArray(D.presets)?D.presets:[]).entries()){
      if(!pr||typeof pr.values!=='object'){ warnings.push({where:`presets[${i}]`,msg:'у примера нет values'}); continue; }
      const v={}; for(const [k,x] of Object.entries(pr.values)) if(paramKey.has(k)) v[k]=x; else warnings.push({where:`presets[${i}]`,msg:`в примере неизвестный параметр «${k}»`});
      m.presets.push({name:String(pr.name||`Пример ${i+1}`).slice(0,80),values:v});
    }
    if(!m.description) advices.push({where:'description',msg:'нет description — 2–4 предложения: какая модель, какие допущения и формулы (их видно в Мастерской)'});
    if(!m.static&&m.params.some(q=>q.key)&&!m.presets.length) advices.push({where:'presets',msg:'нет presets — добавьте 2–4 набора, показывающих главные случаи'});
    m.graphsF=[];
    for(const [i,g] of (Array.isArray(D.graphs)?D.graphs:[]).entries()){
      if(!g||typeof g.get!=='function'){ errors.push({where:`graphs[${i}]`,msg:'у графика нет функции get(s, p)'}); continue; }
      const gg={label:String(g.label||`график ${i+1}`).slice(0,60),unit:String(g.unit||'').slice(0,16)};
      if(Array.isArray(g.series)) gg.series=g.series.slice(0,3).map(x=>String(x).slice(0,30));
      m.graphs.push(gg); m.graphsF.push(g.get);
    }
    if(m.static&&m.graphs.length) warnings.push({where:'graphs',msg:'у неподвижной сцены (static) графиков по времени не бывает — они скрыты'});
    m.D=D; return m;
  }

  /* ---- запись рисунка ---- */
  const PALETTE=new Set(['ink','ink2','ink3','accent','blue','second','teal','third','purple','violet','danger','red','ok','green',
    'measure','orange','line','gray','grey','black','white','canvas','background','gravity','normal','friction','tension','elastic','buoyancy',
    'water','oil','mercury','honey','blood','glycerin','alcohol']);
  const COMMAND_LIMIT=6000, POINT_LIMIT=60000;
  function newDrawing(){
    const cmds=[], stack=[]; let m={c:1,s:0,x:0,y:0}, pointCount=0, nan=0, clipped=false;
    const frame_={x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity};
    const foreignColors=new Set(), issuesOf=new Set();
    const T=(x,y)=>{ const X=m.c*x-m.s*y+m.x, Y=m.s*x+m.c*y+m.y;
      if(X<frame_.x0) frame_.x0=X; if(X>frame_.x1) frame_.x1=X; if(Y<frame_.y0) frame_.y0=Y; if(Y>frame_.y1) frame_.y1=Y; return [X,Y]; };
    const h2=v=>{ if(!numer(v)){ nan++; throw 0; } return v; };
    const color_=c=>{ if(c==null||c===true||c===false) return c;
      if(typeof c==='object'&&numer(c.T)) return 'T:'+c.T;
      c=String(c).trim().slice(0,40);
      if(!PALETTE.has(c)&&!/^T:\d/.test(c)) foreignColors.add(c);
      return c; };
    const style=o=>{ if(!o||typeof o!=='object') return {}; const r={};
      if(o.color!=null) r.c=color_(o.color);
      if(o.fill!=null) r.f=o.fill===true?true:(o.fill===false?false:color_(o.fill));
      if(numer(o.width)) r.w=Math.min(20,Math.max(0.2,o.width));
      if(o.dash) r.d=Array.isArray(o.dash)?o.dash.slice(0,4).map(Number).filter(numer):true;
      if(numer(o.alpha)) r.a=Math.min(1,Math.max(0,o.alpha));
      if(o.label!=null) r.t=String(o.label).slice(0,120);
      if(numer(o.size)) r.z=Math.min(40,Math.max(0.5,o.size));
      if(o.bold) r.b=1;
      if(o.align) r.al=String(o.align);
      if(numer(o.dx)) r.dx=o.dx; if(numer(o.dy)) r.dy=o.dy;
      return r; };
    const add2=(cmd,n)=>{ if(cmds.length>=COMMAND_LIMIT||pointCount+(n||1)>POINT_LIMIT){ clipped=true; return; } pointCount+=n||1; cmds.push(cmd); };
    const safe=f=>function(...a){ try{ f(...a); }catch(e){ if(e!==0){ issuesOf.add(String(e&&e.message||e)); } } return d; };
    const points=pts=>{ if(!Array.isArray(pts)) throw new TypeError('ожидался массив точек [[x, y], …]');
      const out=[]; for(const q of pts){ if(!q) continue; const x=Array.isArray(q)?q[0]:q.x, y=Array.isArray(q)?q[1]:q.y; out.push(T(h2(x),h2(y))); } return out; };
    const turn=()=>Math.atan2(m.s,m.c);
    const d={
      save:safe(()=>{ stack.push(Object.assign({},m)); }),
      restore:safe(()=>{ if(stack.length) m=stack.pop(); }),
      translate:safe((x,y)=>{ const [X,Y]=[m.c*h2(x)-m.s*h2(y)+m.x, m.s*x+m.c*y+m.y]; m.x=X; m.y=Y; }),
      rotate:safe(a=>{ h2(a); const c=Math.cos(a), s=Math.sin(a); const nc=m.c*c-m.s*s, ns=m.s*c+m.c*s; m.c=nc; m.s=ns; }),
      line:safe((x1,y1,x2,y2,o)=>{ add2(['P',[T(h2(x1),h2(y1)),T(h2(x2),h2(y2))],style(o)],2); }),
      path:safe((pts,o)=>{ const p=points(pts); if(p.length<2) return; const st=style(o); if(o&&o.close) st.cl=1; add2(['P',p,st],p.length); }),
      polygon:safe((pts,o)=>{ const p=points(pts); if(p.length<3) return; const st=style(o); st.cl=1; add2(['P',p,st],p.length); }),
      trail:safe((pts,o)=>{ const p=points(pts); if(p.length<2) return; add2(['TR',p,style(o)],p.length); }),
      rect:safe((x,y,w,h,o)=>{ h2(x);h2(y);h2(w);h2(h); add2(['P',[T(x,y),T(x+w,y),T(x+w,y+h),T(x,y+h)],Object.assign(style(o),{cl:1})],4); }),
      circle:safe((x,y,r,o)=>{ add2(['C',...T(h2(x),h2(y)),Math.abs(h2(r)),style(o)]); }),
      dot:safe((x,y,o)=>{ add2(['D',...T(h2(x),h2(y)),style(o)]); }),
      particles:safe((pts,o)=>{ const p=points(pts); add2(['PT',p,style(o)],p.length); }),
      text:safe((x,y,s,o)=>{ add2(['T',...T(h2(x),h2(y)),String(s).slice(0,200),style(o)]); }),
      label:safe((x,y,s,o)=>{ add2(['LB',...T(h2(x),h2(y)),String(s).slice(0,200),style(o)]); }),
      ball:safe((x,y,r,o)=>{ add2(['B',...T(h2(x),h2(y)),Math.abs(h2(r)),style(o)]); }),
      block:safe((x,y,w,h,o)=>{ h2(x);h2(y);h2(w);h2(h); add2(['BL',[T(x,y),T(x+w,y),T(x+w,y+h),T(x,y+h)],style(o)],4); }),
      spring:safe((x1,y1,x2,y2,o)=>{ const st=style(o); if(o&&numer(o.coils)) st.n=Math.max(2,Math.min(60,Math.round(o.coils)));
        if(o&&numer(o.radius)) st.r=Math.abs(o.radius); add2(['SP',T(h2(x1),h2(y1)),T(h2(x2),h2(y2)),st],2); }),
      ground:safe((x1,y1,x2,y2,o)=>{ add2(['G',T(h2(x1),h2(y1)),T(h2(x2),h2(y2)),style(o)],2); }),
      pivot:safe((x,y,o)=>{ add2(['PV',...T(h2(x),h2(y)),style(o)]); }),
      arrow:safe((x1,y1,x2,y2,o)=>{ add2(['A',T(h2(x1),h2(y1)),T(h2(x2),h2(y2)),style(o)],2); }),
      force:safe((x,y,fx,fy,o)=>{ const k=o&&numer(o.scale)?o.scale:0.1, st=style(o); if(o&&o.kind) st.k=String(o.kind);
        add2(['F',T(h2(x),h2(y)),T(x+h2(fx)*k,y+h2(fy)*k),st],2); }),
      angle:safe((cx,cy,r,a0,a1,o)=>{ const p=turn(); add2(['AN',...T(h2(cx),h2(cy)),Math.abs(h2(r)),h2(a0)+p,h2(a1)+p,style(o)]); }),
      dimension:safe((x1,y1,x2,y2,s,o)=>{ const st=style(o); if(o&&numer(o.offset)) st.o=o.offset; add2(['DM',T(h2(x1),h2(y1)),T(h2(x2),h2(y2)),String(s==null?'':s).slice(0,80),st],2); }),
      vessel:safe((x0,x1,yb,yt,o)=>{ const [a,b]=T(h2(x0),h2(yb)), [c]=T(h2(x1),h2(yb)), [,e]=T(x0,h2(yt)); add2(['VS',a,c,b,e,o&&o.bottom===false?0:1,style(o)],2); }),
      liquid:safe((x0,y0,x1,y1,o)=>{ const [a,b]=T(h2(x0),h2(y0)), [c,e]=T(h2(x1),h2(y1)); const st=style(o);
        st.kind=String(o&&o.kind||'water'); if(o&&Array.isArray(o.surface)) st.s=o.surface.slice(0,200).map(v=>numer(v)?v+m.y:e);
        add2(['LQ',a,b,c,e,st],2); }),
      gas:safe((x,y,w,h,o)=>{ const [a,b]=T(h2(x),h2(y)); add2(['GS',a,b,Math.abs(h2(w)),h2(h),o&&numer(o.T)?o.T:300,o&&numer(o.density)?o.density:1],2); }),
      cylinder:safe(o=>{ o=o||{}; const [x,bottomPart]=T(h2(o.x||0),h2(o.bottom||0));
        const molOf=(Array.isArray(o.molecules)?o.molecules:[]).slice(0,400).filter(q=>q&&numer(q[0])&&numer(q[1])).map(q=>({x:q[0],y:q[1]}));
        add2(['CY',{x,bottomPart,ww_:Math.abs(h2(o.width||1)),H:Math.abs(h2(o.height||2)),gasTop:bottomPart+Math.abs(h2(o.gasHeight!=null?o.gasHeight:1)),
          T:numer(o.T)?o.T:300,molOf,heat:{heat:'heating',cool:'cold',insulated:'insulation'}[o.heat]||null,dens:numer(o.density)?o.density:1}],4+molOf.length); }),
      thermometer:safe((x,y,h,k,o)=>{ add2(['TH',...T(h2(x),h2(y)),Math.abs(h2(h)),h2(k),style(o)]); }),
      gauge:safe((x,y,r,k,o)=>{ add2(['GA',...T(h2(x),h2(y)),Math.abs(h2(r)),h2(k),style(o)]); }),
      heater:safe((x,y,w,o)=>{ add2(['HT',...T(h2(x),h2(y)),Math.abs(h2(w)),o&&o.on===false?0:1,o&&o.cold?1:0]); }),
      jet:safe((pts,widths,o)=>{ const p=points(pts); const w=(Array.isArray(widths)?widths:p.map(()=>+widths||0.05)).slice(0,p.length).map(v=>numer(v)?Math.abs(v):0.02);
        while(w.length<p.length) w.push(w[w.length-1]||0.02); add2(['JT',p,w,String(o&&o.kind||'water')],p.length); }),
      drop:safe((x,y,r,o)=>{ add2(['DR',...T(h2(x),h2(y)),Math.abs(h2(r)),String(o&&o.kind||'water')]); }),
      caption:safe(lines=>{ const L=(Array.isArray(lines)?lines:[lines]).slice(0,6).map(q=>Array.isArray(q)?[String(q[0]).slice(0,200),color_(q[1]||'ink2'),q[2]?1:0]:[String(q).slice(0,200),'ink2',0]);
        add2(['CA',L]); })
    };
    d.vector=d.arrow;
    return {d, cmds, frame_: frame_, totalOf:()=>({nan,clipped,foreignColors:[...foreignColors],issuesOf:[...issuesOf]})};
  }

  /* ---- кадр: рисунок, показания, ручки ---- */
  function readings(s,p){
    if(typeof M_.D.readouts!=='function') return [];
    const r=call('readouts',M_.D.readouts,s,p); if(!Array.isArray(r)) throw new AuthorError('readouts',new TypeError('readouts должна вернуть массив строк вида [название, значение, единица]'));
    return r.slice(0,24).filter(Boolean).map(q=>Array.isArray(q)?[String(q[0]).slice(0,60), numer(q[1])?q[1]:(typeof q[1]==='string'?q[1].slice(0,40):(q[1]==null?'—':NaN)), String(q[2]==null?'':q[2]).slice(0,16)]:[String(q),'','']);
  }
  let handlesNow=[];
  function gripsOf(s,p){
    if(!M_.handles) return null;
    const r=call('handles',M_.D.handles,s,p); handlesNow=[];
    if(!Array.isArray(r)) return [];
    return r.slice(0,16).filter(h=>h&&numer(h.x)&&numer(h.y)).map((h,i)=>{ handlesNow[i]=h; return {id:i,x:h.x,y:h.y,label:h.label!=null?String(h.label).slice(0,80):''}; });
  }
  function graphList(s,p){
    return M_.graphsF.map((g,i)=>{ const v=call(`graphs[${i}].get`,g,s,p); const a=Array.isArray(v)?v.slice(0,3):[v];
      return a.map(x=>x==null?null:(numer(x)?x:NaN)); });
  }
  function picture(s,p){
    const r=newDrawing(); call('draw',M_.D.draw,r.d,s,p); return r;
  }
  function viewKind(p,r){
    let v=M_.D.view;
    if(typeof v==='function') v=call('view',v,p);
    if(v&&!Array.isArray(v.x)&&numer(v.xmin)&&numer(v.xmax)&&numer(v.ymin)&&numer(v.ymax)) v={x:[v.xmin,v.xmax],y:[v.ymin,v.ymax]};
    const ok_=v&&Array.isArray(v.x)&&Array.isArray(v.y)&&numer(v.x[0])&&numer(v.x[1])&&numer(v.y[0])&&numer(v.y[1])&&v.x[1]>v.x[0]&&v.y[1]>v.y[0];
    if(ok_) return {x:[v.x[0],v.x[1]],y:[v.y[0],v.y[1]]};
    const b=r&&r.frame_; if(b&&isFinite(b.x0)){ const w=Math.max(b.x1-b.x0,1e-6), h=Math.max(b.y1-b.y0,1e-6), m=Math.max(w,h)*0.12;
      return {x:[b.x0-m,b.x1+m],y:[b.y0-m,b.y1+m],homemade:1}; }
    return {x:[-5,5],y:[-3,3],homemade:1};
  }
  function visibilityOf(p){
    const r={}; for(const [k,f] of Object.entries(M_.visibilityOf)){ try{ r[k]=!!f(p); }catch(_){ r[k]=true; } } return r;
  }
  function frame(s,p,opts){
    const r2=picture(s,p), totalOf=r2.totalOf();
    const r={t:numer(s.t)?s.t:0, list:r2.cmds, ro:readings(s,p), hs:gripsOf(s,p), foreignColors:totalOf.foreignColors};
    if(opts&&opts.viewKind) r.view=viewKind(p,r2);
    return r;
  }

  /* ---- живая модель ---- */
  let S=null, P=null, generation=-1, margin=0, wereBefore=new Set(), graphPoints=[], tracePoint=0;
  const GRAPH_STEP=0.025;
  function copy(p){ return JSON.parse(JSON.stringify(p||{})); }
  function begin_(p){
    P=copy(p); S=call('init',M_.D.init,P);
    if(!S||typeof S!=='object') throw new AuthorError('init',new TypeError('init(p) должна вернуть объект состояния, например { t: 0, x: 0 }'));
    if(!numer(S.t)) S.t=0;
    margin=0; wereBefore=new Set(); graphPoints=[]; tracePoint=S.t;
    if(M_.graphs.length&&!M_.static){ graphPoints.push([S.t,graphList(S,P)]); tracePoint=S.t+GRAPH_STEP; }
  }
  function advance(dt){
    if(M_.static) return null;
    margin+=Math.max(0,Math.min(dt,2)); const t0=performance.now(); let stepCount=0, stopAt=null;
    while(margin>=M_.dt){
      call('step',M_.D.step,S,M_.dt,P); margin-=M_.dt; stepCount++;
      if(!numer(S.t)) S.t=0;
      if(M_.graphs.length&&S.t>=tracePoint-1e-12){ graphPoints.push([S.t,graphList(S,P)]); tracePoint=S.t+GRAPH_STEP; }
      const st=S.stop!=null?S.stop:S.__stop;
      if(st!=null&&st!==false){ S.stop=null; S.__stop=null; const msg=String(st).slice(0,160);
        if(!wereBefore.has(msg)){ wereBefore.add(msg); stopAt=msg; margin=0; break; } }
      if(stepCount>=20000||(stepCount%64===0&&performance.now()-t0>120)){ margin=0; break; }
    }
    return stopAt;
  }
  function answerFrame(k,gen,extra){
    const f=frame(S,P,extra);
    f.k=k; f.gen=gen; f.samples=graphPoints; graphPoints=[];
    return f;
  }

  /* ---- проверка: холостой прогон на разных наборах параметров ---- */
  function randomParamsOf(rnd){
    const p={}; for(const q of M_.params){ if(!q.key) continue;
      if(q.type==='check') p[q.key]=rnd()<0.5; else if(q.type==='select') p[q.key]=q.options[Math.floor(rnd()*q.options.length)].v;
      else { const v=q.min+(q.max-q.min)*rnd(); p[q.key]=+(Math.round(v/q.step)*q.step).toFixed(10); } }
    return p;
  }
  function byDefault(){ const p={}; for(const q of M_.params) if(q.key) p[q.key]=q.default; return p; }
  function check(){
    const rnd=help.seeded(1234), report={errors:errors.slice(),warnings:warnings.slice(),advices:advices.slice(),presetCount:0,stepCount:0,msStep:0,msPicture:0,commandCount:0};
    if(report.errors.length) return report;
    const base=byDefault(), presets_=[{name_:'значения по умолчанию',p:base}];
    for(const pr of M_.presets) presets_.push({name_:`пример «${pr.name}»`,p:Object.assign({},base,pr.values)});
    const numeric=M_.params.filter(q=>q.key&&q.type==null);
    for(const q of numeric.slice(0,6)){ presets_.push({name_:`${q.key} = min`,p:Object.assign({},base,{[q.key]:q.min})}); presets_.push({name_:`${q.key} = max`,p:Object.assign({},base,{[q.key]:q.max})}); }
    for(let i=0;i<4;i++) presets_.push({name_:'случайный набор',p:Object.assign({},base,randomParamsOf(rnd))});
    for(const q of M_.params.filter(q=>q.type==='select')) for(const o of q.options) presets_.push({name_:`${q.key} = «${o.v}»`,p:Object.assign({},base,{[q.key]:o.v})});
    const seenErrors=new Set(), warn=new Set(report.warnings.map(x=>x.msg));
    const err=(e,preset2)=>{ const r=outward(e,{preset:preset2.name_,params:preset2.p}); const key_=r.where+'|'+r.msg; if(seenErrors.has(key_)) return; seenErrors.add(key_); report.errors.push(r); };
    const prev=(where,msg,preset2)=>{ if(warn.has(msg)) return; warn.add(msg); report.warnings.push({where: where,msg,preset:preset2&&preset2.name_}); };
    let msStep=0, nStep=0, msDraw=0, nDraw=0, colors=new Set(), hasChanged=false, stops=0, first_=null;
    for(const preset of presets_.slice(0,40)){
      report.presetCount++;
      try{
        post_({k:'where',fn:'init',preset:preset.name_});
        begin_(preset.p);
        const withNaN=x=>{ const path_=[]; const traversal=(o,p,gl)=>{ if(gl>4||path_.length) return;
          if(typeof o==='number'){ if(!isFinite(o)) path_.push(p); return; }
          if(Array.isArray(o)){ for(let i=0;i<Math.min(o.length,200);i++) traversal(o[i],p+'['+i+']',gl+1); return; }
          if(o&&typeof o==='object') for(const k of Object.keys(o).slice(0,60)) traversal(o[k],p?p+'.'+k:k,gl+1); };
          traversal(x,'',0); return path_[0]; };
        const inspection=(when_)=>{
          const t0=performance.now(); post_({k:'where',fn:'draw',preset:preset.name_}); const r=picture(S,P); msDraw+=performance.now()-t0; nDraw++;
          const i2=r.totalOf(); report.commandCount=Math.max(report.commandCount,r.cmds.length);
          if(i2.nan) prev('draw',`в draw координаты или размеры не числа (NaN) — ${i2.nan} фигур не нарисовано (${when_})`,preset);
          if(i2.clipped) prev('draw','рисунок слишком большой (больше 6000 фигур или 60000 точек) — лишнее отброшено',preset);
          for(const pr2 of i2.issuesOf) prev('draw',pr2,preset);
          i2.foreignColors.forEach(c=>colors.add(c));
          if(!r.cmds.length) prev('draw','draw ничего не рисует',preset);
          const sl=JSON.stringify(r.cmds).length; if(first_===null&&preset===presets_[0]) first_=sl+'|'+JSON.stringify(r.cmds).slice(0,4000); else if(preset===presets_[0]&&first_!==sl+'|'+JSON.stringify(r.cmds).slice(0,4000)) hasChanged=true;
          post_({k:'where',fn:'readouts',preset:preset.name_});
          const ro=readings(S,P); ro.forEach(q=>{ if(typeof q[1]==='number'&&!isFinite(q[1])) prev('readouts',`показание «${q[0]}» = NaN или бесконечность (${when_})`,preset); });
          if(M_.graphs.length){ const g=graphList(S,P); g.forEach((a,i)=>a.forEach(v=>{ if(typeof v==='number'&&!isFinite(v)) prev('graphs',`график «${M_.graphs[i].label}» даёт NaN (${when_})`,preset); })); }
          if(M_.handles) gripsOf(S,P);
          const n=withNaN(S); if(n) prev('step',`в состоянии s.${n} получилось NaN или бесконечность (${when_})`,preset);
        };
        inspection('сразу после init');
        if(M_.handles&&handlesNow.length){ post_({k:'where',fn:'handles drag',preset:preset.name_});
          for(const h of handlesNow){ if(typeof h.drag!=='function'){ prev('handles','у ручки нет функции drag(x, y, p)',preset); continue; }
            const r=call('handles.drag',h.drag,h.x+0.1,h.y+0.1,copy(P));
            if(r==null||typeof r!=='object') prev('handles','drag(x, y, p) должна вернуть объект новых значений, например { L: 2 }',preset);
            else for(const k of Object.keys(r)) if(!M_.params.some(q=>q.key===k)) prev('handles',`drag возвращает неизвестный параметр «${k}»`,preset); } }
        if(M_.probe){ post_({k:'where',fn:'probe',preset:preset.name_}); const r=call('probe',M_.D.probe,0,0,S,P);
          if(r!=null&&!Array.isArray(r)) prev('probe','probe должна вернуть массив строк или null',preset); }
        if(!M_.static){
          const total=preset===presets_[0]?8:3; let t=0; const t0=S.t;
          post_({k:'where',fn:'step',preset:preset.name_});
          while(t<total){ const t0=performance.now(); const n0=Math.round(0.25/M_.dt);
            for(let i=0;i<n0;i++){ call('step',M_.D.step,S,M_.dt,P); nStep++; if(!numer(S.t)){ prev('step','s.t стало не числом — время должно расти: s.t += dt',preset); S.t=t; }
              const st=S.stop!=null?S.stop:S.__stop; if(st!=null&&st!==false){ stops++; S.stop=null; S.__stop=null; } }
            msStep+=performance.now()-t0; t+=0.25; post_({k:'where',fn:'step',preset:preset.name_});
            if(t%1<0.25) inspection(`на t ≈ ${t.toFixed(0)} с`); }
          report.stepCount+=nStep;
          if(numer(S.t)&&S.t<=t0+1e-9) prev('step','s.t не растёт — в конце step нужно s.t += dt, иначе время и графики стоят',preset);
        }
      }catch(e){ err(e,preset); }
    }
    report.msStep=nStep?msStep/nStep:0; report.msPicture=nDraw?msDraw/nDraw:0;
    if(report.msStep>0.5) report.warnings.push({where:'step',msg:`step медленный: ${report.msStep.toFixed(2)} мс за шаг (нужно меньше 0,5) — сцена будет тормозить; уменьшите число тел или увеличьте dt`});
    if(report.msPicture>8) report.warnings.push({where:'draw',msg:`draw медленный: ${report.msPicture.toFixed(1)} мс за кадр (нужно меньше 8)`});
    if(colors.size) report.warnings.push({where:'draw',msg:`цвета не из палитры: ${[...colors].slice(0,6).join(', ')} — заменены ближайшими; пишите имена: ink, ink2, ink3, accent, second, third, danger, ok, measure`});
    if(!M_.static&&!hasChanged&&!report.errors.length) report.warnings.push({where:'draw',msg:'за 8 секунд рисунок не изменился — step не двигает модель или draw не читает состояние s'});
    report.stops=stops;
    return report;
  }

  /* ---- запуск кода автора ---- */
  let metaOf=null;
  try{
    call('code',code);
    if(callCount>1) warnings.push({where:'simulation',msg:'simulation(...) вызвана несколько раз — взят последний вызов'});
    M_=parseText(DEFINITIONS);
    if(!M_||errors.length){ post_({k:'fail',errors,warnings}); }
    else {
      metaOf={title:M_.title,params:M_.params,presets:M_.presets,graphs:M_.static?[]:M_.graphs,static:M_.static,schema:M_.schema,
        handles:M_.handles,probe:M_.probe,timeUnit:M_.timeUnit,description:M_.description,warnings,advices};
      post_({k:'meta',metaOf});
    }
  }catch(e){ post_({k:'fail',errors:[outward(e)],warnings}); }

  self.addEventListener('message',e=>{
    const m=e.data||{};
    if(!M_||errors.length) return;
    try{
      if(m.k==='init'){ generation=m.gen; begin_(m.p); const f=answerFrame('frame',m.gen,{viewKind:true}); f.vis=visibilityOf(P); post_(f); }
      else if(m.k==='step'){ if(m.gen!==generation||!S) return; P=copy(m.p||P); const stopAt=advance(+m.dt||0); const f=answerFrame('frame',m.gen); if(stopAt) f.stop=stopAt; post_(f); }
      else if(m.k==='redraw'){ if(m.gen!==generation||!S) return; post_(answerFrame('frame',m.gen,{viewKind:true})); }
      else if(m.k==='drag'){ const h=handlesNow[m.id]; let ch=null;
        if(h&&typeof h.drag==='function'){ const r=call('handles.drag',h.drag,+m.x,+m.y,copy(m.p)); if(r&&typeof r==='object') ch=r; }
        const clean_={}; if(ch) for(const [k,v] of Object.entries(ch)){ const q=M_.params.find(x=>x.key===k); if(!q) continue;
          if(q.type==='check') clean_[k]=!!v; else if(q.type==='select'){ if(q.options.some(o=>o.v===String(v))) clean_[k]=String(v); } else if(numer(v)) clean_[k]=v; }
        post_({k:'drag',gen:m.gen,req:m.req,changes:clean_}); }
      else if(m.k==='probe'){ if(!S) return; let r=call('probe',M_.D.probe,+m.x,+m.y,S,P);
        r=Array.isArray(r)?r.slice(0,8).map(x=>String(x).slice(0,80)):null; post_({k:'probe',req:m.req,lines:r}); }
      else if(m.k==='check'){ post_({k:'check',report:check()}); }
    }catch(err){ post_({k:'error',gen:m.gen,error:outward(err)}); }
  });
}

/* ---------- 2. Поток: запуск, сообщения, сторож ---------- */
function cleanAICode(code){
  /* ИИ почти всегда оборачивает ответ в ```js … ``` и добавляет текст
     вокруг. Берём содержимое первого блока кода, если он есть. */
  let s=String(code||'').replace(/\r\n?/g,'\n');
  const m=/```[a-zA-Z]*\n([\s\S]*?)```/.exec(s); if(m) s=m[1];
  return s.replace(/^\uFEFF/,'').trim();
}
function createWorker(sourceCode){
  const code=cleanAICode(sourceCode), lineTotal=code.split('\n').length;
  const text_=`self.__lines=${lineTotal};self.__code=function(){\n${code}\n};(${workerSandbox.toString()})();\n//# sourceURL=model.js`;
  const p={code: code, lineTotal, metaOf:null, dead:false, listeners:new Set(), requestOf:0, watchdog:null, latest:null};
  let ok_, refusal; p.isReady=new Promise((a,b)=>{ ok_=a; refusal=b; });
  try{ p.w=new Worker('data:text/javascript;charset=utf-8,'+encodeURIComponent(text_)); }
  catch(e){ p.dead=true; refusal({errors:[{where:'песочница',msg:'браузер не дал создать песочницу: '+(e&&e.message||e)}],warnings:[]}); return p; }
  const waitLoad=setTimeout(()=>{ if(!p.metaOf){ p.kill(); refusal({errors:[{where:'code',msg:'код не загрузился за 5 секунд — вероятно, бесконечный цикл вне функций'}],warnings:[]}); } },5000);
  p.w.onerror=e=>{ e.preventDefault&&e.preventDefault();
    const str=e.lineno?e.lineno-1:null, msg=String(e.message||'ошибка').replace(/^Uncaught\s+/,'');
    if(!p.metaOf){ clearTimeout(waitLoad); p.kill(); refusal({errors:[{where:'code',msg,line:str>=1&&str<=lineTotal?str:null}],warnings:[]}); }
    else p.report_({k:'error',error:{where:'песочница',msg}}); };
  p.w.onmessage=e=>{ const m=e.data||{};
    if(m.k==='meta'){ clearTimeout(waitLoad); p.metaOf=m.metaOf; ok_(m.metaOf); return; }
    if(m.k==='fail'){ clearTimeout(waitLoad); p.kill(); refusal({errors:m.errors||[],warnings:m.warnings||[]}); return; }
    if(m.k==='where'){ p.latest=m; if(p.watchdog&&p.watchdogWhat==='check'){ p.removeWatchdog(); p.setWatchdog(4000,'check'); } return; }
    p.removeWatchdog(); p.report_(m); };
  p.post_=(m,ms)=>{ if(p.dead) return false; p.w.postMessage(m); p.setWatchdog(ms||2500,m.k); return true; };
  p.setWatchdog=(ms,whatIs)=>{ if(p.watchdog) return; p.watchdogWhat=whatIs; p.watchdog=setTimeout(()=>{ p.watchdog=null;
    const where=p.latest?` (в ${p.latest.fn}${p.latest.preset?', набор: '+p.latest.preset:''})`:'';
    p.kill(); p.report_({k:'error',error:{where:whatIs==='check'?(p.latest&&p.latest.fn)||'проверка':whatIs,msg:`модель не отвечает дольше ${(ms/1000).toFixed(1)} с${where} — похоже на бесконечный цикл или слишком тяжёлый расчёт`,hung:true}}); },ms); };
  p.removeWatchdog=()=>{ if(p.watchdog){ clearTimeout(p.watchdog); p.watchdog=null; } };
  p.report_=m=>{ for(const f of p.listeners) try{ f(m); }catch(e){ console.error(e); } };
  p.kill=()=>{ p.removeWatchdog(); if(!p.dead){ p.dead=true; try{ p.w.terminate(); }catch(_){} } };
  return p;
}
/* Проверка целиком: загрузка, разбор, прогон. Возвращает отчёт для Мастерской. */
function checkCode(code){
  return new Promise(isDone=>{
    const p=createWorker(code);
    p.isReady.then(metaOf=>{
      const f=m=>{ if(m.k==='check'){ p.listeners.delete(f); p.kill(); isDone(Object.assign(m.report,{metaOf})); }
        else if(m.k==='error'){ p.listeners.delete(f); p.kill(); isDone({errors:[m.error],warnings:metaOf.warnings||[],metaOf}); } };
      p.listeners.add(f); p.post_({k:'check'},6000);
    },refusal=>isDone(Object.assign({presetCount:0},refusal)));
  });
}

/* ---------- 3. Цвета: имена палитры → токены темы; чужие — к ближайшему ---------- */
const PALETTE_COLORS={ink:'--ink',ink2:'--ink-2',ink3:'--ink-3',accent:'--accent',blue:'--accent',second:'--second',teal:'--second',
  third:'--third',purple:'--third',violet:'--third',danger:'--danger',red:'--danger',ok:'--ok',green:'--ok',measure:'--measure',
  orange:'--measure',line:'--line',gray:'--ink-3',grey:'--ink-3',black:'--ink',white:'--canvas',canvas:'--canvas',background:'--canvas',
  gravity:'--f-grav',normal:'--f-norm',friction:'--f-fric',tension:'--f-tens',elastic:'--f-elas',buoyancy:'--f-arch'};
const HOMEMADE_LIQUIDS={water:'вода',oil:'масло',mercury:'ртуть',honey:'мёд',blood:'кровь',glycerin:'глицерин',alcohol:'спирт'};
/* образцы для «примагничивания»: цвета светлой темы — тогда «#e33» всегда
   станет красным темы, какая бы тема ни стояла */
const COLOR_SWATCHES=[['ink','#1c1b18'],['ink3','#6f6b61'],['accent','#2346c8'],['second','#1f7a6d'],['third','#8a3a9e'],
  ['danger','#c23b22'],['ok','#2c7a3f'],['measure','#b4561b']];
const _foreignColor=new Map();
function nearestColor(c){
  if(_foreignColor.has(c)) return _foreignColor.get(c);
  let rgb=null;
  try{ const x=document.createElement('canvas').getContext('2d'); x.fillStyle='#010203'; x.fillStyle=c;
    if(x.fillStyle!=='#010203'||/^#?010203$/i.test(c)) rgb=ART.rgb(x.fillStyle); }catch(_){}
  let name_='ink2';
  if(rgb){
    const hsl=([r,g,b])=>{ r/=255; g/=255; b/=255; const mx=Math.max(r,g,b), mn=Math.min(r,g,b), l=(mx+mn)/2, d=mx-mn;
      if(!d) return [0,0,l]; const s=d/(1-Math.abs(2*l-1)); let h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4; return [(h*60+360)%360,s,l]; };
    const [h,s,l]=hsl(rgb);
    if(s<0.18||l<0.08||l>0.94) name_=l<0.3?'ink':(l>0.85?'line':'ink3');
    else { let better=1e9;
      for(const [n,hex] of COLOR_SWATCHES.slice(2)){ const [h2]=hsl(ART.rgb(hex)); const dh=Math.min(Math.abs(h-h2),360-Math.abs(h-h2)); if(dh<better){ better=dh; name_=n; } } }
  }
  _foreignColor.set(c,name_); return name_;
}
function homemadeColor(c,margin){
  if(c==null||c===true||c===false) c=margin||'ink2';
  c=String(c);
  if(/^T:/.test(c)) return ART.cc_(ART.colorT(+c.slice(2)||300),1);
  if(HOMEMADE_LIQUIDS[c]) return ART.cc_(ART.tone(HOMEMADE_LIQUIDS[c]),1);
  const token=PALETTE_COLORS[c]||PALETTE_COLORS[nearestColor(c)];
  return css(token)||'#666';
}
function homemadeFill(c){ const rgb=ART.rgb(homemadeColor(c))||[100,100,100]; return ART.cc_(rgb,ART.darkOne()?0.26:0.18); }

/* ---------- 4. Исполнение списка команд ---------- */
function drawHomemadeCommands(ctx,list,v){
  if(!Array.isArray(list)) return [];
  const px=1/ppm(), lw=w=>VIEW.lw(w==null?1.5:w), captions=[];
  const ok_=x=>typeof x==='number'&&isFinite(x);
  const pt=q=>Array.isArray(q)&&ok_(q[0])&&ok_(q[1]);
  const lineSeg=(st,by)=>{ ctx.strokeStyle=homemadeColor(st.c,by); ctx.lineWidth=lw(st.w);
    ctx.setLineDash(st.d?(Array.isArray(st.d)&&st.d.length?st.d.map(x=>x*px):[6*px,4*px]):EMPTY_DASH); };
  for(const cmd of list.slice(0,6000)){
    if(!Array.isArray(cmd)) continue;
    const [op]=cmd;
    ctx.save();
    try{
      const st=(cmd[cmd.length-1]&&typeof cmd[cmd.length-1]==='object'&&!Array.isArray(cmd[cmd.length-1]))?cmd[cmd.length-1]:{};
      if(ok_(st.a)) ctx.globalAlpha=st.a;
      switch(op){
        case 'P': case 'TR': { const pts=cmd[1]; if(!Array.isArray(pts)||pts.length<2||!pts.every(pt)) break;
          ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]); for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i][0],pts[i][1]);
          if(st.cl) ctx.closePath();
          if(op==='TR'){ ctx.globalAlpha*=0.55; lineSeg(Object.assign({w:1.2},st),'ink3'); ctx.stroke(); break; }
          if(st.f){ ctx.fillStyle=st.f===true?homemadeFill(st.c||'ink2'):homemadeColor(st.f); ctx.fill(); }
          if(!st.f||st.c){ lineSeg(st,'ink2'); ctx.stroke(); }
          break; }
        case 'C': { const [,x,y,r]=cmd; if(!ok_(x)||!ok_(y)||!ok_(r)) break; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2);
          if(st.f){ ctx.fillStyle=st.f===true?homemadeFill(st.c||'accent'):homemadeColor(st.f); ctx.fill(); }
          if(!st.f||st.c){ lineSeg(st,'ink2'); ctx.stroke(); } break; }
        case 'D': { const [,x,y]=cmd; if(!ok_(x)||!ok_(y)) break; ctx.fillStyle=homemadeColor(st.c,'ink'); ctx.beginPath(); ctx.arc(x,y,(st.z||3)*px,0,Math.PI*2); ctx.fill(); break; }
        case 'PT': { const pts=cmd[1]; if(!Array.isArray(pts)) break; const r=(st.z||2.5)*px; ctx.fillStyle=homemadeColor(st.c,'ink2'); ctx.beginPath();
          for(const q of pts) if(pt(q)){ ctx.moveTo(q[0]+r,q[1]); ctx.arc(q[0],q[1],r,0,Math.PI*2); } ctx.fill(); break; }
        case 'T': { const [,x,y,s]=cmd; if(!ok_(x)||!ok_(y)) break;
          VIEW.text(ctx,s,x+(st.dx||0)*px,y+(st.dy||0)*px,homemadeColor(st.c,'ink2'),Math.max(7,st.z||11),st.al==='left'||st.al==='right'?st.al:'center',!!st.b); break; }
        case 'LB': { const [,x,y,s]=cmd; if(!ok_(x)||!ok_(y)) break; VIEW.label(ctx,s,x,y,st.dx!=null?st.dx:6,st.dy!=null?-st.dy:-8,homemadeColor(st.c,'ink2')); break; }
        case 'B': { const [,x,y,r]=cmd; if(!ok_(x)||!ok_(y)||!ok_(r)) break; ART.ball(ctx,x,y,r,ART.rgb(homemadeColor(st.c||st.f,'accent'))); if(st.t) captions.push([st.t,x,y+r,st.c||'ink2']); break; }
        case 'BL': { const pts=cmd[1]; if(!Array.isArray(pts)||!pts.every(pt)) break; ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]);
          for(const q of pts.slice(1)) ctx.lineTo(q[0],q[1]); ctx.closePath();
          ctx.fillStyle=homemadeFill(st.f&&st.f!==true?st.f:(st.c||'accent')); ctx.fill();
          ctx.strokeStyle=homemadeColor(st.c,'ink2'); ctx.lineWidth=lw(st.w||1.4); ctx.stroke();
          if(st.t){ const cx=pts.reduce((a,q)=>a+q[0],0)/pts.length, cy=pts.reduce((a,q)=>a+q[1],0)/pts.length; VIEW.text(ctx,st.t,cx,cy,homemadeColor(st.c,'ink2'),st.z||11,'center',false); }
          break; }
        case 'SP': { const [,a,b]=cmd; if(!pt(a)||!pt(b)) break; const L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(L<1e-9) break;
          const ux=(b[0]-a[0])/L, uy=(b[1]-a[1])/L, n=st.n||10, r=st.r!=null?st.r:Math.min(L*0.12,14*px)+0*px, lead=Math.min(L*0.12,12*px);
          ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(a[0]+ux*lead,a[1]+uy*lead);
          for(let i=0;i<=2*n;i++){ const k=lead+(L-2*lead)*i/(2*n), s=i===0||i===2*n?0:(i%2?1:-1)*r; ctx.lineTo(a[0]+ux*k-uy*s,a[1]+uy*k+ux*s); }
          ctx.lineTo(b[0],b[1]); lineSeg(Object.assign({w:1.4},st),'ink2'); ctx.lineJoin='round'; ctx.stroke(); break; }
        case 'G': { const [,a,b]=cmd; if(!pt(a)||!pt(b)) break; const L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(L<1e-9) break;
          const ux=(b[0]-a[0])/L, uy=(b[1]-a[1])/L, nx=uy, ny=-ux, h=8*px, step_=9*px;
          ctx.strokeStyle=homemadeColor(st.c,'ink3'); ctx.lineWidth=lw(1.4); ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(b[0],b[1]); ctx.stroke();
          ctx.globalAlpha*=0.6; ctx.lineWidth=lw(1); ctx.beginPath();
          for(let k=step_*0.5;k<=L;k+=step_){ const x=a[0]+ux*k, y=a[1]+uy*k; ctx.moveTo(x,y); ctx.lineTo(x+nx*h-ux*h*0.7,y+ny*h-uy*h*0.7); }
          ctx.stroke(); break; }
        case 'PV': { const [,x,y]=cmd; if(!ok_(x)||!ok_(y)) break; ctx.fillStyle=css('--canvas')||'#fff'; ctx.strokeStyle=homemadeColor(st.c,'ink2'); ctx.lineWidth=lw(1.4);
          ctx.beginPath(); ctx.arc(x,y,4*px,0,Math.PI*2); ctx.fill(); ctx.stroke(); break; }
        case 'A': case 'F': { const [,a,b]=cmd; if(!pt(a)||!pt(b)) break;
          const c=op==='F'?homemadeColor(st.c||({gravity:'gravity',normal:'normal',friction:'friction',tension:'tension',elastic:'elastic',buoyancy:'buoyancy'}[st.k]||'danger')):homemadeColor(st.c,'ink2');
          if(st.w) ART.arrowOf(ctx,a[0],a[1],b[0],b[1],c,lw(st.w)); else VIEW.arrow(ctx,a[0],a[1],b[0],b[1],c);
          if(st.t) captions.push([st.t,b[0],b[1],c,true]); break; }
        case 'AN': { const [,x,y,r,a0,a1]=cmd; if(![x,y,r,a0,a1].every(ok_)) break; lineSeg(Object.assign({w:1.2},st),'ink3');
          ctx.beginPath(); ctx.arc(x,y,r,a0,a1,a1<a0); ctx.stroke();
          if(st.t){ const am=(a0+a1)/2; VIEW.text(ctx,st.t,x+Math.cos(am)*(r+12*px),y+Math.sin(am)*(r+12*px),homemadeColor(st.c,'ink2'),st.z||11,'center',false); } break; }
        case 'DM': { const [,a,b,s]=cmd; if(!pt(a)||!pt(b)) break; const L=Math.hypot(b[0]-a[0],b[1]-a[1]); if(L<1e-9) break;
          const ux=(b[0]-a[0])/L, uy=(b[1]-a[1])/L, nx=-uy, ny=ux, o=(st.o!=null?st.o:14)*px, c=homemadeColor(st.c,'measure');
          const A1=[a[0]+nx*o,a[1]+ny*o], B1=[b[0]+nx*o,b[1]+ny*o];
          ctx.strokeStyle=c; ctx.lineWidth=lw(1); ctx.globalAlpha*=0.7; ctx.beginPath(); ctx.moveTo(a[0],a[1]); ctx.lineTo(A1[0]+nx*4*px,A1[1]+ny*4*px);
          ctx.moveTo(b[0],b[1]); ctx.lineTo(B1[0]+nx*4*px,B1[1]+ny*4*px); ctx.stroke(); ctx.globalAlpha/=0.7;
          ART.arrowOf(ctx,(A1[0]+B1[0])/2,(A1[1]+B1[1])/2,A1[0],A1[1],c,lw(1.1)); ART.arrowOf(ctx,(A1[0]+B1[0])/2,(A1[1]+B1[1])/2,B1[0],B1[1],c,lw(1.1));
          if(s) VIEW.text(ctx,s,(A1[0]+B1[0])/2+nx*9*px,(A1[1]+B1[1])/2+ny*9*px,c,st.z||11,'center',false); break; }
        case 'VS': { const [,x0,x1,yb,yt,bottomOf]=cmd; if(![x0,x1,yb,yt].every(ok_)) break; ART.beaker(ctx,x0,x1,yb,yt,0,{bottomOf:!!bottomOf,lw:st.w||1.8}); break; }
        case 'LQ': { const [,x0,y0,x1,y1]=cmd; if(![x0,y0,x1,y1].every(ok_)) break; const tone=HOMEMADE_LIQUIDS[st.kind]||'вода';
          const s=Array.isArray(st.s)&&st.s.length>1&&st.s.every(ok_)?st.s:null;
          ART.liquid(ctx,x0,y0,x1,y1,{tone,topOf:s?(x=>{ const k=clamp((x-x0)/(x1-x0||1),0,1)*(s.length-1), i=Math.min(s.length-2,Math.floor(k)); return s[i]+(s[i+1]-s[i])*(k-i); }):null}); break; }
        case 'GS': { const [,x,y,w,h,T,dn]=cmd; if(![x,y,w,h,T,dn].every(ok_)) break; ART.gas(ctx,x,y,w,h,T,dn); break; }
        case 'CY': { const o=cmd[1]; if(!o||![o.x,o.bottomPart,o.ww_,o.H,o.gasTop,o.T].every(ok_)) break; ART.cylinderOf(ctx,o,v); break; }
        case 'TH': { const [,x,y,h,k]=cmd; if(![x,y,h,k].every(ok_)) break; ART.thermometerOf(ctx,x,y,h,k); break; }
        case 'GA': { const [,x,y,r,k]=cmd; if(![x,y,r,k].every(ok_)) break; ART.meter(ctx,x,y,r,k,null,st.c?homemadeColor(st.c):null); break; }
        case 'HT': { const [,x,y,w,on,cold_]=cmd; if(![x,y,w].every(ok_)) break; if(cold_) ART.cold(ctx,x-w/2,y-Math.max(w*0.08,4*px)*2,w,Math.max(w*0.08,4*px)*2,!!on); else ART.burner(ctx,x,y,w,0,on?1:0); break; }
        case 'JT': { const [,pts,w2,kind]=cmd; if(!Array.isArray(pts)||pts.length<2||!pts.every(pt)) break; ART.jetOf(ctx,pts,w2,HOMEMADE_LIQUIDS[kind]||'вода'); break; }
        case 'DR': { const [,x,y,r,kind]=cmd; if(![x,y,r].every(ok_)) break; ART.dropOf(ctx,x,y,r,HOMEMADE_LIQUIDS[kind]||'вода'); break; }
        case 'CA': { if(Array.isArray(cmd[1])) captions.push(['__пояснение',cmd[1]]); break; }
      }
    }catch(_){ /* одна плохая команда не должна валить рисунок */ }
    ctx.restore();
  }
  /* подписи — поверх всего, чтобы их не закрывали тела */
  let explanation=null;
  for(const q of captions){
    if(q[0]==='__пояснение'){ explanation=q[1]; continue; }
    const [t,x,y,c,arrowOf]=q; VIEW.label(ctx,t,x,y,arrowOf?6:0,arrowOf?-8:-12,typeof c==='string'&&c[0]!=='#'&&c.slice(0,3)!=='rgb'?homemadeColor(c):c);
  }
  return explanation?explanation.map(q=>[q[0],homemadeColor(q[1],'ink2'),!!q[2]]):null;
}

/* ---------- 5. Теневое определение: так SIMS видит самодельную модель ---------- */
function homemadeDefinition(id,entry,flow0){
  let flow=flow0;
  const m2=flow.metaOf, def={id, title:m2.title+' (самодельная)', homemadeOne:true, entry, flow: flow, schema:m2.schema, timeless:m2.static, timeUnit:m2.timeUnit,
    outerPoints:true, presets:m2.presets, _view:null, _caption:null, _visibility:{}, _probe:{key_:'',linesOf:null,expected:false}, _requests:0, _applied:0};
  def.params=m2.params.map(q=>{ const r=Object.assign({},q); delete r.cond_; if(q.cond_) r.showIf=()=>def._visibility[q.key]!==false; return r; });
  def.graphs=m2.graphs.map((g,i)=>Object.assign({series:['']},g,{get:s=>(s.gv&&s.gv[i])||[null]}));
  if(!def.graphs.length) delete def.graphs;
  let generation=0;
  const isActive=()=>S.active===id&&RT[id];
  const listen=m=>{
    const a=RT[id]; if(!a) return;
    const s=a.state;
    if(m.k==='error'){
      const e=m.error||{}; s.error=`Ошибка в модели${e.where?' ('+e.where+(e.line?', строка '+e.line:'')+')':''}: ${e.msg}`; s.expected=false;
      if(isActive()){ S.playing=false; setPlayIcon(); toast('Самодельная модель остановлена: ошибка — см. Мастерскую'); }
      return;
    }
    if(m.k==='frame'){
      if(m.gen!==generation||s.gen!==generation) return;
      s.expected=false; s.t=m.t; s.list=m.list; s.ro=m.ro; s.hs=m.hs;
      if(m.vis){ const wasBefore=JSON.stringify(def._visibility); def._visibility=m.vis; if(wasBefore!==JSON.stringify(m.vis)&&isActive()) renderParams(); }
      if(m.samples&&m.samples.length&&def.graphs){ for(const [t,v] of m.samples){ a.hist.push({t,v}); } s.gv=m.samples[m.samples.length-1][1];
        if(a.hist.length>4000){ const half=a.hist.length>>1, kept=[]; for(let i=0;i<half;i+=2) kept.push(a.hist[i]); a.hist=kept.concat(a.hist.slice(half)); } }
      if(m.stop){ s.__stop=m.stop; s.event={type:m.stop}; }
      /* вид зависит от параметров (длина нити → масштаб); пока тянут ручку,
         кадр не перестраиваем — иначе ручка уезжает из-под пальца */
      const dragging=typeof drag!=='undefined'&&drag&&drag.mode==='simtool';
      if(m.view){ const wasBefore=JSON.stringify(def._view); def._view=m.view; if(wasBefore!==JSON.stringify(m.view)) def._refit=true; }
      if(def._refit&&!dragging&&isActive()){ def._refit=false; fitView(); }
      return;
    }
    if(m.k==='drag'){
      /* поколение не сверяем: каждое движение ручки перезапускает модель,
         и ответ на него всегда приходит «из прошлого» — а нужен он весь */
      if(m.req<def._applied) return; def._applied=m.req;
      const t2=toolContext(a,null,null);
      for(const [k,v] of Object.entries(m.changes||{})){
        const pd=def.params.find(q=>q.key===k); if(!pd) continue;
        if(pd.type==='select'||pd.type==='check'){ if(a.params[k]!==v){ a.params[k]=v; a.tools_.touched.add(k); } }
        else t2.set(k,v);
      }
      applyTool(a,!(typeof drag!=='undefined'&&drag&&drag.mode==='simtool'));
      if(!S.playing&&isActive()) drawAll();
      return;
    }
    if(m.k==='probe'){ def._probe.expected=false; def._probe.linesOf=m.lines; def._probe.exists=true; if(!S.playing&&isActive()) drawAll(); }
  };
  flow.listeners.add(listen);
  def.disable=()=>{ flow.listeners.delete(listen); flow.kill(); };
  /* Поток убит сторожем (повис) — «Сброс» поднимает новый из того же кода. */
  let reviving=false;
  function revive(){
    if(reviving) return; reviving=true;
    const n=createWorker(flow.code);
    n.isReady.then(()=>{ reviving=false; flow.listeners.delete(listen); flow=n; def.flow=n; n.listeners.add(listen);
      const a=RT[id]; if(a){ restart(a); if(!S.playing&&isActive()) drawAll(); } },()=>{ reviving=false; });
  }
  def.init=p=>{
    generation++;
    const s={t:0,gen:generation,list:[],ro:[],hs:[],gv:null,expected:true,accumulates:0};
    if(flow.dead){ s.error='Модель остановлена после ошибки — перезапускаю…'; revive(); }
    else flow.post_({k:'init',gen:generation,p:JSON.parse(JSON.stringify(p))});
    return s;
  };
  def.step=(s,dt)=>{ if(!s.error&&!m2.static) s.accumulates=(s.accumulates||0)+dt; };
  def.draw=(ctx,s,v,p)=>{
    /* скопившееся время — одним запросом за кадр; пока поток считает, рисуем прошлый кадр */
    if(!s.error&&!s.expected&&s.accumulates>0&&s.gen===generation&&!flow.dead){
      s.expected=true; flow.post_({k:'step',gen:generation,dt:s.accumulates,p}); s.accumulates=0; }
    const belt=drawHomemadeCommands(ctx,s.list,v);
    const linesOf=(belt||[]).slice();
    if(s.error) linesOf.push([s.error,css('--danger'),true]);
    def._caption=linesOf.length?linesOf:null;
    if(linesOf.length) VIEW.explanation(ctx,linesOf);
  };
  def.readouts=s=>(s.ro||[]).map(q=>q.slice());
  def.fit=(p,vp)=>{
    const b=def._view||{x:[-5,5],y:[-3,3]}, w=b.x[1]-b.x[0], h=b.y[1]-b.y[0];
    return fitWithCaption(vp,w,h,(b.x[0]+b.x[1])/2,(b.y[0]+b.y[1])/2,def._caption,28);
  };
  if(m2.handles||m2.probe) def.tools=function(){
    const t2=[];
    if(m2.handles) t2.push(HANDLES({name:'Ручки',gripsOf:(p,s)=>(s.hs||[]).map(h=>({id:'h'+h.id,x:h.x,y:h.y,name_:h.label,
      drag_(tt,wx,wy){ if(flow.dead) return; flow.post_({k:'drag',gen:generation,id:h.id,x:wx,y:wy,p:tt.p,req:++def._requests}); }}))}));
    if(m2.probe) t2.push(PROBE({measurement(p,s,x,y){
      const z=def._probe, key_=x.toFixed(6)+','+y.toFixed(6);
      if((z.key_!==key_||z.t!==s.t)&&!z.expected&&!flow.dead){ if(z.key_!==key_) z.exists=false; z.expected=true; z.key_=key_; z.t=s.t; flow.post_({k:'probe',x,y,req:++def._requests}); }
      return z.key_===key_&&z.exists?z.linesOf:['…']; }}));
    return t2;
  };
  return def;
}
