// Couche motion de Nasr-Designer : hero animé, bandeau, titres, cartes 3D, boutons aimantés, progression
(() => {
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const souris = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const vu = (els, opts = {}) => {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("m-vu"); io.unobserve(e.target); }
    }), { threshold: opts.seuil ?? .2, rootMargin: opts.marge ?? "0px 0px -8% 0px" });
    els.forEach(el => io.observe(el));
  };

  // 1. barre de progression de lecture
  const barre = document.createElement("div"); barre.className = "m-progress"; barre.setAttribute("aria-hidden", "true");
  document.body.appendChild(barre);
  let attente = false;
  const majBarre = () => { attente = false; const h = document.documentElement.scrollHeight - innerHeight; barre.style.transform = `scaleX(${h > 0 ? scrollY / h : 0})`; };
  addEventListener("scroll", () => { if (!attente) { attente = true; requestAnimationFrame(majBarre); } }, { passive: true });
  majBarre();

  // découpe un élément en lettres (garde les balises comme <em>)
  const lettres = el => {
    let i = 0;
    const coupe = n => [...n.childNodes].forEach(c => {
      if (c.nodeType === 3) {
        const f = document.createDocumentFragment();
        [...c.textContent].forEach(ch => { const s = document.createElement("span"); s.className = "m-l"; s.style.setProperty("--i", i++); s.textContent = ch; f.appendChild(s); });
        c.replaceWith(f);
      } else coupe(c);
    });
    el.setAttribute("aria-label", el.textContent); coupe(el);
    [...el.querySelectorAll(".m-l")].forEach(s => s.setAttribute("aria-hidden", "true"));
    el.classList.add("m-split");
  };
  // découpe un titre en mots masqués
  const mots = el => {
    let i = 0;
    const coupe = n => [...n.childNodes].forEach(c => {
      if (c.nodeType === 3) {
        const f = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach(p => {
          if (!p) return;
          if (/^\s+$/.test(p)) { f.appendChild(document.createTextNode(p)); return; }
          const m = document.createElement("span"), d = document.createElement("span");
          m.className = "m-m"; d.textContent = p; m.style.setProperty("--i", i++); m.appendChild(d); f.appendChild(m);
        });
        c.replaceWith(f);
      } else coupe(c);
    });
    coupe(el); el.classList.add("m-mots");
  };

  // 2. bandeau qui défile sous le hero
  const hero = document.querySelector(".hero");
  if (hero) {
    const mots_b = ["Sites sur mesure", "Animations", "3D", "Identité visuelle", "Motion design", "Adapté mobile", "Codé de A à Z"];
    const bloc = mots_b.map(m => `<span>${m}<i>✦</i></span>`).join("");
    const b = document.createElement("div"); b.className = "m-bandeau"; b.setAttribute("aria-hidden", "true");
    b.innerHTML = `<div class="m-rail">${bloc}${bloc}</div>`;
    hero.after(b);
  }
  if (calme) return;

  // 3. hero : lettres, reflet, photo en rideau, chiffres qui défilent
  if (hero) {
    const h1 = hero.querySelector("h1");
    const em = h1 && h1.querySelector("em"), texteEm = em && em.textContent;
    if (h1) lettres(h1);
    const n = h1 ? h1.querySelectorAll(".m-l").length : 10;
    // une fois les lettres arrivées, « Designer » redevient un seul mot et le reflet passe dessus
    if (em) setTimeout(() => { em.textContent = texteEm; em.classList.add("m-brille"); }, n * 45 + 1150);
    [[".lead", 0], [".btns", .12], [".stats", .24]].forEach(([s, d]) => { const el = hero.querySelector(s); if (el) { el.classList.add("m-arrive"); el.style.setProperty("--d", (n * .045 + .35 + d) + "s"); } });
    const ph = hero.querySelector(".photo"); if (ph) ph.classList.add("m-photo");
    // compteurs : 0 → 3 sites, 9 → 0 modèle tout fait
    hero.querySelectorAll(".stats b").forEach(b => {
      const fin = +b.textContent; if (isNaN(fin)) return;
      const debut = fin === 0 ? 9 : 0, t0 = performance.now() + (n * 45 + 700), dur = 1400;
      b.textContent = debut;
      const tic = now => { const k = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3); b.textContent = Math.round(debut + (fin - debut) * e); if (k < 1) requestAnimationFrame(tic); };
      requestAnimationFrame(tic);
    });
  }

  // 4. titres de section
  const titres = [...document.querySelectorAll(".head h2, .contact h2")];
  titres.forEach(mots); vu(titres, { seuil: .5 });

  // 5. cartes : cascade + inclinaison 3D
  const groupes = [["#projets", ".card"], [".anims", ".anim"], ["#offres", ".offer"]];
  const cartes = [];
  groupes.forEach(([g, c]) => document.querySelectorAll(`${g} ${c}`).forEach((el, i) => { el.classList.add("m-carte"); el.style.setProperty("--i", i % 3); cartes.push(el); }));
  vu(cartes, { seuil: .15 });
  if (souris) cartes.forEach(el => {
    if (el.matches(".anim")) return; // les cartes d'animation ont des vidéos et des boutons : on ne les penche pas
    el.classList.add("m-tilt");
    el.addEventListener("pointermove", e => {
      if (!el.classList.contains("m-vu")) return;
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.transform = `perspective(900px) rotateX(${(.5 - y) * 7}deg) rotateY(${(x - .5) * 9}deg) translateY(-4px)`;
      el.style.setProperty("--mx", x * 100 + "%"); el.style.setProperty("--my", y * 100 + "%");
    });
    el.addEventListener("pointerleave", () => { el.style.transform = ""; });
  });

  // 6. boutons principaux aimantés
  if (souris) document.querySelectorAll(".btn.primary, .contact .btn").forEach(b => {
    b.classList.add("m-aimant");
    b.addEventListener("pointermove", e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .22}px, ${(e.clientY - r.top - r.height / 2) * .3}px)`; });
    b.addEventListener("pointerleave", () => { b.style.transform = ""; });
  });
})();
