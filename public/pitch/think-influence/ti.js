// Think Influence × MEDIALIFE proposal: reveals, lazy videos, price toggle, earnings calculator.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Reveal on scroll
  const rv = document.querySelectorAll(".rv");
  if (!("IntersectionObserver" in window) || reduce) {
    rv.forEach((el) => el.classList.add("in"));
  } else {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    rv.forEach((el) => io.observe(el));
  }

  // Lazy videos: load + play only while on screen
  const vids = document.querySelectorAll("video[data-src]");
  const play = (v) => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  if ("IntersectionObserver" in window) {
    const vo = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ target: v, isIntersecting }) => {
          if (isIntersecting) {
            if (!v.src) v.src = v.dataset.src;
            if (!reduce) play(v);
          } else if (!v.paused) v.pause();
        }),
      { rootMargin: "200px 0px" }
    );
    vids.forEach((v) => vo.observe(v));
  } else vids.forEach((v) => (v.src = v.dataset.src));
  const heroVid = document.querySelector(".phone video");
  if (heroVid && reduce) heroVid.pause();

  // Scroll progress
  const bar = document.getElementById("progress");
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + "%";
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Flat fee / per unit toggle
  document.querySelectorAll(".toggle button").forEach((b) =>
    b.addEventListener("click", () => {
      const mode = b.dataset.mode;
      document.querySelectorAll(".toggle button").forEach((x) => {
        const on = x === b;
        x.classList.toggle("on", on);
        x.setAttribute("aria-pressed", String(on));
      });
      document.querySelectorAll("[data-flat]").forEach((el) => (el.textContent = el.dataset[mode]));
    })
  );

  // Earnings calculator (same terms as the page: 20% referral, Roster 20% off at 3+ titles,
  // 3% program fee and 12% royalty on MEDIALIFE net sales)
  const $ = (id) => document.getElementById(id);
  const money = (n) => (n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + "M" : "$" + (n / 1e3).toFixed(1) + "K");
  const calc = () => {
    const fr = +$("i-fr").value, la = +$("i-la").value, ml = +$("i-ml").value, ns = +$("i-ns").value * 1000;
    const disc = fr + la >= 3 ? 0.8 : 1;
    const fees = (fr * 60000 + la * 24000) * disc;
    const ref = fees * 0.2;
    const sales = ml * ns;
    const prog = sales * 0.03;
    const roy = sales * 0.12;
    $("o-fr").textContent = fr;
    $("o-la").textContent = la;
    $("o-ml").textContent = ml;
    $("o-ns").textContent = money(ns).replace(".0K", "K");
    $("r-ref").textContent = money(ref);
    $("r-prog").textContent = money(prog);
    $("r-roy").textContent = money(roy);
    $("r-exp").textContent = fr * 4 + la;
    $("r-total").textContent = money(ref + prog);
  };
  ["i-fr", "i-la", "i-ml", "i-ns"].forEach((id) => $(id).addEventListener("input", calc));
  calc();
})();
