-- Track when a user reads (opens) a find
create table if not exists find_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  find_id uuid not null references finds(id) on delete cascade,
  read_at  timestamptz not null default now(),
  primary key (user_id, find_id)
);

alter table find_reads enable row level security;

create policy "Users can read own read-status"
  on find_reads for select
  using (auth.uid() = user_id);

create policy "Users can mark finds as read"
  on find_reads for insert
  with check (auth.uid() = user_id);
