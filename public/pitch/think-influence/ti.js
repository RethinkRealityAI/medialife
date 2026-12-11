// Think Influence × MEDIALIFE: roster picker, vault, hub embed, unlock routes,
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

  /* ── lazy videos (muted inline autoplay; tap to play if the browser blocks it, e.g. iOS Low Power Mode) ── */
  const vids = $$("video[data-src]");
  const setTap = (v, on) => v.parentElement.classList.toggle("tap", on);
  const tryPlay = (v) => { v.muted = true; v.defaultMuted = true; const p = v.play(); if (p && p.catch) p.then(() => setTap(v, false)).catch(() => setTap(v, true)); };
  const load = (v) => { if (!v.getAttribute("src")) { v.src = v.dataset.src; v.load(); } };
  vids.forEach((v) => {
    v.muted = true; v.playsInline = true; v.setAttribute("webkit-playsinline", "");
    v.addEventListener("click", () => { load(v); if (v.paused) tryPlay(v); else v.pause(); });
  });
  if ("IntersectionObserver" in window) {
    const vo = new IntersectionObserver((es) => es.forEach(({ target: v, isIntersecting }) => {
      if (isIntersecting) { load(v); if (!reduce) tryPlay(v); else setTap(v, true); }
      else if (!v.paused) v.pause();
    }), { rootMargin: "200px 0px" });
    vids.forEach((v) => vo.observe(v));
  } else vids.forEach((v) => { load(v); tryPlay(v); });

  /* ── scroll progress ── */
  const bar = $("#progress");
  const onScroll = () => { const h = document.documentElement.scrollHeight - innerHeight; bar.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + "%"; };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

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

})();

/* ── full-screen clip carousel: double-tap (or double-click) a library clip; swipe, arrows or keys to move ── */
(() => {
  const tiles = [...document.querySelectorAll(".lib li")].filter((li) => li.querySelector("video"));
  if (!tiles.length) return;
  const items = tiles.map((li) => ({ src: li.querySelector("video").dataset.src, poster: li.querySelector("video").poster, title: li.querySelector("b").textContent, kind: li.querySelector("em").textContent }));
  const box = document.createElement("div");
  box.className = "vbox"; box.hidden = true;
  box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "EVADE clips");
  box.innerHTML = '<div class="vb-track"></div><p class="vb-cap"><b></b><em></em><span class="vb-n"></span></p>' +
    '<button type="button" class="vb-x" aria-label="Close">&times;</button>' +
    '<button type="button" class="vb-prev" aria-label="Previous clip">&#8249;</button><button type="button" class="vb-next" aria-label="Next clip">&#8250;</button>';
  document.body.appendChild(box);
  const track = box.querySelector(".vb-track");
  items.forEach((it) => { const v = document.createElement("video"); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.preload = "none"; v.poster = it.poster; v.dataset.src = it.src; track.appendChild(v); });
  const vs = [...track.children];
  let i = 0, lastFocus = null;
  const show = (n) => {
    i = (n + items.length) % items.length;
    track.style.transform = `translateX(${-i * 100}%)`;
    vs.forEach((v, k) => { if (k === i) { if (!v.getAttribute("src")) v.src = v.dataset.src; v.currentTime = 0; v.play().catch(() => {}); } else v.pause(); });
    box.querySelector(".vb-cap b").textContent = items[i].title;
    box.querySelector(".vb-cap em").textContent = items[i].kind;
    box.querySelector(".vb-n").textContent = `${i + 1} / ${items.length}`;
  };
  const open = (n) => {
    lastFocus = document.activeElement; box.hidden = false; document.documentElement.classList.add("vb-on");
    track.style.transition = "none"; show(n); void track.offsetWidth; track.style.transition = "";
    box.querySelector(".vb-x").focus({ preventScroll: true });
  };
  const close = () => { box.hidden = true; document.documentElement.classList.remove("vb-on"); vs.forEach((v) => v.pause()); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); };
  box.querySelector(".vb-x").onclick = close;
  box.querySelector(".vb-prev").onclick = () => show(i - 1);
  box.querySelector(".vb-next").onclick = () => show(i + 1);
  addEventListener("keydown", (e) => { if (box.hidden) return; if (e.key === "Escape") close(); if (e.key === "ArrowRight") show(i + 1); if (e.key === "ArrowLeft") show(i - 1); });
  // swipe left/right to move, swipe down to close
  let sx = 0, sy = 0, down = false;
  track.addEventListener("pointerdown", (e) => { down = true; sx = e.clientX; sy = e.clientY; });
  addEventListener("pointerup", (e) => { if (!down || box.hidden) return; down = false; const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(i + (dx < 0 ? 1 : -1)); else if (dy > 90) close(); });
  // double-tap / double-click a tile to open
  tiles.forEach((li, n) => {
    let t = 0;
    li.addEventListener("pointerup", (e) => { const now = e.timeStamp; if (now - t < 350) { t = 0; open(n); } else t = now; });
    li.title = "Double-tap to watch full screen";
  });
})();
