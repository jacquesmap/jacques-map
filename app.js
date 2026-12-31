import * as T from './lib/three.module.min.js';
import {MapControls} from './lib/MapControls.js';
import {Line2} from './lib/Line2.js';
import {LineGeometry} from './lib/LineGeometry.js';
import {LineMaterial} from './lib/LineMaterial.js';

const $=i=>document.getElementById(i);
const bar=(p,m)=>{$('bar').firstChild.style.width=p+'%';if(m)$('msg').textContent=m};
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
// page d'une ancienne version avec ce code-ci : on recharge pour que tout concorde
if(!$('offb')&&!sessionStorage.jmr){sessionStorage.jmr=1;location.reload()}
try{await start()}catch(e){console.error(e);bar(0,'La carte 3D ne s’ouvre pas. Recharge la page.')}

async function start(){
bar(15);
const need=async f=>{const r=await fetch('fond1/'+f);if(!r.ok)throw Error(f);return r};
const [M,raw]=await Promise.all([need('relief2.json').then(r=>r.json()),need('relief2.bin').then(r=>r.arrayBuffer())]);
bar(45,'On déneige le stationnement…');
const {nx:NX,nz:NZ,step:S,x0:X0,z0:Z0}=M,X1=X0+(NX-1)*S,Z1=Z0+(NZ-1)*S;

// ---------- relief ---------- (chaque altitude est prédite par ses voisines, on garde l'écart en décimètres)
const hgt=new Int16Array(NX*NZ),norm=new Uint8Array(NX*NZ*2);
{const big=new Int16Array(raw,0,M.esc),sm=new Int8Array(raw,M.esc*2),q=new Int32Array(NX*NZ);let e=0;
 for(let i=0,r=0;r<NZ;r++)for(let c=0;c<NX;c++,i++){const d=sm[i];q[i]=(d===-128?big[e++]:d)+(r&&c?q[i-1]+q[i-NX]-q[i-NX-1]:c?q[i-1]:r?q[i-NX]:0);hgt[i]=q[i]}}
const cl=(v,a,b)=>v<a?a:v>b?b:v;
const gE=(r,c)=>{const w=c?c-1:0,e=c<NX-1?c+1:c;return(hgt[r*NX+e]-hgt[r*NX+w])/((e-w)*S*10)},gN=(r,c)=>{const n=r?r-1:0,s=r<NZ-1?r+1:r;return(hgt[n*NX+c]-hgt[s*NX+c])/((s-n)*S*10)};
for(let i=0,r=0;r<NZ;r++)for(let c=0;c<NX;c++,i+=2){const x=gE(r,c),y=gN(r,c),l=1/Math.sqrt(x*x+y*y+1);norm[i]=(-x*l*.5+.5)*255;norm[i+1]=(-y*l*.5+.5)*255}
const bil=(f,x,z)=>{const c=cl((x-X0)/S,0,NX-1.001),r=cl((z-Z0)/S,0,NZ-1.001),i=c|0,j=r|0,u=c-i,v=r-j;return(f(j,i)*(1-u)+f(j,i+1)*u)*(1-v)+(f(j+1,i)*(1-u)+f(j+1,i+1)*u)*v};
const hN=(r,c)=>hgt[r*NX+c]/10,hAt=(x,z)=>bil(hN,x,z);
const poly=(c,u,v)=>c[0]*u+c[1]*v+c[2]*u*u+c[3]*u*v+c[4]*v*v+c[5]*u*u*v+c[6]*u*v*v+c[7]*u*u*u+c[8]*v*v*v;
const toXZ=(lat,lon)=>{const u=lon-M.lon,v=lat-M.lat;return[poly(M.fx,u,v),-poly(M.fy,u,v)]};
const toLL=(x,z)=>{let la=0,lo=0,a=x,b=z;for(let i=0;i<3;i++){const u=a/1e4,v=-b/1e4;la+=poly(M.iy,u,v);lo+=poly(M.ix,u,v);const q=toXZ(M.lat+la,M.lon+lo);a=x-q[0];b=z-q[1]}return[M.lat+la,M.lon+lo]};
const inside=(x,z)=>x>X0&&x<X1&&z>Z0&&z<Z1;
const DIR=['N','NE','E','SE','S','SO','O','NO'];
const terrain=(x,z)=>{const e=bil(gE,x,z),n=bil(gN,x,z),s=Math.atan(Math.hypot(e,n))*180/Math.PI,a=(Math.atan2(-e,-n)*180/Math.PI+360)%360;return{alt:hAt(x,z),slope:s,dir:s<3?'plat':DIR[Math.round(a/45)%8]}};

// ---------- scène ----------
T.ColorManagement.enabled=false;
const cv=$('c'),R=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
R.setPixelRatio(Math.min(devicePixelRatio,2));R.outputColorSpace=T.LinearSRGBColorSpace;R.setClearColor(0xa9d8ef);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(45,1,15,130000);
const nt=new T.DataTexture(norm,NX,NZ,T.RGFormat);nt.minFilter=nt.magFilter=T.LinearFilter;nt.needsUpdate=true;
bar(60,'On cire les skis…');
const tex={},load=n=>tex[n]??=new T.TextureLoader().loadAsync('fond1/'+n+'2.jpg').then(async t=>{await t.image.decode?.().catch(()=>{});t.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());t.colorSpace=T.NoColorSpace;return t}).catch(e=>{delete tex[n];throw e});
const BG=['hiver','ete','topo'];let bg=BG.includes(store.get('jm-bg'))?store.get('jm-bg'):'hiver';
const sat=await load(bg==='hiver'?'hiver':'ete');
bar(85,'On cire les skis…');
const U={sat:{value:sat},nt:{value:nt},G:{value:new T.Vector4(X0,Z0,NX,NZ)},mode:{value:0},cont:{value:1},ov:{value:0}};
const blank=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);blank.needsUpdate=true;
const mkMat=(x,z)=>new T.ShaderMaterial({uniforms:{...U,det:{value:blank},has:{value:0},D:{value:new T.Vector2(x,z)}},side:T.DoubleSide,vertexShader:`attribute vec3 g;attribute float h;varying vec3 p;varying float d;void main(){p=vec3(modelMatrix[3].x+g.x,h*.1,modelMatrix[3].z+g.y);vec4 m=viewMatrix*vec4(p.x,p.y-g.z,p.z,1.);d=-m.z;gl_Position=projectionMatrix*m;}`,
fragmentShader:`uniform sampler2D sat,nt,det;uniform vec4 G;uniform vec2 D;uniform float has,mode,cont,ov;varying vec3 p;varying float d;
float ln(float st,float w){float q=p.y/st;float g=max(fwidth(q),1e-5);return (1.-smoothstep(w-.5,w+.5,abs(fract(q-.5)-.5)/g))*(1.-smoothstep(.12,.3,g));}
vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);}
void main(){
 vec2 g=(p.xz-G.xy)/30.;vec2 uv=g/(G.zw-1.);uv.y=1.-uv.y;vec2 t=(g+.5)/G.zw;vec2 w=(p.xz-D)/9000.;
 vec2 q=texture2D(nt,t).xy*2.-1.;vec3 n=vec3(q,sqrt(max(1.-dot(q,q),.0001)));
 vec3 s=mix(texture2D(sat,uv).rgb,texture2D(det,vec2(w.x,1.-w.y)).rgb,has);
 float sun=dot(n,normalize(vec3(-.55,.6,.62)));
 vec3 c=s*(.80+.32*sun);
 if(mode<.5)c=s*(.86+.24*sun);
 if(mode>1.5){float f=smoothstep(.36,.2,dot(s,vec3(.33)));
  c=mix(vec3(.93,.90,.84),vec3(.76,.84,.64),max(f,smoothstep(1950.,1650.,p.y)*.75));c*=.62+.48*sun;}
 float sl=degrees(atan(length(n.xy),n.z));
 if(ov>.5&&ov<1.5){vec4 k=vec4(0.);
  if(sl>=45.)k=vec4(.16,.10,.30,.78);else if(sl>=40.)k=vec4(.48,.17,.65,.72);else if(sl>=35.)k=vec4(.87,.13,.13,.70);else if(sl>=30.)k=vec4(.97,.50,.08,.68);else if(sl>=25.)k=vec4(.99,.86,.16,.60);else if(sl>=10.)k=vec4(.18,.70,.36,.52);else k=vec4(.16,.55,.93,.52);
  c=mix(c,k.rgb*(.72+.4*sun),k.a);}
 if(ov>1.5&&sl>3.){float a=mod(floor(degrees(atan(n.x,n.y))/45.+.5)+8.,8.);
  vec3 k=a<.5?vec3(.15,.35,.85):a<1.5?vec3(.15,.68,.85):a<2.5?vec3(.2,.7,.35):a<3.5?vec3(.7,.8,.2):a<4.5?vec3(.98,.8,.15):a<5.5?vec3(.96,.5,.12):a<6.5?vec3(.86,.2,.2):vec3(.55,.25,.75);
  c=mix(c,k*(.72+.4*sun),.6);}
 vec3 lc=mode<.5?vec3(.08,.22,.42):mode<1.5?vec3(1.):vec3(.50,.27,.10);
 float kc=mode>1.5?1.5:cont;
 c=mix(c,lc,ln(20.,.6)*.24*kc);c=mix(c,lc,ln(100.,1.)*.5*kc);
 if(p.y<300.)c=vec3(.07,.15,.23);
 c=mix(c,vec3(.663,.847,.937),smoothstep(40000.,150000.,d)*.75);
 gl_FragColor=vec4(c,1.);}`});
// Morceaux de 3 km : la même grille sert à tous, plus grossière au loin. Une jupe cache les joints entre deux finesses.
const K=100,LV=[],chunks=[],tiles=[];
{const w=K+1,g=[],ix=[];for(let j=0;j<w;j++)for(let i=0;i<w;i++)g.push(i*S,j*S,0);
 const side=[k=>k,k=>k*w+K,k=>K*w+K-k,k=>(K-k)*w];for(const f of side)for(let k=0;k<w;k++){const q=f(k)*3;g.push(g[q],g[q+1],60)}
 for(const st of[1,2,4]){const a=ix.length;for(let j=0;j<K;j+=st)for(let i=0;i<K;i+=st){const q=j*w+i,r=q+st*w;ix.push(q,r,q+st,q+st,r,r+st)}
  side.forEach((f,s)=>{for(let k=0;k<K;k+=st){const q=f(k),r=f(k+st),o=w*w+s*w+k;ix.push(q,r,o,o,r,o+st)}});LV.push([a,ix.length-a])}
 const ga=new T.BufferAttribute(new Float32Array(g),3),ia=new T.BufferAttribute(new Uint16Array(ix),1),vn=w*w+4*w,T3=9000;
 for(let r=0;r<(Z1-Z0)/T3;r++)for(let c=0;c<(X1-X0)/T3;c++)tiles.push({c,r,x:X0+c*T3,z:Z0+r*T3,m:mkMat(X0+c*T3,Z0+r*T3),on:'',bad:0});
 for(let a=0;a<NZ-1;a+=K)for(let b=0;b<NX-1;b+=K){const h=new Int16Array(vn);let lo=1e9,hi=0;for(let j=0;j<w;j++)for(let i=0;i<w;i++){const y=h[j*w+i]=hgt[(a+j)*NX+b+i];if(y<lo)lo=y;if(y>hi)hi=y}
  side.forEach((f,s)=>{for(let k=0;k<w;k++)h[w*w+s*w+k]=h[f(k)]});
  const q=new T.BufferGeometry();q.setAttribute('g',ga);q.setAttribute('h',new T.BufferAttribute(h,1));q.setIndex(ia);lo/=10;hi/=10;const cy=(lo+hi)/2,half=K*S/2;q.boundingSphere=new T.Sphere(new T.Vector3(half,cy,half),Math.hypot(half,half,(hi-lo)/2+60));
  const x=X0+b*S,z=Z0+a*S,m=new T.Mesh(q,tiles[(a/300|0)*((X1-X0)/T3)+(b/300|0)].m);m.position.set(x,0,z);m.updateMatrixWorld();m.matrixAutoUpdate=false;scene.add(m);chunks.push({q,x:x+half,y:cy,z:z+half})}}
{ // socle
  const p=[],e=[];for(let i=0;i<NX;i++)e.push([i,0]);for(let i=0;i<NZ;i++)e.push([NX-1,i]);for(let i=NX-1;i>=0;i--)e.push([i,NZ-1]);for(let i=NZ-1;i>=0;i--)e.push([0,i]);
  for(let i=0;i<e.length-1;i++){const f=q=>[X0+q[0]*S,hgt[q[1]*NX+q[0]]/10-1,Z0+q[1]*S],a=f(e[i]),b=f(e[i+1]);p.push(...a,a[0],0,a[2],...b,...b,a[0],0,a[2],b[0],0,b[2])}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));scene.add(new T.Mesh(g,new T.MeshBasicMaterial({color:0x1d3a52,side:T.DoubleSide})));
}
// images fines : seulement autour de l'endroit regardé, une à la fois, pour ménager la mémoire du téléphone
let busy=false;const freeT=t=>{const o=t.m.uniforms;if(t.on){o.has.value=0;o.det.value.dispose();o.det.value=blank;t.on=''}};
const gap=(t,o)=>Math.hypot(Math.max(t.x-o.x,0,o.x-t.x-9000),Math.max(t.z-o.z,0,o.z-t.z-9000));
function detail(){const k=bg==='hiver'?'h':'e',o=C.target,far=cam.position.distanceTo(o)>26000;for(const t of tiles)if(t.on&&(t.on!==k||gap(t,o)>13000))freeT(t);
  if(busy||far)return;const now=performance.now(),n=tiles.filter(t=>!t.on&&now>t.bad&&gap(t,o)<9000).sort((a,b)=>gap(a,o)-gap(b,o))[0];if(!n)return;busy=true;
  new T.TextureLoader().loadAsync(`fond1/${k}-${n.c-3}-${n.r}.jpg`).then(async t=>{await t.image.decode?.().catch(()=>{});if(k!==(bg==='hiver'?'h':'e')){t.dispose();return}t.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());t.colorSpace=T.NoColorSpace;const u=n.m.uniforms;u.det.value=t;u.has.value=1;n.on=k}).catch(()=>{n.bad=performance.now()+8000;setTimeout(()=>dirty=true,8100)}).finally(()=>{busy=false;dirty=true})}
const lod=()=>{const c=cam.position;for(const k of chunks){const d=Math.hypot(k.x-c.x,k.y-c.y,k.z-c.z),l=LV[d<9000?0:d<24000?1:2];k.q.setDrawRange(l[0],l[1])}};
// Hébergée seule (hors de la page Claude) : GPS, boussole et hors ligne. Les données perso restent alors sur le téléphone.
const solo=self===top;
const trip=solo?store.get('jm-trip',null):(await import('./sortie.js')).default;
// ---------- points ----------
const base=trip?.base??[];
// noms changés pour ce qui vient de la sortie (points rouges, lignes, trace GPX)
const names=store.get('jm-names',{}),rename=(id,n)=>{if(n)names[id]=n;else delete names[id];return store.set('jm-names',names)};for(const p of base)p.name=names[p.id]??p.name;
// couleurs choisies, par point ou par ligne (une run garde la sienne avec elle)
const cols=store.get('jm-cols',{}),recol=(id,c)=>{const was=cols[id];cols[id]=c;if(store.set('jm-cols',cols))return true;if(was)cols[id]=was;else delete cols[id];return false};
const COL=[['#ff7a00','Orange'],['#e2362b','Rouge'],['#ff2f86','Rose'],['#8a2be2','Mauve'],['#1668e3','Bleu'],['#0097c4','Turquoise'],['#00a878','Vert'],['#ffc400','Jaune'],['#12263a','Noir'],['#ffffff','Blanc']];
const ink=c=>{const[r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return r*.3+g*.59+b*.11>150?'#12263a':'#fff'};
function swatch(box,now,pick,list=COL){box.textContent='';for(const[c,n]of list){const b=document.createElement('button');b.type='button';b.style.background=c;b.setAttribute('aria-label',n);b.ariaPressed=String(c===now);b.onclick=()=>{if(pick(c)===false)return;for(const k of box.children)k.ariaPressed=String(k===b)};box.append(b)}}
let mine=store.get('jm-pts',[]),db=null,sel=null;
let gone=store.get('jm-hide',[]);const all=()=>[...base.filter(p=>!gone.includes(p.id)),...mine];
const pins=new Map();let undo=store.get('jm-undo',[]),fresh=0;
const lay={cont:1,ski:1,skidoo:1,pts:1,noms:1,...store.get('jm-lay',{})};
function draw(){
  const ids=new Set(all().map(p=>p.id));if(sel&&!sel.id)ids.add('_');
  for(const [i,e] of pins)if(!ids.has(i)){e.el.remove();pins.delete(i)}
  for(const p of[...all(),...(sel&&!sel.id?[{...sel,id:'_',name:'Ici'}]:[])]){
    let e=pins.get(p.id);if(!e){const el=document.createElement('button');el.append(document.createElement('i'));$('pins').append(el);e={el};pins.set(p.id,e);el.onclick=()=>e.p.id!=='_'&&open({...e.p})}
    e.p=p;const[x,z]=toXZ(p.lat,p.lon);e.v=new T.Vector3(x,hAt(x,z),z);e.el.hidden=!lay.pts&&p.id!=='_';
    e.el.className='pin'+(p.k?' k':'')+(sel&&(sel.id===p.id||p.id==='_')?' sel':'');e.el.firstChild.textContent=p.name;const c=cols[p.id];e.el.classList.toggle('col',!!c);if(c){e.el.style.setProperty('--c',c);e.el.style.setProperty('--t',ink(c))}
  }
  const ul=$('items');ul.textContent='';
  for(const p of all()){const li=document.createElement('li'),b=document.createElement('button'),s=document.createElement('small'),[x,z]=toXZ(p.lat,p.lon);
    b.textContent=p.name;s.textContent=Math.round(hAt(x,z)).toLocaleString('fr-CA')+' m · '+p.lat.toFixed(4)+', '+p.lon.toFixed(4)+(shots.get(p.id)?' · '+shots.get(p.id)+(shots.get(p.id)>1?' photos':' photo'):'');b.append(s);b.onclick=()=>{open({...p});fly(x,z)};li.append(b);
    const m=document.createElement('button'),d=document.createElement('button');m.textContent='Modifier';m.setAttribute('aria-label','Modifier '+p.name);m.onclick=()=>{open({...p});fly(x,z);$('pname').focus();$('pname').select()};arm(d,()=>p.id,p.name);li.append(m,d);
    ul.append(li)}
  dirty=true;
}
const keep=()=>store.set('jm-pts',mine);
const push=async p=>{if(!db)return;try{await db.doc('points/'+p.id).set({name:p.name,lat:p.lat,lon:p.lon,at:p.at});p.sent=1;keep()}catch(e){console.warn('sync',e);$('sync').textContent='Points gardés sur ce téléphone. La copie en ligne n’a pas marché.'}};
// deux touches pour supprimer, pour éviter les accidents
function arm(d,id,name,act=remove){let t=0;const rest=()=>{clearTimeout(t);t=0;d.textContent='Supprimer'};rest();d.style.color='#b3221a';if(name)d.setAttribute('aria-label','Supprimer '+name);
  d.onclick=()=>{if(!t){d.textContent='Sûr ?';t=setTimeout(rest,3000);return}rest();act(id())};return rest}
// ---------- base du téléphone : runs et photos ----------
const idb=solo?new Promise((ok,no)=>{const r=indexedDB.open('jacques-map',2);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('runs'))d.createObjectStore('runs',{keyPath:'id'});if(!d.objectStoreNames.contains('photos'))d.createObjectStore('photos',{keyPath:'id'}).createIndex('pid','pid')};r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(r.error)}):null;idb?.catch(()=>{});
const tx=async(m,f,n='runs')=>{const d=await idb;return new Promise((ok,no)=>{const t=d.transaction(n,m),q=f(t.objectStore(n));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error)})};
// ---------- photos d'un point ----------
const shots=new Map(),px=(m,f)=>tx(m,f,'photos'),dropShots=pid=>px('readwrite',o=>{const q=o.index('pid').openCursor(pid);q.onsuccess=()=>{const c=q.result;if(c){c.delete();c.continue()}}}).catch(()=>{});
let urls=[],shown=null;
const ofPt=async pid=>(await px('readonly',o=>o.index('pid').getAll(pid))).filter(f=>!f.del).sort((a,b)=>a.at-b.at),blobOf=f=>new Blob([f.data],{type:'image/jpeg'});
async function gallery(){const id=sel?.id,box=$('pshots');$('pphoto').hidden=!solo||!id;if(!solo||!id)return;let L;try{L=await ofPt(id)}catch{$('pmsg').textContent='Je n’arrive pas à ouvrir tes photos. Ferme l’app et rouvre-la.';return}
  if(sel?.id!==id)return;for(const u of urls)URL.revokeObjectURL(u);urls=[];box.textContent='';box.hidden=!L.length;L.forEach((f,i)=>{const b=document.createElement('button'),m=document.createElement('img');b.type='button';b.setAttribute('aria-label','Voir la photo '+(i+1));m.alt='';m.src=URL.createObjectURL(blobOf(f));urls.push(m.src);b.onclick=()=>{shown=f;$('vimg').src=m.src;calmShot();$('viewer').hidden=false};b.append(m);box.append(b)});
  if((shots.get(id)??0)!==L.length){shots.set(id,L.length);draw()}}
// réduite à 1600 px pour ne pas remplir le téléphone ; la position cachée dans la photo est enlevée au passage
async function shrink(f){const u=URL.createObjectURL(f);try{const m=new Image();m.src=u;await m.decode();const k=Math.min(1,1600/Math.max(m.naturalWidth,m.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(m.naturalWidth*k);c.height=Math.round(m.naturalHeight*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(m,0,0,c.width,c.height);const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));c.width=c.height=0;if(!b)throw 0;return await b.arrayBuffer()}finally{URL.revokeObjectURL(u)}}
async function addShots(files){const id=sel?.id;if(!id||!files.length)return;$('pmsg').textContent='J’ajoute la photo…';let bad=0,full=0;for(const f of files){let data;try{data=await shrink(f)}catch{bad++;continue}try{await px('readwrite',o=>o.put({id:'f'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),pid:id,at:Date.now(),data}))}catch{full=1;break}}
  if(sel?.id===id)$('pmsg').textContent=full?'Pas assez de place sur le téléphone pour garder cette photo.':bad?'Je ne peux pas lire ce fichier comme une photo.':'';await gallery()}
for(const k of['pcam','ppick']){const e=$(k+'f');$(k).onclick=()=>e.click();e.onchange=async()=>{const L=[...e.files];await addShots(L);e.value=''}}
$('vx').onclick=()=>{$('viewer').hidden=true;$('vimg').removeAttribute('src');shown=null};
const calmShot=arm($('vdel'),()=>shown,'la photo',async f=>{if(!f)return;try{await px('readwrite',o=>o.put({...f,del:1}));trash({t:'photo',id:f.id,pid:f.pid,n:'une photo'});$('vx').onclick();gallery()}catch{$('vdel').textContent='Réessaie'}});
if(solo)px('readonly',o=>o.getAll()).then(L=>{for(const f of L)if(f.del){if(!undo.some(e=>e.id===f.id))drop({t:'photo',id:f.id})}else shots.set(f.pid,(shots.get(f.pid)??0)+1);draw()}).catch(()=>{});

// ---------- revenir en arrière ----------
// Les 10 dernières choses effacées restent sur le téléphone, même après fermeture. Une run effacée reste dans sa base, marquée r.del.
const back={},drop=e=>{if(!solo)return;if(e.t==='photo')px('readwrite',o=>o.delete(e.id)).catch(()=>{});if(e.t==='pt'||e.t==='base')dropShots(e.p?.id??e.id);if(e.t==='run')tx('readwrite',o=>o.delete(e.id)).catch(()=>{})};
const undoUi=()=>{const e=undo.at(-1);$('undo').hidden=!e||!(fresh||!$('list').hidden||!$('runs').hidden&&$('edit').hidden);if(e)$('umsg').textContent='Effacé : '+e.n};
const trash=e=>{undo.push(e);while(undo.length>10)drop(undo.shift());let ok;while(!(ok=store.set('jm-undo',undo))&&undo.length>1)drop(undo.shift());if(!ok)undo=[];clearTimeout(fresh);fresh=setTimeout(()=>{fresh=0;undoUi()},15000);undoUi();return ok};
$('ugo').onclick=async()=>{const e=undo.at(-1);if(!e)return;$('ugo').disabled=true;let ok=false;try{ok=await back[e.t](e)}catch{}$('ugo').disabled=false;if(ok===false){$('umsg').textContent='Je n’ai pas pu remettre : '+e.n;return}
  undo=undo.filter(k=>k!==e);store.set('jm-undo',undo);clearTimeout(fresh);fresh=undo.length?setTimeout(()=>{fresh=0;undoUi()},15000):0;draw();if(solo)list();undoUi()};
back.photo=async e=>{const f=await px('readonly',o=>o.get(e.id));if(!f)return false;delete f.del;await px('readwrite',o=>o.put(f));shots.set(f.pid,(shots.get(f.pid)??0)+1);if(sel?.id===f.pid)gallery()};
back.base=e=>{gone=gone.filter(i=>i!==e.id);return store.set('jm-hide',gone)};
back.pt=e=>{const p={...e.p,sent:0};store.set('jm-del',store.get('jm-del',[]).filter(i=>i!==p.id));mine=[...mine.filter(q=>q.id!==p.id),p].sort((a,b)=>(a.at||0)-(b.at||0));if(!keep()){mine=mine.filter(q=>q!==p);return false}push(p)};
function remove(id){const it=all().find(p=>p.id===id);if(!it)return;trash(it.k?{t:'base',id,n:it.name}:{t:'pt',p:it,n:it.name});if(it.k){gone.push(id);store.set('jm-hide',gone);if(sel?.id===id)close();else draw();return}
  mine=mine.filter(p=>p.id!==id);const later=()=>store.set('jm-del',[...store.get('jm-del',[]),id]);if(db)db.doc('points/'+id).delete().catch(later);else later();keep();if(sel?.id===id)close();draw()}
function open(p){sel=p;const[x,z]=toXZ(p.lat,p.lon),t=terrain(x,z);
  $('iname').textContent=p.name||'Cet endroit';$('icoord').textContent=p.lat.toFixed(5)+', '+p.lon.toFixed(5);
  $('ialt').textContent=Math.round(t.alt).toLocaleString('fr-CA')+' m';$('isl').textContent=Math.round(t.slope)+'°';$('ias').textContent=t.dir;
  $('save').hidden=!p.id;$('hint').hidden=!!p.id;$('delrow').hidden=!p.id;calmShare();calmDel();$('pmsg').textContent='';$('pshots').textContent='';$('pshots').hidden=true;gallery();$('pcol').hidden=!p.id;if(p.id)swatch($('pcol'),cols[p.id]??(p.k?'#e2362b':'#ffffff'),c=>{if(!recol(p.id,c)){$('iname').textContent='Le téléphone refuse d’enregistrer';return false}draw()});$('pname').value=p.name||'';$('info').hidden=false;$('list').hidden=$('lays').hidden=$('runs').hidden=$('av').hidden=$('met').hidden=true;$('bav').ariaPressed=$('bmet').ariaPressed='false';$('bpts').ariaPressed=$('blay').ariaPressed=$('brec').ariaPressed='false';undoUi();draw()}
function close(){sel=null;$('info').hidden=true;draw()}
const calmDel=arm($('del'),()=>sel?.id);$('info').querySelector('.x').onclick=close;
$('save').onsubmit=e=>{e.preventDefault();const k=base.find(q=>q.id===sel?.id);if(k){const n=$('pname').value.trim();$('pname').blur();if(n){k.name=n;if(!rename(k.id,n)){$('iname').textContent='Le téléphone refuse d’enregistrer';return}}close();return}const p=mine.find(q=>q.id===sel?.id);if(!p)return;p.name=$('pname').value.trim()||p.name;p.sent=0;keep();push(p);$('pname').blur();close()};
function add(lat,lon){const p={id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:'Spot '+(mine.length+1),lat,lon,at:Date.now()};mine.push(p);if(!lay.pts)$('lpts').click();if(!keep())$('sync').textContent='Ce téléphone refuse de garder les points.';push(p);open({...p});$('pname').select()}
const panel=n=>{for(const[q,b]of[['list','bpts'],['lays','blay'],['runs','brec'],['av','bav'],['met','bmet']]){const o=q===n&&$(q).hidden;$(q).hidden=!o;$(b).ariaPressed=String(o)}if(sel){sel=null;draw()}$('info').hidden=true;undoUi();dirty=true};
$('bpts').onclick=()=>panel('list');$('blay').onclick=()=>{panel('lays');if(solo&&!$('lays').hidden)space()};$('lays').querySelector('.x').onclick=()=>panel('lays');
$('list').querySelector('.x').onclick=()=>panel('list');

// ---------- trace GPX ----------
let line=null;const lm=new LineMaterial({color:0xff3d8b,linewidth:4.5});
function track(pts){if(line){scene.remove(line);line.geometry.dispose();line=null}$('nogpx').hidden=!pts;if(!pts){dirty=true;return}
  const a=[];for(const[la,lo]of pts){const[x,z]=toXZ(la,lo);if(inside(x,z))a.push(x,hAt(x,z)+7,z)}
  if(a.length<6)return false;const g=new LineGeometry();g.setPositions(a);line=new Line2(g,lm);line.frustumCulled=false;scene.add(line);dirty=true;return true}
const dist=(a,b)=>Math.hypot((a[0]-b[0])*111250,(a[1]-b[1])*70100);
$('gpx').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  const x=new DOMParser().parseFromString(await f.text(),'text/xml'),raw=[...x.querySelectorAll('trkpt,rtept')].map(p=>[+p.getAttribute('lat'),+p.getAttribute('lon')]).filter(p=>isFinite(p[0])&&isFinite(p[1]));
  if(raw.length<2){$('gmsg').textContent='Je ne trouve pas de trace dans ce fichier.';return}
  const o=[raw[0]];let km=0;for(let i=1;i<raw.length;i++){km+=dist(raw[i-1],raw[i]);if(dist(o.at(-1),raw[i])>8)o.push(raw[i])}
  const was=oldGpx();if(track(o)){if(was)trash(was);rename('l:gpx');const ok=store.set('jm-gpx',o);$('gmsg').textContent='Trace affichée : '+(km/1000).toFixed(1).replace('.',',')+' km.'+(ok?'':' Trop grosse pour être gardée après fermeture.')}else{track(was?.o);$('gmsg').textContent='Cette trace est hors de la carte.'}};
document.querySelector('label.f').onkeydown=e=>{if(e.key==='Enter'||e.key===' ')$('gpx').click()};
const oldGpx=()=>{const o=store.get('jm-gpx',null);return o&&{t:'gpx',o,g:names['l:gpx'],n:names['l:gpx']??'Trace GPX'}};
$('nogpx').onclick=()=>{const e=oldGpx();store.set('jm-gpx',null);if(e)trash(e);rename('l:gpx');track(null);$('gmsg').textContent=''};
back.gpx=e=>{const cur=oldGpx();if(!track(e.o))return false;if(!store.set('jm-gpx',e.o)){track(cur?.o);return false}rename('l:gpx',e.g);if(cur)undo.unshift(cur)};

// ---------- couches ----------
const LEG={1:['Pente',[['0-10','#2f8fee'],['10-25','#35b562'],['25-30','#fddb29'],['30-35','#f78014'],['35-40','#de2121','#fff'],['40-45','#7a2ba6','#fff'],['45+','#291a4d','#fff']],'En degrés, moyenne sur environ 60 m. Les petites falaises ne paraissent pas. Bleu et vert : la pente est douce ici, mais une avalanche peut venir d’en haut.'],
 2:['Orientation',[['N','#2659d9','#fff'],['NE','#26add9'],['E','#33b359'],['SE','#b3cc33'],['S','#facc26'],['SO','#f5801f'],['O','#db3333','#fff'],['NO','#8c40bf','#fff']],'Le côté vers lequel la pente fait face.']};
const setOv=v=>{U.ov.value=v;$('bslope').ariaPressed=String(v===1);$('basp').ariaPressed=String(v===2);$('leg').hidden=!v;if(v){const d=$('leg').firstElementChild;d.textContent='';for(const[t,b,c]of LEG[v][1]){const s=document.createElement('span');s.textContent=t;s.style.background=b;if(c)s.style.color=c;d.append(s)}$('leg').lastElementChild.textContent=LEG[v][2]}store.set('jm-ov',v);dirty=true};
const setBg=async v=>{try{const n=v==='hiver'?'hiver':'ete',t=await load(n);bg=v;U.sat.value=t;for(const k in tex)if(k!==n){tex[k].then(o=>o.dispose());delete tex[k]}U.mode.value=BG.indexOf(v);store.set('jm-bg',v);for(const b of $('bgs').children)b.ariaPressed=String(b.dataset.b===v);dirty=true}catch{$('lmsg').textContent='Ce fond ne s’est pas chargé. Réessaie avec du réseau.'}};
for(const b of $('bgs').children)b.onclick=()=>{$('lmsg').textContent='';setBg(b.dataset.b)};
const run={ski:[],skidoo:[]},lms=[];let mkLine;const lmat={},LC={ski:'#ff2f86',skidoo:'#1668e3'},lineCol=(k,c=cols['l:'+k]??LC[k])=>{lmat[k]?.color.set(c);dirty=true};{
  const mk=(c,w,o)=>{const m=new LineMaterial({color:c,linewidth:w,depthWrite:false});lms.push(m);return m};
  mkLine=k=>{const up=k==='ski'?10:7,ms=[[mk(0xffffff,6.5,0),0],[lmat[k]=mk(new T.Color(cols['l:'+k]??LC[k]),3.8,-4),1]];
    for(const seg of trip?.[k]??[]){const a=[];for(let i=0;i<seg.length;i++){const A=toXZ(...seg[i]),B=i?toXZ(...seg[i-1]):A,n=i?Math.max(1,Math.ceil(Math.hypot(A[0]-B[0],A[1]-B[1])/15)):1;for(let q=1;q<=n;q++){const x=B[0]+(A[0]-B[0])*q/n,z=B[1]+(A[1]-B[1])*q/n;a.push(x,hAt(x,z)+up,z)}}
      const g=new LineGeometry();g.setPositions(a);for(const[m,o]of ms){const l=new Line2(g,m);l.renderOrder=(k==='ski'?3:1)+o;l.frustumCulled=false;scene.add(l);run[k].push(l)}}};mkLine('skidoo');mkLine('ski')}
const setLay=(k,v)=>{lay[k]=v;$('l'+k).ariaChecked=String(!!v);store.set('jm-lay',lay);U.cont.value=lay.cont;for(const n of['ski','skidoo'])for(const l of run[n])l.visible=!!lay[n];draw()};
for(const k of['cont','ski','skidoo','pts','noms'])$('l'+k).onclick=()=>setLay(k,lay[k]?0:1);
$('bslope').onclick=()=>setOv(U.ov.value===1?0:1);$('basp').onclick=()=>setOv(U.ov.value===2?0:2);

// ---------- caméra ----------
let dirty=true,flyTo=null;
const C=new MapControls(cam,cv);C.enableDamping=true;C.dampingFactor=.12;C.minDistance=250;C.maxDistance=60000;C.maxPolarAngle=1.5;C.zoomToCursor=false;
C.addEventListener('change',()=>dirty=true);C.addEventListener('start',()=>flyTo=null);
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const look=(p,t)=>{flyTo={p0:cam.position.clone(),t0:C.target.clone(),p,t,s:performance.now(),d:calm?1:900}};
const fly=(x,z)=>{const t=new T.Vector3(x,hAt(x,z),z),o=cam.position.clone().sub(C.target);o.setLength(Math.min(o.length(),3200));look(t.clone().add(o),t)};
{const[x,z]=toXZ(51.0263,-118.3400);C.target.set(x,hAt(x,z),z);cam.position.set(x+2500,4300,z-4700)}
$('north').onclick=()=>{const o=cam.position.clone().sub(C.target),r=Math.hypot(o.x,o.z);look(C.target.clone().add(new T.Vector3(0,o.y,r)),C.target.clone())};
const size=()=>{const w=innerWidth,h=innerHeight;R.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?52:42;cam.updateProjectionMatrix();lm.resolution.set(w,h);for(const m of lms)m.resolution.set(w,h);dirty=true};
addEventListener('resize',size);size();

// toucher le terrain
const ray=new T.Raycaster();
function hit(px,py){ray.setFromCamera(new T.Vector2(px/innerWidth*2-1,1-py/innerHeight*2),cam);const o=ray.ray.origin,d=ray.ray.direction;let t=0,last=0;
  for(let i=0;i<4000&&t<150000;i++){const x=o.x+d.x*t,z=o.z+d.z*t,y=o.y+d.y*t,g=inside(x,z)?y-hAt(x,z):y;if(g<0){let a=last,b=t;for(let k=0;k<24;k++){const m=(a+b)/2;o.y+d.y*m-hAt(o.x+d.x*m,o.z+d.z*m)<0?b=m:a=m}const X=o.x+d.x*b,Z=o.z+d.z*b;return inside(X,Z)?[X,Z]:null}last=t;t+=Math.max(12,g*.35)}return null}
const hidden=v=>{const o=cam.position,L=o.distanceTo(v),n=60;for(let i=1;i<n;i++){const k=i/n*(1-Math.min(.05,60/L)),x=o.x+(v.x-o.x)*k,z=o.z+(v.z-o.z)*k;if(inside(x,z)&&o.y+(v.y+15-o.y)*k<hAt(x,z)-8)return true}return false};
const HOLD=2500;let dn=null,hold=0;const fingers=new Set(),ring=$('ring');
const stop=()=>{clearTimeout(hold);hold=0;ring.className=''};
cv.addEventListener('pointerdown',e=>{fingers.add(e.pointerId);stop();if(fingers.size>1){dn=null;return}
  dn=[e.clientX,e.clientY,performance.now()];ring.style.left=e.clientX+'px';ring.style.top=e.clientY+'px';void ring.offsetWidth;ring.className='on';
  hold=setTimeout(()=>{stop();if(!dn)return;const h=hit(dn[0],dn[1]);dn=null;if(h){navigator.vibrate?.(40);add(...toLL(...h))}},HOLD)});
addEventListener('pointermove',e=>{if(dn&&fingers.has(e.pointerId)&&Math.hypot(e.clientX-dn[0],e.clientY-dn[1])>10){dn=null;stop()}});
const up=e=>{fingers.delete(e.pointerId);const d=dn;dn=null;stop();if(e.type!=='pointerup'||!d||performance.now()-d[2]>450)return;document.activeElement?.blur();const h=hit(d[0],d[1]);if(h){const[lat,lon]=toLL(...h);open({lat,lon})}};
addEventListener('pointerup',up);addEventListener('pointercancel',up);addEventListener('blur',()=>{fingers.clear();dn=null;stop()});cv.addEventListener('contextmenu',e=>e.preventDefault());

// ---------- transfert vers une autre adresse ----------
if(solo){$('move').hidden=false;$('move').textContent='Coller mes points';$('move').onclick=()=>{$('paste').hidden=!$('paste').hidden;$('ptxt').focus()};
  $('pgo').onclick=()=>{try{const d=JSON.parse($('ptxt').value);if(d.app!=='jacques-map'||!Array.isArray(d.points))throw 0;
      const ok=q=>isFinite(q?.lat)&&isFinite(q?.lon)&&typeof q.id==='string',seg=a=>Array.isArray(a)?a.filter(g=>Array.isArray(g)&&g.every(c=>isFinite(c?.[0])&&isFinite(c?.[1]))):[];
      const add=d.points.filter(ok).map(q=>({id:q.id,name:String(q.name).slice(0,40),lat:+q.lat,lon:+q.lon,at:+q.at||0}));mine=[...mine.filter(m=>!add.some(q=>q.id===m.id)),...add];
      const saved=keep()&&(!d.trip||store.set('jm-trip',{ski:seg(d.trip?.ski),skidoo:seg(d.trip?.skidoo),base:(d.trip?.base??[]).filter(ok).map(q=>({id:q.id,name:String(q.name).slice(0,40),lat:+q.lat,lon:+q.lon,k:1}))}));
      if(!saved)throw 1;if(d.trip){store.set('jm-hide',[]);store.set('jm-names',{})}location.reload()}catch(e){$('gmsg').textContent=e===1?'Pas assez de place sur ce téléphone.':'Ce texte ne vient pas de Jacques Map. Recopie-le au complet.'}}}
else $('move').hidden=false,$('move').onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify({app:'jacques-map',points:mine.map(({id,name,lat,lon,at})=>({id,name,lat,lon,at})),trip}));$('gmsg').textContent='Copié. Ouvre la nouvelle Jacques Map, puis Points et « Coller mes points ».'}catch{$('gmsg').textContent='La copie n’a pas marché. Réessaie.'}};
for(const k of['ski','skidoo'])$('l'+k).hidden=!trip?.[k]?.length;const lineNames=()=>{for(const k of['ski','skidoo']){const b=$('l'+k).querySelector('b');if(names['l:'+k])b.textContent=names['l:'+k];if(cols['l:'+k]){b.style.color='';b.style.borderLeft='8px solid '+cols['l:'+k];b.style.paddingLeft='8px'}}};lineNames();

// ---------- ma position ----------
const DECL=14.7; // déclinaison magnétique à Boulder, début 2027 (WMM2025), vers l'est
let me=null,head=null,watch=null,follow=false,said=0;const mk=$('me'),ghost=new T.Vector3();
const say=(m,k=0)=>{$('mmsg').textContent=m;$('mebox').hidden=!m;clearTimeout(said);if(m&&k)said=setTimeout(()=>$('mebox').hidden=true,k)};
const goMe=()=>{if(me)fly(me.x,me.z)};
function onPos(p){recPos(p);const{latitude:la,longitude:lo,accuracy:ac}=p.coords,[x,z]=toXZ(la,lo),first=!me;
  if(!inside(x,z)){me=null;mk.hidden=true;say('Tu es à l’extérieur de la carte. Ta flèche apparaîtra en arrivant.',7000);dirty=true;return}
  me={x,z,la,lo,ac,v:new T.Vector3(x,hAt(x,z)+3,z)};mk.hidden=false;const t=terrain(x,z);
  if(first||follow){goMe();follow=false}say(`Altitude ${Math.round(t.alt).toLocaleString('fr-CA')} m, position à ${Math.round(ac)} m près`);dirty=true}
const onErr=e=>{say(e.code===1?'La position est refusée. Active-la dans Réglages, Confidentialité, Service de localisation, Safari.':'Je cherche encore le GPS. Mets-toi à ciel ouvert.',9000);if(e.code===1){navigator.geolocation.clearWatch(watch);watch=null;$('bme').ariaPressed='false'}};
const onHead=e=>{let a=e.webkitCompassHeading;if(a==null){if(!e.absolute||e.alpha==null)return;a=360-e.alpha}else if(e.webkitCompassAccuracy<0)return;
  a=(a+DECL+(screen.orientation?.angle??0)+360)%360;if(head!=null){const d=((a-head+540)%360)-180;if(Math.abs(d)<.6)return;a=(head+d*.35+360)%360}head=a;if(me)dirty=true};
const locate=()=>{if(watch==null){say('Je cherche ta position…');watch=navigator.geolocation.watchPosition(onPos,onErr,{enableHighAccuracy:true,maximumAge:1000,timeout:20000});$('bme').ariaPressed='true';return true}};
if(solo&&navigator.geolocation){$('bme').hidden=false;$('bme').onclick=async()=>{
  const D=self.DeviceOrientationEvent;if(D&&!self.jmHead){let ok=true;if(D.requestPermission)ok=await D.requestPermission().then(r=>r==='granted',()=>false);if(ok){self.jmHead=1;addEventListener('deviceorientation',onHead);addEventListener('deviceorientationabsolute',onHead)}}
  follow=true;if(!locate()&&me){goMe();follow=false}};
 $('mhere').onclick=()=>{if(me)add(me.la,me.lo);else say('Attends que ta position soit trouvée.',4000)}}
function drawMe(){if(!me)return;const p=v.copy(me.v).project(cam),x=(p.x+1)/2*innerWidth,y=(1-p.y)/2*innerHeight,off=p.z>1;mk.style.display=off?'none':'';if(off)return;
  mk.style.transform=`translate(${x}px,${y}px)`;$('marr').style.display=head==null?'none':'';mk.style.opacity=hidden(me.v)?.5:1;
  if(head!=null){const r=head*Math.PI/180,L=cam.position.distanceTo(me.v)*.02;ghost.set(me.v.x+Math.sin(r)*L,me.v.y,me.v.z-Math.cos(r)*L).project(cam);$('marr').style.transform=`rotate(${Math.atan2((ghost.x+1)/2*innerWidth-x,-((1-ghost.y)/2*innerHeight-y))}rad)`}}

// ---------- mes runs ----------
// Gardées sur le téléphone (IndexedDB). Une run = des segments de [lat, lon, altitude GPS, heure en s] ; un trou du GPS ouvre un nouveau segment.
const saveRun=r=>tx('readwrite',o=>o.put(r)).then(()=>true,()=>{$('rmsg').textContent='Le téléphone refuse d’enregistrer. Libère de l’espace.';return false});
const PAL=[0xff7a00,0x8a2be2,0x00a878,0xe2362b,0x0097c4,0xc2185b],hex=c=>'#'+c.toString(16).padStart(6,'0');
let runs=[],rec=null,drawn=0,lockT=0,wake=null;const rl=new Map();
const n1=v=>v.toFixed(1).replace('.',','),clock=s=>{s=Math.max(0,Math.round(s));const a=Math.floor(s/3600),b=Math.floor(s/60)%60,c=s%60;return(a?a+' h '+String(b).padStart(2,'0'):b+' min '+String(c).padStart(2,'0'))};
const ground=q=>{const[x,z]=toXZ(q[0],q[1]);return inside(x,z)?hAt(x,z):q[2]};
function stats(r){let km=0,down=0,up=0,sec=0,gap=0,last=null;for(const g of r.segs){let ref=null;g.forEach((q,i)=>{if(i){km+=dist(g[i-1],q);sec+=q[3]-g[i-1][3]}const a=ground(q);if(a!=null){if(ref==null)ref=a;else if(a-ref>6){up+=a-ref;ref=a}else if(ref-a>6){down+=ref-a;ref=a}}});if(last&&g.length)gap+=g[0][3]-last;if(g.length)last=g.at(-1)[3]}return{km:km/1000,down,up,sec,gap}}
function undraw(id){for(const l of rl.get(id)??[]){scene.remove(l);l.geometry.dispose();l.material.dispose()}rl.delete(id);dirty=true}
function drawRun(r){undraw(r.id);if(r.hide)return;const L=[];for(const g of r.segs){const a=[];g.forEach((q,i)=>{const A=toXZ(q[0],q[1]),B=i?toXZ(g[i-1][0],g[i-1][1]):A,n=i?Math.max(1,Math.ceil(Math.hypot(A[0]-B[0],A[1]-B[1])/15)):1;for(let k=1;k<=n;k++){const x=B[0]+(A[0]-B[0])*k/n,z=B[1]+(A[1]-B[1])*k/n;if(inside(x,z))a.push(x,hAt(x,z)+12,z)}});
    if(a.length<6)continue;const G=()=>{const o=new LineGeometry();o.setPositions(a);return o};for(const[c,w,o]of[[0xffffff,6.5,5],[r.color,3.8,6]]){const m=new LineMaterial({color:c,linewidth:w,depthWrite:false});m.resolution.set(innerWidth,innerHeight);const l=new Line2(G(),m);l.renderOrder=o;l.frustumCulled=false;scene.add(l);L.push(l)}}rl.set(r.id,L);dirty=true}
addEventListener('resize',()=>{for(const L of rl.values())for(const l of L)l.material.resolution.set(innerWidth,innerHeight)});
const awake=async()=>{if(!rec?.on)return;try{wake=await navigator.wakeLock.request('screen')}catch{$('rmsg').textContent='Ton cell peut s’éteindre pendant la run. Va dans Réglages, Luminosité et affichage, Verrouillage auto, et choisis Jamais.'}};
let lastFix=0;
function recPos(p){if(!rec?.on)return;const{latitude:la,longitude:lo,accuracy:ac,altitude:al}=p.coords,t=p.timestamp/1000;lastFix=Date.now();if(ac>40)return;
  const q=[+la.toFixed(6),+lo.toFixed(6),al==null?null:Math.round(al),Math.round(t)];let g=rec.segs.at(-1);const l=g?.at(-1);
  if(l){const d=dist(l,q),dt=t-l[3];if(d<Math.max(4,ac*.4)&&dt<30)return;if(dt>0&&d/dt>70)return;if(rec.cut||(dt>60&&d>60))rec.segs.push(g=[])}else if(!g)rec.segs.push(g=[]);
  rec.cut=0;g.push(q);const n=rec.segs.reduce((a,b)=>a+b.length,0);if(n-drawn>=5||n<4){drawn=n;drawRun(rec);saveRun(rec)}}
const tick=()=>{if(!rec)return;const s=stats(rec),lost=rec.on&&lastFix&&Date.now()-lastFix>20000,T=rec.on?`${n1(s.km)} km, ${Math.round(s.down)} m descendus`:'Run interrompue';$('rlive').textContent=lost?T+'. GPS perdu, je cherche…':T;$('rtime').textContent=clock(s.sec);$('ltime').textContent=clock(s.sec);$('lstat').textContent=$('rlive').textContent};
setInterval(()=>{if(rec)tick()},1000);
function recUi(){$('rgo').textContent=rec?(rec.on?'Terminer la run':'Continuer la run'):'Commencer une run';$('rend').hidden=!rec||rec.on;$('rlock').hidden=!rec?.on;$('rnow').hidden=!rec;$('brec').classList.toggle('on',!!rec?.on);tick()}
function go(){rec??={id:'r'+Date.now().toString(36),name:'Run du '+new Date().toLocaleDateString('fr-CA',{day:'numeric',month:'long'}),at:Date.now(),color:PAL[runs.length%PAL.length],segs:[]};rec.on=1;rec.cut=rec.segs.length?1:0;lastFix=Date.now();drawn=0;$('rmsg').textContent='';store.set('jm-rec',rec.id);saveRun(rec);locate();awake();recUi()}
async function end(){const r=rec;if(!r)return;r.on=0;delete r.cut;rec=null;store.set('jm-rec',null);wake?.release?.().catch(()=>{});wake=null;
  if(r.segs.reduce((a,b)=>a+b.length,0)<2){undraw(r.id);await tx('readwrite',o=>o.delete(r.id)).catch(()=>{});$('rmsg').textContent='Rien d’enregistré : le GPS n’a pas eu le temps de te suivre.'}
  else{await saveRun(r);runs.unshift(r);drawRun(r);$('rmsg').textContent='Run gardée sur ton téléphone.'}recUi();list()}
function gpxOf(r){const e=v=>String(v).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));return`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Jacques Map" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${e(r.name)}</name>${r.segs.map(g=>'<trkseg>'+g.map(q=>`<trkpt lat="${q[0]}" lon="${q[1]}">${q[2]==null?'':`<ele>${q[2]}</ele>`}${q[3]?`<time>${new Date(q[3]*1000).toISOString()}</time>`:''}</trkpt>`).join('')+'</trkseg>').join('')}</trk></gpx>`}
const fname=n=>n.normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N} -]/gu,'').trim().replace(/ +/g,'-')||'jacques-map';
// 'ok', 'non' (fenêtre fermée) ou 'encore' (le téléphone veut une nouvelle touche, si la préparation a été longue)
async function send(f){if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return'ok'}catch(e){if(e.name==='AbortError')return'non';if(e.name==='NotAllowedError')return'encore'}}const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000);return'ok'}
const gpxFile=r=>send(new File([gpxOf(r)],fname(r.name)+'.gpx',{type:'application/gpx+xml'}));
// ---------- partager des points ----------
// Un fichier .txt : c'est le format que tous les téléphones acceptent d'envoyer.
const toB64=d=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]??'');r.onerror=no;r.readAsDataURL(new Blob([d]))});
async function pack(P,name,L=[],kind='Points-'){const photos=[];for(const p of P)for(const f of await ofPt(p.id))photos.push({id:f.id,pid:p.k?'s-'+p.id:p.id,at:f.at,jpg:await toB64(f.data)});
  return new File([JSON.stringify({app:'jacques-map',v:2,points:P.map(p=>({id:p.k?'s-'+p.id:p.id,name:p.name,lat:p.lat,lon:p.lon,at:p.at??0,color:cols[p.id]??(p.k?'#e2362b':undefined)})),photos,runs:L.map(r=>({id:r.id,name:r.name,at:r.at,color:hex(r.color),segs:r.segs}))})],kind+fname(name)+'.txt',{type:'text/plain'})}
function sharer(b,label,what,msg){let ready=null;const rest=()=>{ready=null;b.textContent=label;b.disabled=false};b.onclick=async()=>{try{if(!ready){const w=what();if(!w)return;b.disabled=true;b.textContent='Je prépare…';ready=await pack(...w)}const r=await send(ready);if(r==='encore'){b.disabled=false;b.textContent='Prêt, touche ici';return}rest()}catch{rest();msg('Le partage n’a pas marché. Réessaie.')}};rest();return rest}
const calmShare=sharer($('pshare'),'Partager',()=>{const p=all().find(q=>q.id===sel?.id);return p&&[[p],p.name]},m=>$('pmsg').textContent=m);
sharer($('sall'),'Partager tous mes points',()=>{const P=all();if(!P.length){$('sync').textContent='Tu n’as pas encore de point à partager.';return}return[P,'Jacques-Map']},m=>$('sync').textContent=m);
const okId=v=>typeof v==='string'&&/^[\w-]{1,60}$/.test(v),plur=(n,w)=>n+' '+w+(n>1?'s':'');
async function importPts(t){let d;const say=m=>{if($('list').hidden)panel('list');$('sync').textContent=m;$('list').scrollTop=0};try{d=JSON.parse(t)}catch{}if(d?.app==='jacques-map'&&Array.isArray(d.runs)&&d.runs.length){await importRuns(d.runs);if(!Array.isArray(d.points)||!d.points.length)return}
  if(d?.app!=='jacques-map'||!Array.isArray(d.points)){say('Ce fichier ne vient pas de Jacques Map.');return}
  const add=d.points.filter(q=>okId(q?.id)&&isFinite(q.lat)&&isFinite(q.lon)&&Math.abs(q.lat)<=90&&Math.abs(q.lon)<=180).map(q=>({id:q.id,name:String(q.name??'Point').slice(0,40)||'Point',lat:+q.lat,lon:+q.lon,at:+q.at||0,color:/^#[0-9a-f]{6}$/i.test(q.color)?q.color:null})),ids=new Set(add.map(q=>q.id)),upd=add.filter(q=>mine.some(m=>m.id===q.id)).length,was=mine;
  mine=[...mine.filter(m=>!ids.has(m.id)),...add.map(({color,...q})=>({...q,sent:0}))].sort((a,b)=>(a.at||0)-(b.at||0));if(!keep()){mine=was;keep();say('Pas assez de place sur ce téléphone pour ajouter ces points.');return}
  for(const q of add)if(q.color)recol(q.id,q.color);let n=0,bad=0;for(const f of Array.isArray(d.photos)?d.photos:[]){if(!okId(f?.id)||!ids.has(f.pid)||typeof f.jpg!=='string')continue;try{const data=Uint8Array.from(atob(f.jpg),c=>c.charCodeAt(0)).buffer;await px('readwrite',o=>o.put({id:f.id,pid:f.pid,at:+f.at||0,data}));n++}catch{bad++}}
  shots.clear();for(const f of await px('readonly',o=>o.getAll()).catch(()=>[]))if(!f.del)shots.set(f.pid,(shots.get(f.pid)??0)+1);if(!lay.pts)setLay('pts',1);draw();
  say(!add.length?'Ce fichier ne contient aucun point.':'Ajouté : '+plur(add.length,'point')+(n?' et '+plur(n,'photo'):'')+(upd?`, dont ${plur(upd,'point')} mis à jour`:'')+'.'+(bad?' Pas assez de place pour '+plur(bad,'photo')+'.':''))}
async function importRuns(A){let n=0,upd=0,full=0;const num=v=>typeof v==='number'&&isFinite(v);for(const q of A){if(!okId(q?.id)||!Array.isArray(q.segs))continue;const segs=q.segs.map(g=>Array.isArray(g)?g.filter(v=>Array.isArray(v)&&num(v[0])&&num(v[1])&&Math.abs(v[0])<=90&&Math.abs(v[1])<=180).map(v=>[v[0],v[1],num(v[2])?v[2]:null,num(v[3])?v[3]:0]):[]).filter(g=>g.length);if(segs.flat().length<2)continue;
    const r={id:q.id,name:String(q.name??'').slice(0,40)||'Run reçue',at:num(q.at)?q.at:Date.now(),color:/^#[0-9a-f]{6}$/i.test(q.color)?parseInt(q.color.slice(1),16):PAL[runs.length%PAL.length],segs};if(!await saveRun(r)){full=1;break}
    if(runs.some(k=>k.id===r.id)){upd++;runs=runs.filter(k=>k.id!==r.id)}runs.push(r);drawRun(r);n++}
  runs.sort((x,y)=>y.at-x.at);list();if($('runs').hidden)panel('runs');$('runs').scrollTop=0;$('rmsg').textContent=full?'Pas assez de place sur ce téléphone pour tout ajouter.':n?'Ajouté : '+plur(n,'run')+(upd?`, dont ${upd} mise${upd>1?'s':''} à jour`:'')+'.':'Ce fichier ne contient aucune run.'}
// un fichier reçu : points de Jacques Map ou trajet GPX
async function addFile(f){const t=await f.text().catch(()=>'');if(/^\ufeff?\s*\{/.test(t)){await importPts(t.replace(/^\ufeff/,''));return}await importRun(f);if($('runs').hidden){list();panel('runs')}$('runs').scrollTop=0}
// modifier : on garde toujours l'enregistrement complet (r.full), donc une coupe se défait
let ed=null,edT=0;
const cutSegs=(F,a,b)=>{let i=0;const o=[];for(const g of F){const k=g.filter(()=>{const y=i>=a&&i<=b;i++;return y});if(k.length)o.push(k)}return o};
function edDraw(){edT=0;if(!ed)return;const{r,F,P,a,b}=ed,s=stats({segs:cutSegs(F,a,b)}),lab=i=>{const q=P[i],al=ground(q);return(q[3]?new Date(q[3]*1000).toLocaleTimeString('fr-CA',{hour:'2-digit',minute:'2-digit'}):'point '+(i+1))+(al==null?'':', '+Math.round(al)+' m')};
  $('ea').value=a;$('eb').value=b;$('eal').textContent='Début : '+lab(a);$('ebl').textContent='Fin : '+lab(b);$('est').textContent=`Tu gardes ${n1(s.km)} km, ${Math.round(s.down)} m descendus${s.sec?', '+clock(s.sec):''}. Le gris sera coupé.`;
  drawRun({id:'_a',color:0x7d8790,segs:a?cutSegs(F,0,a):[]});drawRun({id:'_b',color:0x7d8790,segs:b<P.length-1?cutSegs(F,b,P.length-1):[]});drawRun({id:r.id,color:ed.col,segs:cutSegs(F,a,b)})}
const edSet=(k,v)=>{if(!ed)return;v=Math.round(+v);if(k==='a')ed.a=Math.max(0,Math.min(v,ed.b-1));else ed.b=Math.min(ed.P.length-1,Math.max(v,ed.a+1));edT||=requestAnimationFrame(edDraw)};
// vue presque d'en haut, le point au-dessus du panneau
const edLook=(x,z)=>{const f=C.target.clone().sub(cam.position).setY(0);f.lengthSq()>1?f.normalize():f.set(0,0,-1);const t=new T.Vector3(x,0,z).addScaledVector(f,-520);t.y=hAt(x,z);look(t.clone().addScaledVector(f,-900).add(new T.Vector3(0,2300,0)),t)};
const edFly=k=>{if(!ed)return;const q=ed.P[ed[k]],[x,z]=toXZ(q[0],q[1]);if(inside(x,z))edLook(x,z);else $('est').textContent+=' Ce bout est hors de la carte.'};
const TCOL=COL.slice(0,9),edCol=(now,show)=>{$('ecol').hidden=$('ecl').hidden=!show;if(show)swatch($('ecol'),now,c=>{ed.col=show===1?parseInt(c.slice(1),16):c;if(show===1){if(ed.trim)edDraw();else drawRun({...ed.r,hide:0,color:ed.col})}else show(c)},TCOL)};
const edOpen=(name,trim)=>{setTimeout(undoUi);$('en').value=name;$('etrim').hidden=!trim;$('emsg').textContent='';$('edit').hidden=false;$('rmain').hidden=true;$('runs').scrollTop=0};
function edit(r){const F=r.full??r.segs,P=F.flat(),trim=P.length>2;ed={r,F,P,trim,a:r.trim?.[0]??0,b:r.trim?.[1]??P.length-1,col:r.color};edOpen(r.name,trim);edCol(hex(r.color),1);if(trim){for(const k of['ea','eb'])$(k).max=P.length-1;edDraw();edFly('b')}}
const editName=(name,save,k)=>{ed={save,k};edOpen(name,false);edCol(k&&(cols['l:'+k]??LC[k]),k&&(c=>lineCol(k,c)))};
function edEnd(){if(!ed)return;const{r,k}=ed;ed=null;if(k)lineCol(k);$('en').blur();if(r){undraw('_a');undraw('_b');drawRun(r)}$('edit').hidden=true;$('rmain').hidden=false;list();undoUi()}
async function edSave(){if(!ed)return;const n=$('en').value.trim(),no=()=>$('emsg').textContent='Le téléphone refuse d’enregistrer. Libère de l’espace.';if(ed.save){if(n&&ed.save(n)===false||ed.col&&!recol('l:'+ed.k,ed.col)){no();return}lineNames();$('rmsg').textContent='';edEnd();return}
  const{r,F,P,a,b,trim}=ed,old=[r.name,r.segs,r.full,r.trim,r.color],was=old[3]??[0,P.length-1],moved=trim&&(a!==was[0]||b!==was[1]),all=!a&&b===P.length-1;r.name=n||r.name;r.color=ed.col;
  if(moved){r.segs=all?F:cutSegs(F,a,b);if(all){delete r.full;delete r.trim}else{r.full=F;r.trim=[a,b]}}
  if(!await saveRun(r)){[r.name,r.segs,r.full,r.trim,r.color]=old;no();return}
  $('rmsg').textContent=!moved?'':all?'Run gardée au complet.':'Run coupée. Le bout enlevé reste récupérable dans Modifier.';edEnd()}
async function importRun(f){try{const d=new DOMParser().parseFromString(await f.text(),'text/xml'),segs=[];for(const t of d.getElementsByTagNameNS('*','trkseg')){let g=[];for(const e of t.getElementsByTagNameNS('*','trkpt')){const v=n=>e.getElementsByTagNameNS('*',n)[0]?.textContent,la=+e.getAttribute('lat'),lo=+e.getAttribute('lon'),el=v('ele'),ti=Date.parse(v('time')??'')/1000;if(!isFinite(la)||!isFinite(lo)||!la)continue;
      const q=[+la.toFixed(6),+lo.toFixed(6),el!=null&&isFinite(+el)?Math.round(+el):null,Math.round(ti)||0],l=g.at(-1);if(l&&q[3]-l[3]>60&&dist(l,q)>60){segs.push(g);g=[]}g.push(q)}if(g.length)segs.push(g)}
    if(segs.flat().length<2)throw 1;const nm=[...d.getElementsByTagNameNS('*','trk')][0]?.getElementsByTagNameNS('*','name')[0]?.textContent?.trim(),at=segs[0][0][3]*1000||Date.now();
    const r={id:'r'+Date.now().toString(36),name:(nm||'Run importée').slice(0,40),at,color:PAL[runs.length%PAL.length],segs};if(!await saveRun(r))return;runs.push(r);runs.sort((x,y)=>y.at-x.at);drawRun(r);list();$('rmsg').textContent=segs.flat().some(v=>inside(...toXZ(v[0],v[1])))?'Ajouté : '+r.name+'. Tu peux le cacher, le modifier ou le supprimer ici.':'Ajouté : '+r.name+'. Il est hors de la carte, donc il ne paraît pas sur la carte.'}
  catch{$('rmsg').textContent='Je ne peux pas lire ce fichier. Il me faut un fichier .gpx avec une trace.'}}
const rerr=m=>$('rmsg').textContent=m,lineRun=(id,name,color,segs)=>({id:'s-'+id.replace(':','-'),name,at:0,color:parseInt(color.slice(1),16),segs:segs.map(g=>g.map(q=>[q[0],q[1],null,0]))});
sharer($('rall'),'Partager toutes mes runs',()=>{const L=[...runs,...['ski','skidoo'].filter(k=>trip?.[k]?.length).map(k=>lineRun('l:'+k,names['l:'+k]??LN[k],cols['l:'+k]??LC[k],trip[k]))];if(!L.length){rerr('Tu n’as pas encore de run à partager.');return}return[[],'Jacques-Map',L,'Runs-']},rerr);
const LN={ski:'Descente en ski',skidoo:'Trajets en skidoo'};
function list(){const u=$('ritems');u.textContent='';for(const r of runs){const s=stats(r),li=document.createElement('li'),b=document.createElement('b'),i=document.createElement('small'),w=document.createElement('div'),B=(t,f)=>{const k=document.createElement('button');k.textContent=t;k.onclick=f;w.append(k);return k};
    b.textContent=r.name;b.style.borderColor=hex(r.color);
    i.textContent=`${n1(s.km)} km, ${Math.round(s.down)} m descendus, ${Math.round(s.up)} m montés`+(s.sec?', '+clock(s.sec):'')+(s.gap>60?`. Trou de ${clock(s.gap)} dans la trace`:'');w.className='rb';
    B('Voir',()=>{const q=r.segs[0]?.[0];if(r.hide){r.hide=0;saveRun(r);drawRun(r);list()}if(q){const[x,z]=toXZ(q[0],q[1]);if(inside(x,z)){panel('runs');fly(x,z)}else $('rmsg').textContent='Cette run est hors de la carte. Tu peux quand même l’exporter.'}});
    B(r.hide?'Afficher':'Cacher',()=>{r.hide=r.hide?0:1;saveRun(r);drawRun(r);list()});B('Modifier',()=>edit(r));sharer(B(''),'Partager',()=>[[],r.name,[r],'Run-'],rerr);B('Fichier GPX',()=>gpxFile(r).catch(()=>rerr('Le fichier n’a pas pu sortir. Essaie « Partager ».')));
    arm(B(''),()=>r.id,r.name,async id=>{try{r.del=1;await tx('readwrite',o=>o.put(r));undraw(id);runs=runs.filter(k=>k.id!==id);trash({t:'run',id,n:r.name});list()}catch{$('rmsg').textContent='La suppression n’a pas marché. Réessaie.';delete r.del}});li.append(b,i,w);u.append(li)}
  // les lignes d'avant : celles collées avec les points, et la trace GPX rose
  const old=(id,def,c0,segs,shown,hide,del)=>{const name=names[id]??def,color=cols[id]??c0;const s=stats({segs}),li=document.createElement('li'),b=document.createElement('b'),i=document.createElement('small'),w=document.createElement('div'),B=(t,f)=>{const k=document.createElement('button');k.textContent=t;k.onclick=f;w.append(k);return k};
    b.textContent=name;b.style.borderColor=color;i.textContent=`${n1(s.km)} km, ${Math.round(s.down)} m descendus`;w.className='rb';
    B('Voir',()=>{if(!shown)hide?.();const q=segs[0]?.[0];if(q){const[x,z]=toXZ(q[0],q[1]);if(inside(x,z)){panel('runs');fly(x,z)}}});if(hide)B(shown?'Cacher':'Afficher',()=>{hide();list()});
    B('Modifier',()=>editName(name,n=>{if(!rename(id,n))return false},trip?.[id.slice(2)]?id.slice(2):0));sharer(B(''),'Partager',()=>[[],name,[lineRun(id,name,color,segs)],'Run-'],rerr);arm(B(''),()=>0,name,()=>{if(del()===false)$('rmsg').textContent='La suppression n’a pas marché. Réessaie.';list()});li.append(b,i,w);u.append(li)};
  for(const[k,name,c]of[['ski','Descente en ski','#ff2f86'],['skidoo','Trajets en skidoo','#1668e3']])if(trip?.[k]?.length)old('l:'+k,name,c,trip[k],lay[k],()=>setLay(k,lay[k]?0:1),()=>{const was=trip[k];trip[k]=[];if(!store.set('jm-trip',trip)){trip[k]=was;return false}trash({t:'line',k,segs:was,n:names['l:'+k]??name});for(const l of run[k]){scene.remove(l);l.geometry.dispose()}run[k]=[];$('l'+k).hidden=true;dirty=true});
  const g=line&&store.get('jm-gpx',null);if(g)old('l:gpx','Trace GPX','#ff3d8b',[g],1,null,()=>$('nogpx').onclick());
  $('rnone').hidden=u.children.length>0}
if(solo&&navigator.geolocation){$('brec').hidden=false;$('brec').onclick=()=>{if(!ed)list();panel('runs')};$('runs').querySelector('.x').onclick=()=>panel('runs');
  let sure=0;$('rgo').onclick=()=>{if(!rec?.on){go();return}if(!sure){$('rgo').textContent='Sûr ? Appuie encore';sure=setTimeout(()=>{sure=0;recUi()},3000);return}clearTimeout(sure);sure=0;end()};$('rend').onclick=end;
  $('rlock').onclick=()=>{$('lock').hidden=false;panel('runs')};const un=()=>{clearTimeout(lockT);$('lock').classList.remove('h')};
  $('lock').onpointerdown=()=>{un();$('lock').classList.add('h');lockT=setTimeout(()=>{un();$('lock').hidden=true;dirty=true},2000)};$('lock').onpointerup=$('lock').onpointercancel=un;$('lock').oncontextmenu=e=>e.preventDefault();
  $('rimp').onclick=()=>$('rfile').click();$('rfile').onchange=async()=>{const f=$('rfile').files[0];if(f)await addFile(f);$('rfile').value=''};
  for(const k of['a','b']){const e=$('e'+k);e.oninput=()=>edSet(k,e.value);e.onchange=()=>edFly(k);for(const[n,v]of[['m',-1],['p',1]])$('e'+k+n).onclick=()=>{edSet(k,ed[k]+v*Math.max(1,Math.round(ed.P.length/500)));edFly(k)}}
  $('eok').onclick=edSave;$('en').onkeydown=e=>{if(e.key==='Enter')$('en').blur()};$('eno').onclick=edEnd;
  document.addEventListener('visibilitychange',()=>{if(!rec)return;if(document.hidden)saveRun(rec);else awake()});
  // un fichier ajouté par « Points » devient une run comme les autres (cacher, modifier, exporter), et l'ancienne trace rose aussi
  $('gpx').onchange=async e=>{const f=e.target.files[0];if(f)await addFile(f);e.target.value=''};$('sall').hidden=$('pshare').hidden=$('rall').hidden=false;document.querySelector('label.f').firstChild.textContent='Ajouter un fichier reçu';
  const conv=async()=>{const e=oldGpx();if(!e)return;const r={id:'r'+Date.now().toString(36)+'g',name:e.g??'Trace GPX',at:Date.now(),color:0xff3d8b,segs:[e.o.map(q=>[q[0],q[1],null,0])]};await tx('readwrite',o=>o.put(r));store.set('jm-gpx',null);rename('l:gpx');track(null);return r};
  const g1=back.gpx;back.gpx=async e=>{if(g1(e)===false)return false;const r=await conv();if(r){runs.unshift(r);drawRun(r)}};
  conv().catch(()=>{}).then(()=>tx('readonly',o=>o.getAll())).then(a=>{const id=store.get('jm-rec',null);for(const r of a){if(r.del){if(!undo.some(e=>e.id===r.id))drop(r.id?{t:'run',id:r.id}:{});continue}if(r.id===id){rec=r;rec.on=0}else runs.push(r);drawRun(r)}runs.sort((x,y)=>y.at-x.at);list();recUi();if(rec){$('rmsg').textContent='L’app s’est fermée pendant ta run. Continue-la ou termine-la.';if($('runs').hidden)panel('runs')}}).catch(()=>$('rmsg').textContent='Je n’arrive pas à ouvrir tes runs. Ferme l’app et rouvre-la.')}

back.line=e=>{if(!trip)return false;const had=trip[e.k];undo=undo.filter(q=>q!==e);store.set('jm-undo',undo);trip[e.k]=e.segs;if(!store.set('jm-trip',trip)){trip[e.k]=had;undo.push(e);store.set('jm-undo',undo);return false}for(const l of run[e.k]){scene.remove(l);l.geometry.dispose()}run[e.k]=[];mkLine(e.k);$('l'+e.k).hidden=false;setLay(e.k,1)};
back.run=async e=>{const r=await tx('readonly',o=>o.get(e.id));if(!r)return false;delete r.del;if(!await saveRun(r))return false;runs=[...runs.filter(k=>k.id!==r.id),r].sort((x,y)=>y.at-x.at);drawRun(r)};

// espace pris sur le téléphone : l'iPhone ne le montre pas pour un raccourci
async function space(){try{let map=0,ph=0,rest=0;for(const n of await caches.keys())if(/^(jm|fond)-/.test(n)){const c=await caches.open(n);for(const q of await c.keys())map+=(await(await c.match(q,{ignoreVary:true})).blob()).size}
    for(const f of await px('readonly',o=>o.getAll()))ph+=f.data.byteLength;rest+=JSON.stringify(await tx('readonly',o=>o.getAll())).length;for(const k of Object.keys(localStorage))if(k.startsWith('jm-'))rest+=2*localStorage[k].length;
    const mo=v=>v<1e5?'moins de 0,1 Mo':v<1e9?n1(v/1e6)+' Mo':n1(v/1e9)+' Go';$('lsize').textContent=`Espace utilisé : ${mo(map+ph+rest)}. Carte ${mo(map)}, photos ${ph?mo(ph):'aucune'}, points et runs ${mo(rest)}.`;$('lsize').hidden=false}catch{$('lsize').hidden=true}}

// ---------- bulletin d'avalanche (Avalanche Canada) ----------
// On demande toutes les régions qui touchent la carte, par des points fixes, jamais la position du téléphone. Le bulletin affiché est celui de l'endroit au centre de l'écran. Le dernier bulletin est gardé pour la montagne, avec sa date de fin bien visible.
const AV='https://api.avalanche.ca/forecasts/',DGR={low:['#52ba4a'],moderate:['#fff300'],considerable:['#f7941e'],high:['#ed1c24','#fff'],extreme:['#231f20','#fff']},ELV=['alp','tln','btl'],
  ASP=['n','ne','e','se','s','sw','w','nw'],ASPF={n:'N',ne:'NE',e:'E',se:'SE',s:'S',sw:'SO',w:'O',nw:'NO'},LIK={unlikely:'improbable',possible:'possible',likely:'probable',verylikely:'très probable',almostcertain:'presque certain'},LIKE={unlikely:'unlikely',possible:'possible',likely:'likely',verylikely:'very likely',almostcertain:'almost certain'};
const AVT={fr:{prob:'Problèmes d’avalanche',adv:'Conseils sur le terrain',all:'toutes les orientations',trig:'Déclenchement : ',size:'Taille : ',to:' à ',of:' sur 5',conf:'Confiance : ',none:'Aucune cote',sep:' : '},en:{prob:'Avalanche problems',adv:'Terrain and travel advice',all:'all aspects',trig:'Likelihood: ',size:'Size: ',to:' to ',of:' of 5',conf:'Confidence: ',none:'No rating',sep:': '}};
let avd=store.get('jm-av2',null);{const o=store.get('jm-av',null);if(!avd&&o?.fr&&o.en)avd={at:o.at,z:[{g:null,fr:o.fr,en:o.en}]}}
// g : contours de la région [polygone[anneau[lon,lat]]] ; null = vieux bulletin gardé avant les zones
const dans=(g,lo,la)=>g.some(P=>{let k=false;for(const A of P)for(let i=0,j=A.length-1;i<A.length;j=i++){const[a,b]=A[i],[c,d]=A[j];if((b>la)!==(d>la)&&lo<(c-a)*(la-b)/(d-b)+a)k=!k}return k});
const avIci=()=>{if(!avd)return-1;const[la,lo]=toLL(C.target.x,C.target.z);return avd.z.findIndex(z=>!z.g||dans(z.g,lo,la))};
let avLang='en',avTry=0,avBusy=false,avErr='';
const okAv=d=>d?.report&&isFinite(Date.parse(d.report.validUntil))&&isFinite(Date.parse(d.report.dateIssued))&&Array.isArray(d.report.dangerRatings);
// on garde le texte et les cotes, pas les images
const slim=d=>({url:d.url,owner:d.owner?.display,notes:(d.notifications??[]).map(n=>({type:n.type,content:n.content})),report:{...d.report,problems:(d.report.problems??[]).map(({factors,...q})=>q)}});
async function getAv(){const old=!avd||!avd.z[0].g||avd.z.some(z=>Date.now()>Date.parse(z.fr.report.validUntil));if(avBusy||Date.now()-avTry<(old?30e3:6e5))return;avBusy=true;avTry=Date.now();drawAv();
  try{const get=async u=>{const r=await fetch(AV+u,{signal:AbortSignal.timeout?.(20000),credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw 0;return r.json()};
    const F=(await get('en/areas')).features.map(f=>({id:f.id??f.properties?.id,g:(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).map(P=>P.map(A=>A.map(q=>[+(+q[0]).toFixed(4),+(+q[1]).toFixed(4)]))),n:[]}));
    for(let x=X0+1000;x<X1;x+=2500)for(let z=Z0+1000;z<Z1;z+=2500){const[la,lo]=toLL(x,z);for(const f of F)if(dans(f.g,lo,la)){f.n.push([la,lo]);break}}
    const L=F.filter(f=>f.n.length);if(!L.length)throw 0;
    const z=await Promise.all(L.map(async f=>{const m=[0,1].map(i=>f.n.reduce((a,q)=>a+q[i],0)/f.n.length),q=f.n.reduce((a,b)=>Math.hypot(b[0]-m[0],b[1]-m[1])<Math.hypot(a[0]-m[0],a[1]-m[1])?b:a);
      const one=async l=>{const d=await get(`${l}/products/point?lat=${q[0].toFixed(3)}&long=${q[1].toFixed(3)}`);if(!okAv(d))throw 0;return slim(d)};const[fr,en]=await Promise.all([one('fr'),one('en')]);return{g:f.g,fr,en}}));
    avd={at:Date.now(),z};if(store.set('jm-av2',avd)){avErr='';try{localStorage.removeItem('jm-av')}catch{}}else avErr='Pas assez de place pour garder ce bulletin hors ligne.'}
  catch{avErr=navigator.onLine===false?'Pas de réseau.':'Je n’ai pas pu joindre Avalanche Canada.'}avBusy=false;drawAv()}
const el=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e},when=t=>new Date(t).toLocaleString('fr-CA',{weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit'});
const link=(t,u)=>{const a=el('a',t);a.href=u;a.target='_blank';a.rel='noopener noreferrer';return a};
// le texte reçu est reconstruit balise par balise : rien d'autre que du texte et des liens https ne passe
function rich(html,to){const go=(n,t)=>{for(const c of n.childNodes){if(c.nodeType===3){t.append(c.data);continue}if(c.nodeType!==1)continue;const g=c.tagName.toLowerCase();if(/^(script|style|iframe|svg|img)$/.test(g))continue;let e=t;if(/^(p|ul|ol|li|strong|em|b|i|br)$/.test(g)){e=document.createElement(g);t.append(e)}else if(g==='a'&&/^https:\/\//.test(c.getAttribute('href')??'')&&c.textContent.trim()){e=link('',c.getAttribute('href'));t.append(e)}go(c,e)}};go(new DOMParser().parseFromString(String(html??''),'text/html').body,to);for(const q of to.querySelectorAll('p,li'))if(!q.textContent.trim())q.remove();return to}
let avVu=-1;
function drawAv(){const o=$('avb');o.textContent='';$('avmsg').textContent=avBusy?'Je cherche le bulletin du jour…':avErr;if(!avd){if(!avBusy)o.append(el('p','Aucun bulletin gardé sur ce téléphone. Ouvre cet onglet avec du réseau avant de partir.','avx'));return}
  const k=avVu=avIci();if(k<0){o.append(el('p','Aucun bulletin d’avalanche ne couvre l’endroit sous le repère rouge. Déplace la carte.','avx'));return}
  if(avd.z.length>1)o.append(el('p','Bulletin au repère rouge'+(prov()?', '+prov():'')+'. Déplace la carte pour voir une autre zone.','sm'));
  const d=avd.z[k][avLang],r=d.report,X=AVT[avLang],fr=avLang==='fr',end=Date.parse(r.validUntil),dead=Date.now()>end;
  if(dead){const x=el('p',null,'avx');x.append(el('b','Bulletin expiré'),` depuis ${when(end)}. Les conditions ont pu changer. Ne t’y fie pas pour décider : va chercher le nouveau avec du réseau.`);o.append(x)}
  for(const n of d.notes){const x=rich(n.content,el('p',null,'avx'));if(n.type==='spaw'){x.textContent='';x.append(el('b','Avertissement spécial d’avalanche en vigueur. '),link('Lire l’avertissement','https://avalanche.ca/spaw'))}if(x.textContent.trim())o.append(x)}
  const top=el('div',null,'avtop'),g=el('button',fr?'English':'Français','alt');g.onclick=()=>{avLang=fr?'en':'fr';drawAv()};top.append(el('p',`Publié ${when(r.dateIssued)}. Valide jusqu’à ${when(end)}.`,'sm'),g);o.append(top);if(fr)o.append(el('p','Traduction parfois inexacte. L’anglais est la version à suivre.','sm'));
  if(r.dangerRatings.length){const t=el('table'),hd=el('tr');hd.append(el('th',''));for(const k of r.dangerRatings)hd.append(el('th',k.date?.display));t.append(hd);
    for(const e of ELV){const w=el('tr'),q=r.dangerRatings.map(k=>k.ratings?.[e]);w.append(el('th',q.find(Boolean)?.display??e));for(const k of q){const v=k?.rating?.value,c=DGR[v],td=el('td'),[,nb,wd]=/^(\d)\s*-\s*(.+)$/.exec(k?.rating?.display??'')??[];if(nb)td.append(el('b',nb),wd);else td.textContent=k?.rating?.display??X.none;td.style.background=c?.[0]??'#dde7ee';if(c?.[1])td.style.color=c[1];w.append(td)}t.append(w)}if(dead)t.style.opacity=.45;o.append(t)}
  else o.append(el('p','Ce bulletin ne donne pas de cote de danger. Lis le texte ci-dessous.','avx'));
  for(const m of[r.message,r.highlights])if(m)o.append(rich(m,el('div',null,'avt')));
  if(r.problems.length)o.append(el('h3',X.prob));
  for(const q of r.problems){const b=el('div',null,'avp'),D=q.data??{},ae=D.aspectElevations??[];b.append(el('b',q.type?.display));const by=ELV.map(e=>[e,ASP.filter(a=>ae.includes(a+'_'+e))]).filter(v=>v[1].length),nm=e=>D.elevations?.find(v=>v.value===e)?.display??(fr?{alp:'Alpin',tln:'Limite forestière',btl:'Sous la limite forestière'}:{alp:'Alpine',tln:'Treeline',btl:'Below treeline'})[e],tx=a=>a.length===8?X.all:a.map(v=>fr?ASPF[v]:v.toUpperCase()).join(', ');
    for(const[e,a]of by){const n=nm(e);b.append(el('small',n[0].toUpperCase()+n.slice(1)+X.sep+tx(a)))}
    const L=(D.likelihood?.value??'').split('_').filter(v=>LIK[v]).map(v=>(fr?LIK:LIKE)[v]),z=D.expectedSize;if(L.length)b.append(el('small',X.trig+L.reverse().join(X.to)));if(z?.min)b.append(el('small',X.size+(fr?n1(+z.min):(+z.min).toFixed(1))+X.to+(fr?n1(+z.max):(+z.max).toFixed(1))+X.of));b.append(rich(q.comment,el('div',null,'avt')));o.append(b)}
  const adv=r.terrainAndTravelAdvice??[];if(adv.length){o.append(el('h3',X.adv));const u=el('ul',null,'avt');for(const a of adv)rich(a,u.appendChild(el('li')));o.append(u)}
  for(const q of r.summaries??[]){const b=el('details');b.append(el('summary',q.type?.display),rich(q.content,el('div',null,'avt')));o.append(b)}
  if(r.confidence?.rating?.display){const b=el('p',X.conf+r.confidence.rating.display+'. '+(r.confidence.statements??[]).join(' '),'sm');o.append(b)}
  const c=el('p',null,'sm');c.append('Source : ',link(d.owner||r.forecaster||'Avalanche Canada','https://avalanche.ca'),'. ',link('Voir le bulletin original',/^https:\/\/(www\.)?avalanche\.ca\//.test(d.url)?d.url:'https://avalanche.ca'),`. Région : ${r.title}. Pris le ${when(avd.at)}.`);
  o.append(c,el('p','Ce bulletin couvre toute la région. Il ne dit pas si une pente précise est sécuritaire.'+'','sm'));}
if(solo){$('bav').hidden=false;$('bav').onclick=()=>{panel('av');if(!$('av').hidden){drawAv();getAv()}};$('av').querySelector('.x').onclick=()=>panel('av');addEventListener('online',()=>getAv());document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(!$('av').hidden)drawAv();getAv()}});setTimeout(getAv,3000)}

// ---------- météo ---------- (Open-Meteo : un point haut et un point bas par carré de 9 km, tous pris d'avance pour marcher sans réseau)
const prov=()=>{let b=null,m=8000;for(const o of lieux){const d=Math.hypot(o.v.x-C.target.x,o.v.z-C.target.z);if(d<m){m=d;b=o}}return b?'près de '+b.el.firstChild.textContent:''};
const MC=Math.round((X1-X0)/9000),MR=Math.round((Z1-Z0)/9000);let met=store.get('jm-met',null),metTry=0,metBusy=false,metErr='',metVu=-1,metPts=null;
const metIci=()=>cl(Math.floor((C.target.z-Z0)/9000),0,MR-1)*MC+cl(Math.floor((C.target.x-X0)/9000),0,MC-1);
const points=()=>{if(metPts)return metPts;metPts=[];for(let r=0;r<MR;r++)for(let c=0;c<MC;c++){let hi=[-1],lo=[1e9];for(let j=r*300;j<=r*300+300;j+=5)for(let i=c*300;i<=c*300+300;i+=5){const y=hN(j,i);if(y>hi[0])hi=[y,i,j];if(y<lo[0])lo=[y,i,j]}
  metPts.push([hi,lo].map(([y,i,j])=>[...toLL(X0+i*S,Z0+j*S),Math.round(y)]))}return metPts};
async function getMet(){if(metBusy||met&&Date.now()-met.at<72e5||Date.now()-metTry<6e4)return;metBusy=true;metTry=Date.now();drawMet();
  try{const P=points(),ask=async(w,v)=>{const f=(i,n)=>P.map(p=>n==null?p[w][i]:p[w][i].toFixed(n)).join(),r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${f(0,3)}&longitude=${f(1,3)}&elevation=${f(2)}&hourly=${v}&forecast_days=5&timezone=America%2FVancouver&timeformat=unixtime`,{signal:AbortSignal.timeout?.(25000),credentials:'omit',referrerPolicy:'no-referrer'});
      if(r.status===429)throw 429;if(!r.ok)throw 0;const d=await r.json();if(!Array.isArray(d)||d.length!==P.length)throw 0;return d};
    const re=async(w,v)=>{for(let n=0;;n++)try{return await ask(w,v)}catch(e){if(n>2||navigator.onLine===false)throw e;await new Promise(k=>setTimeout(k,2500*(n+1)))}};
    const[A,B]=await Promise.all([re(0,'temperature_2m,snowfall,rain,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,freezing_level_height'),re(1,'temperature_2m')]);
    const off=A[0].utc_offset_seconds,Q=t=>Math.floor((t+off)/21600),k0=Q(A[0].hourly.time[0]),num=v=>typeof v==='number'&&isFinite(v);let vu=0;
    const z=A.map((a,i)=>{const H=a.hourly,b=B[i].hourly,p=[];const g=k=>p[k]??={t:[],b:[],c:[],f:[],n:0,r:0,v:0,g:0,d:0};
      H.time.forEach((t,h)=>{const q=g(Q(t)-k0),y=Q(t-3600)-k0;if(num(H.temperature_2m[h])){q.t.push(H.temperature_2m[h]);vu++}if(num(b.temperature_2m[h]))q.b.push(b.temperature_2m[h]);if(num(H.weather_code[h]))q.c.push(H.weather_code[h]);if(num(H.freezing_level_height[h]))q.f.push(H.freezing_level_height[h]);
        if(y>=0){g(y).n+=+H.snowfall[h]||0;g(y).r+=+H.rain[h]||0}if(H.wind_speed_10m[h]>q.v){q.v=H.wind_speed_10m[h];q.d=H.wind_direction_10m[h]}if(H.wind_gusts_10m[h]>q.g)q.g=H.wind_gusts_10m[h]});
      const mm=l=>l.length?[Math.round(Math.min(...l)),Math.round(Math.max(...l))]:[null,null];
      return p.map(q=>[...mm(q.t),...mm(q.b),+q.n.toFixed(1),+q.r.toFixed(1),Math.round(q.v),Math.round(q.g),Math.round(q.d),q.f.length?Math.round(q.f.reduce((a,b)=>a+b,0)/q.f.length/50)*50:null,ciel(q)])});
    if(!vu)throw 0;met={at:Date.now(),off,k0,a:P.map(p=>[p[0][2],p[1][2]]),z};metErr=store.set('jm-met',met)?'':'Pas assez de place pour garder la météo hors ligne.'}
  catch(e){metErr=e===429?'Le service météo est trop demandé en ce moment. Réessaie plus tard.':navigator.onLine===false?'Pas de réseau.':'Je n’ai pas pu joindre le service météo.'}metBusy=false;drawMet()}
// 0 clair, 1 passages nuageux, 2 couvert, 3 brouillard, 4 neige, 5 pluie, 6 neige et pluie, 7 pluie verglaçante, 8 orage
const ciel=q=>{const c=q.c,m=[...c].sort((a,b)=>a-b)[c.length>>1]??2;return c.some(v=>v>=95)?8:c.some(v=>[56,57,66,67].includes(v))?7:q.n>=.5&&q.r>=.5?6:q.n>=.5?4:q.r>=.5?5:m>=51?(q.n>q.r?4:5):m>=45?3:m===3?2:m===2?1:0};
const CIEL=[['☀️','Clair'],['⛅','Passages nuageux'],['☁️','Couvert'],['🌫️','Brouillard'],['🌨️','Neige'],['🌧️','Pluie'],['🌨️','Neige et pluie'],['🧊','Pluie verglaçante'],['⛈️','Orage']],ROSE=['N','NE','E','SE','S','SO','O','NO'];
const nc=v=>v<1?n1(v):String(Math.round(v)),dg=v=>v==null?'?':String(v).replace('-','−')+'°',iv=(a,b)=>a===b?dg(a):dg(a).slice(0,-1)+' à '+dg(b);
function drawMet(){if($('met').hidden)return;const o=$('metb');o.textContent='';$('metmsg').textContent=metBusy?'Je cherche la météo…':metErr;
  if(!met){if(!metBusy)o.append(el('p','Aucune météo gardée sur ce téléphone. Ouvre cet onglet avec du réseau avant de partir.','avx'));return}
  const i=metVu=metIci(),Z=met.z[i],[hi,lo]=met.a[i],now=Math.floor((Date.now()/1000+met.off)/21600)-met.k0,age=(Date.now()-met.at)/36e5,n=prov();
  o.append(el('p','Au repère rouge'+(n?', '+n:''),'metz'),el('p',`Déplace la carte pour voir une autre zone. En haut : ${hi.toLocaleString('fr-CA')} m. En bas : ${lo.toLocaleString('fr-CA')} m.`,'sm'));
  if(now>=Z.length){o.append(el('p','Cette météo est trop vieille. Ouvre l’app avec du réseau pour en avoir une nouvelle.','avx'));return}
  if(age>18)o.append(el('p',`Cette météo date de ${when(met.at)}. Elle a pu changer.`,'avx'));
  for(let d=now>>2;d*4<Z.length;d++){const L=[0,1,2,3].map(k=>d*4+k>=now?Z[d*4+k]:null),K=L.filter(Boolean);if(!K.length)continue;
    const day=new Date(((met.k0+d*4)*21600+43200)*1000).toLocaleDateString('fr-CA',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}),sn=K.reduce((a,q)=>a+q[4],0),ra=K.reduce((a,q)=>a+q[5],0),F=K.map(q=>q[9]).filter(v=>v!=null),bs=K.flatMap(q=>[q[2],q[3]]).filter(v=>v!=null);
    const b=el('div',null,'metd'),t=el('div',null,'metg');b.append(el('h3',day));
    b.append(el('p',[sn>=.5?`Neige : ${nc(sn)} cm`:'Pas de neige',ra>=.5&&`Pluie : ${nc(ra)} mm`,F.length&&(Math.max(...F)<=lo?'Gel jusqu’en bas':`Gel au-dessus de ${Math.max(...F).toLocaleString('fr-CA')} m`),bs.length&&`En bas : ${iv(Math.min(...bs),Math.max(...bs))}`].filter(Boolean).join('. ')+'.','sm'));
    L.forEach((q,k)=>{const c=el('div',null,'metc');c.append(el('small',['0 à 6 h','6 à 12 h','12 à 18 h','18 à 24 h'][k]));if(!q){c.style.opacity=.35;c.append(el('span','Passé','sm'));t.append(c);return}
      const e=el('i',CIEL[q[10]][0]);e.setAttribute('role','img');e.setAttribute('aria-label',CIEL[q[10]][1]);c.append(e,el('b',iv(q[0],q[1])));if(q[4]>=.5)c.append(el('em',nc(q[4])+' cm'));if(q[5]>=.5)c.append(el('em',nc(q[5])+' mm'));c.append(el('span',`${ROSE[Math.round(q[8]/45)%8]} ${q[6]} km/h`),el('span',`raf. ${q[7]}`));t.append(c)});
    b.append(t);o.append(b)}
  const c=el('p',null,'sm');c.append('Températures, neige et vent calculés pour le point haut de la zone (carré de 9 km). Prévision automatique : ',link('Open-Meteo','https://open-meteo.com/'),' (CC BY 4.0). Prise le '+when(met.at)+'.');o.append(c)}
if(solo){$('bmet').hidden=false;$('bmet').onclick=()=>{panel('met');drawMet();if(!$('met').hidden)getMet()};$('met').querySelector('.x').onclick=()=>panel('met');addEventListener('online',()=>getMet());document.addEventListener('visibilitychange',()=>{if(!document.hidden){drawMet();getMet()}});setTimeout(getMet,6000)}
// les panneaux ouverts suivent l'endroit regardé
// le panneau cache le bas de l'écran : on glisse la vue pour que l'endroit visé reste visible au-dessus, sous le repère rouge
let glis=0,glisW=0;const viser=()=>{const p=!$('av').hidden?$('av'):!$('met').hidden?$('met'):null,W=innerWidth,Q=innerHeight,top=p?p.getBoundingClientRect().top:0,mid=p?Math.max(60,(66+top)/2):Q/2,want=Q/2-mid;
  if(glis!==want||glisW!==W*1e4+Q){const d=want-glis;glis=calm||Math.abs(d)<1.5?want:glis+d*.25;glisW=W*1e4+Q;if(glis)cam.setViewOffset(W,Q,0,glis,W,Q);else cam.clearViewOffset();dirty=dirty||glis!==want}
  $('vise').hidden=!p;if(p)$('vise').style.top=Q/2-glis+'px'};
let vuT=0;const suivre=()=>{const n=performance.now();if(n-vuT<250){dirty=true;return}vuT=n;if(!$('av').hidden&&avd&&avIci()!==avVu)drawAv();if(!$('met').hidden&&met&&metIci()!==metVu)drawMet()};

// ---------- hors ligne ----------
if(solo){const o=$('off'),pill=$('offb'),saw=m=>{o.hidden=false;o.textContent=m;pill.hidden=!m};let hush=0;
  const show=(m,k=0)=>{clearTimeout(hush);saw(m);$('offt').textContent=m;if(k)hush=setTimeout(()=>pill.hidden=true,k)};$('offx').onclick=()=>pill.hidden=true;
  const home=matchMedia('(display-mode:standalone)').matches||navigator.standalone===true,wait=t=>new Promise(r=>setTimeout(r,t)),opt={ignoreSearch:true,ignoreVary:true};
  // on compte les fichiers vraiment gardés, au lieu de se fier au navigateur, et on va chercher ceux qui manquent
  const left=async()=>{const L=await(await fetch('fichiers.json')).json(),c=await caches.open(L.v),b=await caches.open(L.b),at=f=>f.startsWith('fond1/')?b:c,m=[];for(const f of L.f)if(!await at(f).match(f,opt))m.push(f);return{L,at,m}};
  let told=0;const watchSw=()=>{let asked=0;navigator.serviceWorker.addEventListener('controllerchange',()=>asked&&location.reload())
    // une mise à jour attend que l'app soit bien ouverte et que rien ne soit en cours ; sinon elle s'installe à la prochaine ouverture
    ;return r=>{const go=w=>{if(w&&navigator.serviceWorker.controller&&!sel&&!rec&&$('runs').hidden&&$('list').hidden&&$('av').hidden&&performance.now()<25000){asked=1;w.postMessage('go')}};go(r.waiting);const f=()=>{const w=r.installing;w?.addEventListener('statechange',()=>w.state==='installed'&&go(w))};f();r.addEventListener('updatefound',f)}},swap=watchSw();
  const keepOff=async()=>{const reg=()=>navigator.serviceWorker.register('sw.js').catch(()=>navigator.serviceWorker.getRegistration());let r=await reg();
    for(let n=0,bad=0;n<400;n++){const{L,at,m}=await left();
      if(!m.length&&r?.active){const k=await navigator.storage?.persist?.().catch(()=>false);const T='Prête hors ligne : la carte est sur ce téléphone.';if(home||k)show(T,told?8000:1);else show(T+' Ajoute-la à l’écran d’accueil, puis ouvre-la une fois de là avec du réseau.',15000);if(!told)pill.hidden=home;swap(r);return}
      told=1;show(`Je garde la carte pour le hors ligne : ${L.f.length-m.length} sur ${L.f.length}. Laisse l’app ouverte.`);
      if(!r?.active&&(r?.installing||r?.waiting)){await wait(500);continue}
      if(m.length){try{const f=m[0],a=await fetch(new Request(f,{cache:'reload'}));if(!a.ok)throw 0;await at(f).put(f,a);bad=0}catch{if(++bad>5)throw 0;await wait(1500*bad)}}else{r=await reg();await wait(500)}}throw 0};
  if('serviceWorker'in navigator&&'caches'in self){const again=()=>keepOff().catch(async()=>{show('Pas encore prête hors ligne. Il faut du réseau : laisse l’app ouverte, je réessaie.');await wait(8000);again()});again()}
  else show('Ici, la carte ne peut pas marcher sans réseau. Ouvre le lien dans Safari, pas dans une autre app ni en navigation privée, puis ajoute-la à l’écran d’accueil.')}

// ---------- noms des montagnes et des villes ---------- (les plus importants d'abord, sans chevauchement)
let lieux=[];
fetch('noms.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(L=>{lieux=L.map(([n,la,lo,t,al,p])=>{const[x,z]=toXZ(la,lo),el=document.createElement('div');el.className='nm '+t;el.append(document.createElement('b'));el.firstChild.textContent=n;if(al){const s=document.createElement('small');s.textContent=al.toLocaleString('fr-CA')+' m';el.append(s)}
  $('noms').append(el);const o={el,p,v:new T.Vector3(x,hAt(x,z)+15,z),on:false,w:0,h:0};return o});document.fonts?.ready.then(()=>{for(const o of lieux)o.w=0;dirty=true});dirty=true}).catch(()=>$('lnoms').hidden=true);
// couleur au choix, avec un contour pâle si elle est foncée pour rester lisible
const paintNoms=()=>{for(const t of['m','v']){const c=cols['n:'+t]??'#ffffff',[r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),st=$('noms').style;st.setProperty('--'+t,c);st.setProperty('--'+t+'h',r*.3+g*.59+b*.11<115?'#ffffff':'#0b1c2b')}};paintNoms();
for(const t of['m','v'])swatch($('nc'+t),cols['n:'+t]??'#ffffff',c=>{if(!recol('n:'+t,c)){$('lmsg').textContent='Le téléphone refuse d’enregistrer la couleur.';return false}paintNoms()});
const TL=[['Petit',.8],['Normal',1],['Gros',1.35],['Énorme',1.75]],sizeNoms=k=>{$('noms').style.setProperty('--z',TL[k][1]);[...$('ncz').children].forEach((b,i)=>b.ariaPressed=String(i===k));for(const o of lieux)o.w=0;dirty=true};
TL.forEach(([n],k)=>{const b=document.createElement('button');b.type='button';b.textContent=n;b.onclick=()=>{if(!store.set('jm-nsz',k))$('lmsg').textContent='Le téléphone refuse d’enregistrer la grosseur.';sizeNoms(k)};$('ncz').append(b)});{const k=store.get('jm-nsz',1);sizeNoms(TL[k]?k:1)}
$('bnc').onclick=()=>{const o=$('ncs').hidden;$('ncs').hidden=!o;$('bnc').ariaExpanded=String(o);if(o)$('ncs').scrollIntoView({block:'nearest'})};
function drawNoms(){const W=innerWidth,Q=innerHeight,ok=[[0,0,W,66],[W-70,0,W,248]],on=!!lay.noms;$('noms').hidden=!on;if(!on)return;
  for(const o of lieux){v.copy(o.v).project(cam);const d=cam.position.distanceTo(o.v);o.x=(v.x+1)/2*W;o.y=(1-v.y)/2*Q;o.ok=v.z<1&&o.x>-20&&o.x<W+20&&o.y>20&&o.y<Q-60;if(o.ok){if(!o.w){o.w=o.el.offsetWidth;o.h=o.el.offsetHeight}o.s=o.p-d*(o.p>9e4?0:.09)+(o.on?250:0)}}
  let n=0;for(const o of lieux.filter(o=>o.ok).sort((a,b)=>b.s-a.s)){const b=[o.x-o.w/2-5,o.y-o.h-3,o.x+o.w/2+5,o.y+3];let k=n<16&&b[0]>0&&b[2]<W&&!ok.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1])&&!hidden(o.v);if(k){ok.push(b);n++}o.k=k}
  for(const o of lieux){const k=o.ok&&o.k;if(k)o.el.style.transform=`translate(${o.x-o.w/2}px,${o.y-o.h}px)`;if(k!==o.on){o.on=k;o.el.style.opacity=k?1:0}}}

const v=new T.Vector3();
function frame(now){requestAnimationFrame(frame);if(!$('lock').hidden)return;
  if(flyTo){const k=Math.min(1,(now-flyTo.s)/flyTo.d),e=k<0?0:k*k*(3-2*k);cam.position.lerpVectors(flyTo.p0,flyTo.p,e);C.target.lerpVectors(flyTo.t0,flyTo.t,e);if(k===1)flyTo=null;dirty=true}
  C.update();if(!dirty)return;dirty=false;viser();
  const t=C.target,x=cl(t.x,X0,X1),z=cl(t.z,Z0,Z1);cam.position.x+=x-t.x;cam.position.z+=z-t.z;t.x=x;t.z=z;
  if(!flyTo){const dy=(hAt(t.x,t.z)-t.y)*.2;if(Math.abs(dy)>.2){t.y+=dy;cam.position.y+=dy;dirty=true}}
  if(inside(cam.position.x,cam.position.z)){const m=hAt(cam.position.x,cam.position.z)+40;if(cam.position.y<m)cam.position.y=m}
  {const c=cam.position,n=cl((c.y-hAt(c.x,c.z))*.15,15,200);if(Math.abs(n-cam.near)>cam.near*.1){cam.near=n;cam.updateProjectionMatrix()}}
  cam.lookAt(t);cam.updateMatrixWorld();lod();detail();
  R.render(scene,cam);
  for(const e of pins.values()){v.copy(e.v).project(cam);const off=v.z>1||Math.abs(v.x)>1.2||Math.abs(v.y)>1.2;e.el.style.display=off?'none':'';if(!off){e.el.style.transform=`translate(${(v.x+1)/2*innerWidth}px,${(1-v.y)/2*innerHeight}px) translate(-50%,-100%)`;e.el.style.opacity=hidden(e.v)?.35:1}}
  drawNoms();drawMe();if(!$('av').hidden||!$('met').hidden)suivre();
  $('north').firstElementChild.style.transform=`rotate(${C.getAzimuthalAngle()}rad)`;
}
setOv(store.get('jm-ov',0));for(const k of['cont','ski','skidoo','pts','noms'])setLay(k,lay[k]);setBg(bg);const g0=store.get('jm-gpx',null);if(g0)track(g0);{const o=store.get('jm-gpx-old',null);if(o&&store.set('jm-undo',[{t:'gpx',o:o.o,g:o.n,n:o.n??'Trace GPX'},...undo])){undo=store.get('jm-undo',[]);store.set('jm-gpx-old',null)}}draw();
requestAnimationFrame(frame);bar(100,'C’est parti !');
self.jm={cam,C,hit,terrain,toXZ,toLL,R,redraw:()=>dirty=true};
setTimeout(()=>{$('splash').style.opacity=0;setTimeout(()=>$('splash').remove(),500)},400);

// copie en ligne des points (dans Claude), pour les retrouver sur un autre appareil
self.claude?.use?.('db').then(async d=>{if(!d)return;db=d;
  for(const id of store.get('jm-del',[]))await d.doc('points/'+id).delete().catch(()=>{});store.set('jm-del',[]);
  for(const p of mine)if(!p.sent)await push(p);
  d.collection('points').onSnapshot(s=>{if(s.metadata?.fromCache)return;const on=s.docs.map(q=>({id:q.id,...q.data(),sent:1})).filter(p=>isFinite(p.lat)&&isFinite(p.lon)).map(p=>({...p,name:String(p.name)}));
    const wait=mine.filter(p=>!p.sent),gone=store.get('jm-del',[]);mine=[...on.filter(o=>!gone.includes(o.id)&&!wait.some(p=>p.id===o.id)),...wait].sort((a,b)=>(a.at||0)-(b.at||0));keep();$('sync').textContent='Points sauvegardés aussi en ligne, dans ton compte.';draw()},e=>console.warn(e));
}).catch(e=>console.warn(e));
}
