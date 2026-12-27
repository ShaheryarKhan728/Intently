// The opening motion and the chapter reveals. This runs as soon as the page's words are there,
// before the 3D and the search data have loaded, so the first thing a visitor sees already moves.
(function () {
  var root = document.documentElement;
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var gsap = window.gsap;
  if (!gsap || reduced) { root.classList.add("shown"); return; }
  if (window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);
  // the hero words were held back by CSS so they don't flash before rising
  gsap.set(".hero h1 .line > *, .hero h1 .line", { yPercent: 110 });
  gsap.set(".hero .lede, .hero .ctas, .hero .kicker, .hero .hero-demo", { y: 24, opacity: 0 });
  root.classList.add("shown");
  gsap.to(".hero h1 .line > *, .hero h1 .line", { yPercent: 0, duration: 1.2, ease: "expo.out", stagger: 0.12, delay: 0.1 });
  gsap.to(".hero .lede, .hero .ctas, .hero .kicker, .hero .hero-demo", { y: 0, opacity: 1, duration: 1, ease: "power3.out", stagger: 0.1, delay: 0.4 });
  if (!window.ScrollTrigger) return;
  // each chapter's words arrive once, as it comes up, and stay
  document.querySelectorAll(".chapter:not(.hero) .panel").forEach(function (p) {
    var rest = Array.prototype.filter.call(p.children, function (c) { return !c.matches(".count,.display"); });
    var tl = gsap.timeline({ paused: true });
    tl.from(p.querySelector(".count"), { opacity: 0, x: -20, duration: 0.5 })
      .from(p.querySelector(".display"), { opacity: 0, y: 60, skewY: 4, duration: 0.9, ease: "expo.out" }, 0)
      .from(rest, { opacity: 0, y: 26, duration: 0.7, stagger: 0.06, ease: "power3.out" }, 0.15);
    ScrollTrigger.create({ trigger: p.parentElement, start: "top 80%", once: true, onEnter: function () { tl.play(); } });
  });
  // the hero words fade as the camera dives
  gsap.to(".hero-copy", { opacity: 0, y: -60, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom 40%", scrub: true } });
  // layout settles once the fonts are in; measure the chapters again then
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ScrollTrigger.refresh(); });
})();
