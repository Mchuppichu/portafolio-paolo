/* Mi año: vídeo del año con las rutas de Strava. Se monta en #y-root la primera vez que se abre la sección. */
(function(){
const html=`<section class="stage" aria-label="Vista previa">
<canvas id="y-cv" width="1080" height="1920" role="img" aria-label="Vista previa del vídeo"></canvas>
<div class="bar"><button class="b" id="y-play">Pausar</button><input id="y-seek" type="range" min="0" max="1000" value="0" aria-label="Posición del vídeo"></div>
</section>
<section>
<h2>Tu vídeo</h2>
<div class="opts">
<label class="l">Diseño<select id="y-look"><option value="globe">Globo 3D</option><option value="flat">Plano</option></select></label>
<label class="l">Fondo<select id="y-tone"><option value="light">Claro</option><option value="dark">Oscuro</option></select></label>
<label class="l">Año<select id="y-year"></select></label>
<label class="l">Deporte<select id="y-sport"></select></label>
<label class="l">Duración<select id="y-dur"><option value="8">12 segundos</option><option value="14" selected>18 segundos</option><option value="26">30 segundos</option></select></label>
<label class="l">Textos<select id="y-lang"><option value="en">Inglés (original)</option><option value="es">Español</option></select></label>
<label class="l">Tamaño de las rutas<select id="y-size"><option value=".35">Equilibrado</option><option value="1">A escala real</option></select></label>
</div>
<div class="row"><button class="b main" id="y-mp4">Descargar vídeo</button><button class="b" id="y-png">Descargar imagen final</button><button class="b" id="y-sync">Actualizar desde Strava</button></div>
<p id="y-msg" role="status"></p><progress id="y-pg" max="1" value="0" hidden aria-label="Progreso"></progress>
</section>`;
document.getElementById('y-root').innerHTML='<section class="band hero"><h1>Mi año, ruta a ruta</h1><p id="y-sum" style="margin-top:10px">Cargando tus actividades…</p></section><div class="band y-cols">'+html+'</div>';
const $=i=>document.getElementById('y-'+i),cv=$('cv'),ctx=cv.getContext('2d'),W=1080,H=1920,FPS=30,OUT=4;
const TONES={light:{bg:'#e8e5db',ink:'#121211',hot:'#fb4305',glow:.16},dark:{bg:'#272427',ink:'#ffffff',hot:'#fe4904',glow:.28}},TURNS=2.4,RAD=402;let C=TONES.light,globe=true;
const NAMES={Run:'Carrera',TrailRun:'Trail',Ride:'Bicicleta',GravelRide:'Gravel',MountainBikeRide:'BTT',VirtualRide:'Bici virtual',VirtualRun:'Cinta',WeightTraining:'Pesas',Walk:'Caminata',Hike:'Senderismo',Workout:'Entrenamiento',Swim:'Natación',Yoga:'Yoga',Rowing:'Remo',Crossfit:'Crossfit',Elliptical:'Elíptica'};
let all=[],list=[],starts=[],best=null,tot={},D=14,t=0,playing=true,busy=false,last=0;
const layer=document.createElement('canvas');layer.width=W;layer.height=H;const lx=layer.getContext('2d');let drawn=0;
const say=s=>$('msg').textContent=s;

/* ---------- datos ---------- */
// Cada actividad: id, ms (hora local), type, dist y up en metros, mv en segundos, xy = metros desde el centro de la ruta (sin coordenadas).
function size(a){if(a.xy.length>3){let x=0,y=0;for(let i=0;i<a.xy.length;i+=2){x=Math.max(x,Math.abs(a.xy[i]));y=Math.max(y,Math.abs(a.xy[i+1]))}
  if(x+y>10)a.tr={xy:a.xy,w:2*x,h:2*y}}return a}
function decode(s){const o=[];let i=0,la=0,lo=0;const g=()=>{let v=0,k=0,b;do{b=s.charCodeAt(i++)-63;v|=(b&31)<<k;k+=5}while(b>31);return v&1?~(v>>1):v>>1};
  while(i<s.length){la+=g();lo+=g();o.push([la/1e5,lo/1e5])}return o}
function fromStrava(x){const s=x.summary||{},p=decode(x.reduced_polyline||''),xy=[];
  if(p.length>1){const k=Math.cos(p[0][0]*Math.PI/180)*111320,q=p.map(c=>[(c[1]-p[0][1])*k,(p[0][0]-c[0])*111320]);
    const mid=n=>(Math.min(...q.map(c=>c[n]))+Math.max(...q.map(c=>c[n])))/2,cx=mid(0),cy=mid(1);q.forEach(c=>xy.push(Math.round(c[0]-cx),Math.round(c[1]-cy)))}
  return{id:String(x.id),ms:Date.parse(x.start_local.slice(0,19)+'Z'),type:x.sport_type,dist:s.distance||0,mv:s.moving_time||0,up:s.elevation_gain||0,xy}}
const WHY={server_not_connected:'Strava no está conectado en tu cuenta de Claude. Conéctalo en los ajustes de conectores.',needs_reauth:'La sesión de Strava ha caducado. Vuelve a conectarlo en los ajustes de conectores.',rate_limited:'Strava pide esperar un poco. Prueba dentro de unos minutos.',consent_required:'Hace falta tu permiso para leer Strava. Pulsa otra vez y acéptalo.',approval_required:'Hace falta tu permiso para leer Strava. Pulsa otra vez y acéptalo.'};
async function sync(){
  say('Consultando Strava…');const mcp=window.claude?.use?await window.claude.use('mcp'):null;
  if(!mcp)throw Error('Desde aquí no se puede consultar Strava. Abre Fondo en claude.ai.');
  const from=new Date(Math.max(...all.map(a=>a.ms))-7*864e5).toISOString().slice(0,19),got=[];let after;
  try{do{const input={first:50,include_polyline:true,range_start:from,ordering:'StartDateLocalAsc'};if(after)input.after=after;
      const res=await mcp.callTool('Strava','list_activities',input);let d=res.payload;if(typeof d==='string')d=JSON.parse(d);
      if(!Array.isArray(d?.activities))throw Error('Strava ha devuelto una respuesta que no entiendo. Inténtalo más tarde.');
      got.push(...d.activities);after=d.has_next_page?d.end_cursor:null}while(after)}
  catch(e){throw Error(WHY[e.code]||(e.code?'No se ha podido leer Strava. Inténtalo otra vez.':e.message))}
  const m=new Map(all.map(a=>[a.id,a])),n=m.size;got.forEach(x=>m.set(String(x.id),size(fromStrava(x))));
  all=[...m.values()].sort((a,b)=>a.ms-b.ms);fill();build();t=0;await idb('readwrite',s=>s.put(all.map(({id,ms,type,dist,mv,up,xy})=>({id,ms,type,dist,mv,up,xy})),'strava'));
  say(m.size>n?m.size-n===1?'Añadida 1 actividad nueva.':`Añadidas ${m.size-n} actividades nuevas.`:'Ya estaba todo al día.');
}
const idb=(mode,fn)=>new Promise(r=>{try{const o=indexedDB.open('rutas',1);o.onupgradeneeded=()=>o.result.createObjectStore('d');o.onerror=()=>r();
  o.onsuccess=()=>{const x=o.result.transaction('d',mode),q=fn(x.objectStore('d'));x.oncomplete=()=>r(q.result);x.onerror=()=>r()}}catch(e){r()}});

/* ---------- línea de tiempo ---------- */
const fam=t=>/Run$/.test(t)?'run':/Ride$/.test(t)?'ride':t;
function unique(l){const o=[];for(const a of l){const j=o.findIndex(b=>{if(Math.abs(a.ms-b.ms)>432e5||fam(a.type)!==fam(b.type))return false;const[p,q]=a.ms<b.ms?[a,b]:[b,a];return q.ms-p.ms<6e5||p.ms+p.mv*1000-q.ms>3e5});
  if(j<0)o.push(a);else if(a.dist>o[j].dist||(a.dist===o[j].dist&&a.mv>o[j].mv))o[j]=a}return o.sort((a,b)=>a.ms-b.ms)}
const opt=(el,v,cur)=>{el.replaceChildren(...v.map(([a,b])=>new Option(b,a)));if(v.some(x=>x[0]===cur))el.value=cur};
function fill(){const y=[...new Set(all.map(a=>new Date(a.ms).getUTCFullYear()))].sort((a,b)=>b-a);
  opt($('year'),[...y.map(v=>[''+v,''+v]),['','Todos los años']],y.map(String).includes($('year').value)?$('year').value:''+y[0]);
  const c={};unique(all).forEach(a=>c[a.type]=(c[a.type]||0)+1);
  opt($('sport'),[['','Todos'],...Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([k,n])=>[k,`${NAMES[k]||k} (${n})`])],$('sport').value);}
function build(){
  const y=$('year').value,s=$('sport').value;D=+$('dur').value;
  list=unique(all).filter(a=>(!y||new Date(a.ms).getUTCFullYear()==y)&&(!s||a.type===s));
  const r=list.filter(a=>a.tr),mx=Math.max(1,...r.map(a=>a.dist));best=r.reduce((m,a)=>!m||a.dist>m.dist?a:m,null);
  const big=Math.max(1,...r.map(a=>Math.max(a.tr.w/900,a.tr.h/720))),pw=+$('size').value;
  let acc=0,c={d:0,m:0,u:0,n:0};starts=[];
  list.forEach(a=>{const w=a.tr?1+5*(a.dist/mx)**2:.15;starts.push(acc);a.w=w;acc+=w;a.pre={...c};c.d+=a.dist;c.m+=a.mv;c.u+=a.up;c.n++;
    if(a.tr){const q=Math.max(a.tr.w/900,a.tr.h/720);a.k=(q/big)**pw/q}});
  list.forEach((a,i)=>{a.s=starts[i]/acc*D;a.e=(starts[i]+a.w)/acc*D});tot=c;C=TONES[$('tone').value];globe=$('look').value==='globe';if(globe)wrap(r,pw);wipeLayer();
  const f=x=>Math.round(x).toLocaleString('es-ES',{useGrouping:'always'}),l=all[all.length-1];
  $('sum').textContent=`${f(c.n)} actividades, ${f(c.d/1000)} km y ${f(c.m/3600)} horas, con ${r.length} rutas GPS. Datos de Strava hasta el ${new Date(l.ms).toLocaleDateString('es-ES',{day:'numeric',month:'long',timeZone:'UTC'})}.`;
}
function wipeLayer(){lx.clearRect(0,0,W,H);drawn=0}
const total=()=>D+OUT;
function path(c,a,p=1){const v=a.tr.xy,n=v.length/2,m=Math.max(1,(n-1)*p),f=Math.floor(m),X=i=>540+v[2*i]*a.k,Y=i=>862+v[2*i+1]*a.k;
  c.beginPath();c.moveTo(X(0),Y(0));for(let i=1;i<=f;i++)c.lineTo(X(i),Y(i));
  if(f<n-1){const r=m-f;c.lineTo(X(f)+(X(f+1)-X(f))*r,Y(f)+(Y(f+1)-Y(f))*r)}}
// Quita el temblor del GPS menor de `min` px y suaviza las esquinas.
function curve(v,k,min){const o=[];for(let i=0;i<v.length;i+=2){const x=v[i]*k,y=v[i+1]*k,l=o[o.length-1];if(!l||Math.hypot(x-l[0],y-l[1])>min||i===v.length-2)o.push([x,y])}
  const s=[o[0]];for(let i=1;i<o.length-1;i++){const[A,B,D]=[o[i-1],o[i],o[i+1]];for(const t of[.25,.5,.75]){const u=1-t,f=n=>u*u*(A[n]+B[n])/2+2*u*t*B[n]+t*t*(B[n]+D[n])/2;s.push([f(0),f(1)])}}
  s.push(o[o.length-1]);return s}
function smooth(a,p){if(!a.sm||a.sk!==a.k){a.sm=curve(a.tr.xy,a.k,7).map(q=>[q[0]+540,q[1]+862]);a.sk=a.k}
  const s=a.sm,n=s.length-1,m=n*p,f=Math.floor(m);ctx.beginPath();ctx.moveTo(...s[0]);for(let i=1;i<=f;i++)ctx.lineTo(...s[i]);
  if(f<n)ctx.lineTo(s[f][0]+(s[f+1][0]-s[f][0])*(m-f),s[f][1]+(s[f+1][1]-s[f][1])*(m-f))}

/* ---------- globo ---------- */
// Cada ruta se pega a la esfera en el punto que mira al espectador cuando le toca dibujarse.
const spin=T=>TURNS*2*Math.PI*T/D;
function wrap(r,pw){const mx=Math.max(1,...r.map(a=>Math.max(a.tr.w,a.tr.h))),top=r.length>120?.72:.8;
  r.forEach((a,i)=>{const dim=Math.max(a.tr.w,a.tr.h),k=top*(dim/mx)**pw/(dim/2);
    a.lon=-spin((a.s+a.e)/2);a.lat=Math.asin(((i*.618034+.5)%1*2-1)*.86);
    const sl=Math.sin(a.lon),cl=Math.cos(a.lon),sp=Math.sin(a.lat),cp=Math.cos(a.lat),q=curve(a.tr.xy,k*RAD,5),g=a.g=new Float32Array(q.length*3);
    q.forEach(([x,y],j)=>{x/=RAD;y/=-RAD;const th=Math.hypot(x,y),S=th?Math.sin(th)/th:1,c=Math.cos(th),e=x*S,n=y*S;
      g[3*j]=c*cp*sl+e*cl-n*sp*sl;g[3*j+1]=c*sp+n*cp;g[3*j+2]=c*cp*cl-e*sl-n*sp*cl})})}
const glide=(a,b,va,vb,T,t)=>{const u=t/T,u2=u*u,u3=u2*u;return a*(2*u3-3*u2+1)+va*T*(u3-2*u2+u)+b*(3*u2-2*u3)+vb*T*(u3-u2)};
const sway=T=>.2*Math.sin(T*.7);
function camera(T){let R=spin(Math.min(T,D)),X=sway(Math.min(T,D));
  if(T>D&&best){const v=spin(1),M=2,x=T-D,two=2*Math.PI;let to=-best.lon;to+=Math.ceil((R+v*M*.45-to)/two)*two;
    X=x<M?glide(X,best.lat,.14*Math.cos(D*.7),0,M,x):best.lat;R=x<M?glide(R,to-.12,v,.12,M,x):to-.12+.12*(x-M)}
  return[Math.sin(R),Math.cos(R),Math.sin(X),Math.cos(X)]}
function trace(a,[sr,cr,sx,cx],front,p=1){const g=a.g,n=g.length/3-1,m=n*p;let on=false,px,py,pz;ctx.beginPath();
  for(let i=0;i<=Math.ceil(m);i++){let x=g[3*i],y=g[3*i+1],z=g[3*i+2];if(i>m){const f=m-i+1,j=3*(i-1);x=g[j]+(x-g[j])*f;y=g[j+1]+(y-g[j+1])*f;z=g[j+2]+(z-g[j+2])*f}
    const X=540+(x*cr+z*sr)*RAD,z1=z*cr-x*sr,Y=862-(y*cx-z1*sx)*RAD,Z=y*sx+z1*cx;
    if(front===Z>=0){if(!on)i?(ctx.moveTo(px,py),ctx.lineTo(X,Y)):ctx.moveTo(X,Y);else ctx.lineTo(X,Y);on=true}else on=false;px=X;py=Y}}
function drawGlobe(T,i){const cam=camera(T),n=list.filter(a=>a.tr).length,light=C===TONES.light;
  ctx.save();ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle=C.ink;
  ctx.globalAlpha=Math.max(.05,.17-n/2200);ctx.lineWidth=1.5;for(let j=0;j<i;j++)if(list[j].tr){trace(list[j],cam,false);ctx.stroke()}
  ctx.globalAlpha=Math.max(.45,(light?1:.85)-n/650);ctx.lineWidth=Math.max(1.8,3.2-n/160);for(let j=0;j<i;j++)if(list[j].tr){trace(list[j],cam,true);ctx.stroke()}
  ctx.strokeStyle=C.hot;
  const lit=(a,p,w,al)=>{ctx.globalAlpha=al*.22;ctx.lineWidth=w*.6;trace(a,cam,false,p);ctx.stroke();trace(a,cam,true,p);ctx.globalAlpha=al*C.glow;ctx.lineWidth=w*2.6;ctx.stroke();
    ctx.globalAlpha=al;ctx.shadowColor=C.hot;ctx.shadowBlur=w*2;ctx.lineWidth=w;ctx.stroke();ctx.shadowBlur=0};
  const cur=list[i];
  if(cur){for(let j=i-1;j>=0&&T-list[j].e<.3;j--)if(list[j].tr)lit(list[j],1,4,(1-(T-list[j].e)/.3)**2*.7);
    if(cur.tr)lit(cur,cur.e-cur.s>.12?Math.min(1,(T-cur.s)/(cur.e-cur.s)/.75):1,6,1)}
  else if(best)lit(best,ease(Math.min(1,Math.max(.001,(T-D-.5)/1.5))),8,1);
  ctx.restore()}
function hot(a,p,w,al){ctx.save();ctx.globalAlpha=al;ctx.strokeStyle=C.hot;ctx.lineJoin=ctx.lineCap='round';smooth(a,p);
  ctx.shadowColor=C.hot;ctx.shadowBlur=w*1.6;ctx.lineWidth=w;ctx.stroke();ctx.shadowBlur=0;ctx.globalAlpha=al*C.glow;ctx.lineWidth=w*2.1;ctx.stroke();ctx.restore()}
const ease=x=>x<.5?4*x*x*x:1-(-2*x+2)**3/2;
function frame(T){
  const es=$('lang').value==='es',loc=es?'es-ES':'en-US',N=x=>Math.round(x).toLocaleString(loc,{useGrouping:'always'});
  ctx.fillStyle=C.bg;ctx.fillRect(0,0,W,H);
  let i=T>=D?list.length:list.findIndex(a=>a.e>T);if(i<0)i=list.length;
  if(globe)drawGlobe(T,i);else{
  if(i<drawn)wipeLayer();
  lx.strokeStyle=C.ink;lx.lineWidth=1.8;lx.lineJoin='round';lx.globalAlpha=Math.max(.1,.4-list.filter(a=>a.tr).length/1200);
  for(;drawn<i;drawn++)if(list[drawn].tr){path(lx,list[drawn]);lx.stroke()}
  ctx.drawImage(layer,0,0)}
  let cur=list[i],s=tot,lab=best;
  if(cur){const p=Math.min(1,(T-cur.s)/(cur.e-cur.s));s={d:cur.pre.d+cur.dist*p,m:cur.pre.m+cur.mv*p,u:cur.pre.u+cur.up*p,n:cur.pre.n+1};lab=cur;
    if(!globe)for(let j=i-1;j>=0&&T-list[j].e<.24;j--)if(list[j].tr)hot(list[j],1,5,(1-(T-list[j].e)/.24)**2*.6);
    if(!globe&&cur.tr)hot(cur,cur.e-cur.s>.12?Math.min(1,p/.75):1,8,1)}
  else if(best&&!globe)hot(best,ease(Math.min(1,Math.max(.001,(T-D)/1.5))),13,1);
  ctx.textBaseline='alphabetic';ctx.fillStyle=C.ink;ctx.font='31px Dato';ctx.textAlign='left';
  const y=$('year').value,ys=list.length?[new Date(list[0].ms).getUTCFullYear(),new Date(list[list.length-1].ms).getUTCFullYear()]:[''];
  ctx.fillText(y||(ys[0]===ys[1]?''+ys[0]:ys.join('-')),112,394);
  if(lab){const d=new Date(lab.ms),mo=d.toLocaleDateString(loc,{month:'short',timeZone:'UTC'}).replace('.','').toUpperCase();
    ctx.fillStyle=C.hot;ctx.textAlign='right';ctx.fillText(`${es?d.getUTCDate()+' '+mo:mo+' '+d.getUTCDate()}, ${(lab.dist/1000).toLocaleString(loc,{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false})} KM`,969,394)}
  ctx.fillStyle=C.ink;ctx.textAlign='left';
  const big=N(s.d/1000);ctx.font='194px Cifra';const bw=ctx.measureText(big).width;ctx.font='52px Cifra';const kw=ctx.measureText('KM').width;
  const sx=Math.min(1.14,(857-kw-26)/bw);ctx.save();ctx.translate(108,1486);ctx.scale(sx,Math.min(1,sx));ctx.font='194px Cifra';ctx.fillText(big,0,0);ctx.strokeStyle=C.ink;ctx.lineWidth=5;ctx.lineJoin='miter';ctx.miterLimit=2;ctx.strokeText(big,0,0);ctx.restore();
  ctx.font='52px Cifra';ctx.fillText('KM',108+bw*sx+24,1486);
  ctx.font='26px Dato';ctx.fillText(`${N(s.n)} ${/Run$/.test($('sport').value)?(es?'CARRERAS':'RUNS'):es?'ACTIVIDADES':'ACTIVITIES'}`,112,1558);ctx.textAlign='center';ctx.fillText(`${N(s.m/3600)} ${es?'HORAS':'HOURS'}`,540,1558);ctx.textAlign='right';ctx.fillText(`+${N(s.u)} M`,969,1558);
}
const seen=()=>!$('root').hidden;
function loop(now){const dt=Math.min(.1,(now-last)/1000);last=now;
  if(!busy&&seen()){if(playing){t+=dt;if(t>total())t=0;$('seek').value=t/total()*1000}frame(t)}requestAnimationFrame(loop)}

/* ---------- exportar ---------- */
let dl=null;const ready=(async()=>{try{dl=window.claude?.use?await window.claude.use('downloads'):null}catch(e){}})();
async function save(blob,filename){
  if(window.claude?.use){await ready;if(!dl)throw Error('Aquí no se pueden guardar archivos. Abre esta página en claude.ai desde un navegador.');
    try{await dl.save({filename,data:blob});return true}catch(e){if(e.code==='declined')return false;throw Error(e.code==='host_unavailable'?'Esta app no puede guardar archivos. Abre la página en un navegador.':'No se ha podido guardar el archivo. Inténtalo otra vez.')}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);return true}
const lib=()=>window.Mp4Muxer?Promise.resolve():new Promise((r,j)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.js';s.onload=r;s.onerror=()=>j(Error('No se ha podido cargar el codificador de vídeo. Revisa la conexión.'));document.head.append(s)});
let made=null;const key=()=>[$('look').value,$('tone').value,$('year').value,$('sport').value,$('dur').value,$('lang').value,$('size').value,all.length,tot.d].join();
const fname=x=>`mi-ano-en-rutas-${$('year').value||'todo'}.${x}`;
async function video(){
  if(!window.VideoEncoder)throw Error('Este navegador no sabe crear vídeo. Usa una versión reciente de Chrome, Edge o Safari.');
  await lib();const base={width:W,height:H,bitrate:12e6,framerate:FPS};let conf,kind;
  for(const[c,k]of[['avc1.640028','avc'],['avc1.4d0028','avc'],['avc1.640032','avc'],['vp09.00.40.08','vp9']]){const r=await VideoEncoder.isConfigSupported({...base,codec:c}).catch(()=>null);if(r?.supported){conf={...base,codec:c};kind=k;break}}
  if(!conf)throw Error('Este navegador no puede crear vídeo a 1080 × 1920. Prueba con Chrome en un ordenador.');
  const target=new Mp4Muxer.ArrayBufferTarget(),mux=new Mp4Muxer.Muxer({target,video:{codec:kind,width:W,height:H,frameRate:FPS},fastStart:'in-memory'});let err=null;
  const enc=new VideoEncoder({output:(c,m)=>mux.addVideoChunk(c,m),error:e=>err=e});enc.configure(conf);
  const n=Math.round(total()*FPS);
  for(let i=0;i<n;i++){if(err)throw Error('El vídeo ha fallado a medias. Inténtalo otra vez.');frame(i/FPS);
    const f=new VideoFrame(cv,{timestamp:Math.round(i*1e6/FPS),duration:Math.round(1e6/FPS)});enc.encode(f,{keyFrame:i%60===0});f.close();
    if(i%5===0){$('pg').value=i/n;say(`Creando el vídeo, ${Math.round(i/n*100)} %`);await new Promise(r=>setTimeout(r))}
    while(enc.encodeQueueSize>6&&!err)await new Promise(r=>setTimeout(r,8))}
  await enc.flush();mux.finalize();return new Blob([target.buffer],{type:'video/mp4'});
}
async function job(fn){if(busy)return;if(!list.length&&fn!==sync)return say('No hay actividades con esos ajustes.');busy=true;$('mp4').disabled=$('png').disabled=$('sync').disabled=true;
  try{await fn()}catch(e){say(e.message||'Algo ha fallado. Inténtalo otra vez.')}
  $('pg').hidden=true;$('mp4').disabled=$('png').disabled=$('sync').disabled=false;busy=false}
$('mp4').onclick=()=>job(async()=>{if(made?.k!==key()){$('pg').hidden=false;const k=key();made={k,b:await video()}}
  say(await save(made.b,fname('mp4'))?'Vídeo listo. Añade la música al publicarlo en Instagram.':'Vídeo listo. Pulsa otra vez para guardarlo.')});
$('png').onclick=()=>job(async()=>{frame(total());const b=await new Promise(r=>cv.toBlob(r,'image/png'));say(await save(b,fname('png'))?'Imagen lista.':'No se ha guardado la imagen.')});

$('sync').onclick=()=>job(sync);

/* ---------- controles ---------- */
const toggle=v=>{playing=v;$('play').textContent=v?'Pausar':'Reproducir'};
$('play').onclick=cv.onclick=()=>toggle(!playing);
$('seek').oninput=e=>{toggle(false);t=e.target.value/1000*total()};
const SET=['look','tone','year','sport','dur','lang','size'];
for(const i of SET)$(i).onchange=()=>{if(busy)return;build();t=Math.min(t,total());try{localStorage.setItem('rutas-'+i,$(i).value)}catch(e){}say(list.length?'':'No hay actividades con esos ajustes.')};
async function start(){
  try{all=await(await fetch('rutas.json')).json()}catch(e){}
  const old=await idb('readonly',s=>s.get('strava'));if(old?.length&&(!all.length||old[old.length-1].ms>all[all.length-1].ms))all=old;
  if(!all.length){$('sum').textContent='No se han podido cargar tus actividades. Recarga la página.';return}
  all.forEach(size);
  fill();for(const i of SET)try{const v=localStorage.getItem('rutas-'+i);if(v!==null&&[...$(i).options].some(o=>o.value===v))$(i).value=v}catch(e){}
  build();await Promise.all([document.fonts.load('194px Cifra','0'),document.fonts.load('31px Dato','0')]).catch(()=>{});
  if(matchMedia('(prefers-reduced-motion:reduce)').matches){toggle(false);t=total();$('seek').value=1000}
  requestAnimationFrame(n=>{last=n;loop(n)});
  if(window.claude?.use)job(sync);   // al abrir la sección se añade lo último de Strava
}
self.MiAnio={open(){if(!this.on){this.on=true;start()}}};
})();
