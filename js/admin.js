/* ============================================================
   OAYS admin panel — dashboard, orders, stock, customers, messages.
   Data comes from MongoDB through /api/admin. The password is checked on the
   server; every change is sent to the server, which replies with fresh data.
   ============================================================ */
(() => {
  "use strict";
  const { api, adminToken, STAGES, orderStage, applyProductEdits } = OAYS;

  /* ---------- Data from the server ---------- */
  const state = { orders: [], stockLog: [], stockLogTotal: 0, enquiries: [], settings: {}, loaded: false };
  const getOrders = () => state.orders;
  function setData(d) {
    Object.assign(state, { orders: d.orders, stockLog: d.stockLog, stockLogTotal: d.stockLogTotal, enquiries: d.enquiries, settings: d.settings, loaded: true });
    applyProductEdits(d.products);
  }
  async function call(name, opts) {
    try { return await api(name, { ...opts, admin: true }); }
    catch (e) {
      if (e.status === 401) { adminToken.set(null); showApp(e.message); }
      throw e;
    }
  }
  const load = () => call("admin?action=data").then(setData);
  /* Send one change; the server answers with the fresh data. */
  async function act(action, payload = {}, okMsg, btn) {
    if (btn) btn.disabled = true;
    try {
      setData(await call("admin", { body: { action, ...payload } }));
      if (okMsg) toast(okMsg);
      render();
      return true;
    } catch (e) {
      if (e.status !== 401) toast(e.message);
      return false;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- Helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const view = $("#view");
  const money = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const fmtDT = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const DAY = 864e5;
  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const byId = (id) => PRODUCTS.find((p) => p.id === Number(id));
  const PAY = { cod: "Cash on Delivery", upi: "UPI", card: "Card / Net Banking" };

  const settings = () => ({ lowStock: 10, ...state.settings });

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  /* ---------- Order helpers ---------- */
  const isLive = (o) => !o.cancelled;
  const custName = (o) => o.address?.name || "Guest";
  function stageBadge(o) {
    const s = orderStage(o);
    const cls = s.idx < 0 ? "b-cancel" : s.idx <= 1 ? "b-new" : s.idx < 5 ? "b-progress" : "b-done";
    const ico = s.idx < 0 ? "✕" : s.idx <= 1 ? "●" : s.idx < 5 ? "➜" : "✔";
    return `<span class="badge ${cls}">${ico} ${s.label}</span>`;
  }
  function payStatus(o) {
    if (o.cancelled) return o.pay === "cod" ? "Not charged" : o.refunded ? "Refunded" : "Refund due";
    if (o.pay !== "cod") return "Paid";
    return o.codCollected || orderStage(o).idx === 5 ? "Collected" : "Due on delivery";
  }
  const units = (o) => o.items.reduce((s, i) => s + i.qty, 0);
  const demoTag = (o) => (o.demo ? ` <span class="badge b-demo">sample</span>` : "");

  function stockState(p) {
    if (p.stock <= 0) return { cls: "b-out", label: "✕ Out of stock" };
    if (p.stock <= settings().lowStock) return { cls: "b-low", label: "▲ Low stock" };
    return { cls: "b-ok", label: "✔ In stock" };
  }

  function updateNavCounts() {
    const toPack = getOrders().filter((o) => isLive(o) && orderStage(o).idx <= 1).length;
    $("#navPending").textContent = toPack || "";
    const low = PRODUCTS.filter((p) => p.stock <= settings().lowStock).length;
    $("#navLow").textContent = low || "";
  }

  /* ---------- Chart: vertical bars (single series) ---------- */
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  const shortMoney = (n) => n >= 1e5 ? "₹" + (n / 1e5).toFixed(n % 1e5 ? 1 : 0) + "L" : n >= 1e3 ? "₹" + (n / 1e3).toFixed(n % 1e3 ? 1 : 0) + "k" : "₹" + n;

  function barChart(buckets, fmt = shortMoney) {
    const W = 720, H = 230, L = 52, R = 8, T = 10, B = 28;
    const pw = W - L - R, ph = H - T - B;
    const max = niceMax(Math.max(...buckets.map((b) => b.value)) / 4) * 4;
    const step = pw / buckets.length;
    const bw = Math.max(3, Math.min(28, step - 2)); // ≥2px gap between bars
    const y = (v) => T + ph - (v / max) * ph;
    const labelEvery = Math.ceil(buckets.length / 8);
    let g = "";
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i, yy = y(v);
      g += `<line class="gridline" x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text class="axis" x="${L - 8}" y="${yy + 4}" text-anchor="end">${fmt(v)}</text>`;
    }
    buckets.forEach((b, i) => {
      const cx = L + step * i + step / 2, x = cx - bw / 2, top = y(b.value), h = T + ph - top;
      const r = Math.min(4, bw / 2, h);
      const bar = h > 0 ? `<path class="bar" d="M${x},${T + ph} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${T + ph} Z"/>` : "";
      g += `<g class="col" data-tip="${esc(`<b>${b.tip}</b>${b.sub}`)}"><rect class="hover-bg" x="${L + step * i}" y="${T}" width="${step}" height="${ph}"/>${bar}</g>`;
      if (i % labelEvery === 0) g += `<text class="axis" x="${cx}" y="${H - 8}" text-anchor="middle">${esc(b.label)}</text>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Revenue chart">${g}</svg>`;
  }

  /* Horizontal bars for a breakdown — text label + count always shown */
  function hbars(rows) {
    const max = Math.max(1, ...rows.map((r) => r.value));
    return `<div class="hbars">${rows.map((r) => `
      <div class="hbar ${r.cls || ""}" data-tip="${esc(`<b>${r.label}</b>${r.value} order${r.value === 1 ? "" : "s"}`)}">
        <span>${r.label}</span><div class="track"><div class="fill" style="width:${(r.value / max) * 100}%"></div></div><b class="num">${r.value}</b>
      </div>`).join("")}</div>`;
  }

  /* ---------- Pages ---------- */
  const pages = {};

  pages.dashboard = (q) => {
    const range = q.get("range") || "30";
    const all = getOrders();
    const now = Date.now();
    const firstDate = all.length ? Math.min(...all.map((o) => +new Date(o.date))) : now;
    const days = range === "all" ? Math.max(7, Math.ceil((now - startOfDay(firstDate)) / DAY)) : Number(range);
    const from = +startOfDay(now) - (days - 1) * DAY;
    const inRange = all.filter((o) => +new Date(o.date) >= from);
    const live = inRange.filter(isLive);
    const revenue = live.reduce((s, o) => s + o.total, 0);
    const unitsSold = live.reduce((s, o) => s + units(o), 0);
    const today = all.filter((o) => +new Date(o.date) >= +startOfDay(now));
    const toPack = all.filter((o) => isLive(o) && orderStage(o).idx <= 1);
    const lowList = PRODUCTS.filter((p) => p.stock <= settings().lowStock);
    const cancelled = inRange.length - live.length;
    const rangeLabel = range === "all" ? "all time" : `last ${days} days`;

    // Revenue buckets: daily, or weekly for long ranges
    const size = days > 62 ? 7 : 1;
    const buckets = [];
    for (let s = from; s <= now; s += size * DAY) {
      const e = s + size * DAY;
      const os = live.filter((o) => { const t = +new Date(o.date); return t >= s && t < e; });
      const v = os.reduce((a, o) => a + o.total, 0);
      const d = new Date(s);
      buckets.push({
        value: v,
        label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        tip: size === 1 ? fmtDate(s) : `Week of ${fmtDate(s)}`,
        sub: `${money(v)} · ${os.length} order${os.length === 1 ? "" : "s"}`
      });
    }

    const stageRows = STAGES.map((label, i) => ({ label, value: inRange.filter((o) => orderStage(o).idx === i).length }))
      .filter((r, i) => i > 0 || r.value) // "Order Placed" rarely used — hide when empty
      .concat([{ label: "Cancelled", value: cancelled, cls: "cancel" }]);

    const prodStats = PRODUCTS.map((p) => {
      let u = 0, rev = 0;
      live.forEach((o) => o.items.forEach((i) => { if (i.id === p.id) { u += i.qty; rev += i.price * i.qty; } }));
      return { p, u, rev };
    }).sort((a, b) => b.rev - a.rev);

    const recent = all.slice().sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6);

    return `
    <div class="page-top">
      <h1>Dashboard</h1><span class="spacer"></span>
      <div class="seg" role="group" aria-label="Date range">${[["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["all", "All time"]]
        .map(([k, l]) => `<a href="#/dashboard?range=${k}" class="${k === range ? "on" : ""}">${l}</a>`).join("")}</div>
    </div>
    ${all.length ? "" : `<div class="note" style="margin-bottom:1rem">No orders yet. Orders placed on the store will show up here. Want to see how it looks? <a class="green" href="#/settings"><b>Load sample orders in Settings →</b></a></div>`}
    <div class="kpis">
      <div class="kpi"><small>Revenue</small><b>${money(revenue)}</b><span>${rangeLabel} · excl. cancelled</span></div>
      <div class="kpi"><small>Orders</small><b>${live.length}</b><span>${today.length} today${cancelled ? ` · ${cancelled} cancelled` : ""}</span></div>
      <div class="kpi"><small>Avg. order value</small><b>${money(live.length ? revenue / live.length : 0)}</b><span>${rangeLabel}</span></div>
      <div class="kpi"><small>Units sold</small><b>${unitsSold}</b><span>${rangeLabel}</span></div>
      <div class="kpi ${toPack.length ? "alert" : ""}"><small>To pack &amp; ship</small><b>${toPack.length}</b><span><a class="green" href="#/orders?status=topack">View orders →</a></span></div>
      <div class="kpi ${lowList.length ? "alert" : ""}"><small>Low / out of stock</small><b>${lowList.length}</b><span><a class="green" href="#/stock">Manage stock →</a></span></div>
    </div>

    <div class="grid g-3-1">
      <div class="card">
        <div class="card-head"><h2>Revenue ${size === 7 ? "by week" : "by day"}</h2><span class="small">${rangeLabel}</span></div>
        ${barChart(buckets)}
      </div>
      <div class="card">
        <div class="card-head"><h2>Orders by status</h2></div>
        ${hbars(stageRows)}
      </div>
    </div>

    <div class="grid g-2 mt">
      <div class="card">
        <div class="card-head"><h2>Product performance</h2><span class="small">${rangeLabel}</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Product</th><th class="num">Units</th><th class="num">Revenue</th><th class="num">Stock</th></tr></thead>
          <tbody>${prodStats.map(({ p, u, rev }) => `<tr>
            <td><div class="prod-cell"><img class="thumb" src="${p.images[0]}" alt="" />${esc(p.name)}</div></td>
            <td class="num">${u}</td><td class="num">${money(rev)}</td>
            <td class="num"><span class="badge ${stockState(p).cls}">${p.stock}</span></td></tr>`).join("")}</tbody>
        </table></div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Recent orders</h2><a class="small green" href="#/orders">View all →</a></div>
        ${recent.length ? `<div class="table-wrap"><table><tbody>${recent.map((o) => `
          <tr class="clickable" data-href="#/order/${o.id}">
            <td><b>#${o.id}</b>${demoTag(o)}<br/><span class="small">${esc(custName(o))} · ${fmtDT(o.date)}</span></td>
            <td>${stageBadge(o)}</td><td class="num"><b>${money(o.total)}</b></td></tr>`).join("")}</tbody></table></div>`
          : `<div class="empty"><div class="big">📦</div>No orders yet.</div>`}
      </div>
    </div>`;
  };

  /* Orders list */
  const FILTERS = [
    ["all", "All", () => true],
    ["topack", "To pack", (o) => isLive(o) && orderStage(o).idx <= 1],
    ["packed", "Packed", (o) => isLive(o) && orderStage(o).idx === 2],
    ["transit", "In transit", (o) => isLive(o) && [3, 4].includes(orderStage(o).idx)],
    ["delivered", "Delivered", (o) => isLive(o) && orderStage(o).idx === 5],
    ["cancelled", "Cancelled", (o) => !isLive(o)]
  ];
  function filteredOrders(q) {
    const status = q.get("status") || "all";
    const term = (q.get("q") || "").trim().toLowerCase();
    const f = (FILTERS.find((x) => x[0] === status) || FILTERS[0])[2];
    return getOrders()
      .filter(f)
      .filter((o) => !term || [o.id, custName(o), o.phone, o.address?.city, o.address?.pin].join(" ").toLowerCase().includes(term))
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  pages.orders = (q) => {
    const status = q.get("status") || "all";
    const term = q.get("q") || "";
    const all = getOrders();
    const list = filteredOrders(q);
    return `
    <div class="page-top"><h1>Orders</h1><span class="spacer"></span>
      <button class="btn btn-outline btn-sm" data-export-orders>⬇ Export CSV</button>
    </div>
    <div class="card">
      <div class="row" style="margin-bottom:1rem">
        <div class="chips">${FILTERS.map(([k, l, f]) => `<a href="#/orders?status=${k}${term ? "&q=" + encodeURIComponent(term) : ""}" class="${k === status ? "on" : ""}">${l}<em>${all.filter(f).length}</em></a>`).join("")}</div>
        <span class="spacer"></span>
        <form id="orderSearch" class="row"><input class="input" name="q" type="search" placeholder="Search order ID, name, phone, city…" value="${esc(term)}" style="width:280px" /></form>
      </div>
      ${list.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th class="num">Total</th><th>Payment</th><th>Status</th></tr></thead>
        <tbody>${list.map((o) => `<tr class="clickable" data-href="#/order/${o.id}">
          <td><b>#${o.id}</b>${demoTag(o)}</td>
          <td>${fmtDT(o.date)}</td>
          <td>${esc(custName(o))}<br/><span class="small">${esc(o.phone)} · ${esc(o.address?.city || "")}</span></td>
          <td class="small">${o.items.map((i) => `${esc(i.name)} × ${i.qty}`).join("<br/>")}</td>
          <td class="num"><b>${money(o.total)}</b></td>
          <td>${PAY[o.pay] || esc(o.pay)}<br/><span class="small">${payStatus(o)}</span></td>
          <td>${stageBadge(o)}</td></tr>`).join("")}</tbody></table></div>`
        : `<div class="empty"><div class="big">📦</div>${all.length ? "No orders match this filter." : "No orders yet. Orders placed on the store will appear here."}</div>`}
    </div>`;
  };

  /* Single order */
  pages.order = (id) => {
    const o = getOrders().find((x) => x.id === id);
    if (!o) return `<div class="card empty"><div class="big">🔍</div>Order not found. <a class="green" href="#/orders">Back to orders</a></div>`;
    const s = orderStage(o);
    const a = o.address || {};
    const history = (o.history || [{ label: "Order Placed", date: o.date }]).slice().reverse();
    return `
    <div class="crumb no-print"><a href="#/orders">Orders</a> / #${o.id}</div>
    <div class="page-top"><h1>Order #${o.id}</h1>${stageBadge(o)}${demoTag(o)}<span class="spacer"></span>
      <button class="btn btn-outline btn-sm no-print" onclick="window.print()">🖨 Print</button></div>

    <div class="grid g-3-1">
      <div>
        <div class="card">
          ${o.cancelled ? `<p class="red"><b>Cancelled</b> on ${fmtDT(o.cancelledAt || o.date)}${o.cancelReason ? ` — ${esc(o.cancelReason)}` : ""}</p>`
            : `<div class="stepper">${STAGES.map((l, i) => `<div class="${i <= s.idx ? "done" : ""}">${l}</div>`).join("")}</div>`}
          <div class="table-wrap"><table>
            <thead><tr><th>Product</th><th class="num">Price</th><th class="num">Qty</th><th class="num">Amount</th></tr></thead>
            <tbody>${o.items.map((i) => `<tr><td><div class="prod-cell">${i.img ? `<img class="thumb" src="${i.img}" alt="" />` : ""}${esc(i.name)}</div></td>
              <td class="num">${money(i.price)}</td><td class="num">${i.qty}</td><td class="num">${money(i.price * i.qty)}</td></tr>`).join("")}</tbody>
          </table></div>
          <div class="totals mt">
            <div><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
            ${o.discount ? `<div><span>Discount ${o.coupon ? `(${esc(o.coupon)})` : ""}</span><span>− ${money(o.discount)}</span></div>` : ""}
            <div><span>Shipping (${o.ship === "express" ? "Express" : "Standard"})</span><span>${o.shipping ? money(o.shipping) : "Free"}</span></div>
            ${o.codFee ? `<div><span>COD fee</span><span>${money(o.codFee)}</span></div>` : ""}
            <div class="grand"><span>Total</span><span>${money(o.total)}</span></div>
          </div>
        </div>

        <div class="card no-print">
          <h2>Update order</h2>
          ${o.cancelled ? `<p class="muted">This order is cancelled.${o.pay !== "cod" ? ` Payment: <b>${payStatus(o)}</b>.` : ""}</p>
            ${o.pay !== "cod" && !o.refunded ? `<button class="btn btn-green btn-sm" data-refund="${o.id}">Mark as refunded</button>` : ""}`
          : `<form id="orderUpdate" data-id="${o.id}">
            <div class="grid g-2">
              <div class="field"><label>Status</label><select class="select" name="stage">${STAGES.map((l, i) => `<option value="${i}" ${i === s.idx ? "selected" : ""}>${l}</option>`).join("")}</select></div>
              <div class="field"><label>Note (optional, internal)</label><input class="input" name="note" placeholder="e.g. Packed by Ramesh" /></div>
              <div class="field"><label>Courier</label><input class="input" name="courier" value="${esc(o.courier || "")}" placeholder="e.g. Delhivery, India Post" /></div>
              <div class="field"><label>Tracking / AWB no.</label><input class="input" name="awb" value="${esc(o.awb || "")}" placeholder="Shown to the customer on Track Order" /></div>
            </div>
            <div class="row">
              <button class="btn btn-green">Save changes</button>
              ${s.idx < 5 ? `<button type="button" class="btn btn-outline" data-advance="${o.id}">Mark as ${STAGES[s.idx + 1]} →</button>` : ""}
              ${o.pay === "cod" && !o.codCollected && s.idx < 5 ? `<button type="button" class="btn btn-outline" data-collect="${o.id}">COD cash received</button>` : ""}
              <span class="spacer"></span>
              ${s.idx < 3 ? `<button type="button" class="btn btn-danger" data-cancel="${o.id}">Cancel order</button>` : ""}
            </div>
          </form>`}
        </div>
      </div>

      <div>
        <div class="card">
          <h2>Customer</h2>
          <dl class="kv">
            <dt>Name</dt><dd>${esc(a.name)}</dd>
            <dt>Mobile</dt><dd><a class="green" href="tel:+91${esc(o.phone)}">+91 ${esc(o.phone)}</a> · <a class="green" target="_blank" rel="noopener" href="https://wa.me/91${esc(o.phone)}?text=${encodeURIComponent(`Hi ${a.name || ""}, update on your OAYS order #${o.id}: ${s.label}`)}">WhatsApp</a></dd>
            ${a.email ? `<dt>Email</dt><dd>${esc(a.email)}</dd>` : ""}
            <dt>Address</dt><dd>${esc(a.line1)}<br/>${esc(a.city)}, ${esc(a.state)} – ${esc(a.pin)}</dd>
          </dl>
        </div>
        <div class="card">
          <h2>Payment</h2>
          <dl class="kv"><dt>Method</dt><dd>${PAY[o.pay] || esc(o.pay)}</dd><dt>Status</dt><dd><b>${payStatus(o)}</b></dd>
          <dt>Placed</dt><dd>${fmtDT(o.date)}</dd>${o.courier || o.awb ? `<dt>Courier</dt><dd>${esc(o.courier || "—")} · ${esc(o.awb || "")}</dd>` : ""}</dl>
        </div>
        <div class="card">
          <h2>History</h2>
          <ul class="history">${history.map((h) => `<li><b>${esc(h.label)}</b><br/><span class="small">${fmtDT(h.date)}${h.note ? ` · ${esc(h.note)}` : ""}</span></li>`).join("")}</ul>
        </div>
      </div>
    </div>`;
  };

  /* Stock */
  pages.stock = () => {
    const live = getOrders().filter(isLive);
    const sold = (p) => live.reduce((s, o) => s + o.items.filter((i) => i.id === p.id).reduce((a, i) => a + i.qty, 0), 0);
    const since30 = Date.now() - 30 * DAY;
    const sold30 = (p) => live.filter((o) => +new Date(o.date) >= since30).reduce((s, o) => s + o.items.filter((i) => i.id === p.id).reduce((a, i) => a + i.qty, 0), 0);
    const log = state.stockLog;
    return `
    <div class="page-top"><h1>Stock &amp; products</h1><span class="spacer"></span>
      <span class="small">Low-stock alert at ≤ ${settings().lowStock} units · <a class="green" href="#/settings">change</a></span></div>
    <div class="card">
      <div class="table-wrap"><table class="stock-table">
        <thead><tr><th>Product</th><th>Status</th><th class="num">In stock</th><th class="num">Sold 30 d</th><th>Adjust stock</th><th>Price / MRP ₹</th></tr></thead>
        <tbody>${PRODUCTS.map((p) => {
          const st = stockState(p), s30 = sold30(p);
          const daysLeft = s30 ? Math.floor(p.stock / (s30 / 30)) : null;
          return `<tr data-pid="${p.id}">
            <td><div class="prod-cell"><img class="thumb" src="${p.images[0]}" alt="" /><div><b>${esc(p.name)}</b><br/><span class="small">Total sold: ${sold(p)}</span></div></div></td>
            <td><span class="badge ${st.cls}">${st.label}</span></td>
            <td class="num"><b style="font-size:1.1rem">${p.stock}</b></td>
            <td class="num">${s30}<br/><span class="small">${daysLeft === null ? "no recent sales" : `≈ ${daysLeft} days left*`}</span></td>
            <td><div class="row" style="flex-wrap:nowrap"><input class="input input-sm" type="number" name="delta" placeholder="Qty ±" step="1" aria-label="Change stock by" />
              <select class="select" name="reason" style="width:128px;padding-right:.2rem" aria-label="Reason"><option>New batch</option><option>Count correction</option><option>Damaged / expired</option><option>Sample / free</option></select>
              <button class="btn btn-outline btn-sm" data-stock-apply="${p.id}">Apply</button></div></td>
            <td><div class="row" style="flex-wrap:nowrap"><input class="input input-sm" type="number" name="price" min="1" value="${p.price}" aria-label="Price" title="Selling price" />
              <input class="input input-sm" type="number" name="mrp" min="1" value="${p.mrp}" aria-label="MRP" title="MRP" />
              <button class="btn btn-green btn-sm" data-price-save="${p.id}">Save</button></div></td></tr>`;
        }).join("")}</tbody>
      </table></div>
      <p class="small">* Days left = current stock ÷ average daily sales over the last 30 days. Stock goes down automatically when a customer orders and comes back when you cancel an order. Use a minus number (e.g. −5) to remove stock.</p>
    </div>
    <div class="card">
      <div class="card-head"><h2>Stock movements</h2><span class="small">latest ${log.length} of ${state.stockLogTotal}</span></div>
      ${log.length ? `<div class="table-wrap"><table>
        <thead><tr><th>When</th><th>Product</th><th class="num">Change</th><th class="num">Stock after</th><th>Reason</th></tr></thead>
        <tbody>${log.map((l) => `<tr><td>${fmtDT(l.date)}</td><td>${esc(l.name)}</td>
          <td class="num ${l.change < 0 ? "red" : "green"}"><b>${l.change > 0 ? "+" : ""}${l.change}</b></td><td class="num">${l.after}</td><td>${esc(l.reason)}</td></tr>`).join("")}</tbody></table></div>`
        : `<div class="empty">No stock movements yet.</div>`}
    </div>`;
  };

  /* Customers */
  pages.customers = (q) => {
    const term = (q.get("q") || "").trim().toLowerCase();
    const map = {};
    getOrders().forEach((o) => {
      const c = (map[o.phone] = map[o.phone] || { phone: o.phone, name: custName(o), city: o.address?.city || "", email: o.address?.email || "", orders: 0, spent: 0, last: o.date, demo: o.demo });
      c.orders++;
      if (isLive(o)) c.spent += o.total;
      if (new Date(o.date) > new Date(c.last)) { c.last = o.date; c.name = custName(o); c.city = o.address?.city || c.city; }
    });
    const list = Object.values(map).filter((c) => !term || [c.name, c.phone, c.city, c.email].join(" ").toLowerCase().includes(term)).sort((a, b) => b.spent - a.spent);
    const repeat = Object.values(map).filter((c) => c.orders > 1).length;
    const total = Object.keys(map).length;
    return `
    <div class="page-top"><h1>Customers</h1><span class="spacer"></span>
      <form id="custSearch"><input class="input" name="q" type="search" placeholder="Search name, phone, city…" value="${esc(q.get("q") || "")}" style="width:260px" /></form></div>
    <div class="kpis">
      <div class="kpi"><small>Customers</small><b>${total}</b><span>unique mobile numbers</span></div>
      <div class="kpi"><small>Repeat customers</small><b>${repeat}</b><span>${total ? Math.round((repeat / total) * 100) : 0}% ordered more than once</span></div>
    </div>
    <div class="card">${list.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Customer</th><th>Mobile</th><th>City</th><th class="num">Orders</th><th class="num">Total spent</th><th>Last order</th></tr></thead>
      <tbody>${list.map((c) => `<tr class="clickable" data-href="#/orders?q=${encodeURIComponent(c.phone)}">
        <td><b>${esc(c.name)}</b>${c.demo ? ` <span class="badge b-demo">sample</span>` : ""}${c.email ? `<br/><span class="small">${esc(c.email)}</span>` : ""}</td>
        <td>${esc(c.phone)}</td><td>${esc(c.city)}</td><td class="num">${c.orders}</td><td class="num"><b>${money(c.spent)}</b></td><td>${fmtDate(c.last)}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty"><div class="big">👥</div>No customers yet.</div>`}</div>`;
  };

  /* Messages from the Contact Us form */
  pages.messages = () => {
    const msgs = state.enquiries;
    return `<div class="page-top"><h1>Messages</h1><span class="small">from the Contact Us form</span></div>
    <div class="card">${msgs.length ? `<div class="table-wrap"><table>
      <thead><tr><th>When</th><th>From</th><th>Subject</th><th>Message</th><th></th></tr></thead>
      <tbody>${msgs.map((m) => `<tr>
        <td>${fmtDT(m.date)}</td>
        <td><b>${esc(m.name)}</b><br/><a class="small green" href="tel:+91${esc(m.phone)}">${esc(m.phone)}</a>${m.email ? `<br/><span class="small">${esc(m.email)}</span>` : ""}</td>
        <td>${esc(m.subject)}</td><td style="max-width:420px">${esc(m.msg)}</td>
        <td><button class="link-btn" data-del-msg="${m.id}">Delete</button></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="empty"><div class="big">✉️</div>No messages yet.</div>`}</div>`;
  };

  /* Settings */
  pages.settings = () => {
    const demoCount = getOrders().filter((o) => o.demo).length;
    return `<div class="page-top"><h1>Settings</h1></div>
    <div class="grid g-2">
      <div class="card">
        <h2>Stock alerts</h2>
        <form id="setStock" class="row"><div class="field" style="margin:0"><label>Warn when stock is at or below</label><input class="input" type="number" min="0" name="lowStock" value="${settings().lowStock}" style="width:120px" /></div><button class="btn btn-green" style="align-self:flex-end">Save</button></form>
      </div>
      <div class="card">
        <h2>Admin password</h2>
        <form id="setPass">
          <div class="field"><label>New password (min. 8 characters)</label><input class="input" type="password" name="pass" minlength="8" required autocomplete="new-password" /></div>
          <button class="btn btn-green">Change password</button>
        </form>
        <p class="small">You'll stay signed in here; other devices are signed out.</p>
      </div>
      <div class="card">
        <h2>Sample data</h2>
        <p class="muted">Fill the dashboard with ${demoCount ? "" : "about 45 "}realistic sample orders to try things out. Sample orders are tagged <span class="badge b-demo">sample</span> and don't change real stock.</p>
        <div class="row"><button class="btn btn-outline" data-demo-load>Load sample orders</button>${demoCount ? `<button class="btn btn-danger" data-demo-clear>Remove ${demoCount} sample orders</button>` : ""}</div>
      </div>
      <div class="card">
        <h2>Backup</h2>
        <p class="muted">Data is stored in your MongoDB database. A downloaded backup is an extra copy you keep; restoring one <b>replaces</b> the current orders, stock and messages.</p>
        <div class="row"><button class="btn btn-outline" data-backup>⬇ Download backup</button>
          <label class="btn btn-outline" style="margin:0;color:var(--text);font-size:inherit">⬆ Restore backup<input type="file" accept="application/json" id="restoreFile" hidden /></label>
          <button class="btn btn-danger" data-reset-products>Reset prices &amp; stock to data.js</button></div>
      </div>
    </div>
    <div class="note mt"><b>Still demo-only on the store:</b> online payment (UPI / card) is simulated and the customer OTP login always accepts 1234. Connect a payment gateway (e.g. Razorpay) and an SMS OTP service before taking real online payments.</div>`;
  };

  /* ---------- Sample orders ---------- */
  function makeSampleOrders() {
    const names = ["Rahul Verma", "Priya Singh", "Amit Kumar", "Neha Gupta", "Sanjay Mishra", "Pooja Yadav", "Vikas Tiwari", "Anjali Srivastava", "Rohit Sharma", "Sunita Pandey", "Deepak Chauhan", "Kavita Joshi", "Manoj Shukla", "Ritu Agarwal", "Arjun Rawat", "Meena Dubey", "Suresh Patel", "Nisha Saxena"];
    const cities = [["Lucknow", "Uttar Pradesh", "226010"], ["Kanpur", "Uttar Pradesh", "208001"], ["Varanasi", "Uttar Pradesh", "221001"], ["Delhi", "Delhi", "110017"], ["Patna", "Bihar", "800001"], ["Jaipur", "Rajasthan", "302001"], ["Prayagraj", "Uttar Pradesh", "211001"], ["Gorakhpur", "Uttar Pradesh", "273001"], ["Bhopal", "Madhya Pradesh", "462001"]];
    const people = names.map((n, i) => ({ name: n, phone: String(9000000000 + ((i * 7919301) % 999999999)).slice(0, 10), city: cities[i % cities.length] }));
    const rnd = (n) => Math.floor(Math.random() * n);
    const out = [];
    for (let i = 0; i < 45; i++) {
      const ageDays = Math.pow(Math.random(), 1.3) * 75;
      const date = new Date(Date.now() - ageDays * DAY);
      const who = people[rnd(people.length)];
      const picks = Math.random() < 0.7 ? [PRODUCTS[0]] : [PRODUCTS[0], PRODUCTS[1 + rnd(PRODUCTS.length - 1)]];
      if (Math.random() < 0.25) picks[0] = PRODUCTS[rnd(PRODUCTS.length)];
      const items = [...new Set(picks)].map((p) => ({ id: p.id, name: p.name, price: p.price, qty: 1 + (Math.random() < 0.35 ? rnd(3) : 0), img: p.images[0] }));
      const subtotal = items.reduce((s, x) => s + x.price * x.qty, 0);
      const pay = ["cod", "cod", "upi", "upi", "card"][rnd(5)];
      const shipping = subtotal >= STORE.freeShippingAbove ? 0 : STORE.shippingFee;
      const codFee = pay === "cod" ? STORE.codFee : 0;
      const stage = ageDays < 0.6 ? 1 : ageDays < 1.2 ? 2 : ageDays < 3 ? 3 : ageDays < 5 ? 4 : 5;
      const cancelled = Math.random() < 0.06;
      const history = STAGES.slice(0, stage + 1).map((label, k) => ({ label, date: new Date(Math.min(Date.now(), +date + k * 0.9 * DAY)).toISOString() }));
      out.push({
        id: "DEMO" + String(+date).slice(-7) + i, demo: true, date: date.toISOString(), items, subtotal, discount: 0, coupon: "", shipping, codFee,
        total: subtotal + shipping + codFee, ship: "standard", pay, phone: who.phone, status: pay === "cod" ? "Confirmed" : "Paid",
        address: { name: who.name, phone: who.phone, line1: `${10 + rnd(300)}, Sector ${1 + rnd(20)}`, city: who.city[0], state: who.city[1], pin: who.city[2] },
        stage: cancelled ? 1 : stage, cancelled, cancelReason: cancelled ? "Customer requested" : "", cancelledAt: cancelled ? history[1]?.date : undefined,
        codCollected: pay === "cod" && stage === 5 && !cancelled, refunded: cancelled && pay !== "cod",
        history: cancelled ? history.slice(0, 2) : history, courier: stage >= 3 ? "Delhivery" : "", awb: stage >= 3 ? "DL" + (1e9 + rnd(9e9)) : ""
      });
    }
    return out;
  }

  /* ---------- CSV / backup ---------- */
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function exportOrdersCSV() {
    const q = new URLSearchParams(location.hash.split("?")[1] || "");
    const rows = [["Order ID", "Date", "Customer", "Mobile", "Email", "Address", "City", "State", "Pincode", "Items", "Units", "Subtotal", "Discount", "Shipping", "COD fee", "Total", "Payment method", "Payment status", "Status", "Courier", "Tracking no."]];
    filteredOrders(q).forEach((o) => {
      const a = o.address || {};
      rows.push([o.id, new Date(o.date).toLocaleString("en-IN"), a.name, o.phone, a.email, a.line1, a.city, a.state, a.pin,
        o.items.map((i) => `${i.name} x ${i.qty}`).join("; "), units(o), o.subtotal, o.discount, o.shipping, o.codFee, o.total,
        PAY[o.pay] || o.pay, payStatus(o), orderStage(o).label, o.courier, o.awb]);
    });
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    download(`oays-orders-${new Date().toISOString().slice(0, 10)}.csv`, "﻿" + csv, "text/csv");
  }

  /* ---------- Router ---------- */
  function render() {
    const raw = location.hash.slice(1) || "/dashboard";
    const [path, qs] = raw.split("?");
    const q = new URLSearchParams(qs || "");
    const [a, b] = path.split("/").filter(Boolean);
    if (!state.loaded) { view.innerHTML = `<div class="card empty">Loading…</div>`; return; }
    const page = a === "order" ? pages.order(b) : (pages[a] || pages.dashboard)(q);
    view.innerHTML = page;
    $$("#sideNav a").forEach((l) => l.classList.toggle("active", l.dataset.nav === (a === "order" ? "orders" : pages[a] ? a : "dashboard")));
    document.title = `${({ order: "Order #" + b })[a] || (a ? a[0].toUpperCase() + a.slice(1) : "Dashboard")} · OAYS Admin`;
    updateNavCounts();
  }

  /* ---------- Events ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-href],[data-advance],[data-collect],[data-cancel],[data-refund],[data-stock-apply],[data-price-save],[data-export-orders],[data-demo-load],[data-demo-clear],[data-backup],[data-reset-products],[data-del-msg]");
    if (!t || !view.contains(t)) return;
    const d = t.dataset;
    if (d.href) location.hash = d.href;
    else if (d.advance) act("order-advance", { id: d.advance }, "Order updated", t);
    else if (d.collect) act("order-collect", { id: d.collect }, "COD cash marked as received", t);
    else if (d.cancel) {
      const reason = prompt("Reason for cancelling this order? (The customer sees this on Track Order.)", "Customer requested");
      if (reason === null) return;
      const demo = getOrders().find((o) => o.id === d.cancel)?.demo;
      act("order-cancel", { id: d.cancel, reason }, "Order cancelled" + (demo ? "" : " · items returned to stock"), t);
    }
    else if (d.refund) act("order-refund", { id: d.refund }, "Marked as refunded", t);
    else if (d.stockApply) {
      const row = t.closest("tr");
      const delta = parseInt($('[name="delta"]', row).value, 10);
      if (!delta) { toast("Enter a quantity, e.g. 50 or -5"); return; }
      act("stock-adjust", { id: Number(d.stockApply), delta, reason: $('[name="reason"]', row).value }, `Stock updated: ${delta > 0 ? "+" : ""}${delta}`, t);
    }
    else if (d.priceSave) {
      const row = t.closest("tr");
      const price = Number($('[name="price"]', row).value), mrp = Number($('[name="mrp"]', row).value);
      if (!(price > 0) || !(mrp > 0)) { toast("Enter a valid price and MRP"); return; }
      if (mrp < price) { toast("MRP can't be lower than the price"); return; }
      act("price-save", { id: Number(d.priceSave), price, mrp }, "Price saved — live on the store", t);
    }
    else if (d.exportOrders !== undefined) exportOrdersCSV();
    else if (d.demoLoad !== undefined) {
      act("demo-load", { orders: makeSampleOrders() }, "Sample orders loaded", t).then((ok) => { if (ok) location.hash = "#/dashboard"; });
    }
    else if (d.demoClear !== undefined) {
      if (!confirm("Remove all sample orders? Real orders are kept.")) return;
      act("demo-clear", {}, "Sample orders removed", t);
    }
    else if (d.backup !== undefined) {
      t.disabled = true;
      call("admin?action=backup")
        .then((b) => download(`oays-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(b, null, 2), "application/json"))
        .catch((err) => { if (err.status !== 401) toast(err.message); })
        .finally(() => (t.disabled = false));
    }
    else if (d.resetProducts !== undefined) {
      if (!confirm("Reset every product's price, MRP and stock to the values in js/data.js?")) return;
      act("products-reset", {}, "Products reset", t);
    }
    else if (d.delMsg !== undefined) {
      if (!confirm("Delete this message?")) return;
      act("message-delete", { id: d.delMsg }, "Message deleted", t);
    }
  });

  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (!view.contains(f)) return;
    e.preventDefault();
    const fd = new FormData(f);
    if (f.id === "orderSearch" || f.id === "custSearch") {
      const q = new URLSearchParams(location.hash.split("?")[1] || "");
      q.set("q", fd.get("q").trim());
      if (!fd.get("q").trim()) q.delete("q");
      location.hash = `#/${f.id === "orderSearch" ? "orders" : "customers"}?${q}`;
    }
    else if (f.id === "orderUpdate") {
      act("order-update", { id: f.dataset.id, stage: Number(fd.get("stage")), note: fd.get("note").trim(), courier: fd.get("courier").trim(), awb: fd.get("awb").trim() }, "Order updated", f.querySelector("button"));
    }
    else if (f.id === "setStock") act("settings-save", { lowStock: Math.max(0, parseInt(fd.get("lowStock"), 10) || 0) }, "Saved", f.querySelector("button"));
    else if (f.id === "setPass") {
      const btn = f.querySelector("button");
      btn.disabled = true;
      call("admin", { body: { action: "password", pass: fd.get("pass") } })
        .then((r) => { adminToken.set(r.token); f.reset(); toast("Password changed"); })
        .catch((err) => { if (err.status !== 401) toast(err.message); })
        .finally(() => (btn.disabled = false));
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id !== "restoreFile" || !e.target.files[0]) return;
    e.target.files[0].text().then((txt) => {
      const b = JSON.parse(txt);
      if (b.app !== "oays" || !b.data) throw new Error();
      if (!confirm(`Restore backup from ${fmtDT(b.date)}? This REPLACES the current orders, stock and messages in the database.`)) return;
      return act("restore", { data: b.data }, "Backup restored");
    }).catch(() => toast("That file isn't an OAYS backup"))
      .finally(() => (e.target.value = ""));
  });

  /* Tooltip for chart marks */
  const tip = $("#tip");
  document.addEventListener("mousemove", (e) => {
    const t = e.target.closest?.("[data-tip]");
    if (!t) { tip.hidden = true; return; }
    tip.innerHTML = t.dataset.tip;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let x = e.clientX + 14, y = e.clientY - r.height - 10;
    if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
    if (y < 8) y = e.clientY + 16;
    tip.style.left = x + "px"; tip.style.top = y + "px";
  });

  /* Check for new orders every minute while the panel is open */
  setInterval(() => {
    if (!adminToken.get() || document.hidden) return;
    const typing = document.activeElement && view.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
    const before = state.orders.length;
    load().then(() => {
      if (state.orders.length > before) toast("📦 New order received");
      if (!typing) render(); else updateNavCounts();
    }).catch(() => {});
  }, 60000);

  /* ---------- Auth ---------- */
  const authed = () => !!adminToken.get();
  function showApp(msg) {
    $("#loginScreen").hidden = authed();
    $("#shell").hidden = !authed();
    if (authed()) {
      render();
      load().then(render).catch((e) => { if (e.status !== 401) view.innerHTML = `<div class="card empty"><div class="big">⚠️</div>${esc(e.message)}<br/><button class="btn btn-outline mt" onclick="location.reload()">Try again</button></div>`; });
    } else {
      state.loaded = false;
      $("#loginErr").textContent = msg || "";
      $("#adminPass").focus();
    }
  }
  $("#adminLogin").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button");
    btn.disabled = true; $("#loginErr").textContent = "";
    try {
      const { token } = await api("admin", { body: { action: "login", password: $("#adminPass").value } });
      adminToken.set(token);
      $("#adminPass").value = "";
      showApp();
    } catch (err) {
      $("#loginErr").textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });
  $("#logoutBtn").addEventListener("click", () => { adminToken.set(null); showApp(); });
  window.addEventListener("hashchange", () => { if (authed()) render(); });
  showApp();
})();
