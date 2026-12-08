-- (مطبّقة على Supabase باسم admin_usage_stats)
-- إحصائيات الاستخدام للأدمن: مين دخل وإمتى، مين شاف رسالة الاشتراك، حجم البيانات.
-- (login_events و activity_days و record_login/heartbeat/admin_shops_overview/admin_shop_activity كانوا موجودين في الداتابيز؛ هنا بنصلّحهم ونكمّلهم.)

-- 1) سجل ظهور رسالة الاشتراك (تحذير آخر 3 أيام / منع بعد الانتهاء)
create table if not exists public.subscription_notices (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  shop_id uuid,
  kind text not null check (kind in ('warning', 'blocked')),
  days_left integer,
  at timestamptz not null default now()
);
create index if not exists subscription_notices_shop_at on public.subscription_notices (shop_id, at desc);
alter table public.subscription_notices enable row level security;   -- مفيش policies: الوصول من الدوال بس
alter table public.login_events enable row level security;
alter table public.activity_days enable row level security;

-- 2) record_login / heartbeat: الورشة بتتحدد من العضوية مباشرة (current_shop_id بترجّع NULL للورشة المنتهية)
create or replace function public.record_login(p_ua text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return; end if;
  insert into public.login_events (user_id, shop_id, user_agent)
  values ((select auth.uid()),
          (select m.shop_id from public.shop_members m where m.user_id = (select auth.uid()) limit 1),
          left(p_ua, 300));
end $$;

create or replace function public.heartbeat()
returns void language plpgsql security definer set search_path = '' as $$
declare v_shop uuid;
begin
  if (select auth.uid()) is null then return; end if;
  select m.shop_id into v_shop from public.shop_members m where m.user_id = (select auth.uid()) limit 1;
  insert into public.activity_days (user_id, shop_id, day)
  values ((select auth.uid()), v_shop, (now() at time zone 'Africa/Cairo')::date)
  on conflict (user_id, day)
  do update set hits = public.activity_days.hits + 1, last_at = now(),
                shop_id = coalesce(excluded.shop_id, public.activity_days.shop_id);
end $$;

-- 3) تسجيل ظهور الرسالة (نفس المستخدم + نفس النوع + نفس عدد الأيام: مرة كل 6 ساعات)
create or replace function public.record_sub_notice(p_kind text, p_days integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null or p_kind not in ('warning', 'blocked') then return; end if;
  if exists (select 1 from public.subscription_notices n
             where n.user_id = v_uid and n.kind = p_kind and n.days_left is not distinct from p_days
               and n.at > now() - interval '6 hours') then
    return;
  end if;
  insert into public.subscription_notices (user_id, shop_id, kind, days_left)
  values (v_uid, (select m.shop_id from public.shop_members m where m.user_id = v_uid limit 1), p_kind, p_days);
end $$;

-- 4) حجم/عدد سجلات كل ورشة (كل الجداول اللي فيها shop_id، في استعلام واحد)
create or replace function public.admin_data_sizes()
returns table (sid uuid, n_rows bigint, n_bytes bigint)
language plpgsql stable security definer set search_path = '' as $$
declare q text;
begin
  if not public.is_platform_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  select string_agg(format('select shop_id as s, count(*)::bigint as r, coalesce(sum(pg_column_size(t.*)),0)::bigint as b from public.%I t where shop_id is not null group by shop_id', c.table_name), ' union all ')
    into q
    from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
   where c.table_schema = 'public' and c.column_name = 'shop_id'
     and c.table_name not in ('shop_members', 'login_events', 'activity_days', 'subscription_notices');
  return query execute 'select u.s, sum(u.r)::bigint, sum(u.b)::bigint from (' || q || ') u group by u.s';
end $$;

-- 5) نظرة عامة على الورش (بنفس الأعمدة القديمة + أعمدة جديدة)
drop function if exists public.admin_shops_overview();
create function public.admin_shops_overview()
returns table (
  id uuid, name text, owner_email text, status text, trial_ends_at timestamptz, created_at timestamptz,
  members_count bigint, login_count bigint, last_login_at timestamptz, last_seen_at timestamptz, days_used bigint,
  customers_count bigint, vehicles_count bigint, work_orders_count bigint, invoices_count bigint, parts_count bigint,
  revenue numeric, stock_value numeric,
  auth_last_sign_in timestamptz,
  notice_count bigint, notice_first_at timestamptz, notice_last_at timestamptz, notice_days_last integer,
  blocked_count bigint, blocked_last_at timestamptz,
  data_rows bigint, data_bytes bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  return query
  select s.id, s.name, p.email, s.status, s.trial_ends_at, s.created_at,
    (select count(*) from public.shop_members m where m.shop_id = s.id),
    (select count(*) from public.login_events l where l.shop_id = s.id),
    (select max(l.at) from public.login_events l where l.shop_id = s.id),
    (select max(a.last_at) from public.activity_days a where a.shop_id = s.id),
    (select count(distinct a.day) from public.activity_days a where a.shop_id = s.id),
    (select count(*) from public.customers x where x.shop_id = s.id),
    (select count(*) from public.vehicles x where x.shop_id = s.id),
    (select count(*) from public.work_orders x where x.shop_id = s.id),
    (select count(*) from public.invoices x where x.shop_id = s.id),
    (select count(*) from public.parts x where x.shop_id = s.id),
    (select coalesce(sum(x.amount), 0) from public.payments x where x.shop_id = s.id),
    (select coalesce(sum(greatest(x.qty, 0) * x.cost), 0) from public.parts x where x.shop_id = s.id),
    (select max(u.last_sign_in_at) from public.shop_members m join auth.users u on u.id = m.user_id where m.shop_id = s.id),
    (select count(*) from public.subscription_notices n where n.shop_id = s.id and n.kind = 'warning'),
    (select min(n.at) from public.subscription_notices n where n.shop_id = s.id and n.kind = 'warning'),
    (select max(n.at) from public.subscription_notices n where n.shop_id = s.id and n.kind = 'warning'),
    (select n.days_left from public.subscription_notices n where n.shop_id = s.id and n.kind = 'warning' order by n.at desc limit 1),
    (select count(*) from public.subscription_notices n where n.shop_id = s.id and n.kind = 'blocked'),
    (select max(n.at) from public.subscription_notices n where n.shop_id = s.id and n.kind = 'blocked'),
    coalesce((select d.n_rows from public.admin_data_sizes() d where d.sid = s.id), 0),
    coalesce((select d.n_bytes from public.admin_data_sizes() d where d.sid = s.id), 0)
  from public.shops s
  left join public.profiles p on p.id = s.owner_id
  order by s.created_at desc;
end $$;

-- 6) تفاصيل ورشة واحدة: أيام النشاط، آخر دخول، المستخدمين، رسائل الاشتراك، عدد سجلات كل جدول
create or replace function public.admin_shop_activity(p_shop uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_tables jsonb := '{}'::jsonb; r record; v_n bigint;
begin
  if not public.is_platform_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  for r in
    select c.table_name from information_schema.columns c
      join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
     where c.table_schema = 'public' and c.column_name = 'shop_id'
       and c.table_name not in ('shop_members', 'login_events', 'activity_days', 'subscription_notices')
     order by c.table_name
  loop
    execute format('select count(*) from public.%I where shop_id = $1', r.table_name) into v_n using p_shop;
    if v_n > 0 then v_tables := v_tables || jsonb_build_object(r.table_name, v_n); end if;
  end loop;
  return jsonb_build_object(
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'hits', d.hits) order by d.day)
      from (select a.day, sum(a.hits)::int as hits from public.activity_days a
            where a.shop_id = p_shop and a.day >= (now() at time zone 'Africa/Cairo')::date - 29
            group by a.day) d), '[]'::jsonb),
    'logins', coalesce((
      select jsonb_agg(jsonb_build_object('at', l.at, 'user_agent', l.user_agent, 'phone', l.phone) order by l.at desc)
      from (select e.at, e.user_agent, p.email as phone from public.login_events e
              left join public.profiles p on p.id = e.user_id
             where e.shop_id = p_shop order by e.at desc limit 15) l), '[]'::jsonb),
    'notices', coalesce((
      select jsonb_agg(jsonb_build_object('at', x.at, 'kind', x.kind, 'days_left', x.days_left, 'phone', x.phone) order by x.at desc)
      from (select n.at, n.kind, n.days_left, p.email as phone from public.subscription_notices n
              left join public.profiles p on p.id = n.user_id
             where n.shop_id = p_shop order by n.at desc limit 15) x), '[]'::jsonb),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('phone', p.email, 'last_sign_in_at', u.last_sign_in_at,
                                          'last_seen_at', (select max(a.last_at) from public.activity_days a where a.user_id = m.user_id)))
      from public.shop_members m
      left join public.profiles p on p.id = m.user_id
      left join auth.users u on u.id = m.user_id
      where m.shop_id = p_shop), '[]'::jsonb),
    'tables', v_tables
  );
end $$;

-- 7) ملخص المنصة + آخر الأحداث
create or replace function public.admin_platform_summary()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'Africa/Cairo')::date;
begin
  if not public.is_platform_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  return jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'users', (select count(*) from public.shop_members),
    'logins_today', (select count(*) from public.login_events e where (e.at at time zone 'Africa/Cairo')::date = v_today),
    'logins_7d', (select count(*) from public.login_events e where e.at > now() - interval '7 days'),
    'active_shops_today', (select count(distinct a.shop_id) from public.activity_days a where a.day = v_today and a.shop_id is not null),
    'active_shops_7d', (select count(distinct a.shop_id) from public.activity_days a where a.day >= v_today - 6 and a.shop_id is not null),
    'online_now', (select count(distinct a.user_id) from public.activity_days a where a.last_at > now() - interval '5 minutes'),
    'notices_today', (select count(*) from public.subscription_notices n where n.kind = 'warning' and (n.at at time zone 'Africa/Cairo')::date = v_today),
    'blocked_7d', (select count(*) from public.subscription_notices n where n.kind = 'blocked' and n.at > now() - interval '7 days')
  );
end $$;

create or replace function public.admin_recent_events(p_limit integer default 40)
returns table (at timestamptz, kind text, shop_name text, phone text, detail text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not authorized' using errcode = '42501'; end if;
  return query
  select e.at, e.kind, e.shop_name, e.phone, e.detail from (
    select l.at, 'login'::text as kind, s.name as shop_name, p.email as phone, l.user_agent as detail
      from public.login_events l left join public.shops s on s.id = l.shop_id left join public.profiles p on p.id = l.user_id
    union all
    select n.at, n.kind, s.name, p.email, n.days_left::text
      from public.subscription_notices n left join public.shops s on s.id = n.shop_id left join public.profiles p on p.id = n.user_id
  ) e order by e.at desc limit greatest(1, least(coalesce(p_limit, 40), 200));
end $$;

-- 8) صلاحيات: authenticated فقط
revoke all on function public.record_login(text), public.heartbeat(), public.record_sub_notice(text, integer),
  public.admin_data_sizes(), public.admin_shops_overview(), public.admin_shop_activity(uuid),
  public.admin_platform_summary(), public.admin_recent_events(integer) from public, anon;
grant execute on function public.record_login(text), public.heartbeat(), public.record_sub_notice(text, integer),
  public.admin_data_sizes(), public.admin_shops_overview(), public.admin_shop_activity(uuid),
  public.admin_platform_summary(), public.admin_recent_events(integer) to authenticated;
