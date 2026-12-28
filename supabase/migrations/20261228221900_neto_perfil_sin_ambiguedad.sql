-- Las variables se llamaban igual que las columnas de perfiles y el UPDATE fallaba («foto is ambiguous»),
-- lo que rompía el alta con email y cada inicio de sesión con Google.
create or replace function public.perfil_desde_cuenta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nombre text := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')), '');
  v_foto text := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
  v_proveedor text := new.raw_app_meta_data ->> 'provider';
begin
  if v_foto is not null and v_foto not like 'https://%' then
    v_foto := null;
  end if;
  if v_proveedor not in ('google', 'email') then
    v_proveedor := null;
  end if;
  if tg_op = 'INSERT' then
    insert into public.perfiles (id, email, nombre, foto, proveedor)
    values (new.id, new.email, left(v_nombre, 120), left(v_foto, 2000), v_proveedor)
    on conflict (id) do nothing;
  else
    -- El nombre que el usuario haya puesto en la app manda sobre el de Google.
    update public.perfiles p
    set email = new.email,
        foto = coalesce(left(v_foto, 2000), p.foto),
        nombre = coalesce(p.nombre, left(v_nombre, 120))
    where p.id = new.id;
  end if;
  return new;
end;
$$;
revoke execute on function public.perfil_desde_cuenta() from public, anon, authenticated;
grant execute on function public.perfil_desde_cuenta() to supabase_auth_admin;
