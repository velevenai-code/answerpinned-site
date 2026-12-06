/* AnswerPinned optional 3D hero (CSS 3D, no library). Loaded only when the page opts in,
   after load + idle, and only on capable desktop devices. Falls back to the static hero otherwise. */
(function(){
  var d=document, w=window, hero=d.querySelector('[data-hero]');
  if(!hero) return;
  var css='.h3d{position:absolute;inset:0;pointer-events:none;perspective:900px;overflow:hidden;opacity:0;transition:opacity .8s ease}'+
  '.h3d.on{opacity:1}.h3d-stage{position:absolute;right:6%;top:50%;width:300px;height:300px;margin-top:-150px;transform-style:preserve-3d;transition:transform .25s ease-out}'+
  '.h3d-ring{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,255,255,.35);transform-style:preserve-3d;animation:h3dspin 18s linear infinite}'+
  '.h3d-ring:nth-child(2){inset:30px;border-color:rgba(156,240,228,.55);animation-duration:12s;animation-direction:reverse}'+
  '.h3d-ring:nth-child(3){inset:60px;border-style:dashed;border-color:rgba(255,255,255,.25);animation-duration:24s}'+
  '.h3d-pin{position:absolute;left:50%;top:50%;width:110px;height:110px;margin:-80px 0 0 -55px;transform-style:preserve-3d;animation:h3dfloat 5s ease-in-out infinite}'+
  '.h3d-pin i{position:absolute;inset:0;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:linear-gradient(135deg,#3dcebf,#0a6f65);box-shadow:inset -8px -8px 18px rgba(0,0,0,.25)}'+
  '.h3d-pin i:nth-child(2){transform:rotate(-45deg) translateZ(-14px);filter:brightness(.6)}.h3d-pin i:nth-child(3){transform:rotate(-45deg) translateZ(-7px);filter:brightness(.8)}'+
  '.h3d-pin b{position:absolute;inset:0;display:grid;place-items:center;font:800 34px/1 Inter,system-ui,sans-serif;color:#fff;transform:translateZ(2px)}'+
  '.h3d-shadow{position:absolute;left:50%;top:50%;width:90px;height:22px;margin:70px 0 0 -45px;border-radius:50%;background:rgba(0,0,0,.28);filter:blur(6px);transform:rotateX(70deg);animation:h3dshadow 5s ease-in-out infinite}'+
  '@keyframes h3dspin{from{transform:rotateX(68deg) rotateZ(0)}to{transform:rotateX(68deg) rotateZ(360deg)}}'+
  '@keyframes h3dfloat{0%,100%{transform:translateY(0) rotateY(-18deg)}50%{transform:translateY(-14px) rotateY(18deg)}}'+
  '@keyframes h3dshadow{0%,100%{opacity:.5;transform:rotateX(70deg) scale(1)}50%{opacity:.3;transform:rotateX(70deg) scale(.82)}}'+
  '@media (max-width:899px),(prefers-reduced-motion:reduce){.h3d{display:none}}';
  var s=d.createElement('style'); s.textContent=css; d.head.appendChild(s);
  var init=(hero.getAttribute('data-initials')||'').slice(0,2);
  var wrap=d.createElement('div'); wrap.className='h3d'; wrap.setAttribute('aria-hidden','true');
  wrap.innerHTML='<div class="h3d-stage"><div class="h3d-ring"></div><div class="h3d-ring"></div><div class="h3d-ring"></div>'+
    '<div class="h3d-shadow"></div><div class="h3d-pin"><i></i><i></i><i></i><b></b></div></div>';
  wrap.querySelector('b').textContent=init;
  hero.appendChild(wrap); hero.classList.add('has-3d');
  requestAnimationFrame(function(){wrap.classList.add('on')});
  var stage=wrap.querySelector('.h3d-stage'), raf=0;
  hero.addEventListener('pointermove',function(e){
    if(raf) return; raf=requestAnimationFrame(function(){raf=0;
      var r=hero.getBoundingClientRect(), x=(e.clientX-r.left)/r.width-.5, y=(e.clientY-r.top)/r.height-.5;
      stage.style.transform='rotateY('+(x*24)+'deg) rotateX('+(-y*18)+'deg)';});
  },{passive:true});
  // pause animations when the hero scrolls out of view (saves battery)
  if('IntersectionObserver' in w){ new IntersectionObserver(function(en){
    wrap.style.animationPlayState=''; var st=en[0].isIntersecting?'running':'paused';
    wrap.querySelectorAll('*').forEach(function(n){n.style.animationPlayState=st});}).observe(hero); }
})();
