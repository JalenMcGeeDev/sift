-- Find ratings: users rate finds 1-5 stars after finishing
create table if not exists find_ratings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  find_id uuid not null references finds(id) on delete cascade,
  rating smallint not null check (rating >= 1 and rating <= 5),
  created_at timestamptz not null default now(),
  unique (user_id, find_id)
);

alter table find_ratings enable row level security;

create policy "Users can read own ratings"
  on find_ratings for select
  using (auth.uid() = user_id);

create policy "Users can insert own ratings"
  on find_ratings for insert
  with check (auth.uid() = user_id);

create policy "Users can update own ratings"
  on find_ratings for update
  using (auth.uid() = user_id);
