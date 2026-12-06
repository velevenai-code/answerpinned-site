(function(){
var d=document.documentElement,N=__N__,st=document.getElementById('stage'),cv=document.getElementById('seq'),hero=document.getElementById('hero');
var beats=[].slice.call(document.querySelectorAll('.beat'));
/* Reveal fallback when CSS scroll-driven animations are unsupported */
var sda=window.CSS&&CSS.supports&&CSS.supports('animation-timeline','view()');
if(!sda&&'IntersectionObserver' in window){d.classList.add('io');var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px'});[].forEach.call(document.querySelectorAll('.rv'),function(el){io.observe(el)})}
/* 3D scan: loaded on tap only */
var dlg=document.getElementById('walk');
function closeWalk(){var f=dlg.querySelector('iframe');if(f)f.remove()}
document.getElementById('openwalk').onclick=function(){if(!dlg.querySelector('iframe')){var f=document.createElement('iframe');f.title='3D scan viewer (sample scan, CC BY 4.0)';f.src='splat/';f.allow='fullscreen';dlg.appendChild(f)}if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','')};
document.getElementById('closewalk').onclick=function(){closeWalk();if(dlg.close)dlg.close();else dlg.removeAttribute('open')};
dlg.addEventListener('close',closeWalk);
document.getElementById('full').onclick=function(){location.search='?full'};
if(!d.classList.contains('seq'))return;
/* Scroll-scrubbed image sequence: rAF-batched, reads layout once per scroll, writes only canvas + compositor props */
var set=matchMedia('(max-aspect-ratio: 1/1)').matches?'m':'d',imgs=new Array(N),started=false,cur=0,tgt=0,ctx=cv.getContext('2d',{alpha:false}),drawn=-1,raf=0,heroTop=0,heroLen=1;
function pad(i){return('00'+(i+1)).slice(-3)}
function measure(){heroTop=hero.offsetTop;heroLen=Math.max(1,hero.offsetHeight-innerHeight)}
function size(){var r=Math.min(devicePixelRatio||1,2);cv.width=Math.round(cv.clientWidth*r);cv.height=Math.round(cv.clientHeight*r);drawn=-1;measure();kick()}
function nearest(i){for(var k=0;k<N;k++){if(imgs[i-k]&&imgs[i-k].ok)return i-k;if(imgs[i+k]&&imgs[i+k].ok)return i+k}return -1}
function tick(){raf=0;var p=Math.min(1,Math.max(0,(scrollY-heroTop)/heroLen));tgt=p*(N-1);
 st.style.setProperty('--p',p.toFixed(3));
 var c=[[-.2,0,.2,.28],[.3,.38,.56,.64],[.68,.76,1.1,1.2]];
 for(var k=0;k<beats.length;k++){var a=c[k],b=beats[k],o=p<a[0]||p>a[3]?0:p<a[1]?(p-a[0])/(a[1]-a[0]):p>a[2]?1-(p-a[2])/(a[3]-a[2]):1;o=o*o*(3-2*o);var on=o>=.5;if(b._o!==o){b.style.setProperty('--o',o.toFixed(3));b._o=o}if(b._on!==on){b._on=on;b.setAttribute('aria-hidden',on?'false':'true');[].forEach.call(b.querySelectorAll('a'),function(x){x.tabIndex=on?0:-1})}}
 if(started){cur+=(tgt-cur)*0.22;if(Math.abs(tgt-cur)<0.02)cur=tgt;var i=nearest(Math.round(cur));
  if(i>=0&&i!==drawn){var im=imgs[i],cw=cv.width,ch=cv.height,s=Math.max(cw/im.naturalWidth,ch/im.naturalHeight),w=im.naturalWidth*s,h=im.naturalHeight*s;ctx.drawImage(im,(cw-w)/2,(ch-h)/2,w,h);drawn=i;if(!st.classList.contains('ready'))st.classList.add('ready')}
  if(cur!==tgt)kick()}
 if(!started&&p>0)start()}
function kick(){if(!raf)raf=requestAnimationFrame(tick)}
function load(i){if(imgs[i])return Promise.resolve();var im=new Image();imgs[i]=im;im.decoding='async';return new Promise(function(res){im.onload=function(){(im.decode?im.decode():Promise.resolve()).catch(function(){}).then(function(){im.ok=1;drawn=-1;kick();res()})};im.onerror=res;im.src='seq/'+set+'/f'+pad(i)+'.webp'})}
function start(){if(started)return;started=true;size();var order=[],seen={};[16,8,4,2,1].forEach(function(s){for(var i=0;i<N;i+=s)if(!seen[i]){seen[i]=1;order.push(i)}});if(!seen[N-1])order.push(N-1);
 var q=order,act=0;(function next(){while(act<6&&q.length){act++;load(q.shift()).then(function(){act--;next()})}})()}
['pointerdown','touchstart','wheel','keydown'].forEach(function(e){addEventListener(e,start,{once:true,passive:true})});
addEventListener('scroll',kick,{passive:true});addEventListener('resize',function(){measure();if(started)size();kick()});
measure();kick();
})();
