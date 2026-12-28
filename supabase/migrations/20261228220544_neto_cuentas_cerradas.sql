-- Fase 1: servidor cerrado, perfiles y clave de servidor para quien entra con Google.

-- ── Permisos mínimos ─────────────────────────────────────────────────────────
-- Sin sesión no se puede hacer nada. Con sesión, solo lo que la app usa; las reglas por usuario
-- (RLS) siguen limitando cada operación a las filas propias.
revoke all on table public.registros, public.claves, public.contadores from anon, authenticated;
grant select, insert, update, delete on table public.registros to authenticated;
grant select, insert, update on table public.claves to authenticated;
grant select, insert, update on table public.contadores to authenticated;

-- La función del disparador no la llama nadie directamente.
revoke execute on function public.marcar_actualizado() from public, anon, authenticated;

-- Lo que se cree en el futuro tampoco queda abierto a quien no ha entrado.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ── Topes por usuario ────────────────────────────────────────────────────────
-- Para que nadie llene el servidor: 100.000 registros y 100 MB por cuenta (cada registro ya
-- tiene su propio máximo de 4 MB). Se comprueba una vez por operación, no por fila.
create or replace function public.comprobar_topes_registros()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (
    select 1
    from (select distinct n.user_id from nuevos n) u
    cross join lateral (
      select count(*) as filas, coalesce(sum(octet_length(r.datos)), 0) as bytes
      from public.registros r
      where r.user_id = u.user_id
    ) t
    where t.filas > 100000 or t.bytes > 100 * 1024 * 1024
  ) then
    raise exception 'Has llegado al límite de datos de tu cuenta.' using errcode = 'P0001', hint = 'tope_cuenta';
  end if;
  return null;
end;
$$;
revoke execute on function public.comprobar_topes_registros() from public, anon, authenticated;

create trigger registros_topes_alta
after insert on public.registros
referencing new table as nuevos
for each statement execute function public.comprobar_topes_registros();

create trigger registros_topes_cambio
after update on public.registros
referencing new table as nuevos
for each statement execute function public.comprobar_topes_registros();

create or replace function public.comprobar_topes_contadores()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select count(*) from public.contadores c where c.user_id = new.user_id) >= 500 then
    raise exception 'Has llegado al límite de series de facturas.' using errcode = 'P0001', hint = 'tope_cuenta';
  end if;
  return new;
end;
$$;
revoke execute on function public.comprobar_topes_contadores() from public, anon, authenticated;

create trigger contadores_topes
before insert on public.contadores
for each row execute function public.comprobar_topes_contadores();

-- ── Perfiles ─────────────────────────────────────────────────────────────────
-- Lo único legible del usuario: quién es. Sus datos financieros siguen cifrados en «registros».
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text check (char_length(email) <= 320),
  nombre text check (char_length(nombre) <= 120),
  foto text check (char_length(foto) <= 2000 and foto like 'https://%'),
  proveedor text check (proveedor in ('google', 'email')),
  autonomo boolean not null default false,
  pais text check (pais ~ '^[A-Z]{2}$'),
  creado timestamptz not null default now(),
  ultima_conexion timestamptz
);
alter table public.perfiles enable row level security;
create policy "Cada usuario ve su perfil" on public.perfiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Cada usuario cambia su perfil" on public.perfiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- El perfil lo crea el servidor. El usuario solo cambia estos campos; el email y la cuenta de
-- origen los mantiene el servidor.
revoke all on table public.perfiles from anon, authenticated;
grant select on table public.perfiles to authenticated;
grant update (nombre, autonomo, pais, ultima_conexion) on table public.perfiles to authenticated;

create or replace function public.perfil_desde_cuenta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  nombre text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')), '');
  foto text := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
  proveedor text := new.raw_app_meta_data ->> 'provider';
begin
  if foto is not null and foto not like 'https://%' then
    foto := null;
  end if;
  if proveedor not in ('google', 'email') then
    proveedor := null;
  end if;
  if tg_op = 'INSERT' then
    insert into public.perfiles (id, email, nombre, foto, proveedor)
    values (new.id, new.email, left(nombre, 120), left(foto, 2000), proveedor)
    on conflict (id) do nothing;
  else
    -- El nombre que el usuario haya puesto en la app manda sobre el de Google.
    update public.perfiles p
    set email = new.email,
        foto = coalesce(left(foto, 2000), p.foto),
        nombre = coalesce(p.nombre, left(nombre, 120))
    where p.id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function public.perfil_desde_cuenta() from public, anon, authenticated;

create trigger perfil_al_crear_cuenta
after insert on auth.users
for each row execute function public.perfil_desde_cuenta();

create trigger perfil_al_cambiar_cuenta
after update of email, raw_user_meta_data on auth.users
for each row execute function public.perfil_desde_cuenta();

-- Cuentas que ya existían.
insert into public.perfiles (id, email, nombre, foto, proveedor)
select
  u.id,
  u.email,
  left(nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')), ''), 120),
  case
    when coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture') like 'https://%'
      then left(coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture'), 2000)
  end,
  case when u.raw_app_meta_data ->> 'provider' in ('google', 'email') then u.raw_app_meta_data ->> 'provider' end
from auth.users u
on conflict (id) do nothing;

-- ── Clave de servidor para quien entra con Google ────────────────────────────
-- Quien entra con Google no tiene contraseña. Su clave de datos se guarda envuelta con una clave
-- que el servidor guarda aparte, en Vault, y que solo se entrega al propio usuario con sesión.
-- Quien se registró con email y contraseña no la puede pedir: sus datos solo los abre su contraseña.
alter table public.claves
  alter column sal drop not null,
  alter column clave_con_frase drop not null,
  alter column sal_recuperacion drop not null,
  alter column clave_con_recuperacion drop not null,
  add column clave_con_servidor text check (char_length(clave_con_servidor) <= 400),
  add constraint claves_alguna check (clave_con_frase is not null or clave_con_servidor is not null),
  add constraint claves_frase_completa check ((sal is null) = (clave_con_frase is null)),
  add constraint claves_recuperacion_completa check ((sal_recuperacion is null) = (clave_con_recuperacion is null));

create or replace function public.clave_servidor()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  nombre text;
  secreto text;
begin
  if uid is null then
    raise exception 'Sin sesión';
  end if;
  if exists (select 1 from auth.identities i where i.user_id = uid and i.provider = 'email') then
    raise exception 'Esta cuenta abre sus datos con su contraseña.' using hint = 'cuenta_con_contrasena';
  end if;
  nombre := 'neto_clave_' || uid::text;
  select s.decrypted_secret into secreto from vault.decrypted_secrets s where s.name = nombre;
  if secreto is null then
    secreto := encode(extensions.gen_random_bytes(32), 'base64');
    begin
      perform vault.create_secret(secreto, nombre, 'Clave que envuelve la clave de datos de un usuario de Neto');
    exception when unique_violation then
      -- Otro dispositivo la ha creado a la vez: vale la suya.
      select s.decrypted_secret into secreto from vault.decrypted_secrets s where s.name = nombre;
    end;
  end if;
  return secreto;
end;
$$;
revoke execute on function public.clave_servidor() from public, anon;
grant execute on function public.clave_servidor() to authenticated;

-- Al borrar la cuenta (desde la app o desde el panel) se borra también su clave de servidor.
create or replace function public.borrar_clave_servidor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from vault.secrets where name = 'neto_clave_' || old.id::text;
  return old;
end;
$$;
revoke execute on function public.borrar_clave_servidor() from public, anon, authenticated;

create trigger clave_servidor_al_borrar_cuenta
after delete on auth.users
for each row execute function public.borrar_clave_servidor();
