UI.page("admin", async function () {
  // adminOnly: لو المستخدم مش أدمن بيتحوّل للرئيسية. (الحماية الحقيقية في الداتابيز مش هنا.)
  var page = await UI.init("admin", { adminOnly: true });
  if (!page) return;
  var html = UI.html;

  var shops = [];
  var summary = null;
  var events = [];
  var STATUS_LABEL = { trial: I18N.t("st_trial"), active: I18N.t("st_active"), suspended: I18N.t("st_suspended") };

  page.innerHTML = html`
    <div class="stack">
      <h2 class="page-title" style="margin:0">🛡️ ${I18N.t("admin_title")}</h2>
      <div class="notice">
        ${I18N.t("admin_hint")}
        ${I18N.t("admin_hint2")}
      </div>
      <div class="row" style="justify-content:space-between;align-items:center">
        <span class="admin-days">${I18N.t("adm_track_note")}</span>
        <button class="secondary small" id="refresh">${I18N.t("adm_refresh")}</button>
      </div>
      <div class="grid" id="summary"></div>
      <div class="grid" id="stats"></div>
      <input id="q" placeholder="${I18N.t("search_shop")}">
      <div class="table-wrap" id="list"><div class="empty">${I18N.t("loading")}</div></div>
      <h3 style="margin:8px 0 0">${I18N.t("adm_events_title")}</h3>
      <div class="card" id="events"></div>
    </div>`;

  var $ = function (id) { return document.getElementById(id); };

  // أيام متبقية (سالب = منتهي) أو null لو بدون انتهاء
  function daysLeft(s) {
    if (!s.trial_ends_at) return null;
    return Math.ceil((new Date(s.trial_ends_at).getTime() - Date.now()) / 86400000);
  }
  function isExpired(s) { return s.trial_ends_at && new Date(s.trial_ends_at).getTime() < Date.now(); }

  function fmtDT(iso) {
    return new Date(iso).toLocaleString(I18N.locale(), { dateStyle: "short", timeStyle: "short" });
  }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  }
  function device(ua) {
    ua = ua || "";
    var os = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
    var br = /Edg\//.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
    return (os + " " + br).trim() || "—";
  }
  function lastLogin(s) { return s.last_login_at || s.auth_last_sign_in || null; }
  function isOnline(s) { return s.last_seen_at && Date.now() - new Date(s.last_seen_at).getTime() < 300000; }

  function eventText(e) {
    if (e.kind === "login") return I18N.t("adm_ev_login");
    if (e.kind === "warning") return I18N.t("adm_ev_warning").replace("{n}", e.detail == null ? "?" : e.detail);
    return I18N.t("adm_ev_blocked");
  }

  function renderSummary() {
    var m = summary;
    var cards = m ? [
      { label: I18N.t("adm_s_online"), value: m.online_now },
      { label: I18N.t("adm_s_logins_today"), value: m.logins_today },
      { label: I18N.t("adm_s_logins_7d"), value: m.logins_7d },
      { label: I18N.t("adm_s_active_today"), value: m.active_shops_today },
      { label: I18N.t("adm_s_active_7d"), value: m.active_shops_7d },
      { label: I18N.t("adm_s_notices_today"), value: m.notices_today },
      { label: I18N.t("adm_s_blocked_7d"), value: m.blocked_7d },
      { label: I18N.t("adm_s_users"), value: m.users },
      { label: I18N.t("adm_s_db"), value: fmtBytes(m.db_bytes) },
    ] : [];
    $("summary").innerHTML = html`${cards.map(function (s) {
      return html`<div class="card"><div class="label">${s.label}</div><div class="value">${s.value}</div></div>`;
    })}`;
    $("events").innerHTML = events.length === 0
      ? html`<div class="empty">${I18N.t("adm_no_events")}</div>`
      : html`<div class="stack" style="gap:6px">${events.map(function (e) {
          return html`<div class="ev-row"><span class="ev-dt">${fmtDT(e.at)}</span>
            <b>${e.shop_name || "—"}</b>
            <span dir="ltr" class="ev-ph">${e.phone ? DB.auth.emailToPhone(e.phone) : ""}</span>
            <span class="ev-txt ev-${e.kind}">${eventText(e)}</span></div>`;
        })}</div>`;
  }

  function render() {
    var weekAgo = Date.now() - 7 * 86400000;
    var today = new Date().toDateString();
    function count(fn) { return shops.filter(fn).length; }

    var stats = [
      { label: I18N.t("total_shops"), value: shops.length },
      { label: I18N.t("reg_today"), value: count(function (s) { return new Date(s.created_at).toDateString() === today; }) },
      { label: I18N.t("reg_week"), value: count(function (s) { return new Date(s.created_at).getTime() >= weekAgo; }) },
      { label: I18N.t("actives"), value: count(function (s) { return s.status === "active"; }) },
      { label: I18N.t("trials"), value: count(function (s) { return s.status === "trial"; }) },
      { label: I18N.t("suspendeds"), value: count(function (s) { return s.status === "suspended"; }) },
      { label: I18N.t("expired_n"), value: count(isExpired) },
      { label: I18N.t("soon_n"), value: count(function (s) { var d = daysLeft(s); return d !== null && d > 0 && d <= 3; }) },
    ];
    $("stats").innerHTML = html`${stats.map(function (s) {
      return html`<div class="card"><div class="label">${s.label}</div><div class="value">${s.value}</div></div>`;
    })}`;

    var q = $("q").value.trim().toLowerCase();
    var shown = shops.filter(function (s) { return (s.name + " " + DB.auth.emailToPhone(s.owner_email)).toLowerCase().indexOf(q) !== -1; });

    $("list").innerHTML = html`
      <table>
        <thead><tr><th>${I18N.t("shop")}</th><th>${I18N.t("shop_phone")}</th><th>${I18N.t("reg_date")}</th><th>${I18N.t("status_filter")}</th><th>${I18N.t("trial_end")}</th><th>${I18N.t("adm_col_usage")}</th><th>${I18N.t("adm_col_notice")}</th><th>${I18N.t("adm_col_data")}</th><th></th></tr></thead>
        <tbody>
          ${shown.length === 0
            ? html`<tr><td colspan="9" class="empty">${I18N.t("empty_shops")}</td></tr>`
            : shown.map(function (s) {
                return html`<tr>
                  <td>${s.name}</td>
                  <td dir="ltr" style="text-align:start">${DB.auth.emailToPhone(s.owner_email)}</td>
                  <td>${UI.dateAr(s.created_at)}</td>
                  <td>${isExpired(s)
                    ? html`<span class="badge suspended">${I18N.t("st_expired")}</span>`
                    : html`<span class="badge ${s.status}">${STATUS_LABEL[s.status] || s.status}</span>`}</td>
                  <td>${s.trial_ends_at ? html`${UI.dateAr(s.trial_ends_at)}
                    <span class="admin-days ${isExpired(s) ? "bad" : daysLeft(s) <= 3 ? "soon" : ""}">${isExpired(s)
                      ? I18N.t("sub_over_n").replace("{n}", Math.max(1, -Math.floor((new Date(s.trial_ends_at).getTime() - Date.now()) / 86400000)))
                      : I18N.t("sub_left_n").replace("{n}", daysLeft(s))}</span>` : "—"}</td>
                  <td>${isOnline(s) ? html`<span class="badge active">${I18N.t("adm_online")}</span>` : ""}
                    ${lastLogin(s) ? html`<span class="admin-days" style="color:inherit">${I18N.t("adm_last_login")}: ${fmtDT(lastLogin(s))}</span>` : html`<span class="admin-days">${I18N.t("adm_never")}</span>`}
                    <span class="admin-days">${I18N.t("adm_logins_days").replace("{l}", s.login_count || 0).replace("{d}", s.days_used || 0)}</span></td>
                  <td>${Number(s.notice_count) > 0
                      ? html`<span class="admin-days soon">${I18N.t("adm_notice_info").replace("{n}", s.notice_count).replace("{dt}", fmtDT(s.notice_last_at))}</span>`
                      : (daysLeft(s) !== null && daysLeft(s) > 0 && daysLeft(s) <= 3 ? html`<span class="admin-days bad">${I18N.t("adm_notice_not_yet")}</span>` : html`<span class="admin-days">${I18N.t("adm_notice_none")}</span>`)}
                    ${Number(s.blocked_count) > 0 ? html`<span class="admin-days bad">${I18N.t("adm_blocked_info").replace("{n}", s.blocked_count).replace("{dt}", fmtDT(s.blocked_last_at))}</span>` : ""}</td>
                  <td>${I18N.t("adm_records").replace("{n}", s.data_rows || 0)}<span class="admin-days">${fmtBytes(s.data_bytes)}</span></td>
                  <td><div class="row">
                    <button class="secondary small" data-action="details" data-id="${s.id}">${I18N.t("adm_details")}</button>
                    <button class="small" data-action="activate" data-id="${s.id}">${I18N.t("activate_30")}</button>
                    ${s.status !== "suspended" ? html`<button class="danger small" data-action="suspend" data-id="${s.id}">${I18N.t("suspend")}</button>` : ""}
                    <button class="secondary small" data-action="extend" data-id="${s.id}">${I18N.t("extend_trial")}</button>
                    <button class="secondary small" data-action="resetpw" data-id="${s.id}">${I18N.t("reset_pw")}</button>
                  </div></td>
                </tr>`;
              })}
        </tbody>
      </table>`;
  }

  async function load() {
    var res = await Promise.all([DB.adminOverview(), DB.adminPlatformSummary(), DB.adminRecentEvents(40)]);
    shops = res[0];
    summary = res[1];
    events = res[2] || [];
    render();
    renderSummary();
  }

  $("q").addEventListener("input", render);
  $("refresh").addEventListener("click", function () { UI.guard(load); });

  async function showDetails(shop) {
    var d = await DB.adminShopActivity(shop.id);
    var days = d.days || [];
    var max = days.reduce(function (m, x) { return Math.max(m, x.hits); }, 1);
    var tables = Object.keys(d.tables || {}).sort(function (a, b) { return d.tables[b] - d.tables[a]; });
    var ov = document.createElement("div");
    ov.className = "modal-overlay";
    ov.innerHTML = html`<div class="modal card adm-modal" role="dialog" aria-modal="true" style="max-width:640px;max-height:88vh;overflow:auto">
      <div class="row" style="justify-content:space-between;align-items:center">
        <h3 style="margin:0">${shop.name}</h3>
        <button class="secondary small" id="adm-x">${I18N.t("adm_close")}</button>
      </div>
      <h4>${I18N.t("adm_members")}</h4>
      ${(d.members || []).map(function (m) {
        return html`<div class="ev-row"><b dir="ltr">${m.phone ? DB.auth.emailToPhone(m.phone) : "—"}</b>
          <span class="admin-days">${I18N.t("adm_last_login")}: ${m.last_sign_in_at ? fmtDT(m.last_sign_in_at) : I18N.t("adm_never")}${m.last_seen_at ? " · " + I18N.t("adm_last_seen") + ": " + fmtDT(m.last_seen_at) : ""}</span></div>`;
      })}
      <h4>${I18N.t("adm_activity_30")}</h4>
      ${days.length === 0 ? html`<div class="admin-days">${I18N.t("adm_no_activity")}</div>` : html`<div class="adm-bars">${days.map(function (x) {
        return html`<div class="adm-bar" title="${x.day}: ${x.hits}" style="height:${Math.max(6, Math.round(x.hits / max * 100))}%"></div>`;
      })}</div>`}
      <h4>${I18N.t("adm_logins_title")}</h4>
      ${(d.logins || []).length === 0 ? html`<div class="admin-days">${I18N.t("adm_no_activity")}</div>` : (d.logins || []).map(function (l) {
        return html`<div class="ev-row"><span class="ev-dt">${fmtDT(l.at)}</span><span dir="ltr">${l.phone ? DB.auth.emailToPhone(l.phone) : ""}</span><span class="admin-days">${device(l.user_agent)}</span></div>`;
      })}
      <h4>${I18N.t("adm_notices_title")}</h4>
      ${(d.notices || []).length === 0 ? html`<div class="admin-days">${I18N.t("adm_notice_none")}</div>` : (d.notices || []).map(function (n) {
        return html`<div class="ev-row"><span class="ev-dt">${fmtDT(n.at)}</span><span dir="ltr">${n.phone ? DB.auth.emailToPhone(n.phone) : ""}</span>
          <span class="ev-txt ev-${n.kind}">${eventText({ kind: n.kind, detail: n.days_left })}</span></div>`;
      })}
      <h4>${I18N.t("adm_tables_title")} — ${I18N.t("adm_records").replace("{n}", shop.data_rows || 0)} · ${fmtBytes(shop.data_bytes)}</h4>
      <div class="adm-tables">${tables.map(function (k) {
        return html`<div><span dir="ltr">${k}</span><b>${d.tables[k]}</b></div>`;
      })}</div>
    </div>`;
    document.body.appendChild(ov);
    function close() { if (ov.parentNode) ov.parentNode.removeChild(ov); }
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    ov.querySelector("#adm-x").addEventListener("click", close);
  }

  $("list").addEventListener("click", function (e) {
    var el = e.target.closest("[data-action]");
    if (!el) return;
    var shop = shops.filter(function (s) { return s.id === el.getAttribute("data-id"); })[0];
    if (!shop) return;
    var action = el.getAttribute("data-action");

    UI.guard(async function () {
      if (action === "details") { await showDetails(shop); return; }
      if (action === "resetpw") {
        if (!window.confirm(I18N.t("reset_pw_confirm"))) return;
        var pw = await DB.adminResetPassword(shop.owner_email);
        window.prompt(I18N.t("reset_pw_done"), pw);
        return;
      }
      if (action === "activate") {
        var newEnd = await DB.adminActivateShop(shop.id, 30);
        UI.flash(I18N.t("sub_activated").replace("{date}", UI.dateAr(newEnd)), "success");
      }
      if (action === "suspend") await DB.adminUpdateShop(shop.id, "suspended", shop.trial_ends_at || null);
      if (action === "extend") {
        var base = shop.trial_ends_at && new Date(shop.trial_ends_at) > new Date() ? new Date(shop.trial_ends_at) : new Date();
        base.setDate(base.getDate() + 7);
        // نحافظ على الحالة (مدفوع يفضل مدفوع)؛ الموقوف بس بيرجع تجربة
        await DB.adminUpdateShop(shop.id, shop.status === "suspended" ? "trial" : shop.status, base.toISOString());
      }
      await load();
    });
  });

  await UI.guard(load);
});
