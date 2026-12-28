-- Con Resend, «He olvidado mi contraseña» vuelve a ir por un código de email: fuera lo de recuperar sin email.
drop function if exists public.cuenta_para_recuperar(text);
alter table public.claves drop column if exists verificador_recuperacion;
