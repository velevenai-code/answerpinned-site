/* AnswerPinned optional 3D hero: CSS 3D scene choreographed with GSAP (self-hosted, ~28KB gz).
   The page loader only fetches this after load + idle, on wide, capable, non-reduced-motion devices;
   everyone else keeps the static hero. Total extra weight ~30KB gz (budget 200KB). */
(function(){
  var d=document, w=window, hero=d.querySelector('[data-hero]');
  if(!hero) return;
  function boot(){
    var gsap=w.gsap; if(!gsap) return;
    var css='.h3d{position:absolute;inset:0;pointer-events:none;perspective:900px;overflow:hidden}'+
    '.h3d-stage{position:absolute;right:7%;top:50%;width:300px;height:300px;margin-top:-150px;transform-style:preserve-3d}'+
    '.h3d-tilt{position:absolute;inset:0;transform:rotateX(68deg);transform-style:preserve-3d}'+
    '.h3d-ring{position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,255,255,.34)}'+
    '.h3d-ring.r2{inset:30px;border-color:rgba(156,240,228,.55)}.h3d-ring.r3{inset:60px;border-style:dashed;border-color:rgba(255,255,255,.24)}'+
    '.h3d-pin{position:absolute;left:50%;top:50%;width:110px;height:110px;margin:-80px 0 0 -55px;transform-style:preserve-3d}'+
    '.h3d-pin i{position:absolute;inset:0;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:linear-gradient(135deg,#3dcebf,#0a6f65);box-shadow:inset -8px -8px 18px rgba(0,0,0,.25)}'+
    '.h3d-pin i:nth-child(2){transform:rotate(-45deg) translateZ(-14px);filter:brightness(.6)}.h3d-pin i:nth-child(3){transform:rotate(-45deg) translateZ(-7px);filter:brightness(.8)}'+
    '.h3d-pin b{position:absolute;inset:0;display:grid;place-items:center;font:400 36px/1 "AP Display",Georgia,serif;color:#fff;transform:translateZ(2px)}'+
    '.h3d-shadow{position:absolute;left:50%;top:50%;width:90px;height:22px;margin:70px 0 0 -45px;border-radius:50%;background:rgba(0,0,0,.3);filter:blur(6px)}'+
    '@media (max-width:899px),(prefers-reduced-motion:reduce){.h3d{display:none}}';
    var s=d.createElement('style'); s.textContent=css; d.head.appendChild(s);
    var wrap=d.createElement('div'); wrap.className='h3d'; wrap.setAttribute('aria-hidden','true');
    wrap.innerHTML='<div class="h3d-stage"><div class="h3d-tilt"><div class="h3d-ring r1"></div><div class="h3d-ring r2"></div><div class="h3d-ring r3"></div></div>'+
      '<div class="h3d-shadow"></div><div class="h3d-pin"><i></i><i></i><i></i><b></b></div></div>';
    wrap.querySelector('b').textContent=(hero.getAttribute('data-initials')||'').slice(0,2);
    hero.appendChild(wrap); hero.classList.add('has-3d');
    var q=function(x){return wrap.querySelector(x)}, rings=wrap.querySelectorAll('.h3d-ring');
    var mm=gsap.matchMedia();
    mm.add({ok:'(min-width:900px) and (prefers-reduced-motion:no-preference)'},function(){
      // one authored moment: the pin drops onto the map rings, then idles
      var tl=gsap.timeline({defaults:{ease:'expo.out'}});
      tl.from(wrap,{autoAlpha:0,duration:.6})
        .from(rings,{scale:.4,autoAlpha:0,duration:1.4,stagger:.12},0)
        .from(q('.h3d-pin'),{y:-120,autoAlpha:0,duration:1.2,ease:'bounce.out'},.2)
        .from(q('.h3d-shadow'),{scale:.3,autoAlpha:0,duration:1.2},.2);
      var spin=[gsap.to(rings[0],{rotation:360,duration:18,repeat:-1,ease:'none'}),
                gsap.to(rings[1],{rotation:-360,duration:12,repeat:-1,ease:'none'}),
                gsap.to(rings[2],{rotation:360,duration:24,repeat:-1,ease:'none'}),
                gsap.to(q('.h3d-pin'),{y:-14,rotationY:18,duration:2.5,repeat:-1,yoyo:true,ease:'sine.inOut',delay:1.4}),
                gsap.to(q('.h3d-shadow'),{scale:.82,autoAlpha:.6,duration:2.5,repeat:-1,yoyo:true,ease:'sine.inOut',delay:1.4})];
      var stage=q('.h3d-stage'), rx=gsap.quickTo(stage,'rotationX',{duration:.6,ease:'power3.out'}), ry=gsap.quickTo(stage,'rotationY',{duration:.6,ease:'power3.out'});
      function move(e){var r=hero.getBoundingClientRect();ry(((e.clientX-r.left)/r.width-.5)*24);rx(-((e.clientY-r.top)/r.height-.5)*18);}
      hero.addEventListener('pointermove',move,{passive:true});
      // pause the idle loop when the hero is off screen (battery)
      var io='IntersectionObserver' in w? new IntersectionObserver(function(en){spin.forEach(function(t){en[0].isIntersecting?t.resume():t.pause()})}):null;
      if(io) io.observe(hero);
      return function(){hero.removeEventListener('pointermove',move); if(io) io.disconnect();};
    });
  }
  if(w.gsap) boot(); else { var g=d.createElement('script'); g.src='/assets/demo/_shared/gsap.min.js'; g.onload=boot; d.head.appendChild(g); }
})();
