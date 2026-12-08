/* =============================================================================
   МОДЕЛЬ УЧЕНИКА

   Самоучке не хватает трёх вещей, которые обычно делает учитель:
   сказать, чего ты не знаешь; объяснить, почему ответ неверен; вернуть к
   пройденному, пока оно не забылось. Этот модуль — логика всех трёх, без
   единого обращения к странице: его целиком проверяет tests/learn.mjs.

   • Журнал — что и когда решалось, с какой попытки, какой ошибкой. Хранится
     в localStorage вместе с остальным и никуда не уходит.
   • Состояние темы выводится из журнала: освоение 0…1, статус, срок
     повторения. Граф предпосылок (needs у тем) даёт «фронт» — темы, к
     которым вы готовы сейчас, — и «блокеры»: что именно мешает теме, в
     которую вы упёрлись.
   • Веер ошибок: неверный ответ сверяется не с одним числом, а с ответами,
     которые дают типовые промахи — перепутанные sin и cos, градусы в режиме
     радиан, непереведённые сантиметры, забытое трение, потерянный знак.
     Считаются они той же функцией answer задачи, только с «испорченными»
     параметрами, поэтому работают для всех 384 задач без ручной разметки.
   • Ремонт: каждый промах относится к навыку. У навыка есть короткое
     объяснение, ссылка на приём из справочника и тренажёр со случайными
     числами — пять верных подряд, и навык считается починенным.

   Без баллов, серий и значков: мотивация у человека, который сам открыл
   учебник физики, уже есть — её надо не подогревать, а не растрачивать.
   ============================================================================= */
const LEARN=(function(){
  const DAY=864e5;
  /* интервалы повторения темы, в днях: после каждого удачного возврата
     следующий откладывается дальше */
  const INTERVALS=[2,5,12,28,60,120];
  const THRESHOLD=0.67;                    // освоение, с которого тема «освоена»
  const TARGET=9;                        // сумма уровней решённых задач = полное освоение
  const TAIL=12;                      // сколько последних попыток помнить на задачу

  function newJournal(){ return {v:1, задачи:{}, questions:{}, skillsOf:{}, trainer:{}, темы:{}, диагн:null}; }
  function repair(log){
    log=(log&&typeof log==='object')?log:newJournal();
    const n=newJournal();
    for(const k in n) if(!log[k]||typeof log[k]!=='object') log[k]=n[k];
    if(!log.v) log.v=1;
    return log;
  }
  const topicBy=(ALL,id)=>{ for(const t of ALL) if(t.id===id) return t; return null; };
  const final=t=>/\.recap$/.test(t.id)||t.id==='intro';

  /* ---------------- запись ---------------- */
  /* попытка: {тема, задача(ид), уровень, ok, вид (ошибка из веера), t, откуда} */
  function recordAttempt(log,p){
    log=repair(log);
    const t=p.t||Date.now();
    const z=log.задачи[p.задача]||(log.задачи[p.задача]={тема:p.тема,lvl:p.уровень||1,п:[],isSolved:0});
    z.тема=p.тема; if(p.уровень) z.lvl=p.уровень;
    z.п.push([t,p.ok?1:0,p.viewKind||'',p.whence||'',p.skillOf||'']);
    if(z.п.length>TAIL) z.п.splice(0,z.п.length-TAIL);
    if(p.ok) z.isSolved=t;
    if(!p.ok&&p.skillOf){
      const n=log.skillsOf[p.skillOf]||(log.skillsOf[p.skillOf]=[]);
      n.push(t); if(n.length>20) n.splice(0,n.length-20);
    }
    updateDue(log,p.тема,p.ok,t);
    return log;
  }
  function recordQuestion(log,topic_,i,knew,t){
    log=repair(log); t=t||Date.now();
    log.questions[topic_+'#'+i]=[t,knew?1:0];
    return log;
  }
  /* тренажёр: подряд верных — серия; пять подряд чинят навык */
  function recordDrill(log,skillOf,ok,t){
    log=repair(log); t=t||Date.now();
    const r=log.trainer[skillOf]||(log.trainer[skillOf]={серия:0,всего:0,correct:0,repaired:0});
    r.всего++; if(ok){ r.correct++; r.серия++; } else r.серия=0;
    if(r.серия>=5){ r.repaired=t; r.серия=0; }
    return log;
  }

  /* ---------------- освоение ---------------- */
  function topicMastery(log,t,now){
    let score=0, attempts=0, errorCount=0, solvedCount=0, lastOf=0, recentErrors=0;
    const ids=new Set();
    for(const pr of t.problems||[]) ids.add(problemId(t,pr));
    now=now||Date.now();
    for(const id in log.задачи){
      const z=log.задачи[id];
      if(z.тема!==t.id&&!ids.has(id)) continue;
      const lvl=z.lvl||1;
      /* диагностика — одна задача на тему, поэтому весит вдвое: иначе
         прошедший её ничем не отличался бы от случайно решившего задачу */
      const weight=z.п.some(x=>x[3]==='диагн')?2:1;
      attempts+=z.п.length;
      const err=z.п.filter(x=>!x[1]).length; errorCount+=err;
      recentErrors+=z.п.filter(x=>!x[1]&&now-x[0]<14*DAY).length;
      for(const x of z.п) lastOf=Math.max(lastOf,x[0]);
      if(z.isSolved){ score+=lvl*weight; solvedCount++; }
      else if(err>=2) score-=0.5*lvl;
      else if(err===1) score-=0.25*lvl;
    }
    let questions=0;
    (t.checks||[]).forEach((_,i)=>{
      const v=log.questions[t.id+'#'+i]; if(!v) return;
      questions++; lastOf=Math.max(lastOf,v[0]);
      score+= v[1]? 0.6 : -0.3;
    });
    const levelCount=(t.problems||[]).reduce((s,p)=>s+(p.level||1),0);
    const target=Math.max(3,Math.min(TARGET,levelCount||TARGET));
    const mastery=Math.max(0,Math.min(1,score/target));
    return {mastery, attempts, errorCount, recentErrors, solvedCount, questions, lastOf, всего:(t.problems||[]).length};
  }

  /* срок повторения темы: пересчитывается при каждой попытке */
  function updateDue(log,topic_,ok,t){
    const s=log.темы[topic_]||(log.темы[topic_]={stage__:-1,traceOf:0,lastOne:0});
    if(ok){
      if(s.stage__<0){ s.stage__=0; }
      else if(t>=s.traceOf-12*3600e3){ s.stage__=Math.min(INTERVALS.length-1,s.stage__+1); }
      s.lastOne=t; s.traceOf=t+INTERVALS[Math.max(0,s.stage__)]*DAY;
    } else if(s.stage__>=0 && t>=s.traceOf-12*3600e3){
      // провал на повторении: откатываем на шаг и возвращаем через день
      s.stage__=Math.max(0,s.stage__-1); s.traceOf=t+DAY;
    }
  }

  /* Состояние всех тем разом. Статусы:
       new     — не начата;          work — в работе;
       done    — освоена;            due  — освоена, пора повторить;
       stuck   — трудности: свежие ошибки, освоение низкое. */
  function state_(log,ALL,now){
    log=repair(log); now=now||Date.now();
    const topics_={};
    for(const t of ALL){
      if(final(t)) continue;
      const o=topicMastery(log,t,now), s=log.темы[t.id];
      let status2='new';
      if(o.attempts||o.questions) status2='work';
      if(o.mastery>=THRESHOLD) status2=(s&&s.stage__>=0&&now>=s.traceOf)?'due':'done';
      else if(o.recentErrors>=3) status2='stuck';
      topics_[t.id]=Object.assign(o,{статус: status2, dueDate:s?s.traceOf:0, stage__:s?s.stage__:-1});
    }
    const mastered=id=>{ const x=topics_[id]; return !x||x.статус==='done'||x.статус==='due'; };
    const front=ALL.filter(t=>topics_[t.id]&&(t.problems||[]).length&&
      topics_[t.id].статус!=='done'&&topics_[t.id].статус!=='due'&&
      (t.needs||[]).every(mastered)).map(t=>t.id);
    const review=ALL.filter(t=>topics_[t.id]&&topics_[t.id].статус==='due')
      .sort((a,b)=>topics_[a.id].dueDate-topics_[b.id].dueDate).map(t=>t.id);
    const difficulties=ALL.filter(t=>topics_[t.id]&&topics_[t.id].статус==='stuck').map(t=>t.id);
    return {темы: topics_,front,review,трудности: difficulties};
  }

  /* Что мешает теме: предпосылки (с их предпосылками) с низким освоением,
     ближние первыми. Освоенную предпосылку не раскрываем дальше: если
     «Динамика» в порядке, в «Одномерное движение» за ней лезть незачем. */
  function blockers(stateOf,ALL,topic_){
    const out=[], seen=new Set([topic_]);
    let wave=[{id:topic_,step_:0}];
    while(wave.length){
      const traceOf=[];
      for(const {id,step_} of wave){
        const t=topicBy(ALL,id); if(!t) continue;
        for(const n of t.needs||[]){
          if(seen.has(n)) continue; seen.add(n);
          const x=stateOf.темы[n]; if(!x) continue;
          if(x.статус==='done') continue;
          out.push({id:n,step_:step_+1,mastery:x.mastery,статус:x.статус});
          traceOf.push({id:n,step_:step_+1});
        }
      }
      wave=traceOf;
    }
    return out.sort((a,b)=>a.step_-b.step_||a.mastery-b.mastery);
  }

  /* навыки с недавними ошибками — кандидаты на ремонт */
  function skillsToFix(log,now){
    log=repair(log); now=now||Date.now();
    const out=[];
    for(const n in log.skillsOf){
      if(!SKILLS[n]) continue;
      const r=log.trainer[n];
      const after=r&&r.repaired?r.repaired:0;
      const freshOnes=log.skillsOf[n].filter(t=>now-t<21*DAY&&t>after);
      if(freshOnes.length) out.push({skillOf:n,errorCount:freshOnes.length,lastOf:Math.max.apply(null,freshOnes)});
    }
    return out.sort((a,b)=>b.errorCount-a.errorCount||b.lastOf-a.lastOf);
  }

  /* ---------------- диагностика ----------------
     Двенадцать тем — по одной-две из каждого раздела, выбраны так, чтобы
     вместе покрывать граф: провал в «Динамике» при успехе в «Двумерном
     движении» уже говорит, где дыра. Из каждой — задача второго уровня
     (если нет — первого или третьего) со случайной симуляцией темы. */
  const DIAG_TOPICS=['mech.1d','mech.2d','mech.dyn','mech.energy','mech.osc',
    'th.kinetic','th.thermo','el.statics','el.current','em.induction','op.optics','q.wave'];
  function chooseDiagnostic(ALL,SIMS,rnd){
    const out=[];
    for(const id of DIAG_TOPICS){
      const t=topicBy(ALL,id); if(!t) continue;
      const valid=lvl=>(t.problems||[]).map((pr,i)=>({pr,i})).filter(x=>x.pr.level===lvl&&x.pr.sim&&SIMS[x.pr.sim]);
      let pool=valid(2); if(!pool.length) pool=valid(1); if(!pool.length) pool=valid(3);
      if(!pool.length) continue;
      const x=pool[Math.floor(rnd()*pool.length)];
      out.push({тема:id,i:x.i});
    }
    return out;
  }
  /* итог диагностики: с чего начать. Провалы и пропуски упорядочены по
     курсу; первым советуем тот, у которого нет проваленных предпосылок —
     его и можно чинить прямо сейчас. */
  function diagnosticAdvice(results,ALL){
    const badly=ALL.filter(t=>results[t.id]&&results[t.id]!=='ok').map(t=>t.id);
    if(!badly.length) return {begin_:null,later_:[]};
    const ancestors=id=>{ const s=new Set(), stack=[id];
      while(stack.length){ const t=topicBy(ALL,stack.pop()); if(!t) continue;
        for(const n of t.needs||[]) if(!s.has(n)){ s.add(n); stack.push(n); } }
      return s; };
    const roots=badly.filter(id=>{ const p=ancestors(id); return !badly.some(x=>x!==id&&p.has(x)); });
    return {begin_:roots[0]||badly[0], later_:badly.filter(x=>x!==(roots[0]||badly[0]))};
  }

  /* ---------------- веер ошибок ----------------
     pr — задача, params — параметры, при которых её решали, def — описание
     симуляции (для подписей и единиц), дано — введённое число (в единицах
     задачи), ед(u) → {k, си} — множитель к СИ и имя единицы СИ (из
     вычислителя), или null. Возвращает совпавшие промахи, самые конкретные
     первыми. */
  const TOLERANCE=0.015;
  function near(a,b){ return isFinite(a)&&isFinite(b)&&Math.abs(a-b)<=Math.max(Math.abs(b)*TOLERANCE,1e-12); }
  function readable(pr,params){
    const used=[];
    try{ pr.answer(new Proxy(Object.assign({},params),{get(t,k){ if(typeof k==='string'&&used.indexOf(k)<0) used.push(k); return t[k]; }})); }catch(_){}
    return used;
  }
  function slipFan(pr,params,def,given,unitOf_){
    let correct; try{ correct=pr.answer(params); }catch(_){ return []; }
    if(!isFinite(correct)||!isFinite(given)) return [];
    if(near(given,correct)) return [];
    const candidates=[];
    const tryIt=(measOf,viewKind,skillOf,text_2)=>{
      let v; try{ v=pr.answer(Object.assign({},params,measOf)); }catch(_){ return; }
      if(!isFinite(v)||near(v,correct)) return;      // промах, не меняющий ответа, ничего не объясняет
      candidates.push({v,viewKind,skillOf,текст: text_2,класс:0});
    };
    const fields={};
    for(const q of (def&&def.params)||[]) if(q.key) fields[q.key]=q;
    const keysOf=readable(pr,params).filter(k=>fields[k]);
    const name_=q=>'«'+String(q.label).replace(/<[^>]+>/g,'')+'»';
    for(const k of keysOf){
      const q=fields[k], v=params[k];
      if(typeof v==='boolean'){
        tryIt({[k]:!v},'модель','модель', v?`не учтено ${name_(q)} — модель решена без этого`:`учтено лишнее: ${name_(q)} в этой задаче выключено`);
        continue;
      }
      if(typeof v!=='number'||q.type==='select') continue;
      if(q.unit==='°'){
        if(v!==45) tryIt({[k]:90-v},'sin-cos','sin-cos',`перепутаны sin и cos: угол ${name_(q)} отсчитан не от той оси`);
        tryIt({[k]:v*180/Math.PI},'радианы','радианы','калькулятор считал в радианах, а угол задан в градусах');
        continue;
      }
      if(/^(mu|μ|mus|mud|mu\d|k_?fr|fric)/i.test(k)||/трени|μ/.test(q.label)){
        if(v>0) tryIt({[k]:0},'трение','силы','забыто трение: ответ совпадает с расчётом без него');
      }
      if(q.unit&&unitOf_){
        const e=unitOf_(q.unit);
        if(e&&e.k&&isFinite(e.k)&&Math.abs(e.k-1)>1e-9&&!/°|°C/.test(q.unit)){
          const num_=x=>String(+(+x).toPrecision(4)).replace('.',',');
          const mult=/^×\s*(10\S*)/.exec(q.unit);
          tryIt({[k]:v/e.k},'единицы','единицы',
            q.unit==='%'?`${name_(q)}: проценты подставлены без перевода в доли (${num_(v)} вместо ${num_(v/100)})`
            :mult?`${name_(q)}: забыт множитель ×${mult[1]} — подставлено просто ${num_(v)}`
                 :`${name_(q)} не переведено в СИ: ${num_(v)} ${q.unit} подставлено как ${num_(v)} ${e.siOf||'в единицах СИ'}`);
        }
      }
    }
    /* перепутанные величины одной единицы: m₁ и m₂, x₀ и x. Если задача
       читает обе — меняем местами; если одну — «взято одно вместо другого» */
    const numeric=Object.keys(fields).filter(k=>typeof params[k]==='number'&&fields[k].unit&&fields[k].unit!=='°'&&fields[k].type!=='select');
    for(const a of keysOf){
      const qa=fields[a]; if(numeric.indexOf(a)<0) continue;
      for(const b of numeric){
        if(b===a||fields[b].unit!==qa.unit||params[a]===params[b]) continue;
        const qb=fields[b];
        if(keysOf.indexOf(b)>=0){ if(a<b) tryIt({[a]:params[b],[b]:params[a]},'перепутаны','обозначения',`перепутаны ${name_(qa)} и ${name_(qb)}`); }
        else tryIt({[a]:params[b]},'перепутаны','обозначения',`взято ${name_(qb)} вместо ${name_(qa)}`);
      }
    }
    // преобразования самого ответа
    const cls=1;
    const addItem=(v,viewKind,skillOf,text_2)=>{ if(isFinite(v)&&!near(v,correct)) candidates.push({v,viewKind,skillOf,текст: text_2,класс: cls}); };
    addItem(-correct,'знак','знак','знак другой: проекция взята не на ту сторону оси');
    for(const [k,paramName] of [[3,'кило- или милли-'],[-3,'кило- или милли-'],[6,'мега- или микро-'],[-6,'мега- или микро-'],
                            [2,'санти- (или квадрат сантиметра)'],[-2,'санти- (или квадрат сантиметра)'],[9,'гига- или нано-'],[-9,'гига- или нано-'],[1,'одна десятичная приставка'],[-1,'одна десятичная приставка']])
      addItem(correct*Math.pow(10,k),'порядок','единицы',`ответ в ${Math.pow(10,Math.abs(k)).toLocaleString('ru-RU')} раз ${k>0?'больше':'меньше'} — потеряна приставка: ${paramName}`);
    for(const [m,text_] of [[2,'вдвое больше — лишний множитель 2'],[0.5,'вдвое меньше — потерян множитель 2 (например, ½ в mv²/2 или в at²/2)'],
                            [4,'вчетверо больше'],[0.25,'вчетверо меньше'],[Math.PI,'в π раз больше'],[1/Math.PI,'в π раз меньше'],
                            [2*Math.PI,'в 2π раз больше — спутаны ω и частота ν'],[1/(2*Math.PI),'в 2π раз меньше — спутаны ω и частота ν']])
      addItem(correct*m,'множитель','формула',text_);
    addItem(correct*10/9.8,'g','константы','взято g = 10 м/с² вместо 9,8');
    addItem(correct*9.8/10,'g','константы','g округлено вниз: взято 9,8 там, где задача на 10');
    if(correct>0){ addItem(correct*correct,'степень','степени','ответ — квадрат верного: лишняя степень'); addItem(Math.sqrt(correct),'степень','степени','ответ — корень из верного: потеряна степень'); }
    const coincided=candidates.filter(c=>near(given,c.v));
    // одинаковые тексты не повторяем; конкретные (из параметров) — первыми
    const seen=new Set(), out=[];
    for(const c of coincided.sort((a,b)=>a.класс-b.класс)){
      if(seen.has(c.текст)) continue; seen.add(c.текст);
      out.push({viewKind:c.viewKind,skillOf:c.skillOf,текст:c.текст});
    }
    return out.slice(0,2);
  }

  /* ---------------- навыки и тренажёры ----------------
     У каждого навыка: имя, объяснение, приём справочника и генератор
     упражнений. Генератор получает датчик случайных чисел и (для единиц)
     вычислитель; возвращает {вопрос, ответ (число), единица, пояснение}. */
  const r2=x=>Math.round(x*100)/100;
  const choice=(rnd,a)=>a[Math.floor(rnd()*a.length)];
  const num=(v,sign)=>{ const s=(+v.toFixed(sign===undefined?2:sign)).toString(); return s.replace('.',','); };
  const SKILLS={
    'sin-cos':{name_:'Проекции: sin или cos',technique:'проекция',
      gist:`Составляющая вектора вдоль оси — это катет. Прилежащий к углу катет берёт cos, противолежащий — sin.
            Проверка без формул: при угле 0° вектор целиком лежит вдоль оси, отсчёта угла — значит, там cos (cos 0 = 1).`,
      ruleOf:'Нарисуйте угол на чертеже и спросите: при 0° эта проекция равна всему вектору или нулю?',
      exercise_(rnd){
        const F=choice(rnd,[10,12,20,25,40,50,80]), a=choice(rnd,[20,25,30,35,40,50,55,60,70]);
        if(rnd()<0.5) return {вопрос:`Сила ${F} Н направлена под углом ${a}° к горизонту. Найдите её горизонтальную составляющую.`,
          ответ:F*Math.cos(a*Math.PI/180),unitOf:'Н',explanation:`Fₓ = F·cos ${a}° — угол отсчитан от горизонтали, горизонталь ему прилежит.`};
        return {вопрос:`Брусок массой 2 кг лежит на наклонной плоскости с углом ${a}°. Чему равна составляющая силы тяжести вдоль плоскости (g = 9,8 м/с²)?`,
          ответ:2*9.8*Math.sin(a*Math.PI/180),unitOf:'Н',explanation:`mg·sin α: при α = 0 плоскость горизонтальна и скатывающей силы нет, значит — sin.`};
      }},
    'радианы':{name_:'Градусы и радианы',technique:'фаза',
      gist:`Тригонометрические функции калькулятора ждут угол в радианах, если его не переключить. sin 30 в радианах равен −0,988, а не 0,5.
            Угловая скорость, фаза колебаний ωt — всегда радианы; угол броска в условии — обычно градусы.`,
      ruleOf:'Проверьте калькулятор на sin 30: должно выйти 0,5. В формулах с ωt угол — в радианах: 180° = π.',
      exercise_(rnd){
        const k=Math.floor(rnd()*3);
        if(k===0){ const a=choice(rnd,[15,20,36,45,60,72,120,135,150,210,270]);
          return {вопрос:`Переведите ${a}° в радианы.`,ответ:a*Math.PI/180,unitOf:'рад',explanation:`φ = ${a}° · π / 180°.`}; }
        if(k===1){ const f=choice(rnd,[0.5,1.2,2,2.5,3]);
          return {вопрос:`Переведите ${num(f)} рад в градусы.`,ответ:f*180/Math.PI,unitOf:'°',explanation:`φ = ${num(f)} · 180° / π.`}; }
        const a=choice(rnd,[10,25,40,50,65,80]);
        return {вопрос:`Вычислите sin ${a}° (угол в градусах).`,ответ:Math.sin(a*Math.PI/180),unitOf:'',explanation:`Если калькулятор дал ${num(Math.sin(a),3)} — он в режиме радиан.`};
      }},
    'unitsOf':{name_:'Перевод единиц и приставки',technique:'обозначение',
      gist:`Формулы курса написаны в СИ: метры, килограммы, секунды. Сантиметры, граммы, километры в час и проценты
            нужно перевести до подстановки — иначе ответ уедет в 10, 100 или 1000 раз.`,
      ruleOf:'Перед подстановкой перепишите каждое «дано» в СИ. Приставки: к = 10³, м = 10⁻³, мк = 10⁻⁶, н = 10⁻⁹, с (санти) = 10⁻².',
      exercise_(rnd,CALC){
        const preset=[['км/ч','м/с',[18,36,54,72,90,108]],['см','м',[3,12,45,80,250]],['г','кг',[5,40,250,800]],
          ['мм','м',[2,15,70,400]],['кПа','Па',[2,12,101]],['мкФ','Ф',[2,10,47]],['нм','м',[400,550,650]],
          ['г/см³','кг/м³',[0.9,1.2,2.7,7.8]],['см²','м²',[4,25,150]],['мА','А',[20,150,500]],['эВ','Дж',[1,5,13.6]],
          ['мин','с',[2,5,15]],['л','м³',[1,5,20]]];
        const [from,v2,variant]=choice(rnd,preset), v=choice(rnd,variant);
        let answer=NaN;
        try{ if(CALC) answer=CALC.countUp(String(v).replace('.',',')+' '+from).siv/CALC.countUp('1 '+v2).siv; }catch(_){}
        return {вопрос:`Переведите ${num(v)} ${from} в ${v2}.`,ответ: answer,unitOf:v2,explanation:`Замените приставку её множителем и сократите.`};
      }},
    'signOf':{name_:'Знаки и направления осей',technique:'проекция',
      gist:`Проекция вектора положительна, если он смотрит по оси, и отрицательна, если против. Знак появляется из выбора оси,
            а не из «замедляется ли тело»: при броске вверх с осью вверх ускорение −9,8 м/с² и на подъёме, и на спуске.`,
      ruleOf:'Нарисуйте ось со стрелкой до того, как писать формулы. Каждую проекцию сверяйте со стрелкой.',
      exercise_(rnd){
        const k=Math.floor(rnd()*3);
        if(k===0){ const v=choice(rnd,[2,3,5,8]); return {вопрос:`Тело движется влево со скоростью ${v} м/с. Ось x направлена вправо. Чему равна проекция скорости vₓ?`,ответ:-v,unitOf:'м/с',explanation:'Против оси — минус.'}; }
        if(k===1) return {вопрос:'Камень брошен вертикально вверх, ось y направлена вверх. Чему равна проекция ускорения на подъёме (g = 9,8 м/с²)?',ответ:-9.8,unitOf:'м/с²',explanation:'Ускорение свободного падения смотрит вниз всегда — и на подъёме тоже.'};
        const v=choice(rnd,[4,6,10]), t=choice(rnd,[1,2]);
        return {вопрос:`Тело брошено вверх со скоростью ${v} м/с (ось вверх, g = 9,8 м/с²). Какова проекция скорости через ${t} с?`,ответ:v-9.8*t,unitOf:'м/с',explanation:'vᵧ = v₀ − gt; отрицательное значение — тело уже летит вниз.'};
      }},
    'formula':{name_:'Числовые множители в формулах',technique:'подстановка',
      gist:`Самые частые потери — ½ в mv²/2 и at²/2, 2π между ω и ν, двойка в 2v₀sin α/g. Множитель не видно в размерности,
            поэтому проверка единиц его не ловит.`,
      ruleOf:'Проверьте формулу на предельном случае или знакомом числе: у маятника длиной 1 м период около 2 с.',
      exercise_(rnd){
        const k=Math.floor(rnd()*3);
        if(k===0){ const m=choice(rnd,[2,3,5,10]), v=choice(rnd,[2,4,6,10]); return {вопрос:`Тело массой ${m} кг движется со скоростью ${v} м/с. Найдите кинетическую энергию.`,ответ:m*v*v/2,unitOf:'Дж',explanation:'E = mv²/2 — половинка обязательна.'}; }
        if(k===1){ const f=choice(rnd,[0.5,2,5,50]); return {вопрос:`Частота колебаний ${num(f)} Гц. Найдите циклическую частоту ω.`,ответ:2*Math.PI*f,unitOf:'рад/с',explanation:'ω = 2πν.'}; }
        const a=choice(rnd,[2,3,4]), t=choice(rnd,[2,3,5]); return {вопрос:`Тело трогается с места с ускорением ${a} м/с². Какой путь оно пройдёт за ${t} с?`,ответ:a*t*t/2,unitOf:'м',explanation:'s = at²/2.'};
      }},
    'степени':{name_:'Степени и корни',technique:'степени',
      gist:`Сила тяготения и кулоновская сила убывают как 1/r²; энергия растёт как v²; период маятника — как √L.
            Потерянная или лишняя степень меняет не только число, но и размерность.`,
      ruleOf:'Спросите себя: во сколько раз изменится ответ, если удвоить эту величину? 2, 4 или √2?',
      exercise_(rnd){
        const k=choice(rnd,[2,3,4]);
        if(rnd()<0.5) return {вопрос:`Расстояние между зарядами увеличили в ${k} раза. Во сколько раз уменьшилась сила Кулона?`,ответ:k*k,unitOf:'',explanation:'F ∝ 1/r² — в k² раз.'};
        return {вопрос:`Длину нити маятника увеличили в ${k*k} раз. Во сколько раз вырос период?`,ответ:k,unitOf:'',explanation:'T ∝ √L.'};
      }},
    'константы':{name_:'Постоянные: g и другие',technique:'оценка',
      gist:'В задачах курса g = 9,8 м/с². Округление до 10 даёт ошибку 2 % — больше допуска проверки в 1,5 %.',
      ruleOf:'Берите постоянные из справочника курса (Настройки → Справочник → Постоянные).',
      exercise_(rnd){ const h=choice(rnd,[5,10,20,45]); return {вопрос:`С какой скоростью упадёт тело, брошенное без начальной скорости с высоты ${h} м (g = 9,8 м/с²)?`,ответ:Math.sqrt(2*9.8*h),unitOf:'м/с',explanation:'v = √(2gh) — с g = 9,8, не 10.'}; }},
    'обозначения':{name_:'Кто есть кто в условии',technique:'обозначение',
      gist:'Перепутать m₁ и m₂ или x₀ и x — не ошибка физики, а чтения. Её не видно ни в размерности, ни в порядке ответа.',
      ruleOf:'Выпишите «дано» столбиком с индексами из условия — и только потом подставляйте.',
      exercise_:null},
    'модель':{name_:'Что входит в модель',technique:'пренебречь',
      gist:'Флажки симуляции — это части модели: трение, сопротивление воздуха, упругость удара. Ответ зависит от того, включены ли они.',
      ruleOf:'Перед решением проверьте, что учтено: посмотрите на флажки в параметрах симуляции.',
      exercise_:null},
    'силы':{name_:'Все силы на чертеже',technique:'физика',
      gist:'Забытая сила — чаще всего трение или реакция опоры. Ответ «без трения» подозрительно красив: это повод перепроверить чертёж.',
      ruleOf:'Обойдите тело по кругу: что его касается (опора, нить, поверхность — трение), и что действует на расстоянии (тяжесть, поле).',
      exercise_:null}
  };

  /* ---------------- от вопроса ----------------
     Вход для тех, кто пришёл не по программе, а с вопросом. Каждая
     строка ведёт в тему и симуляцию, где ответ можно увидеть руками. */
  const QUESTIONS=[
    ['Движение','Почему пуля, пущенная горизонтально, и упавшая рядом падают одновременно?','mech.2d','proj2d'],
    ['Движение','Под каким углом бросать, чтобы улетело дальше всего?','mech.2d','proj2d'],
    ['Движение','Как переплыть реку, чтобы не снесло течением?','mech.2d','river'],
    ['Движение','Почему на повороте тянет наружу, если центробежной силы нет?','mech.2d','circular'],
    ['Силы','Почему брусок стоит на склоне, а потом вдруг едет?','mech.dyn','incline'],
    ['Силы','Почему корабль из железа плавает, а гвоздь тонет?','mech.fluids','buoyancy'],
    ['Силы','Кто быстрее скатится с горки — шар или обруч?','mech.rot','rolling'],
    ['Силы','Почему шкаф опрокидывается, а не скользит?','mech.rot','stability'],
    ['Космос','Почему спутник не падает на Землю?','mech.grav','orbit'],
    ['Космос','Как ракета разгоняется в пустоте, где не от чего оттолкнуться?','mech.momentum','rocket'],
    ['Энергия','Куда девается энергия, когда мяч перестаёт подпрыгивать?','mech.energy','econs'],
    ['Энергия','Почему при ударе вагонов теряется энергия, а импульс — нет?','mech.momentum','momentum'],
    ['Колебания','Почему маятник часов качается с одним и тем же периодом?','mech.osc','pendulum'],
    ['Колебания','Почему мост может рухнуть от марширующих солдат?','mech.osc','damped'],
    ['Тепло','Что такое температура, если посмотреть на молекулы?','th.kinetic','gas'],
    ['Тепло','Почему вода кипит при 100 °C и не нагревается дальше?','th.thermo','calorimetry'],
    ['Тепло','Почему нельзя построить двигатель с КПД 100 %?','th.second','carnot'],
    ['Тепло','Почему разбитую чашку не собрать обратно?','th.kinetic','micro'],
    ['Тепло','Почему углекислый газ в баллоне в жару перестаёт быть жидкостью?','th.phase','vdw'],
    ['Тепло','Почему металл на ощупь холоднее дерева?','th.transport','heat'],
    ['Тепло','Почему вода поднимается по бумажному полотенцу?','th.phase','capillary'],
    ['Тепло','Почему сталь гнётся, а чугун колется?','th.solid','tensile'],
    ['Тепло','Почему дизель экономичнее бензинового двигателя?','th.second','otto'],
    ['Тепло','Как по дрожанию пылинки измерили число Авогадро?','th.transport','diffusion'],
    ['Тепло','Почему самолёт держится в воздухе?','mech.fluids','bernoulli'],
    ['Силы','Почему подушка безопасности спасает, хотя удар тот же?','mech.momentum','impact'],
    ['Силы','Почему из пробитой бочки дальше всех бьёт струя из середины?','mech.fluids','torricelli'],
    ['Электричество','Почему расчёска после волос притягивает бумажки?','el.force','efield'],
    ['Электричество','Как в старом телевизоре луч рисовал картинку?','el.statics','beam'],
    ['Электричество','Как получают чистую медь и алюминий?','el.media','electrolysis'],
    ['Электричество','Как измерить сопротивление, не глядя на шкалу?','el.circuits','bridge'],
    ['Электричество','Почему диод пропускает ток только в одну сторону?','el.media','diode'],
    ['Электричество','Как конденсатор хранит энергию?','el.statics','capacitor'],
    ['Электричество','Почему лампочки в гирлянде гаснут все разом?','el.current','resistors'],
    ['Магнетизм','Как работает электростанция?','em.induction','generator'],
    ['Магнетизм','Почему мотор в момент пуска потребляет огромный ток?','em.induction','dcmotor'],
    ['Магнетизм','Почему магнит, падающий в медной трубе, тормозит?','em.induction','lenz'],
    ['Магнетизм','Как радиоприёмник из сотни станций выбирает одну?','em.ac','rlc'],
    ['Магнетизм','Почему в розетке «220 вольт», если напряжение там доходит до 311?','em.ac','rlc'],
    ['Магнетизм','Почему компас показывает на север, а электромотор крутится?','el.current','magnetism'],
    ['Свет и волны','Почему сирена «скорой» меняет тон, проезжая мимо?','em.radiation','doppler'],
    ['Свет и волны','Почему небо голубое, а закат красный?','op.matter','refraction'],
    ['Свет и волны','Почему соломинка в стакане кажется сломанной?','op.matter','refraction'],
    ['Свет и волны','Как по оптоволокну идёт интернет?','op.optics','tir'],
    ['Свет и волны','Откуда радужные разводы на мыльном пузыре и на диске?','op.interf','grating'],
    ['Свет и волны','Как увеличивает лупа и почему в телескопе картинка перевёрнута?','op.optics','bench'],
    ['Свет и волны','Почему струна гитары звучит нотой, а не шумом?','op.interf','standing'],
    ['Свет и волны','Почему вдохнувший гелий говорит «мультяшным» голосом?','mech.sound','sound'],
    ['Свет и волны','Почему кларнет звучит глуше флейты, хотя они одной длины?','mech.sound','pipe'],
    ['Свет и волны','Как может быть светлое пятно в центре тени от диска?','op.interf','fresnel'],
    ['Свет и волны','Почему поляризационные очки убирают блики с воды?','op.matter','polar'],
    ['Свет и волны','Почему в ложке отражение перевёрнуто, а с обратной стороны — нет?','op.optics','mirror'],
    ['Квант','Почему раскалённое железо красное, а не синее?','q.thermal','blackbody'],
    ['Относительность','Что будет, если толкать частицу с постоянной силой очень долго?','rel.sr','relforce'],
    ['Квант','Как узнали, что у атома есть крошечное ядро?','q.hydrogen','rutherford'],
    ['Относительность','Почему близнец-космонавт вернётся моложе брата?','rel.sr','lightclock'],
    ['Относительность','Как мюоны из верхних слоёв атмосферы успевают долететь до земли?','rel.sr','lightclock'],
    ['Относительность','Почему 0,6c + 0,6c — это не 1,2c?','rel.sr','minkowski'],
    ['Квант','Как один электрон проходит через две щели сразу?','q.slits','slits1'],
    ['Квант','Какой формы электронные облака в атоме — s, p, d, f?','q.hydrogen','orbital'],
    ['Квант','Почему свет может выбить электрон, только если он нужного цвета?','q.wave','photoeffect'],
    ['Квант','Как частица проходит сквозь стену?','q.qm','tunnel'],
    ['Квант','Почему атом не схлопывается, раз электрон крутится вокруг ядра?','q.hydrogen','bohr'],
    ['Квант','Откуда у неона и натрия свои цвета?','q.hydrogen','hspectrum'],
    ['Квант','Почему медь проводит ток, а стекло — нет?','q.condensed','bands'],
    ['Ядро','Почему Солнце светит миллиарды лет?','q.nuclear','binding'],
    ['Ядро','Как по углероду узнают возраст находки?','q.nuclear','decay'],
    ['Ядро','Что будет, если вещество встретит антивещество?','q.particles','antimatter']
  ].map(([sectionOf,question,topic_,sim])=>({sectionOf,вопрос: question,тема: topic_,sim}));

  return {DAY,INTERVALS,THRESHOLD,SKILLS,QUESTIONS,DIAG_TOPICS,
    newJournal,repair,recordAttempt,recordQuestion,recordDrill,
    topicMastery,состояние: state_,blockers,skillsToFix,
    chooseDiagnostic,diagnosticAdvice,slipFan,near};
})();
