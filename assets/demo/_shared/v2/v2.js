/* AnswerPinned v2 motion: GSAP + ScrollTrigger, compositor-only (transform/opacity), slow ease-out, reduced-motion safe.
   Loaded on the visitor's first scroll/touch/key so it never costs first paint. Below-the-fold content is only hidden at
   that moment (never before), so nothing is blank if this script is slow or blocked. */
(function(){
  if(!window.gsap||!window.ScrollTrigger||document.documentElement.classList.contains('lite'))return;
  gsap.registerPlugin(ScrollTrigger);
  var below=function(e){return e.getBoundingClientRect().top>innerHeight*.92},
      els=[].filter.call(document.querySelectorAll('[data-rv]'),below),
      panel=document.querySelector('[data-panel]');
  gsap.set(els,{opacity:0,y:26});
  ScrollTrigger.batch(els,{start:'top 90%',once:true,interval:.08,
    onEnter:function(b){gsap.to(b,{opacity:1,y:0,duration:1.6,ease:'expo.out',stagger:.14,overwrite:true})}});
  if(panel&&below(panel))gsap.fromTo(panel,{scale:.95},{scale:1,ease:'none',scrollTrigger:{trigger:panel,start:'top 96%',end:'top 38%',scrub:true}});
  var pu=document.querySelector('[data-push] .film-still');
  if(pu)gsap.fromTo(pu,{scale:1.02},{scale:1.2,ease:'none',scrollTrigger:{trigger:'[data-push]',start:'top 85%',end:'bottom bottom',scrub:.6}});
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){ScrollTrigger.refresh()});
})();
