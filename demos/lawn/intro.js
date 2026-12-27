// The hero's entrance runs as soon as the words are on the page, before the 3D or the search are loaded,
// so nothing heavy can freeze it halfway.
(function () {
  const root = document.documentElement;
  const h = document.getElementById("hero-title");
  if (h && !h.querySelector(".w")) {
    const words = h.textContent.trim().split(/\s+/);
    h.textContent = "";
    words.forEach((w, i) => { const s = document.createElement("span"); s.className = "w"; s.textContent = w; h.append(s); if (i < words.length - 1) h.append(" "); });
  }
  const gsap = window.gsap;
  if (!gsap || matchMedia("(prefers-reduced-motion: reduce)").matches) { root.classList.add("shown"); return; }
  const small = Math.min(innerWidth, innerHeight) < 760;
  gsap.set(".hero-kicker, .hero-lede, #play", { opacity: 0, y: 12 });
  gsap.set("#hint", { opacity: 0 });
  gsap.set("#hero-title .w", { opacity: 0, scale: 1.6, rotate: () => (Math.random() - 0.5) * 14, filter: small ? "none" : "blur(6px)" });
  root.classList.add("shown");
  gsap.timeline({ delay: 0.1 })
    .to(".hero-kicker", { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" })
    .to("#hero-title .w", { opacity: 1, scale: 1, rotate: 0, filter: small ? "none" : "blur(0px)", duration: 0.34, stagger: 0.11, ease: "power4.in", clearProps: "filter" }, "-=0.1")
    .to(".hero-lede", { opacity: 1, y: 0, duration: 0.6, ease: "power2.out" }, "+=0.05")
    .to("#play", { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" }, "-=0.4")
    .to("#hint", { opacity: 1, duration: 0.8 }, "-=0.1");
})();
