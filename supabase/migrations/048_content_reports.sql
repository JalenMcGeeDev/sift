-- 048_content_reports.sql
create table public.content_reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete set null,
  message_id       uuid,
  message_content  text,
  report_type      text not null default 'child_safety',
  context          text,
  created_at       timestamptz not null default now()
);
alter table public.content_reports enable row level security;
create policy "Authenticated users can submit reports"
  on public.content_reports
  for insert
  to authenticated
  with check (reporter_id = auth.uid());