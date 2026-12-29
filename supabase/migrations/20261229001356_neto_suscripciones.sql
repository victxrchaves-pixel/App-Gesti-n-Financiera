-- Suscripciones: Neto es de pago. Sin suscripción activa (o acceso de cortesía) se puede leer
-- todo, pero no guardar, cambiar ni borrar datos. Lo comprueba el servidor, no la app.

create table public.suscripciones (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Hasta cuándo hay acceso pagado (con el periodo de gracia de Apple incluido). null: nunca lo hubo.
  activa_hasta timestamptz,
  producto text check (char_length(producto) <= 120),
  -- En los 14 días gratis de Apple.
  en_prueba boolean not null default false,
  -- La persona ha cancelado: no se renovará al llegar a activa_hasta.
  renovacion_cancelada boolean not null default false,
  -- Apple no ha podido cobrar la renovación (está en el periodo de gracia o ya fuera).
  problema_pago boolean not null default false,
  -- 'produccion' o 'pruebas' (sandbox: TestFlight y la revisión de Apple).
  entorno text check (entorno in ('produccion', 'pruebas')),
  -- Acceso sin pagar, concedido a mano (las primeras cuentas). Solo se cambia desde el panel.
  cortesia boolean not null default false,
  actualizado timestamptz not null default now()
);

comment on table public.suscripciones is
  'Estado de la suscripción de cada cuenta. Solo la escribe el servidor (función revenuecat).';

alter table public.suscripciones enable row level security;

revoke all on public.suscripciones from anon, authenticated;
grant select on public.suscripciones to authenticated;

create policy "Cada usuario ve su suscripción" on public.suscripciones
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Un día de margen tras activa_hasta: el aviso de la renovación puede llegar con retraso.
create function public.tiene_acceso()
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
      and (s.cortesia or s.activa_hasta + interval '1 day' > now())
  );
$$;

revoke all on function public.tiene_acceso() from public, anon;
grant execute on function public.tiene_acceso() to authenticated;

-- Escribir datos exige acceso. Leer, no: sin suscripción la app queda en solo lectura.
alter policy "Cada usuario crea sus registros" on public.registros
  with check ((select auth.uid()) = user_id and (select public.tiene_acceso()));
alter policy "Cada usuario cambia sus registros" on public.registros
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and (select public.tiene_acceso()));
alter policy "Cada usuario borra sus registros" on public.registros
  using ((select auth.uid()) = user_id and (select public.tiene_acceso()));

-- Los números de factura también (siguiente_numero_factura escribe aquí con los permisos del usuario).
alter policy "Cada usuario crea sus contadores" on public.contadores
  with check ((select auth.uid()) = user_id and (select public.tiene_acceso()));
alter policy "Cada usuario cambia sus contadores" on public.contadores
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and (select public.tiene_acceso()));

-- Las cuentas que ya existían al pasar a suscripción siguen entrando sin pagar.
insert into public.suscripciones (user_id, cortesia)
select u.id, true from auth.users u
on conflict (user_id) do nothing;
