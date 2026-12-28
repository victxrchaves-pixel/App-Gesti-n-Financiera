-- Prueba descartada: recuperar la contraseña sin email, con el código de recuperación.
-- La deshace la migración siguiente, al pasar los emails a Resend.
alter table public.claves
  add column verificador_recuperacion text
  constraint claves_verificador_formato check (verificador_recuperacion ~ '^[0-9a-f]{64}$');

create or replace function public.cuenta_para_recuperar(p_email text)
returns table (id uuid, verificador text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, k.verificador_recuperacion
  from auth.users u
  join public.claves k on k.user_id = u.id
  where lower(u.email) = lower(trim(p_email))
    and exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email')
  limit 1;
$$;
revoke execute on function public.cuenta_para_recuperar(text) from public, anon, authenticated;
grant execute on function public.cuenta_para_recuperar(text) to service_role;
