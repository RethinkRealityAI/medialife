// Think Influence × MEDIALIFE: hero cycler, roster picker, vault, hub embed, paths flow, calculator,
// count-ups, reveals, lazy videos. Flat colours only (house rule).
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ── reveal + count-up ── */
  const countUp = (el) => {
    const end = +el.dataset.count, pre = el.dataset.prefix || "", suf = el.dataset.suffix || "";
    if (reduce) return;
    const t0 = performance.now(), dur = 1200;
    const step = (t) => {
      const k = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3);
      el.textContent = pre + Math.round(end * e) + suf;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  if ("IntersectionObserver" in window && !reduce) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      $$("[data-count]", e.target).forEach(countUp);
      if (e.target.matches("[data-count]")) countUp(e.target);
      io.unobserve(e.target);
    }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    $$(".rv, .stats").forEach((el) => io.observe(el));
  } else $$(".rv").forEach((el) => el.classList.add("in"));

  /* ── lazy videos ── */
  const vids = $$("video[data-src]");
  if ("IntersectionObserver" in window) {
    const vo = new IntersectionObserver((es) => es.forEach(({ target: v, isIntersecting }) => {
      if (isIntersecting) { if (!v.src) v.src = v.dataset.src; if (!reduce) v.play().catch(() => {}); }
      else if (!v.paused) v.pause();
    }), { rootMargin: "200px 0px" });
    vids.forEach((v) => vo.observe(v));
  } else vids.forEach((v) => (v.src = v.dataset.src));

  /* ── scroll progress ── */
  const bar = $("#progress");
  const onScroll = () => { const h = document.documentElement.scrollHeight - innerHeight; bar.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + "%"; };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* ── hero cycler ── */
  const CY = [
    { logo: "logo-sabr", shot: "p-sabr-phatmojo", cap: "PhatMojo mystery pack", alt: "Steal a Brainrot mystery pack by PhatMojo" },
    { logo: "logo-gag", shot: "p-gag-phatmojo", cap: "PhatMojo toy line", alt: "Grow a Garden toys by PhatMojo" },
    { logo: "logo-fisch", shot: "p-fisch-cards", cap: "CyberCel trading cards", alt: "Fisch trading cards by CyberCel" },
    { logo: "logo-deadrails", shot: "p-deadrails-youtooz", cap: "Youtooz plush", alt: "Dead Rails plush by Youtooz" },
    { logo: "logo-greenville", shot: "p-greenville-lotus", cap: "Lotus brand deal", alt: "Lotus in Greenville" },
  ];
  const cy = $("#cycler");
  if (cy) {
    const logo = $("#cyLogo"), shot = $("#cyShot"), cap = $("#cyCap"), dots = $("#cyDots");
    CY.forEach((c) => { const i = new Image(); i.src = `assets/ti/${c.shot}.webp`; });
    let i = 0, timer;
    CY.forEach((c, n) => {
      const b = document.createElement("button");
      b.type = "button"; b.role = "tab"; b.setAttribute("aria-label", c.cap);
      b.addEventListener("click", () => { go(n); restart(); });
      dots.appendChild(b);
    });
    const go = (n) => {
      i = (n + CY.length) % CY.length;
      const c = CY[i];
      cy.classList.remove("on"); void cy.offsetWidth;
      logo.src = `assets/ti/${c.logo}.webp`;
      shot.src = `assets/ti/${c.shot}.webp`; shot.alt = c.alt; $("#cyBg").src = shot.src;
      cap.textContent = c.cap;
      $$("button", dots).forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
      cy.classList.add("on");
    };
    const restart = () => { clearInterval(timer); if (!reduce) timer = setInterval(() => go(i + 1), 3400); };
    go(0); restart();
    // pointer tilt
    if (!reduce) cy.addEventListener("pointermove", (e) => {
      const r = cy.getBoundingClientRect();
      cy.style.setProperty("--rx", ((e.clientY - r.top) / r.height - 0.5) * -10 + "deg");
      cy.style.setProperty("--ry", ((e.clientX - r.left) / r.width - 0.5) * 14 + "deg");
    });
    cy.addEventListener("pointerleave", () => { cy.style.setProperty("--rx", "0deg"); cy.style.setProperty("--ry", "0deg"); });
  }

  /* ── hub embed (loads on click: it's a full 3D app) ── */
  const cover = $("#hubCover");
  if (cover) cover.addEventListener("click", () => {
    const f = document.createElement("iframe");
    f.src = "/evade/hub/";
    f.title = "Bobo's Hideout, the EVADE fan hub";
    f.allow = "camera; microphone; accelerometer; gyroscope; magnetometer; xr-spatial-tracking; fullscreen; autoplay";
    f.allowFullscreen = true;
    $("#hubFrame").classList.add("live");
    cover.replaceWith(f);
    f.focus();
  });

  /* ── vault ── */
  const vault = $("#vault");
  if (vault) {
    const how = $("#vaultHow");
    $$(".vault-grid li", vault).forEach((li) => {
      li.tabIndex = 0; li.setAttribute("role", "button");
      const show = () => {
        $$(".vault-grid li", vault).forEach((x) => x.classList.remove("sel"));
        li.classList.add("sel");
        how.textContent = li.classList.contains("open") ? `${li.querySelector("b").textContent}: open from the first scan.` : li.dataset.how;
        if (!li.classList.contains("open")) { li.classList.remove("shake"); void li.offsetWidth; li.classList.add("shake"); }
      };
      li.addEventListener("click", show);
      li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } });
    });
  }

  /* ── roster picker ── */
  const PK = [
    { tab: "logo-gag", img: "p-gag-phatmojo", pop: "logo-gag", kind: "Grow a Garden × PhatMojo", title: "Grow it on your desk",
      beats: [["i-qr", "Scan the seed tag"], ["i-sprout", "A plant grows on the table"], ["i-loop", "Water it daily, it keeps growing"], ["i-unlock", "Harvest = in-game seeds"]] },
    { tab: "logo-fisch", img: "p-fisch-cards", pop: "logo-fisch", kind: "Fisch × CyberCel", title: "Catch the card",
      beats: [["i-cam", "Point at any card"], ["i-fish", "A pond opens on the floor"], ["i-game", "Cast and reel it in"], ["i-star", "Rare cards, rare catches"]] },
    { tab: "logo-deadrails", img: "p-deadrails-youtooz", pop: "logo-deadrails", kind: "Dead Rails × Youtooz", title: "Ride the night",
      beats: [["i-nfc", "Tap the plush tag"], ["i-train", "The train rolls across the table"], ["i-game", "Hold the line for a minute"], ["i-share", "Clip ready to post"]] },
    { tab: "logo-greenville", img: "p-greenville-lotus", pop: "logo-greenville", kind: "Greenville × Lotus", title: "Park it in your driveway",
      beats: [["i-qr", "Scan at the dealer or online"], ["i-car", "Full-size car, real world"], ["i-cam", "Take the photo"], ["i-unlock", "Drive it in the game"]] },
    { tab: "logo-sabr", img: "p-sabr-bluesky", pop: "logo-sabr", kind: "Steal a Brainrot × Blue Sky", title: "Back-to-school, activated",
      beats: [["i-cam", "Point at the desk mat"], ["i-box", "Your base builds on the desk"], ["i-users", "Show your squad"], ["i-gift", "Unlock a vault machine"]] },
  ];
  const pk = $("#picker");
  if (pk) {
    const tabs = $(".pk-tabs", pk), img = $(".pk-img", pk), pop = $(".pk-pop", pk), kind = $(".pk-kind", pk), title = $(".pk-title", pk), beats = $(".pk-beats", pk);
    PK.forEach((p, n) => {
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("role", "tab");
      b.innerHTML = `<img src="assets/ti/${p.tab}.webp" alt="${p.kind}" />`;
      b.addEventListener("click", () => show(n));
      tabs.appendChild(b);
    });
    const show = (n) => {
      const p = PK[n];
      $$("button", tabs).forEach((b, k) => b.setAttribute("aria-selected", String(k === n)));
      pk.classList.remove("scan"); void pk.offsetWidth;
      img.src = `assets/ti/${p.img}.webp`; img.alt = p.kind;
      pop.src = `assets/ti/${p.pop}.webp`;
      kind.textContent = p.kind; title.textContent = p.title;
      beats.innerHTML = p.beats.map(([ic, t], k) => `<li style="--d:${k}"><span class="ic"><svg><use href="#${ic}"/></svg></span>${t}</li>`).join("");
      pk.classList.add("scan");
    };
    show(0);
  }

  /* ── three paths ── */
  const PATHS = {
    1: { big: "20%", sub: "of year one, then 10% for the life of the account", wires: ["w-ip-ti", "w-ti-ml", "w-ml-ip"], nodes: ["n-ip", "n-ti", "n-ml"],
      list: [["i-link", "You introduce. We pitch, build and support."], ["i-users", "Any IP holder, game, brand or creator."]] },
    2: { big: "20%", sub: "as referral, or resell at 25% off list and set your own price", wires: ["w-ti-ml", "w-ml-lic", "w-ti-lic", "w-lic-fan"], nodes: ["n-ti", "n-ml", "n-lic", "n-fan"],
      list: [["i-box", "Your licensees ship with a live experience."], ["i-car", "Brand partners get a real-world moment."]] },
    3: { big: "3% + ", sub: "of our net sales, on top of your usual commission. The studio gets 12% royalty.", wires: ["w-ip-ti", "w-ti-ml", "w-ml-fan", "w-fan-ip"], nodes: ["n-ip", "n-ti", "n-ml", "n-fan"],
      list: [["i-shirt", "We make and sell activated merch under licence."], ["i-bag", "We fund production, inventory and marketing."]] },
  };
  const flow = $("#flow");
  if (flow) {
    const setP = (p) => {
      const d = PATHS[p];
      $$(".fl-tabs button", flow).forEach((b) => b.setAttribute("aria-selected", String(b.dataset.p === String(p))));
      $$(".w", flow).forEach((w) => w.classList.toggle("on", d.wires.some((c) => w.classList.contains(c))));
      $$(".node", flow).forEach((n) => n.classList.toggle("on", d.nodes.some((c) => n.classList.contains(c))));
      $("#feBig").textContent = p === 3 ? "3%" : d.big;
      $("#feSub").textContent = d.sub;
      $("#feList").innerHTML = d.list.map(([ic, t]) => `<li><span class="ic"><svg><use href="#${ic}"/></svg></span>${t}</li>`).join("");
      flow.dataset.p = p;
    };
    $$(".fl-tabs button", flow).forEach((b) => b.addEventListener("click", () => setP(+b.dataset.p)));
    setP(1);
  }

  /* ── calculator ── */
  const money = (n) => (n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : "$" + (n / 1e3).toFixed(1) + "K");
  const g = (id) => document.getElementById(id);
  const calc = () => {
    const fr = +g("i-fr").value, la = +g("i-la").value, ml = +g("i-ml").value, ns = +g("i-ns").value * 1000;
    const disc = fr + la >= 3 ? 0.8 : 1;
    const ref = (fr * 60000 + la * 24000) * disc * 0.2;
    const sales = ml * ns;
    g("o-fr").textContent = fr; g("o-la").textContent = la; g("o-ml").textContent = ml;
    g("o-ns").textContent = money(ns).replace(".0K", "K");
    g("r-ref").textContent = money(ref);
    g("r-prog").textContent = money(sales * 0.03);
    g("r-roy").textContent = money(sales * 0.12);
    g("r-exp").textContent = fr * 4 + la;
    g("r-total").textContent = money(ref + sales * 0.03);
    $$(".sl input").forEach((r) => r.style.setProperty("--v", ((r.value - r.min) / (r.max - r.min)) * 100 + "%"));
  };
  if (g("i-fr")) { ["i-fr", "i-la", "i-ml", "i-ns"].forEach((id) => g(id).addEventListener("input", calc)); calc(); }
})();
