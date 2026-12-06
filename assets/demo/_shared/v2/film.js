/* AnswerPinned optional scroll-scrub film (3D tier). Image sequence on a canvas; loaded only when not in lite mode.
   Static still stays as the fallback (data saver, slow network, low-power device, reduced motion, no JS). */
(function(){
var s=document.querySelector('[data-film]');if(!s)return;
var d=document.documentElement,cv=s.querySelector('canvas'),N=+s.dataset.frames||64,B=s.dataset.base,
set=matchMedia('(max-aspect-ratio: 1/1)').matches?'m':'d',im=[],cur=0,tgt=0,drawn=-1,raf=0,top=0,len=1,go=0,ctx=cv.getContext('2d',{alpha:false});
function pad(i){return('00'+(i+1)).slice(-3)}
function near(i){for(var k=0;k<N;k++){if(im[i-k]&&im[i-k].ok)return i-k;if(im[i+k]&&im[i+k].ok)return i+k}return -1}
function meas(){top=s.offsetTop;len=Math.max(1,s.offsetHeight-innerHeight)}
function size(){var r=Math.min(devicePixelRatio||1,2);cv.width=Math.round(cv.clientWidth*r);cv.height=Math.round(cv.clientHeight*r);drawn=-1;meas();kick()}
function tick(){raf=0;var p=Math.min(1,Math.max(0,(scrollY-top)/len));tgt=p*(N-1);cur+=(tgt-cur)*.18;if(Math.abs(tgt-cur)<.02)cur=tgt;
 var i=near(Math.round(cur));if(i>=0&&i!==drawn){var m=im[i],w=cv.width,h=cv.height,k=Math.max(w/m.naturalWidth,h/m.naturalHeight);ctx.drawImage(m,(w-m.naturalWidth*k)/2,(h-m.naturalHeight*k)/2,m.naturalWidth*k,m.naturalHeight*k);drawn=i;d.classList.add('film-on')}
 if(cur!==tgt)kick()}
function kick(){if(!raf)raf=requestAnimationFrame(tick)}
function load(i){if(im[i])return Promise.resolve();var m=new Image();im[i]=m;m.decoding='async';return new Promise(function(r){m.onload=function(){m.ok=1;drawn=-1;kick();r()};m.onerror=r;m.src=B+set+'/f'+pad(i)+'.webp'})}
function start(){if(go)return;go=1;var order=[0,N-1],i;for(i=8;i<N;i+=8)order.push(i);for(i=0;i<N;i++)if(order.indexOf(i)<0)order.push(i);
 (function nxt(){var b=order.splice(0,4);if(!b.length)return;Promise.all(b.map(load)).then(function(){setTimeout(nxt,40)})})()}
size();addEventListener('resize',size);addEventListener('scroll',kick,{passive:true});
if('IntersectionObserver' in window){var o=new IntersectionObserver(function(e){if(e[0].isIntersecting){o.disconnect();start()}},{rootMargin:'100% 0px'});o.observe(s)}else start();
})();
