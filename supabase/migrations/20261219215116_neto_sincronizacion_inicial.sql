-- Registros cifrados: cada fila de la base local de Neto, cifrada en el dispositivo.
create table public.registros (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tabla text not null check (char_length(tabla) between 1 and 40),
  id text not null check (char_length(id) between 1 and 120),
  datos text not null check (char_length(datos) <= 4000000),
  borrado boolean not null default false,
  actualizado timestamptz not null default clock_timestamp(),
  primary key (user_id, tabla, id)
);
create index registros_por_fecha on public.registros (user_id, actualizado);

create or replace function public.marcar_actualizado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado := clock_timestamp();
  return new;
end;
$$;

create trigger registros_actualizado
before insert or update on public.registros
for each row execute function public.marcar_actualizado();

alter table public.registros enable row level security;
create policy "Cada usuario ve sus registros" on public.registros
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Cada usuario crea sus registros" on public.registros
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Cada usuario cambia sus registros" on public.registros
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Cada usuario borra sus registros" on public.registros
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Clave de datos del usuario, envuelta (cifrada) con su frase y con su código de recuperación.
create table public.claves (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  version smallint not null default 1,
  sal text not null,
  clave_con_frase text not null,
  sal_recuperacion text not null,
  clave_con_recuperacion text not null,
  creada timestamptz not null default now(),
  actualizada timestamptz not null default now()
);
alter table public.claves enable row level security;
create policy "Cada usuario ve su clave" on public.claves
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Cada usuario guarda su clave" on public.claves
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Cada usuario cambia su clave" on public.claves
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Contador de facturas: el siguiente número se asigna en el servidor para que no se repita entre dispositivos.
create table public.contadores (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  serie text not null default '' check (char_length(serie) <= 20),
  anio smallint not null check (anio between 2000 and 2200),
  ultimo integer not null default 0 check (ultimo >= 0),
  primary key (user_id, serie, anio)
);
alter table public.contadores enable row level security;
create policy "Cada usuario ve sus contadores" on public.contadores
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Cada usuario crea sus contadores" on public.contadores
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Cada usuario cambia sus contadores" on public.contadores
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.siguiente_numero_factura(p_serie text, p_anio smallint, p_minimo integer default 0)
returns integer
language sql
security invoker
set search_path = ''
as $$
  insert into public.contadores (user_id, serie, anio, ultimo)
  values (auth.uid(), coalesce(p_serie, ''), p_anio, greatest(coalesce(p_minimo, 0), 0) + 1)
  on conflict (user_id, serie, anio)
  do update set ultimo = greatest(public.contadores.ultimo, coalesce(p_minimo, 0)) + 1
  returning ultimo;
$$;
revoke execute on function public.siguiente_numero_factura(text, smallint, integer) from public, anon;
grant execute on function public.siguiente_numero_factura(text, smallint, integer) to authenticated;

-- Borrar la cuenta propia y, en cascada, todos sus datos.
create or replace function public.borrar_mi_cuenta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;
revoke execute on function public.borrar_mi_cuenta() from public, anon;
grant execute on function public.borrar_mi_cuenta() to authenticated;

-- Avisos en tiempo real a los demás dispositivos.
alter publication supabase_realtime add table public.registros;
