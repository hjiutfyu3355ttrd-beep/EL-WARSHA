// ============================================================
// طبقة البيانات: كل التعامل مع قاعدة البيانات بيعدّي من هنا.
//   - لو Supabase متضبط (config.js) → بنكلّم الجداول الحقيقية.
//   - لو لأ → وضع Demo: بيانات تجريبية في localStorage.
// الصفحات بتستخدم DB.list / DB.insert / DB.update / DB.remove بس،
// فنفس كود الصفحات بيشتغل في الوضعين.
// ============================================================
(function () {
  "use strict";

  var cfg = window.APP_CONFIG || {};
  var configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  var demoMode = !configured;
  var fatal = "";
  var client = null;
  var clientReady = null;

  // تحميل كسول لمكتبة Supabase — في وضع Demo مش هنتنزّل حاجة من CDN
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("script load failed")); };
      document.head.appendChild(s);
    });
  }

  function ensureClient() {
    if (!configured) return Promise.resolve(null);
    if (client) return Promise.resolve(client);
    if (clientReady) return clientReady;
    // المكتبة متثبّتة محليًا (vendor/) وبيبدأ تحميلها js/boot.js بالتوازي مع باقي الملفات
    var libReady = window.supabase && window.supabase.createClient
      ? Promise.resolve()
      : (window.__sbReady || loadScript("vendor/supabase-2.118.0.js"));
    clientReady = libReady.then(function () {
      if (!(window.supabase && window.supabase.createClient)) {
        fatal = I18N.t("err_lib_load");
        throw new Error(fatal);
      }
      client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
      return client;
    }).catch(function (e) {
      fatal = fatal || I18N.t("err_lib_load");
      throw e;
    });
    return clientReady;
  }

  // ---------- أدوات صغيرة ----------
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function ago(days) {
    return new Date(Date.now() - days * 86400000).toISOString();
  }

  // ---------- بيانات تجريبية (Demo) ----------
  var SEED = {
    customers: [
      { id: "c1", name: "أحمد محمود", phone: "01012345678", notes: "", created_at: ago(30) },
      { id: "c2", name: "منى السيد", phone: "01198765432", notes: "عميلة دائمة", created_at: ago(12) },
    ],
    vehicles: [
      {
        id: "v1", customer_id: "c1", plate: "ق ن ع 1234", make: "تويوتا", model: "كورولا", year: 2018,
        odometer: 112000, color: "أبيض", fuel: "بنزين", transmission: "أوتوماتيك",
        engine_no: "", chassis_no: "", gearbox_no: "", notes: "", description: "سيارة العميل أحمد — صيانة دورية",
        images: [], created_at: ago(30)
      },
      {
        id: "v2", customer_id: "c2", plate: "س ب أ 5678", make: "هيونداي", model: "إلنترا", year: 2021,
        odometer: 54000, color: "فضي", fuel: "بنزين", transmission: "أوتوماتيك",
        engine_no: "", chassis_no: "", gearbox_no: "", notes: "عميلة دائمة", description: "",
        images: [], created_at: ago(12)
      },
      {
        id: "v3", customer_id: "c1", plate: "64484854", make: "كيا", model: "سبورتاج", year: 2009,
        odometer: 644958, color: "أحمر", fuel: "بنزين", transmission: "مانيوال",
        engine_no: "", chassis_no: "", gearbox_no: "", notes: "", description: "كيا سبورتاج 2009",
        images: [], created_at: ago(5)
      },
    ],
    technicians: [
      { id: "t1", name: "محمد الفني", commission_pct: 10, created_at: ago(60) },
      { id: "t2", name: "كريم الكهربائي", commission_pct: 12, created_at: ago(60) },
    ],
    parts: [
      { id: "p1", name: "زيت محرك 5W30 (4 لتر)", sku: "OIL-5W30", qty: 24, min_qty: 8, cost: 650, price: 850, created_at: ago(40) },
      { id: "p2", name: "فلتر زيت", sku: "FLT-OIL", qty: 3, min_qty: 5, cost: 80, price: 130, created_at: ago(40) },
      { id: "p3", name: "تيل فرامل أمامي", sku: "BRK-F", qty: 10, min_qty: 4, cost: 420, price: 600, created_at: ago(40) },
    ],
    work_orders: [
      { id: "w1", number: 1001, customer_id: "c1", vehicle_id: "v1", technician_id: "t1", status: "in_progress", priority: "high", expected_delivery_at: ago(-1), complaint: "صوت في الفرامل وتغيير زيت", created_at: ago(1) },
      { id: "w2", number: 1002, customer_id: "c2", vehicle_id: "v2", technician_id: "t2", status: "awaiting_approval", priority: "normal", expected_delivery_at: ago(1), complaint: "كشف كهرباء", created_at: ago(3) },
      // أوامر تأمين (Demo): w3 اتسلّمت وفلوس التأمين لسه ما اتستلمتش (معلّقة)، w4 اتسوّت
      { id: "w3", number: 1003, customer_id: "c2", vehicle_id: "v2", technician_id: "t1", status: "delivered", priority: "normal", expected_delivery_at: ago(3), delivered_at: ago(2), complaint: "تصليح صدمة أمامية", created_at: ago(9), payer_type: "insurance", insurance_company: "مصر للتأمين", insurance_claim_no: "CL-2041", insurance_settled_at: null },
      { id: "w4", number: 1004, customer_id: "c1", vehicle_id: "v1", technician_id: "t2", status: "delivered", priority: "normal", expected_delivery_at: ago(12), delivered_at: ago(10), complaint: "تغيير زجاج جانبي", created_at: ago(15), payer_type: "insurance", insurance_company: "الأهلية للتأمين", insurance_claim_no: "AH-778", insurance_settled_at: ago(5) },
    ],
    work_order_lines: [
      { id: "l1", work_order_id: "w1", kind: "part", description: "تيل فرامل أمامي", qty: 1, unit_price: 600, part_id: "p3", created_at: ago(1) },
      { id: "l2", work_order_id: "w1", kind: "labor", description: "أجرة تغيير تيل", qty: 1, unit_price: 200, part_id: null, created_at: ago(1) },
      { id: "l3", work_order_id: "w2", kind: "labor", description: "كشف كهرباء", qty: 1, unit_price: 250, part_id: null, created_at: ago(3) },
      { id: "l4", work_order_id: "w3", kind: "part", description: "مصد أمامي", qty: 1, unit_price: 2200, part_id: null, created_at: ago(9) },
      { id: "l5", work_order_id: "w3", kind: "labor", description: "دهان وتصليح صدمة", qty: 1, unit_price: 1500, part_id: null, created_at: ago(9) },
      { id: "l6", work_order_id: "w4", kind: "part", description: "زجاج جانبي", qty: 1, unit_price: 1800, part_id: null, created_at: ago(15) },
      { id: "l7", work_order_id: "w4", kind: "labor", description: "أجرة تركيب", qty: 1, unit_price: 700, part_id: null, created_at: ago(15) },
    ],
    payments: [
      { id: "y1", work_order_id: "w1", amount: 300, method: "cash", created_at: new Date().toISOString() },
      { id: "y2", work_order_id: "w4", amount: 2500, method: "transfer", created_at: ago(5) },
    ],
    invoices: [],
    invoice_lines: [],
    shops: [
      { id: "s1", name: "ورشة النور", owner_email: "nour@example.com", status: "active", trial_ends_at: null, created_at: ago(40) },
      { id: "s2", name: "ورشة الأمل", owner_email: "amal@example.com", status: "trial", trial_ends_at: ago(-4), created_at: ago(3) },
      { id: "s3", name: "ورشة السلام", owner_email: "salam@example.com", status: "suspended", trial_ends_at: null, created_at: ago(90) },
    ],
    quotations: [
      { id: "q1", number: 2001, customer_id: "c1", vehicle_id: "v1", status: "sent", notes: "تغيير تيل فرامل + زيت", total: 800, created_at: ago(2) },
      { id: "q2", number: 2002, customer_id: "c2", vehicle_id: "v2", status: "draft", notes: "كشف كهرباء", total: 250, created_at: ago(1) },
    ],
    quotation_lines: [
      { id: "ql1", quotation_id: "q1", kind: "part", description: "تيل فرامل أمامي", qty: 1, unit_price: 600, part_id: "p3", created_at: ago(2) },
      { id: "ql2", quotation_id: "q1", kind: "labor", description: "أجرة تغيير تيل", qty: 1, unit_price: 200, part_id: null, created_at: ago(2) },
      { id: "ql3", quotation_id: "q2", kind: "labor", description: "كشف كهرباء", qty: 1, unit_price: 250, part_id: null, created_at: ago(1) },
    ],
    suppliers: [
      { id: "sup1", name: "شركة قطع الغيار المتحدة", phone: "01005556666", company: "United Auto Parts", notes: "مورد أساسي", created_at: ago(50) },
      { id: "sup2", name: "مؤسسة النيل للزيوت", phone: "01223334444", company: "Nile Oils", notes: "", created_at: ago(20) },
    ],
    observation_points: [
      { id: "op1", category: "المحرك", name: "مستوى الزيت", default_charge: 0, created_at: ago(60) },
      { id: "op2", category: "المحرك", name: "سيور المحرك", default_charge: 150, created_at: ago(60) },
      { id: "op3", category: "الفرامل", name: "تيل الفرامل الأمامي", default_charge: 0, created_at: ago(60) },
      { id: "op4", category: "الفرامل", name: "تيل الفرامل الخلفي", default_charge: 0, created_at: ago(60) },
      { id: "op5", category: "الإطارات", name: "ضغط الهواء", default_charge: 0, created_at: ago(60) },
      { id: "op6", category: "الكهرباء", name: "البطارية", default_charge: 50, created_at: ago(60) },
      { id: "op7", category: "الهيكل", name: "أضواء أمامية", default_charge: 0, created_at: ago(60) },
      { id: "op8", category: "الهيكل", name: "أضواء خلفية", default_charge: 0, created_at: ago(60) },
    ],
    expenses: [
      { id: "ex1", label: "إيجار الورشة", amount: 5000, notes: "شهر أكتوبر", created_at: ago(5) },
      { id: "ex2", label: "كهرباء", amount: 1200, notes: "", created_at: ago(3) },
      { id: "ex3", label: "أدوات صيانة", amount: 850, notes: "مفاتيح وعدد", created_at: ago(1) },
    ],
    // الخزنة والمرتبات (Demo): رصيد افتتاحي + عاملين + صرف جزئي. المستحقات بتتولّد تلقائي.
    treasury_entries: [
      { id: "te1", kind: "deposit", amount: 50000, note: "رصيد افتتاحي", entry_date: ago(30).slice(0, 10), created_at: ago(30) },
    ],
    employees: [
      { id: "em1", name: "أحمد السيد", role: "ميكانيكي", phone: "", salary_amount: 10000, salary_period: "week", start_date: ago(22).slice(0, 10), end_date: null, notes: "", created_at: ago(22) },
      { id: "em2", name: "حسن علي", role: "كهربائي", phone: "", salary_amount: 6000, salary_period: "week", start_date: ago(22).slice(0, 10), end_date: null, notes: "", created_at: ago(22) },
    ],
    salary_accruals: [],
    salary_payments: [
      { id: "sp1", employee_id: "em1", amount: 8000, paid_at: ago(15).slice(0, 10), note: "", created_at: ago(15) },
    ],
    gate_passes: [
      { id: "gp1", number: 3001, work_order_id: "w1", vehicle_id: "v1", direction: "in", notes: "استلام للصيانة", created_at: ago(1) },
    ],
    part_sales: [
      { id: "ps1", number: 4001, customer_id: "c1", total: 130, status: "paid", notes: "بيع فلتر زيت", created_at: ago(2) },
    ],
    part_sale_lines: [
      { id: "psl1", part_sale_id: "ps1", part_id: "p2", description: "فلتر زيت", qty: 1, unit_price: 130, created_at: ago(2) },
    ],
    income: [
      { id: "in1", label: "دفعة مقدمة عميل", amount: 300, notes: "من أمر #1001", source: "work_order", ref_id: "w1", created_at: new Date().toISOString() },
      { id: "in2", label: "بيع قطع غيار", amount: 130, notes: "فاتورة #4001", source: "part_sale", ref_id: "ps1", created_at: ago(2) },
    ],
    work_order_inspections: [
      { id: "wi1", work_order_id: "w1", observation_point_id: "op3", status: "fail", notes: "تيل مهترئ", charge: 0, created_at: ago(1) },
      { id: "wi2", work_order_id: "w1", observation_point_id: "op1", status: "pass", notes: "مستوى جيد", charge: 0, created_at: ago(1) },
    ],
    vehicle_taxes: [
      { id: "vt1", vehicle_id: "v1", tax_type: "رخصة تسيير", amount: 450, due_date: ago(-30), paid: true, notes: "2026", created_at: ago(40) },
      { id: "vt2", vehicle_id: "v1", tax_type: "تأمين إجباري", amount: 300, due_date: ago(-10), paid: false, notes: "", created_at: ago(5) },
      { id: "vt3", vehicle_id: "v2", tax_type: "رخصة تسيير", amount: 520, due_date: ago(-60), paid: true, notes: "", created_at: ago(20) },
    ],
    custom_fields: [
      { id: "cf1", module: "customer", label: "الرقم الضريبي", field_type: "text", required: false, created_at: ago(30) },
      { id: "cf2", module: "customer", label: "مصدر العميل", field_type: "select", options: "فيسبوك,جوجل,ترشيح,أخرى", required: false, created_at: ago(30) },
      { id: "cf3", module: "vehicle", label: "رقم الشاسيه", field_type: "text", required: false, created_at: ago(30) },
      { id: "cf4", module: "employee", label: "رقم البطاقة", field_type: "text", required: false, created_at: ago(30) },
    ],
    shop_profile: [
      { id: "sp1", name: "ورشة النور", phone: "01000000000", address: "القاهرة", logo_text: "النور", business_hours: "السبت–الخميس 9ص–6م", created_at: ago(40) },
    ],
    purchases: [
      { id: "pu1", number: 5001, supplier_id: "sup1", total: 2600, status: "received", notes: "طلب زيوت وفلاتر", created_at: ago(8) },
    ],
    purchase_lines: [
      { id: "pul1", purchase_id: "pu1", part_id: "p1", description: "زيت محرك 5W30 (4 لتر)", qty: 4, unit_cost: 650, created_at: ago(8) },
    ],
    tax_rates: [
      { id: "tr1", name: "ضريبة قيمة مضافة", rate: 14, is_default: true, created_at: ago(60) },
      { id: "tr2", name: "ضريبة خدمة", rate: 5, is_default: false, created_at: ago(60) },
    ],
    email_templates: [
      { id: "et1", key: "quotation_sent", name: "إرسال عرض سعر", subject: "عرض سعر من {{shop_name}}", body: "عزيزي {{customer_name}}،\nمرفق عرض السعر رقم {{number}}.\nشكراً لتعاملك معنا.", created_at: ago(30) },
      { id: "et2", key: "job_ready", name: "السيارة جاهزة", subject: "سيارتك جاهزة للاستلام", body: "عزيزي {{customer_name}}،\nسيارتك {{plate}} جاهزة للاستلام.\nمع تحيات {{shop_name}}", created_at: ago(30) },
      { id: "et3", key: "invoice", name: "فاتورة", subject: "فاتورة رقم {{number}}", body: "عزيزي {{customer_name}}،\nفاتورتك بمبلغ {{total}} ج.م.\nشكراً.", created_at: ago(30) },
    ],
  };

  // كاش في الذاكرة: يمنع JSON.parse المتكرر من localStorage في كل list/update
  var memCache = Object.create(null);
  var persistTimer = null;
  var dirtyTables = Object.create(null);

  function writeLocal(table, rows) {
    memCache[table] = rows;
    dirtyTables[table] = true;
    // كتابة مجمّعة لـ localStorage (debounce) بدل stringify في كل عملية
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(flushLocal, 40);
  }

  function flushLocal() {
    persistTimer = null;
    Object.keys(dirtyTables).forEach(function (table) {
      try {
        localStorage.setItem("demo:" + table, JSON.stringify(memCache[table] || []));
      } catch (e) {
        /* التخزين المحلي مش متاح أو ممتلئ */
      }
    });
    dirtyTables = Object.create(null);
  }

  function readLocal(table) {
    if (memCache[table]) return memCache[table];
    try {
      var raw = localStorage.getItem("demo:" + table);
      if (raw) {
        memCache[table] = JSON.parse(raw);
        return memCache[table];
      }
    } catch (e) {
      /* هنرجع للداتا التجريبية */
    }
    var seed = JSON.parse(JSON.stringify(SEED[table] || []));
    memCache[table] = seed;
    dirtyTables[table] = true;
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(flushLocal, 40);
    return seed;
  }

  function resetDemo() {
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    memCache = Object.create(null);
    dirtyTables = Object.create(null);
    Object.keys(SEED).forEach(function (t) {
      try {
        localStorage.removeItem("demo:" + t);
      } catch (e) {
        /* ignore */
      }
    });
  }

  // حفظ قبل إغلاق الصفحة عشان مفيش بيانات تضيع بسبب الـ debounce
  try {
    window.addEventListener("pagehide", flushLocal);
    window.addEventListener("beforeunload", flushLocal);
  } catch (e) {}

  // ---------- عمليات الجداول ----------
  // جدول السيارات فيه أعمدة صور (Data-URL ممكن توصل 2.5MB للصورة): مش بنجيبها مع كل قائمة.
  // صفحة السيارات بس بتطلبها بـ DB.list("vehicles", { full: true }).
  var LIGHT_COLS = {
    vehicles: "id,shop_id,customer_id,plate,make,model,year,odometer,created_at,chassis_no,color,fuel,transmission,engine_no,gearbox_no,notes,vehicle_type,extra,description"
  };
  async function list(table, opts) {
    if (demoMode) return readLocal(table);
    await ensureClient();
    var cols = (opts && opts.full) ? "*" : (LIGHT_COLS[table] || "*");
    // PostgREST بيقصّ أي استعلام عند 1000 صف (الافتراضي). من غير الحلقة دي، أي جدول يعدّي 1000 صف
    // كان بيتقطع بصمت وإجماليات اللوحة/التقارير بتطلع غلط. بنقرأ العدد الكلي ونكمّل على دفعات.
    var PAGE = 1000, all = [], from = 0, total = null;
    for (;;) {
      var res = await client
        .from(table)
        .select(cols, { count: total === null ? "exact" : undefined })
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })  // ترتيب ثابت عشان الدفعات ما تتكررش ولا تفوّت صفوف
        .range(from, from + PAGE - 1);
      if (res.error) throw new Error(res.error.message);
      var chunk = res.data || [];
      if (total === null) total = typeof res.count === "number" ? res.count : null;
      all = all.concat(chunk);
      from += chunk.length;
      // نوقف: دفعة فاضية، أو وصلنا للعدد الكلي، أو (لو العدد مش معروف) الدفعة أصغر من الصفحة
      if (chunk.length === 0 || (total !== null && all.length >= total) || (total === null && chunk.length < PAGE)) break;
    }
    return all;
  }

  async function insert(table, row) {
    if (demoMode) {
      var rows = readLocal(table).slice();
      var rec = Object.assign({}, row, { id: uid(), created_at: new Date().toISOString() });
      if (table === "work_orders" || table === "invoices" || table === "purchases" || table === "quotations" || table === "gate_passes" || table === "part_sales") {
        var max = rows.reduce(function (m, r) { return Math.max(m, Number(r.number) || 0); }, 1000);
        rec.number = max + 1;
      }
      rows.unshift(rec);
      writeLocal(table, rows);
      return rec;
    }
    await ensureClient();
    var res = await client.from(table).insert(row).select().single();
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  async function update(table, id, patch) {
    if (demoMode) {
      writeLocal(table, readLocal(table).map(function (r) {
        return r.id === id ? Object.assign({}, r, patch) : r;
      }));
      return;
    }
    await ensureClient();
    var res = await client.from(table).update(patch).eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  async function remove(table, id) {
    if (demoMode) {
      writeLocal(table, readLocal(table).filter(function (r) { return r.id !== id; }));
      return;
    }
    await ensureClient();
    var res = await client.from(table).delete().eq("id", id);
    if (res.error) throw new Error(res.error.message);
  }

  // ---------- تسجيل الدخول ----------
  // الدخول برقم التليفون: Supabase Auth بيطلب إيميل، فبنحوّل الرقم لإيميل داخلي ثابت
  // (مثلاً 01012345678@phone.workshop-system.app). المستخدم عمره ما بيشوفه.
  // لازم "Confirm email" يكون مقفول في Supabase عشان ده يشتغل.
  var PHONE_DOMAIN = "@phone.workshop-system.app";

  // يوحّد شكل الرقم: أرقام عربية ← إنجليزي، شيل المسافات والرموز، +20 / 0020 ← 0
  function normalizePhone(input) {
    var s = String(input || "").replace(/[٠-٩]/g, function (d) {
      return "٠١٢٣٤٥٦٧٨٩".indexOf(d);
    });
    s = s.replace(/\D/g, "");
    if (s.indexOf("0020") === 0) s = "0" + s.slice(4);
    else if (s.indexOf("20") === 0 && s.length === 12) s = "0" + s.slice(2);
    else if (s.length === 10 && s.charAt(0) === "1") s = "0" + s;
    return s;
  }
  function phoneToEmail(input) {
    var p = normalizePhone(input);
    if (p.length < 8 || p.length > 15) throw new Error(I18N.t("err_bad_phone"));
    return p + PHONE_DOMAIN;
  }
  // للعرض فقط (صفحة الأدمن): يرجّع الرقم من الإيميل الداخلي
  function emailToPhone(email) {
    var e = String(email || "");
    return e.indexOf(PHONE_DOMAIN) > 0 ? e.replace(PHONE_DOMAIN, "") : e;
  }

  var auth = {
    phoneToEmail: phoneToEmail,
    emailToPhone: emailToPhone,
    async getSession() {
      if (demoMode) return null;
      await ensureClient();
      var res = await client.auth.getSession();
      return res.data.session;
    },
    async signIn(phone, password) {
      await ensureClient();
      var res = await client.auth.signInWithPassword({ email: phoneToEmail(phone), password: password });
      if (res.error) throw new Error(I18N.t("err_login_failed"));
    },
    // اسم الورشة بيتبعت في metadata، وtrigger في الداتابيز بينشئ الورشة وعضوية المالك تلقائياً
    async signUp(phone, password, shopName) {
      await ensureClient();
      var res = await client.auth.signUp({
        email: phoneToEmail(phone),
        password: password,
        options: { data: { shop_name: shopName } },
      });
      if (res.error) {
        if (/already|registered/i.test(res.error.message)) throw new Error(I18N.t("err_phone_registered"));
        throw new Error(res.error.message);
      }
      return res.data.session; // لو null يبقى "Confirm email" لسه مفعّل في Supabase
    },
    // تغيير كلمة السر للمستخدم المسجّل دخول (وبيشيل علامة "لازم يغيّرها")
    async changePassword(newPassword) {
      if (demoMode) return;
      await ensureClient();
      var res = await client.auth.updateUser({ password: newPassword, data: { must_change_password: false } });
      if (res.error) throw new Error(res.error.message);
    },
    async mustChangePassword() {
      if (demoMode) return false;
      var s = await this.getSession();
      return !!(s && s.user && s.user.user_metadata && s.user.user_metadata.must_change_password);
    },
    async signOut() {
      if (demoMode) return;
      await ensureClient();
      if (client) await client.auth.signOut();
    },
  };

  // ---------- الخزنة والمرتبات ----------
  // الحقيقي: دوال SQL (treasury_totals / sync_salary_accruals). الـ Demo: نفس المنطق من js/treasury.js.
  async function treasuryTotals() {
    if (demoMode) {
      return window.Treasury.totals({
        payments: readLocal("payments"), income: readLocal("income"), expenses: readLocal("expenses"),
        treasury_entries: readLocal("treasury_entries"), salary_payments: readLocal("salary_payments"),
        employees: readLocal("employees"), salary_accruals: readLocal("salary_accruals"),
      });
    }
    await ensureClient();
    var res = await client.rpc("treasury_totals");
    if (res.error) throw new Error(res.error.message);
    var r = (res.data && res.data[0]) || {};
    return {
      total_in: Number(r.total_in) || 0, total_out: Number(r.total_out) || 0,
      balance: Number(r.balance) || 0, salary_owed: Number(r.salary_owed) || 0,
    };
  }

  // بيولّد مستحقات الفترات الناقصة. آمن يتنادى كل مرة (idempotent). لو الورشة منتهية الاشتراك (قراءة فقط) بيتجاهل الخطأ.
  async function syncSalaryAccruals(todayStr) {
    try {
      if (demoMode) {
        var rows = window.Treasury.missingAccruals(readLocal("employees"), readLocal("salary_accruals"), todayStr);
        rows.forEach(function (r) { insertLocalRaw("salary_accruals", r); });
        return rows.length;
      }
      await ensureClient();
      var res = await client.rpc("sync_salary_accruals", { p_today: todayStr });
      return res.error ? 0 : res.data || 0;
    } catch (e) {
      return 0;
    }
  }
  function insertLocalRaw(table, row) {
    writeLocal(table, readLocal(table).concat([Object.assign({ id: uid(), created_at: new Date().toISOString() }, row)]));
  }

  // ---------- الإدارة (الأدمن) ----------
  // الصلاحية بتتأكد منها قاعدة البيانات نفسها (دوال RPC): الواجهة لوحدها مش حماية.
  async function isAdmin() {
    if (demoMode) return true;
    await ensureClient();
    var res = await client.rpc("is_platform_admin");
    return !res.error && res.data === true;
  }

  async function adminListShops() {
    if (demoMode) return readLocal("shops");
    await ensureClient();
    var res = await client.rpc("admin_list_shops");
    if (res.error) throw new Error(res.error.message);
    return res.data || [];
  }

  // ---------- تتبع الاستخدام (الأدمن بيشوفه من صفحة الأدمن) ----------
  // أي فشل هنا بيتجاهل: التتبع عمره ما يعطّل الشغل.
  async function rpcQuiet(name, args) {
    if (demoMode) return null;
    try {
      await ensureClient();
      var res = await client.rpc(name, args || {});
      return res.error ? null : res.data;
    } catch (e) { return null; }
  }
  function recordLogin() { return rpcQuiet("record_login", { p_ua: (navigator.userAgent || "").slice(0, 300) }); }
  function heartbeat() { return rpcQuiet("heartbeat"); }
  function recordSubNotice(kind, daysLeft) { return rpcQuiet("record_sub_notice", { p_kind: kind, p_days: daysLeft == null ? null : daysLeft }); }

  async function adminOverview() {
    if (demoMode) return readLocal("shops");
    await ensureClient();
    var res = await client.rpc("admin_shops_overview");
    if (res.error) throw new Error(res.error.message);
    return res.data || [];
  }
  async function adminPlatformSummary() { return rpcQuiet("admin_platform_summary"); }
  async function adminRecentEvents(limit) { return (await rpcQuiet("admin_recent_events", { p_limit: limit || 40 })) || []; }
  async function adminShopActivity(id) {
    if (demoMode) return { days: [], logins: [], notices: [], members: [], tables: {} };
    await ensureClient();
    var res = await client.rpc("admin_shop_activity", { p_shop: id });
    if (res.error) throw new Error(res.error.message);
    return res.data || {};
  }

  async function adminUpdateShop(id, status, trialEndsAt) {
    if (demoMode) {
      return update("shops", id, { status: status, trial_ends_at: trialEndsAt });
    }
    await ensureClient();
    var res = await client.rpc("admin_update_shop", {
      p_id: id,
      p_status: status,
      p_trial_ends_at: trialEndsAt,
    });
    if (res.error) throw new Error(res.error.message);
  }

  // ---------- الاشتراك (30 يوم) ----------
  // بترجّع { state: ok|warning|expired|suspended|none, days_left, status, ends_at, is_admin }.
  // المنع الحقيقي في الداتابيز (current_shop_id بترجّع NULL للورشة المنتهية)؛ ده بس عشان الواجهة تعرض رسالة.
  async function subscription() {
    if (demoMode) return { state: "ok", days_left: null, is_admin: true };
    await ensureClient();
    var res = await client.rpc("my_subscription");
    if (res.error) throw new Error(res.error.message);
    return (res.data && res.data[0]) || { state: "none" };
  }

  // الأدمن: تفعيل/تجديد 30 يوم (من آخر انتهاء لو لسه ساري، وإلا من النهارده). بيرجّع التاريخ الجديد.
  async function adminActivateShop(id, days) {
    days = days || 30;
    if (demoMode) {
      var shop = readLocal("shops").filter(function (s) { return s.id === id; })[0];
      var base = shop && shop.trial_ends_at && new Date(shop.trial_ends_at) > new Date() ? new Date(shop.trial_ends_at) : new Date();
      base.setDate(base.getDate() + days);
      await update("shops", id, { status: "active", trial_ends_at: base.toISOString() });
      return base.toISOString();
    }
    await ensureClient();
    var res = await client.rpc("admin_activate_shop", { p_id: id, p_days: days });
    if (res.error) throw new Error(res.error.message);
    return res.data;
  }

  // الأدمن بس: بيرجّع كلمة سر مؤقتة للورشة (من الـ Edge Function)
  async function adminResetPassword(ownerEmail) {
    if (demoMode) return "Demo1234";
    await ensureClient();
    var res = await client.functions.invoke("admin-reset-password", { body: { email: ownerEmail } });
    if (res.error || !res.data || !res.data.password) throw new Error(I18N.t("err_reset_failed"));
    return res.data.password;
  }

  // المساعد الذكي (Edge Function ai-assistant). بيرجّع نص الرد أو بيرمي رسالة مفهومة.
  async function aiAsk(payload, full) {
    if (demoMode) throw new Error(I18N.t("ai_err_demo"));
    await ensureClient();
    var res = await client.functions.invoke("ai-assistant", { body: payload });
    if (res.error) {
      var code = "provider";
      try { code = (await res.error.context.json()).error || code; } catch (e) {}
      var map = { limit: "ai_err_limit", quota: "ai_err_quota", not_configured: "ai_err_nokey", auth: "ai_err_auth" };
      throw new Error(I18N.t(map[code] || "ai_err_provider"));
    }
    if (full) return { text: res.data.text, sources: Array.isArray(res.data.sources) ? res.data.sources : [] };
    return res.data.text;
  }

  window.DB = {
    aiAsk: aiAsk,
    adminResetPassword: adminResetPassword,
    demoMode: demoMode,
    fatal: fatal,
    list: list,
    insert: insert,
    update: update,
    remove: remove,
    auth: auth,
    isAdmin: isAdmin,
    treasuryTotals: treasuryTotals,
    syncSalaryAccruals: syncSalaryAccruals,
    adminListShops: adminListShops,
    adminUpdateShop: adminUpdateShop,
    adminActivateShop: adminActivateShop,
    recordLogin: recordLogin,
    heartbeat: heartbeat,
    recordSubNotice: recordSubNotice,
    adminOverview: adminOverview,
    adminPlatformSummary: adminPlatformSummary,
    adminRecentEvents: adminRecentEvents,
    adminShopActivity: adminShopActivity,
    subscription: subscription,
    resetDemo: resetDemo,
  };
})();
