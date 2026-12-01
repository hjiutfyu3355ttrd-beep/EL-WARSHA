UI.page("inventory", async function () {
  var page = await UI.init("inventory");
  if (!page) return;
  var html = UI.html;

  var parts = [];

  page.innerHTML = html`
    <div class="stack">
      <h2 class="page-title" style="margin:0">${I18N.t("inv_title")}</h2>
      <div class="grid" id="stats"></div>
      <div id="low"></div>

      <form class="card" id="part-form">
        <h3 style="margin-top:0">${I18N.t("inv_new")}</h3>
        <div class="form-grid">
          <div class="field"><label>${I18N.t("name")}</label><input id="p-name" required></div>
          <div class="field"><label>${I18N.t("sku")}</label><input id="p-sku" dir="ltr"></div>
          <div class="field"><label>${I18N.t("qty")}</label><input id="p-qty" type="number" min="0" value="0"></div>
          <div class="field"><label>${I18N.t("inv_min")}</label><input id="p-min" type="number" min="0" value="0"></div>
          <div class="field"><label>${I18N.t("inv_buy")}</label><input id="p-cost" type="number" min="0" step="any" value="0"></div>
          <div class="field"><label>${I18N.t("inv_sell")}</label><input id="p-price" type="number" min="0" step="any" value="0"></div>
          <button>${I18N.t("add")}</button>
        </div>
      </form>

      <input id="q" placeholder="${I18N.t("search_part")}">
      <div class="table-wrap" id="list"><div class="empty">${I18N.t("loading")}</div></div>
    </div>`;

  var $ = function (id) { return document.getElementById(id); };

  var pg = UI.makePager();
  UI.bindPager(document.getElementById("list"), pg, render);
  function render() {
    var q = $("q").value.trim().toLowerCase();
    var shown = parts.filter(function (p) { return (p.name + " " + p.sku).toLowerCase().indexOf(q) !== -1; });
    var lowCount = parts.filter(function (p) { return p.qty <= p.min_qty; }).length;

    // ===== قيمة المخزون (على كل الأصناف، بغض النظر عن البحث) =====
    // الكمية السالبة بتتحسب صفر عشان متقللش القيمة غلط
    var tCost = 0, tSell = 0, tUnits = 0, noCost = 0;
    parts.forEach(function (p) {
      var q = Math.max(0, Number(p.qty) || 0);
      tCost += q * (Number(p.cost) || 0);
      tSell += q * (Number(p.price) || 0);
      tUnits += q;
      if (q > 0 && !(Number(p.cost) > 0)) noCost++;
    });
    $("stats").innerHTML = html`
      <div class="card stat" style="--accent:var(--primary)">
        <div class="label">${I18N.t("inv_val_cost")}</div>
        <div class="value">${UI.money(tCost)}</div>
        <small>${I18N.t("inv_val_cost_hint")}</small>
      </div>
      <div class="card stat" style="--accent:var(--info)">
        <div class="label">${I18N.t("inv_val_sell")}</div>
        <div class="value">${UI.money(tSell)}</div>
      </div>
      <div class="card stat" style="--accent:var(--success)">
        <div class="label">${I18N.t("inv_val_profit")}</div>
        <div class="value">${UI.money(tSell - tCost)}</div>
      </div>
      <div class="card stat" style="--accent:var(--purple)">
        <div class="label">${I18N.t("inv_val_units")}</div>
        <div class="value">${tUnits}</div>
        <small>${I18N.t("inv_val_items", { n: parts.length })}</small>
      </div>`;

    $("low").innerHTML = (noCost > 0 ? html`<div class="notice">${I18N.t("inv_val_nocost", { n: noCost })}</div>` : "") + (lowCount > 0 ? html`<div class="notice">${I18N.t("inv_low_notice", { n: lowCount })}</div>` : "");

    var rows = UI.pageSlice(pg, shown, q);
    var bar = UI.pagerBar(pg, shown.length);
    $("list").innerHTML = html`
      <table>
        <thead><tr><th>${I18N.t("part")}</th><th>${I18N.t("sku")}</th><th>${I18N.t("qty")}</th><th>${I18N.t("inv_min")}</th><th>${I18N.t("inv_buy")}</th><th>${I18N.t("inv_sell")}</th><th></th></tr></thead>
        <tbody>
          ${shown.length === 0
            ? html`<tr><td colspan="7" class="empty">${I18N.t("inv_empty")}</td></tr>`
            : rows.map(function (p) {
                return html`<tr>
                  <td>${p.name}</td>
                  <td dir="ltr" style="text-align:start">${p.sku || "—"}</td>
                  <td class="${p.qty <= p.min_qty ? "low" : ""}">${p.qty}</td>
                  <td>${p.min_qty}</td>
                  <td>${UI.money(p.cost)}</td>
                  <td>${UI.money(p.price)}</td>
                  <td><div class="row">
                    <button class="secondary small" data-action="inc" data-id="${p.id}">+1</button>
                    <button class="secondary small" data-action="dec" data-id="${p.id}">−1</button>
                    <button class="danger small" data-action="del" data-id="${p.id}">${I18N.t("delete")}</button>
                  </div></td>
                </tr>`;
              })}
        </tbody>
      </table>${bar}`;
  }

  async function load() {
    parts = await DB.list("parts");
    render();
  }

  $("part-form").addEventListener("submit", function (e) {
    e.preventDefault();
    UI.guard(async function () {
      await DB.insert("parts", {
        name: $("p-name").value.trim(),
        sku: $("p-sku").value.trim(),
        qty: Number($("p-qty").value),
        min_qty: Number($("p-min").value),
        cost: Number($("p-cost").value),
        price: Number($("p-price").value),
      });
      $("part-form").reset();
      await load();
    });
  });

  $("q").addEventListener("input", render);

  $("list").addEventListener("click", function (e) {
    var el = e.target.closest("[data-action]");
    if (!el) return;
    var part = parts.filter(function (p) { return p.id === el.getAttribute("data-id"); })[0];
    if (!part) return;
    var action = el.getAttribute("data-action");
    UI.guard(async function () {
      if (action === "inc") await DB.update("parts", part.id, { qty: part.qty + 1 });
      if (action === "dec") await DB.update("parts", part.id, { qty: Math.max(0, part.qty - 1) });
      if (action === "del") await DB.remove("parts", part.id);
      await load();
    });
  });

  await UI.guard(load);
});
