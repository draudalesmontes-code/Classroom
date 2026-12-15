create table plans (
  id uuid primary key,
  teacher_id text not null,
  title text not null default '',
  day_count int not null check (day_count between 1 and 5),
  status text not null default 'draft' check (status in ('draft', 'outlining', 'outline', 'generating', 'ready', 'error')),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index plans_teacher_updated on plans (teacher_id, updated_at desc);

create table sources (
  id uuid primary key,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  kind text not null check (kind in ('url', 'pdf', 'text')),
  title text not null,
  url text,
  filename text,
  position int not null,
  created_at timestamptz not null default now()
);

create index sources_plan on sources (plan_id, position);

create table source_chunks (
  id uuid primary key,
  source_id uuid not null references sources (id) on delete cascade,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  chunk_index int not null,
  page_number int,
  text text not null,
  char_start int,
  char_end int
);

create index source_chunks_plan on source_chunks (plan_id, chunk_index);
create index source_chunks_source on source_chunks (source_id, chunk_index);

create table outline_days (
  id uuid primary key,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  day_index int not null check (day_index between 1 and 5),
  title text not null,
  objectives text not null default '',
  position int not null,
  unique (plan_id, day_index)
);

create table outline_points (
  id uuid primary key,
  day_id uuid not null references outline_days (id) on delete cascade,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  text text not null,
  position int not null
);

create index outline_points_day on outline_points (day_id, position);

-- Reserved for later: openly licensed search, images extracted from uploads,
-- AI illustrations, and teacher-imported images that need an acknowledgment.
create table media_assets (
  id uuid primary key,
  teacher_id text not null,
  plan_id uuid references plans (id) on delete cascade,
  source_id uuid references sources (id) on delete set null,
  kind text not null check (kind in ('openverse', 'wikimedia', 'extracted', 'ai_generated', 'teacher_import')),
  license text,
  attribution text,
  acknowledgment_required boolean not null default false,
  url text,
  created_at timestamptz not null default now()
);

create table decks (
  id uuid primary key,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  day_index int not null check (day_index between 1 and 5),
  title text not null,
  unique (plan_id, day_index)
);

create table slides (
  id uuid primary key,
  deck_id uuid not null references decks (id) on delete cascade,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  position int not null,
  title text not null,
  bullets jsonb not null default '[]'::jsonb,
  speaker_notes text not null default '',
  image_asset_id uuid references media_assets (id) on delete set null,
  image_acknowledgment boolean not null default false,
  style_note text,
  regenerated_from uuid
);

create index slides_deck on slides (deck_id, position);

create table citations (
  id uuid primary key,
  slide_id uuid not null references slides (id) on delete cascade,
  chunk_id uuid not null references source_chunks (id) on delete cascade,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  target text not null check (target in ('title', 'bullet', 'notes')),
  target_index int not null default 0,
  claim text not null default ''
);

create index citations_slide on citations (slide_id);

create table generation_jobs (
  plan_id uuid not null references plans (id) on delete cascade,
  day_index int not null,
  teacher_id text not null,
  status text not null check (status in ('running', 'done', 'error')),
  error text,
  updated_at timestamptz not null default now(),
  primary key (plan_id, day_index)
);

create table ai_usage (
  id uuid primary key,
  teacher_id text not null,
  plan_id uuid references plans (id) on delete set null,
  operation text not null,
  model text not null,
  input_tokens int not null,
  output_tokens int not null,
  estimated_cost_usd numeric(12, 6) not null,
  created_at timestamptz not null default now()
);

create index ai_usage_teacher on ai_usage (teacher_id, created_at desc);

-- Reserved for later: PDF export and Google Slides export.
create table exports (
  id uuid primary key,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  kind text not null check (kind in ('pdf', 'google_slides')),
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- Reserved for later: a student view. No share token until that increment.
create table plan_shares (
  id uuid primary key,
  plan_id uuid not null references plans (id) on delete cascade,
  teacher_id text not null,
  audience text not null default 'student',
  created_at timestamptz not null default now()
);
