// Code 128 çözücü (kamera görüntüsünden). BarcodeDetector olmayan tarayıcılar (iPhone) için.
const C128P="212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(' ');
function decode128Row(lum,w){
 // lum: satır parlaklık değerleri (0-255). Sonuç: metin veya null
 let mn=255,mx=0;for(let i=0;i<w;i++){const v=lum[i];if(v<mn)mn=v;if(v>mx)mx=v}
 if(mx-mn<40)return null;
 const th=(mn+mx)/2,runs=[];let cur=lum[0]<th,last=0;
 for(let i=1;i<w;i++){const d=lum[i]<th;if(d!==cur){const t=i-1+(th-lum[i-1])/(lum[i]-lum[i-1]);runs.push(t-last);last=t;cur=d}}
 runs.push(w-1-last);
 // runs[0]'ın rengi: lum[0]<th ise koyu (çubuk)
 const firstDark=lum[0]<th;
 return scanRuns(runs,firstDark)||scanRuns([...runs].reverse(),((runs.length%2===1)?firstDark:!firstDark))}
const C128Q=C128P.map(p=>p.length===6?[+p[0]+ +p[1],+p[1]+ +p[2],+p[2]+ +p[3],+p[3]+ +p[4],+p[4]+ +p[5]]:null);
function match(runs,i){
 // Kenar-kenara (çubuk+boşluk) uzunlukları eşik hatasından etkilenmez
 let t=0;for(let k=0;k<6;k++)t+=runs[i+k];
 const u=t/11,q=[runs[i]+runs[i+1],runs[i+1]+runs[i+2],runs[i+2]+runs[i+3],runs[i+3]+runs[i+4],runs[i+4]+runs[i+5]].map(x=>x/u);
 let best=-1,be=1e9;
 for(let p=0;p<106;p++){const c=C128Q[p];if(!c)continue;let e=0;for(let k=0;k<5;k++)e+=Math.abs(q[k]-c[k]);if(e<be){be=e;best=p}}
 return be<1.5?best:-1}
function isStop(runs,j){
 if(j+7>runs.length)return false;
 let t=0;for(let k=0;k<7;k++)t+=runs[j+k];const u=t/13,P=[5,6,4,2,2,3];let e=0;
 for(let k=0;k<6;k++)e+=Math.abs((runs[j+k]+runs[j+k+1])/u-P[k]);
 return e<1.6}
function scanRuns(runs,firstDark){
 for(let i=firstDark?0:1;i+6<=runs.length;i+=2){
  const st=match(runs,i);if(st<103||st>105)continue;
  const codes=[st];let j=i+6,ok=true;
  while(j+6<=runs.length){
   if(isStop(runs,j))break;
   const c=match(runs,j);
   if(c<0)break;
   if(c===106){break}
   codes.push(c);j+=6;
   if(codes.length>60){ok=false;break}}
  if(!ok||codes.length<4)continue;
  const sum=codes.slice(0,-1).reduce((t,x,k)=>t+(k===0?x:x*k),0)%103;
  if(sum!==codes[codes.length-1])continue;
  let set=st===103?'A':st===104?'B':'C',out='';
  for(const c of codes.slice(1,-1)){
   if(set==='C'){if(c<100)out+=String(c).padStart(2,'0');else if(c===100)set='B';else if(c===101)set='A'}
   else if(c<96){out+=String.fromCharCode(set==='A'&&c>=64?c-64:c+32)}
   else if(c===99)set='C';else if(c===100&&set==='A')set='B';else if(c===101&&set==='B')set='A'}
  if(out)return out}
 return null}
function decode128Image(data,w,h){
 const lum=new Float32Array(w),ys=[];
 for(let k=0;k<17;k++)ys.push(Math.round(h*(0.2+0.6*k/16)));
 for(const y of ys){
  for(let x=0;x<w;x++){const p=(y*w+x)*4;lum[x]=0.299*data[p]+0.587*data[p+1]+0.114*data[p+2]}
  const r=decode128Row(lum,w);if(r)return r}
 return null}
