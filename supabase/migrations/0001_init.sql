-- =====================================================================
-- Tablero de diseño — esquema inicial
-- Pegar completo en Supabase → SQL Editor → Run. Es idempotente donde
-- se puede, pero está pensado para correrse una vez en un proyecto nuevo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Perfiles y acceso al equipo
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  full_name   text,
  avatar_url  text,
  color       text not null default '#7c3aed',
  role        text not null default 'pending' check (role in ('admin', 'member', 'pending')),
  created_at  timestamptz not null default now()
);

-- Emails autorizados a entrar al tablero. Quien se loguee con un email que
-- no esté acá queda "pendiente" hasta que un admin lo apruebe.
create table if not exists public.allowed_emails (
  email       text primary key,
  invited_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'member')
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- Al crearse un usuario: el primero es admin, los invitados son miembros,
-- el resto queda pendiente.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  palette text[] := array['#7c3aed','#db2777','#ea580c','#16a34a','#0891b2','#2563eb','#ca8a04','#dc2626'];
  new_role text;
begin
  if not exists (select 1 from public.profiles) then
    new_role := 'admin';
  elsif exists (select 1 from public.allowed_emails where lower(email) = lower(new.email)) then
    new_role := 'member';
  else
    new_role := 'pending';
  end if;

  insert into public.profiles (id, email, full_name, color, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    palette[1 + floor(random() * array_length(palette, 1))::int],
    new_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Si un admin invita un email que ya se registró, se aprueba solo.
create or replace function public.approve_invited_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set role = 'member'
  where lower(email) = lower(new.email) and role = 'pending';
  return new;
end;
$$;

drop trigger if exists on_allowed_email_added on public.allowed_emails;
create trigger on_allowed_email_added
  after insert on public.allowed_emails
  for each row execute function public.approve_invited_profile();

-- Cambiar el rol de alguien (solo admins).
create or replace function public.set_member_role(target uuid, new_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Solo un admin puede cambiar roles';
  end if;
  if new_role not in ('admin', 'member', 'pending') then
    raise exception 'Rol inválido: %', new_role;
  end if;
  if target = auth.uid() and new_role <> 'admin' then
    raise exception 'No podés quitarte el rol de admin a vos mismo';
  end if;
  update public.profiles set role = new_role where id = target;
end;
$$;

-- ---------------------------------------------------------------------
-- Espacios > Proyectos > Tareas
-- ---------------------------------------------------------------------
create table if not exists public.spaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  color       text not null default '#7c3aed',
  position    double precision not null default 0,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.spaces(id) on delete cascade,
  name        text not null,
  description text,
  color       text not null default '#7c3aed',
  position    double precision not null default 0,
  created_by  uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists projects_space_idx on public.projects(space_id);

create table if not exists public.statuses (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  name        text not null,
  color       text not null default '#94a3b8',
  position    double precision not null default 0,
  is_done     boolean not null default false
);
create index if not exists statuses_project_idx on public.statuses(project_id);

-- Estados por defecto de cada proyecto nuevo (flujo de diseño).
create or replace function public.create_default_statuses()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.statuses (project_id, name, color, position, is_done) values
    (new.id, 'Por hacer',   '#94a3b8', 1, false),
    (new.id, 'En diseño',   '#3b82f6', 2, false),
    (new.id, 'En revisión', '#f59e0b', 3, false),
    (new.id, 'Cambios',     '#ef4444', 4, false),
    (new.id, 'Aprobado',    '#22c55e', 5, true);
  return new;
end;
$$;

drop trigger if exists on_project_created on public.projects;
create trigger on_project_created
  after insert on public.projects
  for each row execute function public.create_default_statuses();

create table if not exists public.tasks (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  status_id    uuid not null references public.statuses(id) on delete restrict,
  title        text not null,
  description  text,
  priority     text not null default 'normal' check (priority in ('urgent', 'high', 'normal', 'low')),
  start_date   date,
  due_date     date,
  position     double precision not null default 0,
  created_by   uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (start_date is null or due_date is null or start_date <= due_date)
);
create index if not exists tasks_project_idx on public.tasks(project_id);
create index if not exists tasks_status_idx on public.tasks(status_id);
create index if not exists tasks_due_idx on public.tasks(due_date);

-- El estado de una tarea tiene que pertenecer a su mismo proyecto.
create or replace function public.tasks_before_write()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (
    select 1 from public.statuses where id = new.status_id and project_id = new.project_id
  ) then
    raise exception 'El estado no pertenece al proyecto de la tarea';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists tasks_before_write on public.tasks;
create trigger tasks_before_write
  before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

create table if not exists public.task_assignees (
  task_id  uuid not null references public.tasks(id) on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  primary key (task_id, user_id)
);
create index if not exists task_assignees_user_idx on public.task_assignees(user_id);

create table if not exists public.tags (
  id     uuid primary key default gen_random_uuid(),
  name   text not null unique,
  color  text not null default '#7c3aed'
);

create table if not exists public.task_tags (
  task_id  uuid not null references public.tasks(id) on delete cascade,
  tag_id   uuid not null references public.tags(id) on delete cascade,
  primary key (task_id, tag_id)
);

create table if not exists public.subtasks (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks(id) on delete cascade,
  title       text not null,
  done        boolean not null default false,
  position    double precision not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists subtasks_task_idx on public.subtasks(task_id);

create table if not exists public.comments (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks(id) on delete cascade,
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body        text not null check (length(trim(body)) > 0),
  created_at  timestamptz not null default now(),
  edited_at   timestamptz
);
create index if not exists comments_task_idx on public.comments(task_id);

create table if not exists public.attachments (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.tasks(id) on delete cascade,
  kind          text not null check (kind in ('file', 'figma', 'link')),
  name          text not null,
  url           text,
  storage_path  text,
  mime_type     text,
  size_bytes    bigint,
  created_by    uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  check ((kind = 'file' and storage_path is not null) or (kind <> 'file' and url is not null))
);
create index if not exists attachments_task_idx on public.attachments(task_id);

create table if not exists public.activity (
  id          bigint generated always as identity primary key,
  task_id     uuid not null references public.tasks(id) on delete cascade,
  user_id     uuid references public.profiles(id) on delete set null,
  action      text not null,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists activity_task_idx on public.activity(task_id, created_at);

-- ---------------------------------------------------------------------
-- Historial de actividad (lo escriben los triggers, no el cliente)
-- ---------------------------------------------------------------------
create or replace function public.log_activity(p_task uuid, p_action text, p_details jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.activity (task_id, user_id, action, details)
  values (p_task, auth.uid(), p_action, coalesce(p_details, '{}'::jsonb));
$$;

create or replace function public.tasks_activity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.id, 'created', jsonb_build_object('title', new.title));
    return new;
  end if;

  if new.status_id is distinct from old.status_id then
    perform public.log_activity(new.id, 'status', jsonb_build_object(
      'from', (select name from public.statuses where id = old.status_id),
      'to',   (select name from public.statuses where id = new.status_id)));
  end if;
  if new.priority is distinct from old.priority then
    perform public.log_activity(new.id, 'priority', jsonb_build_object('from', old.priority, 'to', new.priority));
  end if;
  if new.due_date is distinct from old.due_date then
    perform public.log_activity(new.id, 'due_date', jsonb_build_object('from', old.due_date, 'to', new.due_date));
  end if;
  if new.start_date is distinct from old.start_date then
    perform public.log_activity(new.id, 'start_date', jsonb_build_object('from', old.start_date, 'to', new.start_date));
  end if;
  if new.title is distinct from old.title then
    perform public.log_activity(new.id, 'title', jsonb_build_object('from', old.title, 'to', new.title));
  end if;
  if new.description is distinct from old.description then
    perform public.log_activity(new.id, 'description', '{}'::jsonb);
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_activity on public.tasks;
create trigger tasks_activity
  after insert or update on public.tasks
  for each row execute function public.tasks_activity();

create or replace function public.assignees_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  r := case when tg_op = 'DELETE' then old else new end;
  -- Si la tarea se está borrando, no registramos nada.
  if not exists (select 1 from public.tasks where id = r.task_id) then
    return r;
  end if;
  perform public.log_activity(r.task_id,
    case when tg_op = 'INSERT' then 'assigned' else 'unassigned' end,
    jsonb_build_object('user', (select full_name from public.profiles where id = r.user_id)));
  return r;
end;
$$;

drop trigger if exists assignees_activity on public.task_assignees;
create trigger assignees_activity
  after insert or delete on public.task_assignees
  for each row execute function public.assignees_activity();

create or replace function public.attachments_activity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.log_activity(new.task_id, 'attached', jsonb_build_object('name', new.name, 'kind', new.kind));
  return new;
end;
$$;

drop trigger if exists attachments_activity on public.attachments;
create trigger attachments_activity
  after insert on public.attachments
  for each row execute function public.attachments_activity();

create or replace function public.subtasks_activity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.done and not old.done then
    perform public.log_activity(new.task_id, 'subtask_done', jsonb_build_object('title', new.title));
  end if;
  return new;
end;
$$;

drop trigger if exists subtasks_activity on public.subtasks;
create trigger subtasks_activity
  after update on public.subtasks
  for each row execute function public.subtasks_activity();

-- ---------------------------------------------------------------------
-- Permisos y Row Level Security
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- El cliente no escribe actividad directamente, ni cambia su propio rol.
revoke insert, update, delete on public.activity from authenticated;
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, avatar_url, color) on public.profiles to authenticated;

revoke execute on function public.log_activity(uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.set_member_role(uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, text) to authenticated;
grant execute on function public.is_member() to authenticated;
grant execute on function public.is_admin() to authenticated;

alter table public.profiles       enable row level security;
alter table public.allowed_emails enable row level security;
alter table public.spaces         enable row level security;
alter table public.projects       enable row level security;
alter table public.statuses       enable row level security;
alter table public.tasks          enable row level security;
alter table public.task_assignees enable row level security;
alter table public.tags           enable row level security;
alter table public.task_tags      enable row level security;
alter table public.subtasks       enable row level security;
alter table public.comments       enable row level security;
alter table public.attachments    enable row level security;
alter table public.activity       enable row level security;

-- Perfiles: cada uno ve el suyo; los miembros ven a todo el equipo.
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_member());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Invitaciones: solo admins.
drop policy if exists "allowed_emails_admin" on public.allowed_emails;
create policy "allowed_emails_admin" on public.allowed_emails for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Todo el contenido del tablero: cualquier miembro aprobado.
do $$
declare t text;
begin
  foreach t in array array['spaces','projects','statuses','tasks','task_assignees','tags','task_tags','subtasks','attachments']
  loop
    execute format('drop policy if exists "members_all" on public.%I', t);
    execute format(
      'create policy "members_all" on public.%I for all to authenticated using (public.is_member()) with check (public.is_member())', t);
  end loop;
end $$;

-- Comentarios: todos los miembros leen; cada uno edita/borra los suyos (o un admin).
drop policy if exists "comments_select" on public.comments;
create policy "comments_select" on public.comments for select to authenticated
  using (public.is_member());
drop policy if exists "comments_insert" on public.comments;
create policy "comments_insert" on public.comments for insert to authenticated
  with check (public.is_member() and user_id = auth.uid());
drop policy if exists "comments_update" on public.comments;
create policy "comments_update" on public.comments for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "comments_delete" on public.comments;
create policy "comments_delete" on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "activity_select" on public.activity;
create policy "activity_select" on public.activity for select to authenticated
  using (public.is_member());

-- ---------------------------------------------------------------------
-- Storage: bucket privado para adjuntos
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "attachments_read" on storage.objects;
create policy "attachments_read" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.is_member());
drop policy if exists "attachments_upload" on storage.objects;
create policy "attachments_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and public.is_member());
drop policy if exists "attachments_delete" on storage.objects;
create policy "attachments_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and public.is_member());

-- ---------------------------------------------------------------------
-- Realtime: que los cambios aparezcan en vivo para todo el equipo
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['tasks','task_assignees','task_tags','subtasks','comments','attachments','activity','statuses','projects','spaces']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Datos iniciales
-- ---------------------------------------------------------------------
insert into public.tags (name, color) values
  ('Branding', '#7c3aed'),
  ('UI / UX',  '#2563eb'),
  ('Social',   '#db2777'),
  ('Print',    '#ea580c'),
  ('Motion',   '#0891b2'),
  ('Web',      '#16a34a')
on conflict (name) do nothing;

do $$
declare sp uuid;
begin
  if not exists (select 1 from public.spaces) then
    insert into public.spaces (name, color, position) values ('Equipo de Diseño', '#7c3aed', 1) returning id into sp;
    insert into public.projects (space_id, name, description, color, position)
      values (sp, 'General', 'Pedidos y tareas del día a día', '#7c3aed', 1);
  end if;
end $$;
