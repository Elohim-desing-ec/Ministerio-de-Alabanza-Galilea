-- =========================================================================
-- GALILEA · Base de datos completa. Pegar en Supabase → SQL Editor → Run.
-- ANTES: Authentication → Users → Add user → byron@galilea.example.com
--        (con "Auto Confirm User" marcado).
-- Se puede ejecutar más de una vez: no borra datos.
-- =========================================================================
begin;

-- ---- Tablas ----
create table if not exists public.galilea_perfiles (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  usuario   text not null unique check (usuario ~ '^[a-z0-9._-]{3,30}$'),
  member_id text not null unique,
  es_lider  boolean not null default false,
  creado    timestamptz not null default now()
);

create table if not exists public.galilea_items (
  coleccion   text not null check (coleccion in ('members','songs','events','messages','teams','settings')),
  id          text not null,
  data        jsonb not null,
  actualizado timestamptz not null default now(),
  primary key (coleccion, id),
  check (coleccion = 'settings' or data->>'id' is not distinct from id)
);

-- ---- Quién soy (esquema privado: no se expone en la API) ----
create schema if not exists galilea_privado;
revoke all on schema galilea_privado from public;
grant usage on schema galilea_privado to authenticated, service_role;

create or replace function galilea_privado.mi_miembro() returns text
language sql stable security definer set search_path = '' as
$$ select member_id from public.galilea_perfiles where user_id = auth.uid() $$;

create or replace function galilea_privado.soy_lider() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce((select es_lider from public.galilea_perfiles where user_id = auth.uid()), false) $$;

revoke all on function galilea_privado.mi_miembro(), galilea_privado.soy_lider() from public;
grant execute on function galilea_privado.mi_miembro(), galilea_privado.soy_lider() to authenticated, service_role;

-- ---- Antes de actualizar: fecha, y nadie reescribe mensajes ajenos ----
create or replace function galilea_privado.antes_de_actualizar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado := now();
  if auth.uid() is not null and not galilea_privado.soy_lider() then
    if (new.coleccion, new.id) is distinct from (old.coleccion, old.id) then
      raise exception 'No se puede cambiar la identidad de un dato.';
    end if;
    -- En un mensaje de otra persona solo se pueden cambiar las reacciones
    if old.coleccion = 'messages'
       and old.data->>'memberId' is distinct from galilea_privado.mi_miembro()
       and (new.data - 'reactions') is distinct from (old.data - 'reactions') then
      raise exception 'Solo puedes reaccionar a los mensajes de otras personas.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists galilea_antes_de_actualizar on public.galilea_items;
create trigger galilea_antes_de_actualizar before update on public.galilea_items
  for each row execute function galilea_privado.antes_de_actualizar();

-- ---- Permisos y reglas (RLS) ----
alter table public.galilea_perfiles enable row level security;
alter table public.galilea_items    enable row level security;
revoke all on public.galilea_perfiles, public.galilea_items from anon, authenticated;
grant select on public.galilea_perfiles to authenticated;
grant select, insert, update, delete on public.galilea_items to authenticated;
grant all on public.galilea_perfiles, public.galilea_items to service_role;

drop policy if exists galilea_perfiles_ver on public.galilea_perfiles;
create policy galilea_perfiles_ver on public.galilea_perfiles for select to authenticated
  using ((select galilea_privado.mi_miembro()) is not null);

-- Ver: todo el equipo; el chat de líderes, solo líderes
drop policy if exists galilea_items_ver on public.galilea_items;
create policy galilea_items_ver on public.galilea_items for select to authenticated
  using (
    (select galilea_privado.soy_lider())
    or ((select galilea_privado.mi_miembro()) is not null
        and not (coleccion = 'messages' and data->>'channel' is not distinct from 'lideres'))
  );

-- Crear: líder todo; los demás, sus mensajes y sus canciones pendientes de acordes
drop policy if exists galilea_items_crear on public.galilea_items;
create policy galilea_items_crear on public.galilea_items for insert to authenticated
  with check (
    (select galilea_privado.soy_lider())
    or (coleccion = 'messages' and data->>'memberId' = (select galilea_privado.mi_miembro())
        and data->>'channel' is distinct from 'lideres')
    or (coleccion = 'songs' and data->>'createdBy' = (select galilea_privado.mi_miembro())
        and data->>'status' = 'pendiente')
  );

-- Cambiar: líder todo; los demás, eventos, su ficha, reacciones y sus canciones pendientes
drop policy if exists galilea_items_cambiar on public.galilea_items;
create policy galilea_items_cambiar on public.galilea_items for update to authenticated
  using (
    (select galilea_privado.soy_lider())
    or ((select galilea_privado.mi_miembro()) is not null and (
         coleccion = 'events'
      or (coleccion = 'messages' and data->>'channel' is distinct from 'lideres')
      or (coleccion = 'members' and id = (select galilea_privado.mi_miembro()))
      or (coleccion = 'songs' and data->>'createdBy' = (select galilea_privado.mi_miembro()) and data->>'status' = 'pendiente')
    ))
  )
  with check (
    (select galilea_privado.soy_lider())
    or ((select galilea_privado.mi_miembro()) is not null and (
         coleccion = 'events'
      or (coleccion = 'messages' and data->>'channel' is distinct from 'lideres')
      or (coleccion = 'members' and id = (select galilea_privado.mi_miembro()))
      or (coleccion = 'songs' and data->>'createdBy' = (select galilea_privado.mi_miembro()) and data->>'status' = 'pendiente')
    ))
  );

-- Borrar: líder todo; los demás, sus propios mensajes
drop policy if exists galilea_items_borrar on public.galilea_items;
create policy galilea_items_borrar on public.galilea_items for delete to authenticated
  using (
    (select galilea_privado.soy_lider())
    or (coleccion = 'messages' and data->>'memberId' = (select galilea_privado.mi_miembro()))
  );

-- ---- Cambios en vivo ----
do $$ begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'galilea_items') then
    alter publication supabase_realtime add table public.galilea_items;
  end if;
end $$;

-- ---- Pistas MP3 (carpeta privada) ----
insert into storage.buckets (id, name, public) values ('galilea-pistas', 'galilea-pistas', false)
on conflict (id) do nothing;

drop policy if exists galilea_pistas_escuchar on storage.objects;
create policy galilea_pistas_escuchar on storage.objects for select to authenticated
  using (bucket_id = 'galilea-pistas' and (select galilea_privado.mi_miembro()) is not null);
drop policy if exists galilea_pistas_subir on storage.objects;
create policy galilea_pistas_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'galilea-pistas' and (select galilea_privado.soy_lider()));
drop policy if exists galilea_pistas_cambiar on storage.objects;
create policy galilea_pistas_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'galilea-pistas' and (select galilea_privado.soy_lider()))
  with check (bucket_id = 'galilea-pistas' and (select galilea_privado.soy_lider()));
drop policy if exists galilea_pistas_borrar on storage.objects;
create policy galilea_pistas_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'galilea-pistas' and (select galilea_privado.soy_lider()));

-- ---- Líder principal ----
insert into public.galilea_perfiles (user_id, usuario, member_id, es_lider)
select id, 'byron', 'm1', true from auth.users where email = 'byron@galilea.example.com'
on conflict do nothing;

commit;

select case when exists (select 1 from public.galilea_perfiles where usuario = 'byron' and es_lider)
  then 'LISTO: base creada y byron es líder'
  else 'FALTA: crea byron@galilea.example.com en Authentication → Users y ejecuta esto otra vez'
end as resultado;
