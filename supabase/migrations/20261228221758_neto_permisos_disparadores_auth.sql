-- Los disparadores de auth.users los ejecuta el servicio de acceso (supabase_auth_admin) al crear,
-- cambiar o borrar cuentas: necesita poder llamar a sus funciones. No es un rol de la API.
grant execute on function public.perfil_desde_cuenta() to supabase_auth_admin;
grant execute on function public.borrar_clave_servidor() to supabase_auth_admin;
