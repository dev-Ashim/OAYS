/* ============================================================
   OAYS storefront — hash-routed single page app.
   Orders, stock, prices, reviews and messages come from the /api (MongoDB).
   Cart, wishlist, demo login and saved addresses stay in this browser.
   ============================================================ */
(() => {
  "use strict";

  /* ---------- Helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $("#app");
  const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const { db, api, STAGES, orderStage, applyProductEdits } = OAYS; // shared with the admin panel (js/shared.js)
  const byId = (id) => PRODUCTS.find((p) => p.id === Number(id));
  const bySlug = (s) => PRODUCTS.find((p) => p.slug === s);
  const catName = (id) => (CATEGORIES.find((c) => c.id === id) || {}).name || "";

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2400);
  }

  /* ---------- State ---------- */
  const getCart = () => db.get("cart", []);
  const setCart = (c) => { db.set("cart", c); updateBadges(); };
  const getWish = () => db.get("wish", []);
  const getUser = () => db.get("user", null);
  const getAddresses = () => db.get("addresses", []);
  let REVIEWS = {}; // loaded from the server at startup
  const getReviews = () => REVIEWS;

  /* Orders live on the server. This device remembers which ones it placed (ID + mobile),
     which is what the server asks for before showing an order. */
  const getMyOrders = () => db.get("my_orders", []);
  const orderCache = {};
  const lookupOrders = (list) => api("orders", { body: { action: "lookup", orders: list } }).then((d) => d.orders);

  /* Pages that need the server show a placeholder first, then fill it in. */
  let routeSeq = 0;
  function fillLater(elId, promise, render) {
    const seq = routeSeq;
    promise.then(render, (e) => `<p class="form-error" style="margin-top:1rem">${esc(e.message)}</p>`).then((html) => {
      const el = document.getElementById(elId);
      if (el && seq === routeSeq) el.innerHTML = html;
    });
  }

  function addToCart(id, qty = 1) {
    const p = byId(id);
    if (p.stock <= 0) { toast(`Sorry, ${p.name} is out of stock`); return false; }
    const cart = getCart();
    const line = cart.find((l) => l.id === p.id);
    if (line) line.qty = Math.min(line.qty + qty, p.stock);
    else cart.push({ id: p.id, qty: Math.min(qty, p.stock) });
    setCart(cart);
    toast(`✔ ${p.name} added to cart`);
    return true;
  }
  function toggleWish(id) {
    id = Number(id);
    let w = getWish();
    const on = w.includes(id);
    w = on ? w.filter((x) => x !== id) : [...w, id];
    db.set("wish", w);
    updateBadges();
    toast(on ? "Removed from wishlist" : "♥ Added to wishlist");
    return !on;
  }
  function updateBadges() {
    $("#cartCount").textContent = getCart().reduce((s, l) => s + l.qty, 0);
    $("#wishCount").textContent = getWish().length;
    const u = getUser();
    $("#accountLabel").textContent = u ? (u.name ? u.name.split(" ")[0] : "Account") : "Login";
  }
  function ratingOf(p) {
    const r = getReviews()[p.id] || [];
    if (!r.length) return { avg: 0, count: 0 };
    return { avg: r.reduce((s, x) => s + x.rating, 0) / r.length, count: r.length };
  }
  const starStr = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));

  function cartTotals(couponCode) {
    const lines = getCart().map((l) => ({ ...l, p: byId(l.id) })).filter((l) => l.p);
    const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
    const mrpTotal = lines.reduce((s, l) => s + l.p.mrp * l.qty, 0);
    let discount = 0, couponMsg = "";
    const c = couponCode && STORE.coupons[couponCode];
    if (c) {
      if (c.loginOnly && !getUser()) couponMsg = "Login to use this coupon";
      else if (c.min && subtotal < c.min) couponMsg = `Minimum order ${money(c.min)}`;
      else discount = c.type === "percent" ? Math.round((subtotal * c.value) / 100) : c.value;
    }
    const shipping = subtotal === 0 || subtotal - discount >= STORE.freeShippingAbove ? 0 : STORE.shippingFee;
    return { lines, subtotal, mrpTotal, discount, couponMsg, shipping, total: subtotal - discount + shipping };
  }

  /* ---------- Shared UI ---------- */
  const pageHead = (title, crumbs = []) => `
    <section class="page-head"><div class="container">
      <div class="crumbs"><a href="#/">Home</a>${crumbs.map(([t, h]) => ` / ${h ? `<a href="${h}">${t}</a>` : t}`).join("")}</div>
      <h1>${title}</h1>
    </div></section>`;

  function priceHTML(p) {
    const off = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
    return `<div class="price"><b>${money(p.price)}</b>${off ? `<s>${money(p.mrp)}</s><span class="off">${off}% off</span>` : ""}</div>`;
  }

  function productCard(p) {
    const wished = getWish().includes(p.id);
    const r = ratingOf(p);
    return `<div class="card">
      ${p.bestSeller ? `<span class="tag">Best Seller</span>` : p.isNew ? `<span class="tag new">New</span>` : ""}
      <button class="wish-btn ${wished ? "on" : ""}" data-wish="${p.id}" aria-label="Wishlist">${wished ? "♥" : "♡"}</button>
      <a href="#/product/${p.slug}" class="card-img"><img src="${p.images[0]}" alt="${esc(p.name)}" loading="lazy" /></a>
      <div class="card-body">
        <small class="green">${catName(p.category)}</small>
        <a href="#/product/${p.slug}"><h3>${esc(p.name)}</h3></a>
        <div class="ind">${p.indications.slice(0, 4).join(" • ")}</div>
        ${r.count ? `<div class="stars">${starStr(r.avg)} <small>(${r.count})</small></div>` : ""}
        ${priceHTML(p)}
        <div class="card-actions">
          <button class="btn btn-outline btn-sm" data-add="${p.id}">Add to Cart</button>
          <button class="btn btn-green btn-sm" data-buy="${p.id}">Buy Now</button>
        </div>
      </div>
    </div>`;
  }

  /* ---------- Pages ---------- */
  const pages = {};

  pages.home = () => {
    return `
    <section class="hero">
      <div class="hero-slide active"><a href="#/product/colicose-powder"><img src="assets/img/colicose-banner.png" alt="Colicose Powder – A pure herbal solution for IBS, Colitis, Gastritis, Constipation" /></a></div>
      <div class="hero-slide"><a href="#/product/olc-premium-liver-care-powder"><img src="assets/img/olc-banner.jpg" alt="OLC Premium – Om Liver Care Powder, a herbal care for healthy liver" /></a></div>
      <div class="hero-slide"><a href="#/shop"><img src="assets/img/okc-banner.jpg" alt="OKC – Om Kidney Care Powder, a herbal solution for kidney wellness" /></a></div>
      <div class="hero-slide"><a href="#/shop"><img src="assets/img/piles-banner.jpg" alt="OAYS Piles Powder – herbal care for piles, pain &amp; itching" /></a></div>
      <div class="hero-dots"><button class="active" aria-label="Slide 1"></button><button aria-label="Slide 2"></button><button aria-label="Slide 3"></button><button aria-label="Slide 4"></button></div>
    </section>

    <section class="section section-alt"><div class="container usp-strip">
      <div class="usp"><div class="ico">🌿</div><b>Only Herbs</b><span>No chemicals, no bhasm</span></div>
      <div class="usp"><div class="ico">🏅</div><b>GMP Certified</b><span>Licensed manufacturing</span></div>
      <div class="usp"><div class="ico">🚚</div><b>Free Shipping</b><span>On orders above ${money(STORE.freeShippingAbove)}</span></div>
      <div class="usp"><div class="ico">💵</div><b>Cash on Delivery</b><span>Pay when you receive</span></div>
    </div></section>

    <section class="section"><div class="container">
      <div class="section-title"><h2>Shop by Health Concern</h2><p>Classical Ayurvedic formulations for everyday wellness</p><div class="line"></div></div>
      <div class="grid grid-3">${CATEGORIES.map((c) => `
        <a href="#/shop?cat=${c.id}" class="cat-tile ${c.cls}"><img src="${c.img}" alt="" /><h3>${c.name}</h3><p>${c.desc}</p></a>`).join("")}
      </div>
    </div></section>

    <section class="section section-alt"><div class="container">
      <div class="section-title"><h2>Our Products</h2><p>Pure herbal formulations, trusted by families</p><div class="line"></div></div>
      <div class="grid grid-3">${PRODUCTS.map(productCard).join("")}</div>
      <p class="center" style="margin-top:2rem"><a href="#/shop" class="btn btn-outline">View All Products →</a></p>
    </div></section>

    <section class="section"><div class="container split">
      <img src="assets/img/colicose-3d.jpg" alt="Colicose Powder box" />
      <div>
        <span class="pill red">IBS • Colitis • Gastritis • Constipation</span>
        <h2 style="font-size:2rem;margin-top:.6rem"><span class="red">Colicose</span><sup>®</sup> Powder</h2>
        <p>A balanced blend of 12 time-tested herbs including Triphala, Isabgol, Bael, Saunf, Sonth and Punarnava — crafted to support comfortable digestion naturally.</p>
        <ul class="checklist">
          <li>Relieves bloating &amp; supports regular bowel movement</li>
          <li>Improves digestion and soothes the gut</li>
          <li>No preservatives • No chemicals • No bhasm</li>
          <li>14 doses per pack — 5 g each</li>
        </ul>
        <p class="hi dosage-box">सेवन विधि : एक-एक पाउच सुबह-शाम भोजन के बाद जल से लें।</p>
        <div class="buy-row">${priceHTML(PRODUCTS[0])}
          <button class="btn btn-orange" data-buy="1">Buy Now</button>
          <a href="#/product/colicose-powder" class="btn btn-outline">Know More</a>
        </div>
      </div>
    </div></section>

    <section class="section section-alt"><div class="container">
      <div class="section-title"><h2>Real Patients, Real Results</h2><p>Hear directly from people who found relief with Ayurveda</p><div class="line"></div></div>
      <div class="video-row">${VIDEOS.filter((v) => v.type === "testimonial").slice(0, 6).map((v) => videoCard(v)).join("")}</div>
      <p class="center" style="margin-top:1.5rem"><a href="#/videos?type=testimonial" class="btn btn-outline">Watch All Patient Stories →</a></p>
    </div></section>

    <section class="section"><div class="container">
      <div class="section-title"><h2>Learn from Dr. S. K. Pandey</h2><p>Expert Ayurvedic guidance on IBS, gut health, liver care and more</p><div class="line"></div></div>
      <div class="video-feature">
        ${videoCard(VIDEOS.find((v) => v.id === "kA7ZmtPSOv0"), { big: true })}
        <div class="video-list">${VIDEOS.filter((v) => v.type === "doctor" && !v.short && v.id !== "kA7ZmtPSOv0").slice(0, 4).map((v) => videoCard(v, { row: true })).join("")}</div>
      </div>
      <p class="center" style="margin-top:1.5rem"><a href="#/videos?type=doctor" class="btn btn-outline">More Videos →</a> <a href="${STORE.youtube}?sub_confirmation=1" target="_blank" rel="noopener" class="btn btn-yt">▶ Subscribe on YouTube</a></p>
    </div></section>

    <section class="section section-alt"><div class="container split">
      <div class="doc-card">
        <div class="avatar"><img src="assets/img/oays-logo.png" alt="" /></div>
        <h3>Dr. S. K. Pandey</h3>
        <p><b>Om Ayurved Center, Lucknow</b></p>
        <p>Years of clinical Ayurvedic practice in digestive, liver and lifestyle disorders. Every OAYS formulation is developed from this experience.</p>
        <a class="btn btn-orange" href="${STORE.youtube}" target="_blank" rel="noopener">▶ Watch on YouTube</a>
        <a class="btn btn-outline" href="${STORE.google}" target="_blank" rel="noopener">📍 Find the Clinic</a>
      </div>
      <div>
        <h2 style="color:var(--green-dark)">Why choose OAYS?</h2>
        <ul class="checklist">
          <li>Formulated by practising Ayurvedic physicians</li>
          <li>Made in a GMP-certified facility in Lucknow (Lic. A-4864/2020)</li>
          <li>Only herbs — no preservatives, no chemicals, no heavy-metal bhasm</li>
          <li>Clear composition printed on every pack</li>
          <li>Free guidance from our care team: <a class="green" href="tel:+918052011911">${STORE.care}</a></li>
        </ul>
        <a href="#/about" class="btn btn-green">About Us</a>
      </div>
    </div></section>

    <section class="section"><div class="container">
      <div class="section-title"><h2>Health Blog</h2><p>Ayurvedic tips for a healthier you</p><div class="line"></div></div>
      <div class="grid grid-3">${BLOG_POSTS.map(postCard).join("")}</div>
    </div></section>`;
  };

  /* Videos — thumbnail first, the YouTube player only loads on click */
  function videoCard(v, o = {}) {
    if (!v) return "";
    const cls = o.big ? "vcard big" : o.row ? "vcard row" : v.short ? "vcard short" : "vcard";
    return `<button class="${cls}" data-video="${v.id}" data-short="${v.short ? 1 : ""}" aria-label="Play video: ${esc(v.title)}">
      <span class="vthumb"><img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy" /><span class="vplay">▶</span>
        ${v.type === "testimonial" ? `<span class="vtag">Patient Story</span>` : ""}</span>
      <span class="vtitle">${esc(v.title)}</span>
    </button>`;
  }

  pages.videos = (q) => {
    const type = q.get("type") || "";
    const list = VIDEOS.filter((v) => !type || v.type === type);
    const tab = (t, l) => `<a href="#/videos${t ? "?type=" + t : ""}" class="btn btn-sm ${type === t ? "btn-green" : "btn-outline"}">${l}</a>`;
    return pageHead("Videos", [["Videos"]]) + `
    <section class="section"><div class="container">
      <div class="buy-row" style="justify-content:center">${tab("", "All Videos")}${tab("testimonial", "Patient Stories")}${tab("doctor", "Doctor Talks")}</div>
      <div class="video-grid">${list.map((v) => videoCard(v)).join("")}</div>
      <p class="center" style="margin-top:2rem"><a href="${STORE.youtube}?sub_confirmation=1" target="_blank" rel="noopener" class="btn btn-yt">▶ Subscribe to Dr. S. K. Pandey on YouTube</a></p>
    </div></section>`;
  };

  function openVideo(id, short) {
    const m = $("#videoModal");
    m.querySelector(".video-frame").classList.toggle("vertical", !!short);
    m.querySelector(".video-frame").innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1" title="YouTube video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
    m.querySelector(".video-yt").href = `https://www.youtube.com/watch?v=${id}`;
    m.classList.add("open");
  }
  function closeVideo() {
    const m = $("#videoModal");
    m.classList.remove("open");
    m.querySelector(".video-frame").innerHTML = ""; // stops playback
  }

  function postCard(b) {
    return `<a href="#/blog/${b.slug}" class="post-card">
      <div class="thumb" style="background:${b.bg}">${b.emoji}</div>
      <div class="body"><div class="meta">${fmtDate(b.date)}</div><h3>${esc(b.title)}</h3><p class="muted">${esc(b.excerpt)}</p><span class="green">Read more →</span></div>
    </a>`;
  }

  /* Shop */
  pages.shop = (q, sub) => {
    let list = [...PRODUCTS];
    let title = "All Products";
    if (sub === "best-sellers") { list = list.filter((p) => p.bestSeller); title = "Best Sellers"; }
    if (sub === "new-arrivals") { list = list.filter((p) => p.isNew); title = "New Arrivals"; }
    const cat = q.get("cat"), brand = q.get("brand"), subcat = q.get("sub"), term = (q.get("q") || "").trim().toLowerCase();
    if (cat) { list = list.filter((p) => p.category === cat); title = catName(cat); }
    if (subcat) { list = list.filter((p) => p.subcategory.includes(subcat)); title = subcat; }
    if (brand) list = list.filter((p) => p.brand === brand);
    if (term) {
      list = list.filter((p) => [p.name, p.tagline, p.description, ...p.indications, ...p.composition.map((c) => c[0])].join(" ").toLowerCase().includes(term));
      title = `Search: “${esc(term)}”`;
    }
    const sort = q.get("sort") || "";
    if (sort === "price-asc") list.sort((a, b) => a.price - b.price);
    if (sort === "price-desc") list.sort((a, b) => b.price - a.price);
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    const max = Number(q.get("max") || 0);
    if (max) list = list.filter((p) => p.price <= max);

    const link = (k, v) => { const n = new URLSearchParams(q); v ? n.set(k, v) : n.delete(k); if (k === "cat") n.delete("sub"); return `#/shop${sub ? "/" + sub : ""}?${n}`; };
    return pageHead(title, [["Shop", "#/shop"], ...(title !== "All Products" ? [[title]] : [])]) + `
    <section class="section"><div class="container shop-layout">
      <aside class="filters">
        <h4>Categories</h4>
        <label><input type="radio" name="cat" data-href="${link("cat", "")}" ${!cat ? "checked" : ""}/> All</label>
        ${CATEGORIES.map((c) => `<label><input type="radio" name="cat" data-href="${link("cat", c.id)}" ${cat === c.id ? "checked" : ""}/> ${c.name}</label>
          ${cat === c.id ? c.sub.map((s) => `<label style="padding-left:1.4rem"><input type="radio" name="sub" data-href="${link("sub", s)}" ${subcat === s ? "checked" : ""}/> ${s}</label>`).join("") : ""}`).join("")}
        <h4>Brand</h4>
        ${BRANDS.map((b) => `<label><input type="checkbox" data-href="${link("brand", brand === b.id ? "" : b.id)}" ${brand === b.id ? "checked" : ""}/> ${b.name}</label>`).join("")}
        <h4>Price</h4>
        <label><input type="radio" name="max" data-href="${link("max", "")}" ${!max ? "checked" : ""}/> Any price</label>
        <label><input type="radio" name="max" data-href="${link("max", "500")}" ${max === 500 ? "checked" : ""}/> Under ₹500</label>
        <label><input type="radio" name="max" data-href="${link("max", "1000")}" ${max === 1000 ? "checked" : ""}/> Under ₹1,000</label>
        <h4>Collections</h4>
        <a class="green" href="#/shop/best-sellers">Best Sellers</a><br/>
        <a class="green" href="#/shop/new-arrivals">New Arrivals</a>
      </aside>
      <div>
        <div class="shop-toolbar">
          <span class="muted">${list.length} product${list.length === 1 ? "" : "s"}</span>
          <select class="select" id="sortSel">
            <option value="">Sort: Featured</option>
            <option value="price-asc" ${sort === "price-asc" ? "selected" : ""}>Price: Low to High</option>
            <option value="price-desc" ${sort === "price-desc" ? "selected" : ""}>Price: High to Low</option>
            <option value="name" ${sort === "name" ? "selected" : ""}>Name A–Z</option>
          </select>
        </div>
        ${list.length ? `<div class="grid grid-3">${list.map(productCard).join("")}</div>`
          : `<div class="empty"><div class="big">🔍</div><p>No products found.</p><a href="#/shop" class="btn btn-green">View all products</a></div>`}
      </div>
    </div></section>`;
  };

  pages.categories = () => pageHead("Categories", [["Shop", "#/shop"], ["Categories"]]) + `
    <section class="section"><div class="container">
      <div class="grid grid-3">${CATEGORIES.map((c) => `
        <div>
          <a href="#/shop?cat=${c.id}" class="cat-tile ${c.cls}"><img src="${c.img}" alt="" /><h3>${c.name}</h3><p>${c.desc}</p></a>
          <div class="pills" style="margin-top:.8rem">${c.sub.map((s) => `<a class="pill" href="#/shop?cat=${c.id}&sub=${encodeURIComponent(s)}">${s}</a>`).join("")}</div>
        </div>`).join("")}
      </div>
    </div></section>`;

  pages.brands = () => pageHead("Brands", [["Shop", "#/shop"], ["Brands"]]) + `
    <section class="section"><div class="container grid grid-3">${BRANDS.map((b) => `
      <a href="#/shop?brand=${b.id}" class="card" style="padding:2rem;text-align:center;align-items:center">
        <img src="${b.logo}" alt="${b.name}" style="width:140px" />
        <h3 style="margin-top:1rem">${b.name}</h3><p class="muted">${b.desc}</p>
        <span class="btn btn-outline btn-sm">View ${PRODUCTS.filter((p) => p.brand === b.id).length} products</span>
      </a>`).join("")}
    </div></section>`;

  /* Product detail */
  pages.product = (slug) => {
    const p = bySlug(slug);
    if (!p) return pages.notFound();
    const r = ratingOf(p);
    const reviews = getReviews()[p.id] || [];
    const wished = getWish().includes(p.id);
    const related = PRODUCTS.filter((x) => x.id !== p.id);
    document.title = `${p.name} | OAYS`;
    return pageHead(esc(p.name), [["Shop", "#/shop"], [catName(p.category), `#/shop?cat=${p.category}`], [esc(p.name)]]) + `
    <section class="section"><div class="container">
      <div class="pd">
        <div>
          <div class="gallery-main" id="galleryMain"><img src="${p.images[0]}" alt="${esc(p.name)}" id="mainImg" /></div>
          ${p.images.length > 1 ? `<div class="thumbs">${p.images.map((src, i) => `<button class="${i === 0 ? "active" : ""}" data-img="${src}"><img src="${src}" alt="" /></button>`).join("")}</div>` : ""}
        </div>
        <div class="pd-info">
          <small class="green">${catName(p.category)} • by OAYS</small>
          <h1>${esc(p.name)}</h1>
          <p class="muted">${esc(p.tagline)}</p>
          <div class="stars">${r.count ? `${starStr(r.avg)} <small>${r.avg.toFixed(1)} (${r.count} review${r.count > 1 ? "s" : ""})</small>` : `<small>No reviews yet — <a href="#" data-tab-go="reviews" class="green">be the first</a></small>`}</div>
          <div style="margin:1rem 0">${priceHTML(p)}<small class="muted">Inclusive of all taxes • ${esc(p.netQty)}</small></div>
          <div><b>Indications:</b> ${p.indications.join(", ")}</div>
          <div class="pills">${p.highlights.map((h) => `<span class="pill">${h}</span>`).join("")}</div>
          <div class="dosage-box"><div class="hi">${p.dosageHi}</div><small class="muted">${p.dosageEn}</small></div>
          <div class="buy-row">
            <div class="qty"><button data-q="-1">−</button><input id="qtyIn" value="1" inputmode="numeric" /><button data-q="1">+</button></div>
            <button class="btn btn-outline" data-add-qty="${p.id}">🛒 Add to Cart</button>
            <button class="btn btn-orange" data-buy-qty="${p.id}">Buy Now</button>
            <button class="icon-btn" data-wish="${p.id}" title="Wishlist" style="font-size:1.5rem;color:${wished ? "#e0245e" : "inherit"}">${wished ? "♥" : "♡"}</button>
          </div>
          <small class="${p.stock > 0 ? "green" : "red"}">${p.stock > 0 ? "✔ In stock — dispatched within 24–48 hrs" : "Out of stock"}</small>
          <div class="trust"><div>🌿<br/>100% Herbal</div><div>🚚<br/>Free shipping ${money(STORE.freeShippingAbove)}+</div><div>💵<br/>COD Available</div></div>
        </div>
      </div>

      <div class="tabs">
        <div class="tab-btns">
          <button class="active" data-tab="desc">Description</button>
          <button data-tab="comp">Composition</button>
          <button data-tab="specs">Specifications</button>
          <button data-tab="reviews">Reviews (${reviews.length})</button>
        </div>
        <div class="tab-panel" data-panel="desc">
          <p>${esc(p.description)}</p>
          <h3>Key Benefits</h3><ul class="checklist">${p.benefits.map((b) => `<li>${b}</li>`).join("")}</ul>
          <h3>How to Use</h3><p class="hi">${p.dosageHi}</p><p>${p.dosageEn}</p>
          <p class="small"><i>Ayurvedic proprietary medicine. Consult your physician before use. Results may vary.</i></p>
        </div>
        <div class="tab-panel" data-panel="comp" hidden>
          <table class="spec"><tr><th colspan="2" style="width:auto">${p.compositionBasis}</th></tr>
          ${p.composition.map(([n, q]) => `<tr><td>${n}</td><td>${q}</td></tr>`).join("")}</table>
        </div>
        <div class="tab-panel" data-panel="specs" hidden>
          <table class="spec">${Object.entries(p.specs).map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join("")}</table>
        </div>
        <div class="tab-panel" data-panel="reviews" hidden>
          ${reviews.length ? reviews.map((rv) => `<div class="review"><div class="stars">${starStr(rv.rating)}</div><b>${esc(rv.name)}</b> <small class="muted">• ${fmtDate(rv.date)}</small><p>${esc(rv.text)}</p></div>`).join("") : `<p class="muted">No reviews yet.</p>`}
          <form class="review-form" id="reviewForm" data-pid="${p.id}">
            <h3 style="margin:0">Write a review</h3>
            <div class="star-input" id="starInput">${[1, 2, 3, 4, 5].map((n) => `<span data-star="${n}">★</span>`).join("")}</div>
            <input class="input" name="name" placeholder="Your name" required value="${esc(getUser()?.name || "")}" />
            <textarea name="text" rows="3" placeholder="Share your experience" required></textarea>
            <p class="form-error" id="reviewErr"></p>
            <button class="btn btn-green">Submit Review</button>
          </form>
        </div>
      </div>

      ${(() => { const vids = VIDEOS.filter((v) => v.products.includes(p.slug)); return vids.length ? `
      <div class="section-title" style="margin-top:3rem"><h2>Watch: ${esc(p.name)} Videos</h2><p>Doctor's advice and real patient experiences</p><div class="line"></div></div>
      <div class="video-row">${vids.map((v) => videoCard(v)).join("")}</div>` : ""; })()}

      <div class="section-title" style="margin-top:3rem"><h2>Related Products</h2><div class="line"></div></div>
      <div class="grid grid-3">${related.map(productCard).join("")}</div>
    </div></section>`;
  };

  /* Cart */
  pages.cart = () => {
    const coupon = sessionStorage.getItem("oays_coupon") || "";
    const t = cartTotals(coupon);
    if (!t.lines.length) return pageHead("Your Cart", [["Cart"]]) + `<section class="section"><div class="container empty"><div class="big">🛒</div><h2>Your cart is empty</h2><p>Add some herbal goodness to get started.</p><a href="#/shop" class="btn btn-green">Shop Now</a></div></section>`;
    return pageHead("Your Cart", [["Cart"]]) + `
    <section class="section"><div class="container cart-layout">
      <div>
        ${t.lines.map((l) => `<div class="cart-item">
          <a href="#/product/${l.p.slug}"><img src="${l.p.images[0]}" alt="" /></a>
          <div><a href="#/product/${l.p.slug}"><b>${esc(l.p.name)}</b></a><div class="small">${money(l.p.price)} each</div>
            <div style="margin-top:.4rem;display:flex;gap:1rem;align-items:center">
              <div class="qty"><button data-cq="${l.id}" data-d="-1">−</button><input value="${l.qty}" readonly /><button data-cq="${l.id}" data-d="1">+</button></div>
              <button class="link-btn" data-remove="${l.id}">Remove</button>
            </div></div>
          <b>${money(l.p.price * l.qty)}</b>
        </div>`).join("")}
        <p style="margin-top:1rem"><a href="#/shop" class="green">← Continue shopping</a></p>
      </div>
      ${summaryHTML(t, coupon, true)}
    </div></section>`;
  };

  function summaryHTML(t, coupon, withCta) {
    const toFree = STORE.freeShippingAbove - (t.subtotal - t.discount);
    return `<aside class="summary">
      <h3>Order Summary</h3>
      <div class="row"><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
      ${t.mrpTotal > t.subtotal ? `<div class="row green"><span>MRP savings</span><span>−${money(t.mrpTotal - t.subtotal)}</span></div>` : ""}
      ${t.discount ? `<div class="row green"><span>Coupon (${esc(coupon)})</span><span>−${money(t.discount)}</span></div>` : ""}
      <div class="row"><span>Shipping</span><span>${t.shipping ? money(t.shipping) : "FREE"}</span></div>
      <div class="row total"><span>Total</span><span>${money(t.total)}</span></div>
      ${toFree > 0 ? `<p class="small">Add ${money(toFree)} more for FREE shipping</p>` : ""}
      <form class="coupon" id="couponForm"><input class="input" id="couponIn" placeholder="Coupon code" value="${esc(coupon)}" /><button class="btn btn-outline btn-sm">Apply</button></form>
      <p class="form-error">${t.couponMsg || (coupon && !STORE.coupons[coupon] ? "Invalid coupon" : "")}</p>
      <p class="small">Try <b>WELCOME10</b> (login offer) or <b>HERBAL50</b></p>
      ${withCta ? `<a href="#/checkout" class="btn btn-orange btn-block">Proceed to Checkout →</a>` : ""}
    </aside>`;
  }

  /* Checkout */
  const co = { step: 0, addr: null, ship: "standard", pay: "cod" };
  const STEPS = ["Login / Guest", "Address", "Shipping", "Payment", "Confirmation"];
  pages.checkout = () => {
    const coupon = sessionStorage.getItem("oays_coupon") || "";
    const t = cartTotals(coupon);
    if (!t.lines.length) { location.hash = "#/cart"; return ""; }
    if (co.step === 0 && (getUser() || co.guest)) co.step = 1;
    const shipFee = co.ship === "express" ? 99 : t.shipping;
    const codFee = co.pay === "cod" ? STORE.codFee : 0;
    const grand = t.subtotal - t.discount + shipFee + codFee;
    const addresses = getAddresses();
    if (co.addr === null && addresses.length) co.addr = 0;

    let body = "";
    if (co.step === 0) body = `
      <h3>Login or continue as guest</h3>
      <p class="muted">Login with your mobile number to track orders easily and unlock the <b>WELCOME10</b> offer.</p>
      <div class="buy-row"><button class="btn btn-green" data-open-login>Login with Mobile</button><button class="btn btn-outline" data-guest>Continue as Guest</button></div>`;
    if (co.step === 1) body = `
      <h3>Delivery Address</h3>
      ${addresses.map((a, i) => `<label class="option"><input type="radio" name="addr" value="${i}" ${co.addr === i ? "checked" : ""}/><div><b>${esc(a.name)}</b> • ${esc(a.phone)}<br/><span class="small">${esc(a.line1)}, ${esc(a.city)}, ${esc(a.state)} – ${esc(a.pin)}</span></div></label>`).join("")}
      <details ${addresses.length ? "" : "open"}><summary class="green" style="cursor:pointer;margin:.6rem 0">+ Add a new address</summary>${addressForm()}</details>
      <p class="form-error" id="coErr"></p>
      <button class="btn btn-green" data-next="1">Deliver Here →</button>`;
    if (co.step === 2) body = `
      <h3>Shipping Method</h3>
      <label class="option"><input type="radio" name="ship" value="standard" ${co.ship === "standard" ? "checked" : ""}/><div><b>Standard Delivery</b> — ${t.shipping ? money(t.shipping) : "FREE"}<br/><span class="small">3–7 working days</span></div></label>
      <label class="option"><input type="radio" name="ship" value="express" ${co.ship === "express" ? "checked" : ""}/><div><b>Express Delivery</b> — ${money(99)}<br/><span class="small">1–3 working days (select cities)</span></div></label>
      <div class="buy-row"><button class="btn btn-outline" data-back>← Back</button><button class="btn btn-green" data-next="2">Continue to Payment →</button></div>`;
    if (co.step === 3) body = `
      <h3>Payment</h3>
      <label class="option"><input type="radio" name="pay" value="cod" ${co.pay === "cod" ? "checked" : ""}/><div><b>Cash on Delivery</b> (+${money(STORE.codFee)} handling)<br/><span class="small">Pay in cash or UPI at your doorstep</span></div></label>
      <label class="option"><input type="radio" name="pay" value="upi" ${co.pay === "upi" ? "checked" : ""}/><div><b>UPI</b> — Google Pay, PhonePe, Paytm<br/><span class="small">Secure online payment</span></div></label>
      <label class="option"><input type="radio" name="pay" value="card" ${co.pay === "card" ? "checked" : ""}/><div><b>Credit / Debit Card, Net Banking</b><br/><span class="small">Visa, Mastercard, RuPay</span></div></label>
      <div class="buy-row"><button class="btn btn-outline" data-back>← Back</button><button class="btn btn-orange" data-place>Place Order • ${money(grand)}</button></div>`;

    return pageHead("Checkout", [["Cart", "#/cart"], ["Checkout"]]) + `
    <section class="section"><div class="container">
      <div class="steps">${STEPS.map((s, i) => `<div class="${i < co.step ? "done" : i === co.step ? "current" : ""}">${s}</div>`).join("")}</div>
      <div class="cart-layout">
        <div class="panel">${body}</div>
        <aside class="summary">
          <h3>Order Summary</h3>
          ${t.lines.map((l) => `<div class="row"><span>${esc(l.p.name)} × ${l.qty}</span><span>${money(l.p.price * l.qty)}</span></div>`).join("")}
          ${t.discount ? `<div class="row green"><span>Coupon (${esc(coupon)})</span><span>−${money(t.discount)}</span></div>` : ""}
          <div class="row"><span>Shipping</span><span>${shipFee ? money(shipFee) : "FREE"}</span></div>
          ${codFee ? `<div class="row"><span>COD handling</span><span>${money(codFee)}</span></div>` : ""}
          <div class="row total"><span>Total</span><span>${money(grand)}</span></div>
        </aside>
      </div>
    </div></section>`;
  };

  function addressForm(a = {}) {
    return `<form id="addrForm" class="form-grid" style="margin:1rem 0">
      <div class="field"><label>Full name *</label><input class="input" name="name" required value="${esc(a.name || getUser()?.name || "")}" /></div>
      <div class="field"><label>Mobile *</label><input class="input" name="phone" required pattern="[6-9][0-9]{9}" maxlength="10" value="${esc(a.phone || getUser()?.phone || "")}" /></div>
      <div class="field full"><label>House no., street, area *</label><input class="input" name="line1" required value="${esc(a.line1 || "")}" /></div>
      <div class="field"><label>City *</label><input class="input" name="city" required value="${esc(a.city || "")}" /></div>
      <div class="field"><label>State *</label><input class="input" name="state" required value="${esc(a.state || "Uttar Pradesh")}" /></div>
      <div class="field"><label>Pincode *</label><input class="input" name="pin" required pattern="[1-9][0-9]{5}" maxlength="6" value="${esc(a.pin || "")}" /></div>
      <div class="field"><label>Email</label><input class="input" type="email" name="email" value="${esc(a.email || getUser()?.email || "")}" /></div>
      <div class="full"><button class="btn btn-outline btn-sm" type="submit">Save Address</button></div>
    </form>`;
  }

  async function placeOrder(btn) {
    const coupon = sessionStorage.getItem("oays_coupon") || "";
    const t = cartTotals(coupon);
    const addr = getAddresses()[co.addr];
    if (!addr) { toast("Please choose a delivery address"); co.step = 1; route(); return; }
    const short = t.lines.find((l) => l.qty > l.p.stock);
    if (short) { toast(short.p.stock ? `Only ${short.p.stock} left of ${short.p.name}` : `${short.p.name} is out of stock`); location.hash = "#/cart"; return; }
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = "Placing your order…";
    try {
      // The server re-checks stock and works out the final prices itself.
      const { order, products } = await api("orders", { body: {
        items: t.lines.map((l) => ({ id: l.id, qty: l.qty })), coupon, ship: co.ship, pay: co.pay, address: addr, loggedIn: !!getUser()
      } });
      applyProductEdits(products);
      orderCache[order.id] = order;
      db.set("my_orders", [{ id: order.id, phone: order.phone }, ...getMyOrders()].slice(0, 100));
      setCart([]);
      sessionStorage.removeItem("oays_coupon");
      Object.assign(co, { step: 0, addr: null, ship: "standard", pay: "cod", guest: false });
      location.hash = "#/order-success/" + order.id;
    } catch (e) {
      if (e.data?.products) { applyProductEdits(e.data.products); toast(e.message); location.hash = "#/cart"; return; }
      toast(e.message);
      btn.disabled = false; btn.textContent = label;
    }
  }

  function successBox(o) {
    if (!o) return `<div class="panel empty"><p>We couldn't find this order.</p><a class="btn btn-green" href="#/track-order">Track an order</a></div>`;
    return `<div class="panel success-box">
        <div class="big">🎉</div>
        <h2>Thank you, ${esc(o.address.name)}!</h2>
        <p>Your order <b>#${o.id}</b> has been placed successfully.</p>
        <p class="muted">Total: <b>${money(o.total)}</b> • Payment: ${o.pay === "cod" ? "Cash on Delivery" : o.pay.toUpperCase()}<br/>Delivering to ${esc(o.address.line1)}, ${esc(o.address.city)} – ${esc(o.address.pin)}</p>
        <p class="small">Please note your order ID <b>${o.id}</b> — you'll need it with your mobile number to track the order.</p>
        <div class="buy-row" style="justify-content:center"><a class="btn btn-green" href="#/track-order?id=${o.id}&phone=${o.phone}">Track Order</a><a class="btn btn-outline" href="#/shop">Continue Shopping</a></div>
      </div>`;
  }
  pages.orderSuccess = (id) => {
    let box;
    if (orderCache[id]) box = successBox(orderCache[id]);
    else {
      const mine = getMyOrders().find((x) => x.id === id);
      if (!mine) return pages.notFound();
      box = `<div id="successBox" class="panel"><p class="muted">Loading your order…</p></div>`;
      fillLater("successBox", lookupOrders([mine]).then((l) => l[0]), successBox);
    }
    return pageHead("Order Confirmed", [["Checkout"], ["Confirmation"]]) + `
    <section class="section"><div class="container">
      <div class="steps">${STEPS.map((s) => `<div class="done">${s}</div>`).join("")}</div>
      ${box}
    </div></section>`;
  };

  /* Account */
  const ACC_TABS = [["profile", "👤 Profile"], ["orders", "📦 Orders"], ["wishlist", "♡ Wishlist"], ["addresses", "📍 Addresses"], ["reviews", "⭐ Reviews"]];
  pages.account = (tab = "profile") => {
    const u = getUser();
    if (!u && tab !== "wishlist") {
      return pageHead("My Account", [["My Account"]]) + `<section class="section"><div class="container empty"><div class="big">👤</div><h2>Login to your account</h2><p>Track orders, save addresses and get exclusive offers.</p><button class="btn btn-green" data-open-login>Login with Mobile</button></div></section>`;
    }
    let body = "";
    if (tab === "profile") body = `<h2>Profile</h2>
      <form id="profileForm" class="form-grid">
        <div class="field"><label>Full name</label><input class="input" name="name" value="${esc(u.name || "")}" /></div>
        <div class="field"><label>Mobile</label><input class="input" value="+91 ${esc(u.phone)}" disabled /></div>
        <div class="field"><label>Email</label><input class="input" type="email" name="email" value="${esc(u.email || "")}" /></div>
        <div class="field"><label>Gender</label><select class="select" name="gender">${["", "Male", "Female", "Other"].map((g) => `<option ${u.gender === g ? "selected" : ""}>${g}</option>`).join("")}</select></div>
        <div class="full buy-row"><button class="btn btn-green">Save Profile</button><button type="button" class="btn btn-outline" data-logout>Logout</button></div>
      </form>`;
    if (tab === "orders") {
      const mine = getMyOrders();
      const none = `<div class="empty"><div class="big">📦</div><p>No orders from this device yet.</p><a href="#/shop" class="btn btn-green">Start Shopping</a><p class="small" style="margin-top:1rem">Ordered on another phone? Use <a class="green" href="#/track-order">Track Order</a> with your order ID and mobile number.</p></div>`;
      body = `<h2>My Orders</h2>` + (mine.length ? `<div id="myOrders"><p class="muted">Loading your orders…</p></div>` : none);
      if (mine.length) fillLater("myOrders", lookupOrders(mine), (orders) => orders.length ? orders.map((o) => `<div class="order">
        <div class="order-head"><div><b>#${o.id}</b> <span class="small">• ${fmtDate(o.date)}</span></div><span class="status">${orderStage(o).label}</span></div>
        <p class="small">${o.items.map((i) => `${esc(i.name)} × ${i.qty}`).join(", ")}</p>
        <div class="order-head"><b>${money(o.total)}</b><a class="green" href="#/track-order?id=${o.id}&phone=${o.phone}">Track →</a></div>
      </div>`).join("") : none);
    }
    if (tab === "wishlist") {
      const list = getWish().map(byId).filter(Boolean);
      body = `<h2>My Wishlist</h2>` + (list.length ? `<div class="grid grid-3">${list.map(productCard).join("")}</div>` : `<div class="empty"><div class="big">♡</div><p>Your wishlist is empty.</p><a href="#/shop" class="btn btn-green">Browse Products</a></div>`);
    }
    if (tab === "addresses") {
      const list = getAddresses();
      body = `<h2>Saved Addresses</h2>
        ${list.map((a, i) => `<div class="order"><b>${esc(a.name)}</b> • ${esc(a.phone)}<p class="small">${esc(a.line1)}, ${esc(a.city)}, ${esc(a.state)} – ${esc(a.pin)}</p><button class="link-btn" data-del-addr="${i}">Delete</button></div>`).join("") || `<p class="muted">No saved addresses.</p>`}
        <h3 style="margin-top:1.5rem">Add new address</h3>${addressForm()}`;
    }
    if (tab === "reviews") {
      const mine = db.get("my_reviews", []).filter((r) => r.phone === u.phone).map((r) => ({ ...r, p: byId(r.pid) })).filter((r) => r.p);
      body = `<h2>My Reviews</h2>` + (mine.length ? mine.map((r) => `<div class="review"><a class="green" href="#/product/${r.p.slug}"><b>${esc(r.p.name)}</b></a><div class="stars">${starStr(r.rating)}</div><p>${esc(r.text)}</p><small class="muted">${fmtDate(r.date)}</small></div>`).join("") : `<p class="muted">You haven't reviewed any products yet.</p>`);
    }
    return pageHead("My Account", [["My Account", "#/account"], [ACC_TABS.find((x) => x[0] === tab)?.[1].slice(2) || ""]]) + `
    <section class="section"><div class="container account-layout">
      <nav class="account-nav">${u ? `<p style="padding:0 1rem"><b>Hello, ${esc(u.name || "Customer")}</b><br/><small class="muted">+91 ${esc(u.phone)}</small></p>` : ""}
        ${ACC_TABS.map(([k, l]) => `<a href="#/account/${k}" class="${k === tab ? "active" : ""}">${l}</a>`).join("")}
      </nav>
      <div>${body}</div>
    </div></section>`;
  };

  /* Track order */
  function trackPanel(o) {
    if (!o) return `<p class="form-error" style="margin-top:1rem">No order found with these details. Please check your Order ID and mobile number.</p>`;
    return `<div class="panel" style="margin-top:2rem">
          <div class="order-head"><h3>Order #${o.id}</h3><span class="status">${orderStage(o).label}</span></div>
          <p class="small">Placed on ${fmtDate(o.date)} • ${o.items.map((i) => `${esc(i.name)} × ${i.qty}`).join(", ")} • ${money(o.total)}</p>
          ${o.cancelled ? `<p class="form-error">This order was cancelled${o.cancelReason ? ` — ${esc(o.cancelReason)}` : ""}. Any amount paid will be refunded within 5–7 working days.</p>`
            : `<ul class="timeline">${STAGES.map((s, i) => `<li class="${i <= orderStage(o).idx ? "done" : ""}">${s}</li>`).join("")}</ul>`}
          ${o.awb ? `<p class="small">Courier: <b>${esc(o.courier || "—")}</b> • Tracking no.: <b>${esc(o.awb)}</b></p>` : ""}
          <p class="small">Need help? Call ${STORE.care}</p>
        </div>`;
  }
  pages.track = (q) => {
    const id = (q.get("id") || "").trim().toUpperCase(), phone = (q.get("phone") || "").trim();
    let result = "";
    if (id && /^[6-9]\d{9}$/.test(phone)) {
      result = `<div id="trackResult"><p class="muted" style="margin-top:1.5rem">Looking up your order…</p></div>`;
      fillLater("trackResult", lookupOrders([{ id, phone }]).then((l) => l[0]), trackPanel);
    } else if (id) result = `<p class="form-error" style="margin-top:1rem">Please enter the 10-digit mobile number used for this order.</p>`;
    return pageHead("Track Your Order", [["Track Order"]]) + `
    <section class="section"><div class="container" style="max-width:700px">
      <form class="panel form-grid" id="trackForm">
        <div class="field"><label>Order ID</label><input class="input" name="id" placeholder="e.g. OAYS12345678" required value="${esc(id)}" /></div>
        <div class="field"><label>Mobile Number</label><input class="input" name="phone" placeholder="10-digit mobile" required pattern="[6-9][0-9]{9}" maxlength="10" inputmode="numeric" value="${esc(phone)}" /></div>
        <div class="full"><button class="btn btn-green">Track Order</button></div>
      </form>
      ${result}
    </div></section>`;
  };

  /* Content pages */
  pages.about = () => pageHead("About Us", [["About Us"]]) + `
    <section class="section"><div class="container split">
      <div>
        <h2 class="green">Om Ayurvedic and Yogic Sciences LLP</h2>
        <p>OAYS is a Lucknow-based Ayurvedic company dedicated to bringing pure, effective and honest herbal formulations to every home. Our products are developed under the guidance of <b>Dr. S. K. Pandey</b> of <b>Om Ayurved Center</b>, Gomti Nagar, drawing on years of clinical practice.</p>
        <p>We believe in Ayurveda the way it was meant to be — <b>only herbs</b>. That's why our formulations contain no preservatives, no synthetic chemicals and no bhasm.</p>
        <ul class="checklist">
          <li>GMP-certified manufacturing — Mfg. Lic. No. A-4864/2020</li>
          <li>Transparent composition on every pack</li>
          <li>Marketed by Sushain Wellness and Wholeness Pvt. Ltd.</li>
        </ul>
        <div class="buy-row"><a class="btn btn-orange" href="${STORE.youtube}" target="_blank" rel="noopener">▶ Dr. S. K. Pandey on YouTube</a><a class="btn btn-outline" href="#/contact">Contact Us</a></div>
      </div>
      <img src="assets/img/oays-logo.png" alt="OAYS logo" style="max-width:420px;margin:auto" />
    </div></section>
    <section class="section section-alt"><div class="container">
      <div class="section-title"><h2>Our Promise</h2><div class="line"></div></div>
      <div class="usp-strip">
        <div class="usp"><div class="ico">🌱</div><b>Pure Herbs</b><span>Carefully sourced raw herbs</span></div>
        <div class="usp"><div class="ico">🔬</div><b>Quality Tested</b><span>Every batch checked</span></div>
        <div class="usp"><div class="ico">🧘</div><b>Ayurveda + Yoga</b><span>Holistic wellness approach</span></div>
        <div class="usp"><div class="ico">🤝</div><b>Doctor Support</b><span>Guidance when you need it</span></div>
      </div>
    </div></section>`;

  pages.contact = () => pageHead("Contact Us", [["Contact Us"]]) + `
    <section class="section"><div class="container split" style="align-items:start">
      <div>
        <div class="contact-card"><h3>🏭 Manufactured By</h3><p><b>Om Ayurvedic and Yogic Sciences LLP</b><br/>3/879, Vastu Khand, Behind Petrol Pump, Kathauta Chauraha, Gomti Nagar, Lucknow<br/>📞 <a class="green" href="tel:+919554098999">${STORE.phone}</a></p></div>
        <div class="contact-card"><h3>🏢 Marketed By</h3><p><b>Sushain Wellness and Wholeness Pvt. Ltd.</b><br/>3/196, Viram Khand, Gomti Nagar, Lucknow – 226010, Uttar Pradesh, India<br/>☎ Customer Care: <a class="green" href="tel:+918052011911">${STORE.care}</a></p></div>
        <div class="contact-card"><h3>👨‍⚕️ Consult Dr. S. K. Pandey</h3><p>Om Ayurved Center, Lucknow — two clinics • <a class="green" href="${STORE.youtube}" target="_blank" rel="noopener">YouTube</a></p></div>
        ${STORE.clinics.map((c, i) => `
        <div class="contact-card"><h3>📍 Address ${i + 1} – ${c.name}</h3><p>${c.address}<br/>📞 <a class="green" href="tel:${c.tel}">${c.phone}</a> • 🕔 ${c.timing}<br/><a class="green" href="${c.link}" target="_blank" rel="noopener">Get Directions on Google Maps</a></p></div>
        <iframe class="map" loading="lazy" title="Map – ${c.name}" src="https://www.google.com/maps?q=${encodeURIComponent(c.mapQuery)}&output=embed"></iframe>`).join("")}
      </div>
      <form class="panel" id="contactForm">
        <h2>Send us a message</h2>
        <div class="form-grid">
          <div class="field"><label>Name *</label><input class="input" name="name" required /></div>
          <div class="field"><label>Mobile *</label><input class="input" name="phone" required pattern="[6-9][0-9]{9}" maxlength="10" /></div>
          <div class="field full"><label>Email</label><input class="input" type="email" name="email" /></div>
          <div class="field full"><label>Subject</label><select class="select" name="subject"><option>Product enquiry</option><option>Order support</option><option>Doctor consultation</option><option>Distributor / bulk order</option><option>Other</option></select></div>
          <div class="field full"><label>Message *</label><textarea name="msg" rows="5" required></textarea></div>
          <div class="full"><button class="btn btn-green">Send Message</button></div>
        </div>
      </form>
    </div></section>`;

  pages.blog = () => pageHead("Health Blog", [["Blog"]]) + `<section class="section"><div class="container grid grid-3">${BLOG_POSTS.map(postCard).join("")}</div></section>`;
  pages.post = (slug) => {
    const b = BLOG_POSTS.find((x) => x.slug === slug);
    if (!b) return pages.notFound();
    document.title = `${b.title} | OAYS Blog`;
    return pageHead(esc(b.title), [["Blog", "#/blog"], [esc(b.title)]]) + `
    <section class="section"><div class="container article">
      <p class="muted">${fmtDate(b.date)} • OAYS Health Desk</p>
      <div class="post-card"><div class="thumb" style="background:${b.bg}">${b.emoji}</div></div>
      ${b.body}
      <p style="margin-top:2rem"><a href="#/blog" class="green">← Back to blog</a></p>
    </div></section>`;
  };

  pages.faq = () => pageHead("Frequently Asked Questions", [["FAQ"]]) + `
    <section class="section"><div class="container" style="max-width:860px">
      ${FAQS.map(([q, a], i) => `<details class="faq-item" ${i === 0 ? "open" : ""}><summary>${q}</summary><p>${a}</p></details>`).join("")}
      <p class="center muted" style="margin-top:2rem">Still have questions? <a class="green" href="#/contact">Contact us</a> or call ${STORE.care}</p>
    </div></section>`;

  const LEGAL = {
    "privacy-policy": ["Privacy Policy", `
      <p>This Privacy Policy explains how Om Ayurvedic and Yogic Sciences LLP ("OAYS", "we") collects and uses your information when you use this website.</p>
      <h2>Information we collect</h2><p>Name, mobile number, email, delivery address, order details and, where you choose, product reviews. Payment details are processed by our payment partner and are not stored by us.</p>
      <h2>How we use it</h2><p>To process and deliver orders, send order updates via SMS/WhatsApp/email, provide customer support and — only if you opt in — share offers.</p>
      <h2>Sharing</h2><p>We share necessary details only with courier and payment partners to fulfil your order. We never sell your data.</p>
      <h2>Your rights</h2><p>You can request access, correction or deletion of your data by contacting ${STORE.care}.</p>
      <h2>Cookies</h2><p>We use browser storage to remember your cart, wishlist and login.</p>`],
    terms: ["Terms & Conditions", `
      <p>By using this website you agree to the following terms.</p>
      <h2>Products</h2><p>Our products are Ayurvedic proprietary medicines. Information on this site is for general awareness and is not a substitute for medical advice. Consult a qualified physician before use.</p>
      <h2>Pricing</h2><p>All prices are in Indian Rupees and inclusive of taxes. Prices and offers may change without notice.</p>
      <h2>Orders</h2><p>We reserve the right to cancel orders in case of stock unavailability, pricing errors or suspected misuse. Any amount paid will be refunded.</p>
      <h2>Governing law</h2><p>These terms are governed by the laws of India, with jurisdiction in Lucknow, Uttar Pradesh.</p>`],
    "shipping-policy": ["Shipping Policy", `
      <h2>Dispatch</h2><p>Orders are dispatched within 24–48 hours (excluding Sundays and public holidays).</p>
      <h2>Delivery time</h2><p>Standard: 3–7 working days. Express: 1–3 working days in select cities.</p>
      <h2>Charges</h2><p>Free standard shipping on orders above ${money(STORE.freeShippingAbove)}; otherwise ${money(STORE.shippingFee)}. Express delivery: ₹99. COD handling: ${money(STORE.codFee)}.</p>
      <h2>Tracking</h2><p>You will receive tracking details by SMS once shipped, and can also use the <a class="green" href="#/track-order">Track Order</a> page.</p>`],
    "refund-policy": ["Return & Refund Policy", `
      <h2>Returns</h2><p>Unopened, sealed products can be returned within 7 days of delivery. For hygiene reasons, opened products cannot be returned.</p>
      <h2>Damaged or wrong items</h2><p>If you receive a damaged, expired or incorrect item, contact us within 48 hours with photos and we'll replace it free of cost.</p>
      <h2>Refunds</h2><p>Approved refunds are processed within 5–7 working days to the original payment method (or bank/UPI for COD orders).</p>
      <h2>Cancellation</h2><p>Orders can be cancelled before dispatch by calling ${STORE.care}.</p>`]
  };
  pages.legal = (key) => pageHead(LEGAL[key][0], [[LEGAL[key][0]]]) + `<section class="section"><div class="container legal">${LEGAL[key][1]}<p class="small" style="margin-top:2rem">Last updated: ${fmtDate("2026-11-01")}</p></div></section>`;

  pages.notFound = () => `<section class="section"><div class="container empty"><div class="big">🌿</div><h2>Page not found</h2><a href="#/" class="btn btn-green">Go Home</a></div></section>`;

  /* ---------- Router ---------- */
  let heroTimer;
  function route(opts) {
    routeSeq++;
    const raw = location.hash.slice(1) || "/";
    const [path, qs] = raw.split("?");
    const q = new URLSearchParams(qs || "");
    const parts = path.split("/").filter(Boolean);
    document.title = "OAYS – Om Ayurvedic and Yogic Sciences | Pure Herbal Ayurvedic Care";
    clearInterval(heroTimer);

    let html;
    const [a, b] = parts;
    if (!a) html = pages.home();
    else if (a === "shop") html = b === "categories" ? pages.categories() : b === "brands" ? pages.brands() : pages.shop(q, b);
    else if (a === "product") html = pages.product(b);
    else if (a === "cart") html = pages.cart();
    else if (a === "checkout") html = pages.checkout();
    else if (a === "order-success") html = pages.orderSuccess(b);
    else if (a === "account") html = pages.account(b);
    else if (a === "track-order") html = pages.track(q);
    else if (a === "about") html = pages.about();
    else if (a === "contact") html = pages.contact();
    else if (a === "blog") html = b ? pages.post(b) : pages.blog();
    else if (a === "faq") html = pages.faq();
    else if (a === "videos") html = pages.videos(q);
    else if (LEGAL[a]) html = pages.legal(a);
    else html = pages.notFound();

    if (html === "") return;
    app.innerHTML = html;
    $$(".nav-inner > a, .dropdown > a").forEach((l) => l.classList.toggle("active", l.getAttribute("href") === "#/" + (a || "")));
    $("#mainNav").classList.remove("open");
    if (!opts?.keepScroll) window.scrollTo({ top: 0, behavior: "instant" });
    if (!a) startHero();
    if (a === "product") initProduct();
  }

  function startHero() {
    const slides = $$(".hero-slide"), dots = $$(".hero-dots button");
    let i = 0;
    const show = (n) => { i = n; slides.forEach((s, k) => s.classList.toggle("active", k === n)); dots.forEach((d, k) => d.classList.toggle("active", k === n)); };
    dots.forEach((d, k) => d.addEventListener("click", () => { show(k); clearInterval(heroTimer); }));
    heroTimer = setInterval(() => show((i + 1) % slides.length), 5000);
  }

  function initProduct() {
    let stars = 5;
    const paint = () => $$("#starInput span").forEach((s) => s.classList.toggle("on", Number(s.dataset.star) <= stars));
    paint();
    $("#starInput")?.addEventListener("click", (e) => { if (e.target.dataset.star) { stars = Number(e.target.dataset.star); paint(); } });
    $("#reviewForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target, pid = Number(f.dataset.pid);
      const text = f.text.value.trim(), name = f.name.value.trim();
      if (text.length < 10) { $("#reviewErr").textContent = "Please write at least 10 characters."; return; }
      const btn = f.querySelector("button");
      btn.disabled = true;
      const phone = getUser()?.phone || "";
      try {
        const { review } = await api("reviews", { body: { pid, name, text, rating: stars, phone } });
        REVIEWS[pid] = [review, ...(REVIEWS[pid] || [])];
        db.set("my_reviews", [{ ...review, pid, phone }, ...db.get("my_reviews", [])].slice(0, 100));
        toast("Thank you for your review!");
        route({ keepScroll: true });
        setTimeout(() => $('[data-tab="reviews"]')?.click(), 0);
      } catch (err) {
        $("#reviewErr").textContent = err.message;
        btn.disabled = false;
      }
    });
  }

  /* ---------- Global event delegation ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-add],[data-buy],[data-wish],[data-add-qty],[data-buy-qty],[data-q],[data-img],[data-tab],[data-tab-go],[data-cq],[data-remove],[data-open-login],[data-guest],[data-next],[data-back],[data-place],[data-logout],[data-del-addr],[data-href],[data-video],#galleryMain");
    if (!t) return;
    const d = t.dataset;
    if (d.video) openVideo(d.video, d.short);
    else if (d.add) addToCart(d.add);
    else if (d.buy) { if (addToCart(d.buy)) location.hash = "#/checkout"; }
    else if (d.wish) {
      const on = toggleWish(d.wish);
      t.classList.toggle("on", on); t.textContent = on ? "♥" : "♡";
      if (t.style) t.style.color = on ? "#e0245e" : "";
      if (location.hash.startsWith("#/account/wishlist")) route();
    }
    else if (d.addQty || d.buyQty) {
      const qty = Math.max(1, parseInt($("#qtyIn").value) || 1);
      if (addToCart(d.addQty || d.buyQty, qty) && d.buyQty) location.hash = "#/checkout";
    }
    else if (d.q) { const inp = $("#qtyIn"); inp.value = Math.max(1, Math.min(10, (parseInt(inp.value) || 1) + Number(d.q))); }
    else if (d.img) { $("#mainImg").src = d.img; $$(".thumbs button").forEach((b) => b.classList.toggle("active", b === t)); }
    else if (d.tab || d.tabGo) {
      e.preventDefault();
      const key = d.tab || d.tabGo;
      $$(".tab-btns button").forEach((b) => b.classList.toggle("active", b.dataset.tab === key));
      $$(".tab-panel").forEach((p) => (p.hidden = p.dataset.panel !== key));
      if (d.tabGo) $(".tabs").scrollIntoView({ behavior: "smooth" });
    }
    else if (d.cq) {
      const cart = getCart(), l = cart.find((x) => x.id === Number(d.cq));
      l.qty = Math.max(1, Math.min(byId(l.id).stock, l.qty + Number(d.d)));
      setCart(cart); route();
    }
    else if (d.remove) { setCart(getCart().filter((x) => x.id !== Number(d.remove))); route(); }
    else if (d.openLogin !== undefined) openLogin();
    else if (d.guest !== undefined) { co.guest = true; co.step = 1; route(); }
    else if (d.next) {
      if (d.next === "1") {
        const sel = $('input[name="addr"]:checked');
        if (!sel) { $("#coErr").textContent = "Please add and select a delivery address."; return; }
        co.addr = Number(sel.value);
      }
      if (d.next === "2") co.ship = $('input[name="ship"]:checked').value;
      co.step = Number(d.next) + 1; route();
    }
    else if (d.back !== undefined) { co.step = Math.max(1, co.step - 1); route(); }
    else if (d.place !== undefined) {
      co.pay = $('input[name="pay"]:checked').value;
      if (co.pay !== "cod") {
        // TODO: integrate Razorpay / PayU / Cashfree here. Demo simulates a successful payment.
        if (!confirm("Demo mode: simulate a successful online payment?")) return;
      }
      placeOrder(t);
    }
    else if (d.logout !== undefined) { db.set("user", null); updateBadges(); toast("Logged out"); location.hash = "#/"; }
    else if (d.delAddr) { const a = getAddresses(); a.splice(Number(d.delAddr), 1); db.set("addresses", a); route(); }
    else if (d.href) location.hash = d.href.slice(1);
    else if (t.id === "galleryMain") t.classList.toggle("zoom");
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "sortSel") {
      const [path, qs] = location.hash.slice(1).split("?");
      const q = new URLSearchParams(qs || "");
      e.target.value ? q.set("sort", e.target.value) : q.delete("sort");
      location.hash = path + "?" + q;
    }
    if (e.target.name === "pay") { co.pay = e.target.value; route(); }
    if (e.target.name === "ship") { co.ship = e.target.value; route(); }
  });

  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (f.id === "couponForm") {
      e.preventDefault();
      sessionStorage.setItem("oays_coupon", $("#couponIn").value.trim().toUpperCase());
      route();
    }
    if (f.id === "addrForm") {
      e.preventDefault();
      const a = Object.fromEntries(new FormData(f));
      const list = [...getAddresses(), a];
      db.set("addresses", list);
      co.addr = list.length - 1;
      toast("Address saved");
      route();
    }
    if (f.id === "profileForm") {
      e.preventDefault();
      db.set("user", { ...getUser(), ...Object.fromEntries(new FormData(f)) });
      updateBadges(); toast("Profile updated");
    }
    if (f.id === "trackForm") {
      e.preventDefault();
      const d = new FormData(f);
      location.hash = `#/track-order?id=${encodeURIComponent(d.get("id").trim())}&phone=${encodeURIComponent(d.get("phone").trim())}`;
    }
    if (f.id === "contactForm") {
      e.preventDefault();
      const btn = f.querySelector("button");
      btn.disabled = true;
      api("enquiries", { body: Object.fromEntries(new FormData(f)) })
        .then(() => { f.reset(); toast("Thank you! We'll get back to you shortly."); })
        .catch((err) => toast(err.message))
        .finally(() => (btn.disabled = false));
    }
  });

  /* Search */
  $("#searchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("#searchInput").value.trim();
    location.hash = "#/shop" + (v ? "?q=" + encodeURIComponent(v) : "");
  });
  $("#menuToggle").addEventListener("click", () => $("#mainNav").classList.toggle("open"));

  /* ---------- Login modal (OTP demo) ---------- */
  const modal = $("#loginModal");
  let otpSent = false;
  function openLogin() {
    otpSent = false;
    $("#loginStep1").hidden = false; $("#loginStep2").hidden = true;
    $("#loginSubmit").textContent = "Submit"; $("#loginError").textContent = "";
    modal.classList.add("open"); modal.setAttribute("aria-hidden", "false");
    setTimeout(() => $("#loginPhone").focus(), 50);
  }
  function closeLogin() { modal.classList.remove("open"); modal.setAttribute("aria-hidden", "true"); sessionStorage.setItem("oays_popup_seen", "1"); }
  modal.addEventListener("click", (e) => { if (e.target === modal || e.target.closest("[data-close]")) closeLogin(); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (modal.classList.contains("open")) closeLogin();
    if ($("#videoModal").classList.contains("open")) closeVideo();
  });
  $("#videoModal").addEventListener("click", (e) => { if (e.target.id === "videoModal" || e.target.closest("[data-vclose]")) closeVideo(); });
  $("#loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const phone = $("#loginPhone").value.trim();
    if (!otpSent) {
      if (!/^[6-9]\d{9}$/.test(phone)) { $("#loginError").textContent = "Please enter a valid 10-digit mobile number."; return; }
      // TODO: call your SMS OTP API (e.g. MSG91 / Twilio / Firebase Auth) here.
      otpSent = true;
      $("#otpPhone").textContent = "+91 " + phone;
      $("#loginStep1").hidden = true; $("#loginStep2").hidden = false;
      $("#loginSubmit").textContent = "Verify & Login"; $("#loginError").textContent = "";
      $("#loginOtp").focus();
      return;
    }
    if ($("#loginOtp").value.trim() !== "1234") { $("#loginError").textContent = "Incorrect OTP. (Demo OTP is 1234)"; return; }
    const prev = getUser();
    db.set("user", prev && prev.phone === phone ? prev : { phone });
    updateBadges(); closeLogin();
    sessionStorage.setItem("oays_coupon", "WELCOME10");
    toast("Welcome! Coupon WELCOME10 applied 🎉");
    route();
  });

  /* ---------- Init ---------- */
  $("#year").textContent = new Date().getFullYear();
  window.addEventListener("hashchange", route);
  updateBadges();
  route();
  // Live stock, prices and reviews from the server; redraw the page once they arrive.
  api("store")
    .then((d) => { applyProductEdits(d.products); REVIEWS = d.reviews || {}; route({ keepScroll: true }); })
    .catch(() => toast("Couldn't load live stock and prices. Please refresh in a moment."));
  if (!getUser() && !sessionStorage.getItem("oays_popup_seen")) setTimeout(() => { if (!getUser() && !modal.classList.contains("open")) openLogin(); }, 6000);
})();
