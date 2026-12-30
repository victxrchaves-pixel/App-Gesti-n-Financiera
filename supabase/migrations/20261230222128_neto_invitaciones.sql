-- Invitaciones: emails que entran en Neto sin pagar, para siempre o hasta una fecha. Se gestionan a
-- mano desde el panel de Supabase (Table Editor › invitaciones); la app no puede leerlas ni tocarlas.
-- No hay códigos dentro de la app: Apple no deja desbloquear funciones con códigos propios (3.1.1).

-- La cortesía puede acabar: null, para siempre (como las cuentas de antes de la suscripción).
alter table public.suscripciones add column cortesia_hasta timestamptz;
-- Si la cortesía viene de una invitación: borrarla la quita. La de las cuentas de antes, no.
alter table public.suscripciones add column cortesia_por_invitacion boolean not null default false;

create or replace function public.tiene_acceso()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.suscripciones s
    where s.user_id = auth.uid()
      and (
        (s.cortesia and (s.cortesia_hasta is null or s.cortesia_hasta > now()))
        or s.activa_hasta + interval '1 day' > now()
      )
  );
$$;

create table public.invitaciones (
  email text primary key check (email = lower(trim(email)) and email like '%_@_%' and char_length(email) <= 320),
  -- Hasta cuándo entra gratis. null: para siempre.
  hasta timestamptz,
  -- Para acordarte de quién es o por qué.
  nota text check (char_length(nota) <= 500),
  creado timestamptz not null default now()
);
comment on table public.invitaciones is
  'Emails con Neto gratis (para siempre o hasta «hasta»). Al añadir uno, su cuenta, si existe o cuando se cree, tiene acceso.';

alter table public.invitaciones enable row level security;
revoke all on table public.invitaciones from anon, authenticated;

-- Da (o quita, si ya no está invitado) la cortesía a las cuentas confirmadas con ese email. Las
-- cortesías para siempre de antes (cuentas anteriores a la suscripción) no se acortan.
create or replace function public.aplicar_invitacion(correo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invitaciones;
begin
  select * into inv from public.invitaciones i where i.email = lower(trim(correo));
  if found then
    insert into public.suscripciones (user_id, cortesia, cortesia_hasta, cortesia_por_invitacion)
    select u.id, true, inv.hasta, true
    from auth.users u
    where lower(u.email) = inv.email and u.email_confirmed_at is not null
    on conflict (user_id) do update
      set cortesia = true,
          cortesia_hasta = case when public.suscripciones.cortesia
            and public.suscripciones.cortesia_hasta is null
            and not public.suscripciones.cortesia_por_invitacion then null else excluded.cortesia_hasta end,
          cortesia_por_invitacion = not (public.suscripciones.cortesia
            and public.suscripciones.cortesia_hasta is null
            and not public.suscripciones.cortesia_por_invitacion),
          actualizado = now();
  else
    update public.suscripciones s
    set cortesia = false, cortesia_hasta = null, cortesia_por_invitacion = false, actualizado = now()
    from auth.users u
    where s.user_id = u.id and lower(u.email) = lower(trim(correo)) and s.cortesia_por_invitacion;
  end if;
end;
$$;
revoke execute on function public.aplicar_invitacion(text) from public, anon, authenticated;

create or replace function public.invitacion_cambiada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.aplicar_invitacion(old.email);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.aplicar_invitacion(new.email);
  end if;
  return null;
end;
$$;
revoke execute on function public.invitacion_cambiada() from public, anon, authenticated;

create trigger invitaciones_aplicar
after insert or update or delete on public.invitaciones
for each row execute function public.invitacion_cambiada();

-- Cuando se crea (o se confirma, o cambia de email) una cuenta invitada.
create or replace function public.invitacion_de_cuenta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null and new.email_confirmed_at is not null then
    perform public.aplicar_invitacion(new.email);
  end if;
  return null;
end;
$$;
revoke execute on function public.invitacion_de_cuenta() from public, anon, authenticated;
grant execute on function public.invitacion_de_cuenta() to supabase_auth_admin;

create trigger invitacion_al_crear_cuenta
after insert on auth.users
for each row execute function public.invitacion_de_cuenta();

create trigger invitacion_al_cambiar_cuenta
after update of email, email_confirmed_at on auth.users
for each row execute function public.invitacion_de_cuenta();
