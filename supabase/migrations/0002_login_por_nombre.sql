-- Login solo con nombre: cualquiera que entre pasa a ser miembro directamente
-- (el primero sigue siendo admin). Un admin puede bloquear a alguien desde Equipo.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  palette text[] := array['#7c3aed','#db2777','#ea580c','#16a34a','#0891b2','#2563eb','#ca8a04','#dc2626'];
begin
  insert into public.profiles (id, email, full_name, color, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    palette[1 + floor(random() * array_length(palette, 1))::int],
    case when exists (select 1 from public.profiles) then 'member' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

update public.profiles set role = 'member' where role = 'pending';
