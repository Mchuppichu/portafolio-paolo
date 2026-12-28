/* Fuerza: ejercicios, sesiones y figuras animadas. El motor decide qué día toca cada sesión (byDate[d].gym) y con cuánta dosis (byDate[d].gl).
   s: series por nivel [primera semana, normal, subir peso, descarga]. 0 = esa semana no toca. d: descanso en segundos. */
(function(root){
const X={
sentadilla:{n:'Sentadilla con barra',s:[2,3,3,2],r:'5',d:150,c:'Peso alto y técnica limpia. Baja hasta donde mantengas la espalda firme y sube con decisión.',a:[100,88,2,0,0,90,0,0,90,24,164,24,164],b:[80,116,30,83,-19,90,83,-19,90,24,164,24,164],p:['barBack']},
flexion:{n:'Flexiones',s:[2,3,3,2],r:'10',d:75,c:'Cuerpo en línea de la cabeza a los talones. Si no llegas a diez, apoya las manos en un banco.',a:[100,121,76,-76,-76,0,-76,-76,0,0,0,0,0],b:[100,134,84,-82,-82,50,-82,-82,50,-60,62,-60,62]},
cadera:{n:'Movilidad de cadera en zancada',s:[2,2,2,2],r:'6 por lado',d:20,c:'Rodilla de atrás en el suelo. Aprieta el glúteo de ese lado y avanza la cadera sin arquear la espalda.',a:[93,118,2,88,0,90,-8,-88,8,-35,60,-35,60],b:[104,121,-4,90,-22,90,-29,-88,8,-35,60,-35,60]},
tobillo:{n:'Movilidad de tobillo en pared',s:[2,2,2,2],r:'10 por lado',d:20,c:'Lleva la rodilla de delante hacia la pared sin despegar el talón. Avanza y vuelve despacio.',a:[98,94,6,32,16,90,-31,-31,70,80,92,80,92],b:[102,100,10,52,-7,90,-21,-55,70,60,100,60,100],p:['wallF']},
flexor:{n:'Elevación de flexor de cadera',s:[2,3,3,2],r:'8 por lado',d:60,c:'Cuelga una pesa rusa del pie y agárrate a algo. Sube la rodilla hasta la cadera sin echar el tronco atrás y baja despacio.',a:[104,88,0,6,4,90,0,0,90,20,60,-80,-96],b:[104,88,0,92,2,90,0,0,90,20,60,-80,-96],p:['poleB','kbFoot']},
rota:{n:'Rotación externa de cadera',s:[2,3,3,2],r:'10 por lado',d:45,c:'De lado al anclaje, con la goma en el pie de ese lado. La rodilla no se mueve: lleva el pie hacia dentro y vuelve frenando.',front:1},
tibial:{n:'Elevación de tibial',s:[2,3,3,2],r:'8 por lado',d:45,c:'Pierna apoyada en el banco y pesa ligera en la punta del pie. Tira de los dedos hacia ti y baja en tres segundos.',a:[72,94,-6,90,90,118,62,2,90,-22,-8,-22,-8],b:[72,94,-6,90,90,186,62,2,90,-22,-8,-22,-8],p:['benchLong','kbToe']},
saltos:{n:'Saltos a una pierna',s:[1,2,2,0],r:'10 por lado',d:90,c:'Saltos hacia delante, cortos y reactivos. Cae suave, con la rodilla alineada con el pie. La calidad importa más que la distancia.',a:[96,94,14,28,-22,90,-8,-78,-10,-40,30,30,70],b:[104,70,6,4,-4,42,30,-60,20,40,80,-40,20],p:['arrow'],f:1.6},
zancada:{n:'Zancada inversa',s:[2,3,3,2],r:'6 por lado',d:120,c:'Barra en la espalda o mancuernas. Paso atrás largo, baja en vertical y empuja con el pie de delante.',a:[122,88,2,0,0,90,0,0,90,24,164,24,164],b:[93,118,8,88,0,90,-8,-88,8,24,164,24,164],p:['barBack']},
gemelo:{n:'Elevación de gemelo a una pierna',s:[2,3,3,2],r:'8 por lado',d:60,c:'Pesa en una mano y la otra apoyada. Sube del todo, aguanta un segundo arriba y baja lento.',a:[96,88,0,0,0,90,-4,-72,-14,78,92,0,0],b:[101,78,0,0,0,40,-4,-72,-14,82,104,0,0],p:['poleF','kbHandB']},
rdl:{n:'Peso muerto rumano a una pierna',s:[2,3,3,2],r:'8 por lado',d:90,c:'Lleva la cadera atrás con la espalda larga y las caderas mirando al suelo. Rodilla de apoyo algo flexionada.',a:[96,88,0,3,-3,90,-4,-10,70,0,0,-6,0],b:[88,90,80,16,-9,90,-84,-88,-4,0,0,-40,-30],p:['kbHand']},
step:{n:'Subida al cajón',s:[2,3,3,2],r:'8 por lado',d:90,c:'Cajón a la altura de la rodilla o algo menos. Sube con la pierna de arriba, sin impulsarte con la de abajo.',a:[88,91,12,76,-4,90,0,-4,90,0,0,0,0],b:[114,68,2,0,0,90,72,-14,80,0,0,0,0],p:['box','kbHand']},
puente:{n:'Puente de glúteo a una pierna',s:[2,3,3,2],r:'10 por lado',d:60,c:'Empuja con el talón y sube hasta alinear hombro, cadera y rodilla. Pausa de dos segundos arriba.',a:[100,143,-90,152,27,90,124,124,196,90,90,90,90,-90],b:[90,116,-129,84,16,90,84,84,170,90,90,90,90,-90]},
soleo:{n:'Sóleo sentado',s:[2,3,3,2],r:'12',d:60,c:'Rodillas a 90 grados y peso sobre los muslos. Sube el talón, pausa y baja lento. Es de los músculos que más carga soportan al correr.',a:[76,117,4,90,0,90,90,0,90,50,86,50,86],b:[76,117,4,109,0,40,109,0,40,56,98,56,98],p:['benchSeat','dbKnee']},
pared:{n:'Tibial de pie en la pared',s:[1,2,2,1],r:'15',d:45,c:'Espalda en la pared y talones un paso por delante. Levanta las puntas con las rodillas estiradas.',a:[78,92,0,20,20,90,20,20,90,4,4,4,4],b:[78,92,0,20,20,136,20,20,136,4,4,4,4],p:['wall']},
lateral:{n:'Plancha lateral con pierna elevada',s:[1,2,2,1],r:'25 s por lado',d:45,c:'Codo bajo el hombro y cuerpo en línea. Sube la pierna de arriba solo hasta donde la cadera no se caiga.',a:[100,134,-81,78,78,150,80,80,150,0,90,160,170],b:[100,132,-81,78,78,150,104,104,170,0,90,170,176]},
pogo:{n:'Saltitos de tobillo',s:[1,2,2,0],r:'20',d:60,c:'Rebota con las rodillas casi rectas, solo con el tobillo. Contacto muy breve con el suelo.',a:[100,89,2,6,-6,90,6,-6,90,-20,50,-20,50],b:[100,71,0,0,0,36,0,0,36,-4,66,-4,66],f:2.4},
dominada:{n:'Dominadas',s:[2,3,3,2],r:'6 a 8',d:120,c:'Baja hasta estirar los brazos. Si no llegas a seis, usa una goma de ayuda.',a:[100,107,0,6,-52,20,2,-60,20,180,180,180,180],b:[96,84,3,8,-58,20,4,-66,20,120,250,120,250],p:['pull']},
banca:{n:'Press de banca',s:[2,3,3,2],r:'8',d:120,c:'Escápulas juntas y pies firmes. Con seguros o con alguien que te ayude si vas pesado.',a:[112,104,-90,64,0,90,64,0,90,-180,180,-180,180],b:[112,104,-90,64,0,90,64,0,90,-60,136,-60,136],p:['benchPress','barHand']},
remo:{n:'Remo a un brazo',s:[2,3,3,2],r:'10 por lado',d:75,c:'Mano apoyada en el banco y espalda plana. Lleva el codo hacia la cadera, sin girar el tronco.',a:[78,90,76,10,-8,90,-6,-12,90,0,0,18,10],b:[78,90,76,10,-8,90,-6,-12,90,-78,2,18,10],p:['benchRow','dbHand']},
bug:{n:'Dead bug',s:[2,3,3,2],r:'8 por lado',d:45,c:'Zona lumbar pegada al suelo todo el rato. Estira brazo y pierna contrarios mientras sueltas el aire.',a:[98,143,-90,180,90,180,180,90,180,180,180,180,180],b:[98,143,-90,102,96,180,180,90,180,180,180,258,258]},
granjero:{n:'Paseo del granjero',s:[2,3,3,2],r:'40 m',d:90,c:'Una pesa en cada mano. Camina alto, con pasos cortos y sin balancearte.',a:[100,90,2,24,8,90,-18,-34,50,0,0,0,0],b:[100,90,2,-18,-34,50,24,8,90,0,0,0,0],p:['kbHand','kbHandB']}
};

/* variantes en casa: cambia la indicación y, si hace falta, el nombre */
const HOME={
flexor:{c:'Engancha una goma o una mochila ligera al pie y agárrate a algo. Sube la rodilla hasta la cadera y baja despacio.'},
zancada:{n:'Zancada inversa con mochila',c:'Mochila cargada. Paso atrás largo, baja en vertical y empuja con el pie de delante.',r:'8 por lado'},
gemelo:{n:'Gemelo a una pierna en escalón',c:'Baja el talón por debajo del escalón, sube del todo y aguanta un segundo arriba.',r:'12 por lado'},
rdl:{c:'Con mochila o garrafa. Lleva la cadera atrás con la espalda larga y las caderas mirando al suelo.'},
step:{n:'Subida a una silla firme',c:'Silla o escalón que no se mueva, con mochila. Sube con la pierna de arriba, sin impulsarte con la de abajo.'},
soleo:{c:'Mochila cargada sobre los muslos y puntas en un libro grueso. Sube el talón, pausa y baja lento.',r:'20'},
remo:{n:'Remo con mochila',c:'Mano apoyada en una silla y espalda plana. Lleva el codo hacia la cadera, sin girar el tronco.'},
granjero:{n:'Paseo con garrafas',c:'Una garrafa en cada mano. Camina alto, con pasos cortos y sin balancearte.'}};
const REEL='https://www.instagram.com/reel/Dd4UKvmIk90/';
const GYM={
legs:{t:'Pierna completa',p:'Fuerza a una pierna, cadera, tibial y gemelo: el <a href="'+REEL+'" target="_blank" rel="noopener">día de pierna para corredores de @adrianmontagut_</a>. Si hoy corres, primero la carrera.',gym:['flexor','rota','tibial','saltos','zancada','gemelo','rdl'],home:['flexor','rota','pared','saltos','zancada','gemelo','rdl']},
full:{t:'Pierna breve y pesada',p:'Pocos ejercicios para sóleo, glúteo y tibia, sin dejarte las piernas cargadas. Si hoy corres, primero la carrera.',gym:['sentadilla','puente','soleo','pared','lateral','pogo'],home:['step','puente','soleo','pared','lateral','pogo']},
upper:{t:'Tren superior y core',p:'Hoy las piernas quedan fuera del gimnasio, para que lleguen frescas a la próxima sesión.',gym:['dominada','banca','remo','bug','granjero'],home:['flexion','remo','bug','lateral','granjero']},
mob:{t:'Movilidad y core',p:'Quince minutos sin cargar piernas. Aquí no se gana fuerza, se llega con las piernas descansadas.',gym:['cadera','tobillo','puente','bug','lateral'],home:['cadera','tobillo','puente','bug','lateral']}};
const DOSE=['Primera semana de fuerza: menos series y peso cómodo. Termina cada serie pudiendo hacer tres o cuatro repeticiones más.','Series completas. Termina cada serie con dos o tres repeticiones de margen.','Si la semana pasada fue bien, sube un poco el peso. Deja siempre dos repeticiones de margen.','Semana suave: mismo peso, menos series y sin saltos. Aquí es donde asimilas el trabajo.'];
const SINPESO=new Set(['rota','saltos','pogo','pared','lateral','bug','dominada','flexion','cadera','tobillo']);
/* lista lista para pintar: [{k,n,c,r,d,sets,kg}] */
function list(kind,lvl,place){const h=place==='home';return GYM[kind][h?'home':'gym'].map(k=>{const x={...X[k],...(h&&HOME[k]||{})};return{k,n:x.n,c:x.c,r:x.r,d:x.d,sets:kind==='mob'?2:x.s[lvl==null?1:lvl],kg:kind!=='mob'&&!SINPESO.has(k)}})}
if(typeof document==='undefined'){module.exports={X,GYM,DOSE,list};return}

const NS='http://www.w3.org/2000/svg',R=Math.PI/180,go=(p,a,l)=>[p[0]+Math.sin(a*R)*l,p[1]+Math.cos(a*R)*l];
const el=(n,a)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);return e};
function joints(v){const h=[v[0],v[1]],s=[h[0]+Math.sin(v[2]*R)*44,h[1]-Math.cos(v[2]*R)*44],ha=v[13]??v[2],o={h,s,hd:[s[0]+Math.sin(ha*R)*16,s[1]-Math.cos(ha*R)*16]};
  o.kF=go(h,v[3],30);o.aF=go(o.kF,v[4],30);o.tF=go(o.aF,v[5],13);o.kB=go(h,v[6],30);o.aB=go(o.kB,v[7],30);o.tB=go(o.aB,v[8],13);
  o.eF=go(s,v[9],20);o.mF=go(o.eF,v[10],19);o.eB=go(s,v[11],20);o.mB=go(o.eB,v[12],19);return o}
const pts=(...p)=>p.map(q=>q.map(n=>n.toFixed(1)).join()).join(' ');
const FIX={poleB:[['line',{x1:64,x2:64,y1:14,y2:151}]],poleF:[['line',{x1:137,x2:137,y1:14,y2:151}]],wall:[['line',{x1:66,x2:66,y1:20,y2:151}]],pull:[['line',{x1:66,x2:134,y1:23,y2:23}]],
  benchLong:[['line',{x1:44,x2:132,y1:104,y2:104}],['line',{x1:54,x2:54,y1:104,y2:151}],['line',{x1:122,x2:122,y1:104,y2:151}]],
  benchSeat:[['line',{x1:52,x2:92,y1:126,y2:126}],['line',{x1:60,x2:60,y1:126,y2:151}],['line',{x1:84,x2:84,y1:126,y2:151}]],
  benchPress:[['line',{x1:46,x2:122,y1:113,y2:113}],['line',{x1:56,x2:56,y1:113,y2:151}],['line',{x1:112,x2:112,y1:113,y2:151}]],
  benchRow:[['line',{x1:116,x2:172,y1:119,y2:119}],['line',{x1:126,x2:126,y1:119,y2:151}],['line',{x1:162,x2:162,y1:119,y2:151}]],
  box:[['rect',{x:102,y:131,width:46,height:20}]],wallF:[['line',{x1:150,x2:150,y1:14,y2:151}]],arrow:[['path',{d:'M140 120h34m-10-9 10 9-10 9'}]]};
function rig(svg,key,mono){
  const x=X[key],ink=mono?'#fff':'var(--ink)',far=mono?'#9a9a96':'var(--far)',hot=mono?'#ff3b2b':'var(--coral)',prop='var(--far)';svg.replaceChildren();
  const g=(c,w,f)=>{const q=el('g',{fill:f||'none',stroke:c,'stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round'});svg.append(q);return q};
  g(prop,2).append(el('line',{x1:26,x2:182,y1:151,y2:151}));
  if(x.front){ // vista frontal, sentado, con goma
    const b=g(prop,4);b.append(el('line',{x1:58,x2:142,y1:101,y2:101}),el('line',{x1:66,x2:66,y1:101,y2:151}),el('line',{x1:134,x2:134,y1:101,y2:151}),el('line',{x1:184,x2:184,y1:128,y2:151}));
    const band=el('line',{x2:184,y2:140});g(hot,3).append(band);
    const m=g(ink,8);m.append(el('polyline',{points:'100,94 100,52'}),el('polyline',{points:'82,54 118,54'}),el('polyline',{points:'82,54 70,74 84,92'}),el('polyline',{points:'118,54 130,74 116,92'}),el('polyline',{points:'92,94 82,112 82,145 76,148'}));
    const leg=el('polyline');m.append(leg);g('none',0,ink).append(el('circle',{cx:100,cy:32,r:10}));
    return u=>{const a=22-44*u,k=[118,112],f=go(k,a,34);leg.setAttribute('points',pts([108,94],k,f,[f[0]+6,f[1]+2]));band.setAttribute('x1',f[0]);band.setAttribute('y1',f[1]-3)}}
  const st=g(prop,4);(x.p||[]).forEach(p=>(FIX[p]||[]).forEach(([n,a])=>{const e=el(n,a);if(p==='arrow')e.setAttribute('stroke',hot);st.append(e)}));
  const B=g(far,7),lB=el('polyline'),aB=el('polyline');B.append(lB,aB);
  const F=g(ink,8),lF=el('polyline'),to=el('line'),aF=el('polyline');to.setAttribute('stroke-width',11);F.append(lF,to);const hd=el('circle',{r:10,fill:ink});svg.append(hd);
  const P=g(hot,4),move=[];
  for(const p of x.p||[]){
    const kb=j=>{const q=el('g'),c=el('circle',{r:8,fill:hot,stroke:'none',cy:12}),h=el('path',{d:'M-5 7V1a5 5 0 0 1 10 0v6','stroke-width':3});q.append(c,h);P.append(q);move.push(o=>q.setAttribute('transform',`translate(${j(o)})`))};
    if(p==='kbFoot')kb(o=>[(o.aF[0]+o.tF[0])/2,o.aF[1]]);if(p==='kbToe')kb(o=>o.tF);if(p==='kbHand')kb(o=>o.mF);if(p==='kbHandB')kb(o=>o.mB);
    if(p==='dbHand'||p==='dbKnee'){const q=el('g');q.append(el('line',{x1:-9,x2:9,y1:0,y2:0}),el('line',{x1:-9,x2:-9,y1:-6,y2:6,'stroke-width':6}),el('line',{x1:9,x2:9,y1:-6,y2:6,'stroke-width':6}));P.append(q);move.push(o=>q.setAttribute('transform',`translate(${p==='dbHand'?o.mF:[o.kF[0]-7,o.kF[1]-10]})`))}
    if(p==='barBack'||p==='barHand'){const q=el('g');q.append(el('circle',{r:16,'stroke-width':5}),el('circle',{r:3,fill:hot}));P.append(q);move.push(o=>q.setAttribute('transform',`translate(${p==='barHand'?o.mF:[o.s[0]-9,o.s[1]+6]})`))}
  }
  const top=g(ink,7);top.append(aF);
  return u=>{const v=x.a.map((q,i)=>q+(x.b[i]-q)*u);if(x.a.length<14&&v.length>13)v.length=13;const o=joints(v);
    lB.setAttribute('points',pts(o.h,o.kB,o.aB,o.tB));aB.setAttribute('points',pts(o.s,o.eB,o.mB));lF.setAttribute('points',pts(o.h,o.kF,o.aF,o.tF));aF.setAttribute('points',pts(o.s,o.eF,o.mF));
    to.setAttribute('x1',o.h[0]);to.setAttribute('y1',o.h[1]);to.setAttribute('x2',o.s[0]);to.setAttribute('y2',o.s[1]);hd.setAttribute('cx',o.hd[0]);hd.setAttribute('cy',o.hd[1]);move.forEach(f=>f(o))}
}
const still=matchMedia('(prefers-reduced-motion:reduce)').matches,live=new Map();
const seen=new IntersectionObserver(es=>es.forEach(e=>{const r=live.get(e.target);if(r)r.on=e.isIntersecting}));
function show(svg,key,mono){const draw=rig(svg,key,mono);draw(still?1:0);live.set(svg,{draw,f:X[key].f||.4,on:false});seen.observe(svg)}
if(!still){const tick=t=>{live.forEach((r,s)=>{if(!s.isConnected){seen.unobserve(s);live.delete(s)}else if(r.on){const c=(1-Math.cos(t/1000*r.f*2*Math.PI))/2;r.draw(c*c*(3-2*c))}});requestAnimationFrame(tick)};requestAnimationFrame(tick)}


/* pinta las figuras que haya en la página: <svg data-fz="clave"> */
function figs(el){el.querySelectorAll('svg[data-fz]').forEach(s=>show(s,s.dataset.fz,s.dataset.mono==='1'))}
/* descanso entre series */
let end=0,iv=0;const $=i=>document.getElementById(i);
function rest(s,t){const b=$('rest');if(!b)return;end=Date.now()+s*1000;$('rn').textContent=t;b.hidden=false;clearInterval(iv);const f=()=>{const r=Math.max(0,Math.ceil((end-Date.now())/1000));$('rt').textContent=Math.floor(r/60)+':'+String(r%60).padStart(2,'0');if(!r){clearInterval(iv);$('rn').textContent='Siguiente serie';try{navigator.vibrate&&navigator.vibrate(300)}catch(e){}setTimeout(()=>{if(Date.now()>=end)b.hidden=true},5000)}};f();iv=setInterval(f,250)}
if($('rs'))$('rs').onclick=()=>{clearInterval(iv);end=0;$('rest').hidden=true};
root.Fuerza={X,GYM,DOSE,list,figs,rest};
})(typeof self!=='undefined'?self:this);
