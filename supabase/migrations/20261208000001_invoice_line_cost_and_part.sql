-- (مطبّقة على Supabase باسم invoice_line_cost_and_part)
-- تكلفة الشراء لكل بند + ربط بند الفاتورة بقطعة المخزن (لو اتسحبت من الفاتورة نفسها)
alter table public.invoice_lines
  add column if not exists unit_cost numeric(12, 2) not null default 0 check (unit_cost >= 0),
  add column if not exists part_id uuid references public.parts (id) on delete set null;
alter table public.work_order_lines
  add column if not exists unit_cost numeric(12, 2) not null default 0 check (unit_cost >= 0);
create index if not exists invoice_lines_part_idx on public.invoice_lines (part_id);
