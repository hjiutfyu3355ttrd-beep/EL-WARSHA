-- (مطبّقة على Supabase باسم subscription_30d_expiry)
-- نظام الاشتراك: 30 يوم، تنبيه آخر 3 أيام، ومنع كامل بعد الانتهاء.
-- trial_ends_at = "الاشتراك ساري لحد" للحالتين (trial / active). NULL = بدون انتهاء.
alter table public.shops alter column trial_ends_at set default (now() + interval '30 days');

create or replace function public.current_shop_id() returns uuid language sql stable security definer set search_path = '' as $$
  select m.shop_id from public.shop_members m join public.shops s on s.id = m.shop_id
  where m.user_id = (select auth.uid())
    and (s.trial_ends_at is null or s.trial_ends_at >= now()
         or exists (select 1 from public.platform_admins a where a.user_id = (select auth.uid())))
  limit 1
$$;

-- my_subscription(): state = ok | warning (آخر 3 أيام) | expired | suspended | none
-- admin_activate_shop(id, days=30): status=active وتاريخ جديد = أكبر(آخر انتهاء، الآن) + days
-- (نص الدوال الكامل في الداتابيز: select pg_get_functiondef('public.my_subscription'::regproc))

-- ترحيل الورش الموجودة: 30 يوم من التسجيل وأقل شيء 3 أيام من وقت التطبيق؛ الأدمن بدون انتهاء.
