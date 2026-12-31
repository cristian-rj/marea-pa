-- Nombre de usuario para entrar. Sólo lo escribe la función "acceso"; cada quien puede leer el suyo.
create table public.perfiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  usuario text not null unique check (usuario ~ '^[a-z][a-z0-9_.]{2,19}$'),
  creado timestamptz not null default now()
);
alter table public.perfiles enable row level security;
revoke all on public.perfiles from anon, authenticated;
grant select on public.perfiles to authenticated;
grant select, insert, delete on public.perfiles to service_role;
create policy "leer mi perfil" on public.perfiles for select to authenticated using ((select auth.uid()) = user_id);

-- Límite de intentos por ventana de tiempo. La clave llega ya cifrada (hash): no se guardan direcciones IP.
create table privado.intentos (clave text primary key, n int not null, hasta timestamptz not null);
create index intentos_hasta on privado.intentos (hasta);
create function public.acceso_cupo(p_clave text, p_max int, p_minutos int) returns boolean language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  delete from privado.intentos where hasta < now();
  insert into privado.intentos as i (clave, n, hasta) values (p_clave, 1, now() + make_interval(mins => p_minutos))
    on conflict (clave) do update set n = i.n + 1 returning n into v;
  return v <= p_max;
end $$;
revoke all on function public.acceso_cupo(text, int, int) from public, anon, authenticated;
grant execute on function public.acceso_cupo(text, int, int) to service_role;
