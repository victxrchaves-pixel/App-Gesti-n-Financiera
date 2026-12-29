-- Pruebas de las reglas de suscripción. Se ejecutan en el servidor y no dejan rastro: todo va en un
-- bloque que acaba lanzando un error con el resultado, así que se deshace entero.
-- Uso: pegar en el editor SQL de Supabase (o execute_sql). El mensaje de error trae «OK» o qué falló.
do $$
declare
  yo uuid := gen_random_uuid();
  otro uuid := gen_random_uuid();
  fallos text := '';
  n int;

begin
  insert into auth.users (id, email, aud, role) values
    (yo, 'neto-prueba-sql-yo@example.com', 'authenticated', 'authenticated'),
    (otro, 'neto-prueba-sql-otro@example.com', 'authenticated', 'authenticated');

  -- A partir de aquí, como el usuario «yo» con sesión.
  perform set_config('request.jwt.claims', json_build_object('sub', yo, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Sin suscripción: no se guarda.
  begin
    insert into public.registros (user_id, tabla, id, datos, borrado) values (yo, 'cuentas', 'c1', 'x', false);
    fallos := fallos || ' 1:guardó-sin-suscripción';
  exception when insufficient_privilege then null;
  end;
  if public.tiene_acceso() then fallos := fallos || ' 1b:acceso-sin-suscripción'; end if;

  -- 2. Nadie se da acceso a sí mismo.
  begin
    insert into public.suscripciones (user_id, cortesia) values (yo, true);
    fallos := fallos || ' 2:se-creó-su-suscripción';
  exception when insufficient_privilege then null;
  end;

  -- 3. Con suscripción activa: se guarda, se cambia y se lee.
  reset role;
  insert into public.suscripciones (user_id, activa_hasta, producto) values (yo, now() + interval '30 days', 'neto.mensual');
  set local role authenticated;
  begin
    insert into public.registros (user_id, tabla, id, datos, borrado) values (yo, 'cuentas', 'c1', 'x', false);
    update public.registros set datos = 'y' where user_id = yo and id = 'c1';
  exception when others then fallos := fallos || ' 3:no-guardó-con-suscripción(' || sqlerrm || ')';
  end;
  begin
    perform public.siguiente_numero_factura('A', 2026::smallint, 0);
  exception when others then fallos := fallos || ' 3b:no-numeró-factura(' || sqlerrm || ')';
  end;

  -- 4. Tampoco puede alargarse la suya.
  begin
    update public.suscripciones set activa_hasta = 'infinity', cortesia = true where user_id = yo;
    get diagnostics n = row_count;
    if n > 0 then fallos := fallos || ' 4:se-alargó-la-suya'; end if;
  exception when insufficient_privilege then null;
  end;

  -- 5. Caducada (más de un día): se sigue leyendo, pero no se guarda ni se borra.
  reset role;
  update public.suscripciones set activa_hasta = now() - interval '2 days' where user_id = yo;
  set local role authenticated;
  select count(*) into n from public.registros where user_id = yo;
  if n <> 1 then fallos := fallos || ' 5:no-lee-caducada'; end if;
  begin
    update public.registros set datos = 'z' where user_id = yo and id = 'c1';
    fallos := fallos || ' 5b:cambió-caducada';
  exception when insufficient_privilege then null;
  end;
  delete from public.registros where user_id = yo;
  get diagnostics n = row_count;
  if n > 0 then fallos := fallos || ' 5c:borró-caducada'; end if;
  begin
    perform public.siguiente_numero_factura('A', 2026::smallint, 0);
    fallos := fallos || ' 5d:numeró-caducada';
  exception when insufficient_privilege then null;
  end;

  -- 6. Con menos de un día caducada, aún entra (margen para el aviso de la renovación).
  reset role;
  update public.suscripciones set activa_hasta = now() - interval '2 hours' where user_id = yo;
  set local role authenticated;
  if not public.tiene_acceso() then fallos := fallos || ' 6:sin-margen'; end if;

  -- 7. Cortesía: entra sin fecha.
  reset role;
  update public.suscripciones set activa_hasta = null, cortesia = true where user_id = yo;
  set local role authenticated;
  if not public.tiene_acceso() then fallos := fallos || ' 7:cortesía-sin-acceso'; end if;

  -- 8. No ve la suscripción de otro ni le escribe datos aunque él no pague.
  reset role;
  insert into public.suscripciones (user_id, activa_hasta) values (otro, now() + interval '30 days');
  set local role authenticated;
  select count(*) into n from public.suscripciones;
  if n <> 1 then fallos := fallos || ' 8:ve-otras-suscripciones'; end if;
  begin
    insert into public.registros (user_id, tabla, id, datos, borrado) values (otro, 'cuentas', 'c9', 'x', false);
    fallos := fallos || ' 8b:escribió-en-otro';
  exception when insufficient_privilege then null;
  end;

  -- 9. Sin sesión no ve suscripciones.
  reset role;
  set local role anon;
  begin
    select count(*) into n from public.suscripciones;
    fallos := fallos || ' 9:anon-lee';
  exception when insufficient_privilege then null;
  end;

  -- 10. Al borrar la cuenta se va su suscripción.
  reset role;
  delete from auth.users where id = yo;
  select count(*) into n from public.suscripciones where user_id = yo;
  if n <> 0 then fallos := fallos || ' 10:suscripción-huérfana'; end if;

  raise exception 'RESULTADO:%', case when fallos = '' then ' OK' else fallos end;
end $$;
