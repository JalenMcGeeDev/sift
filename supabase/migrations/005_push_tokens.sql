-- Push notification tokens (Expo push tokens)

create table push_tokens (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references profiles(id) on delete cascade not null,
  token text not null,
  created_at timestamptz default now(),
  unique(user_id, token)
);

alter table push_tokens enable row level security;

-- Users can manage their own tokens
create policy "Users can insert own tokens"
  on push_tokens for insert
  with check (auth.uid() = user_id);

create policy "Users can read own tokens"
  on push_tokens for select
  using (auth.uid() = user_id);

create policy "Users can delete own tokens"
  on push_tokens for delete
  using (auth.uid() = user_id);
