create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

-- Spots y capturas de cada usuario. Lo borrado queda marcado (deleted) para que se borre también en sus otros teléfonos.
create table public.items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('spot','catch')),
  id text not null check (char_length(id) between 1 and 64),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000),
  deleted boolean not null default false,
  rev bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);
create index items_user_rev on public.items (user_id, rev);
create sequence privado.items_rev;

-- rev crece en orden de confirmación para cada usuario: el candado evita que un teléfono se salte cambios de otro.
create function privado.items_antes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 7));
  if tg_op = 'INSERT' and (select count(*) from public.items i where i.user_id = new.user_id) >= 10000 then
    raise exception 'limite_items' using errcode = 'P0001';
  end if;
  new.rev := nextval('privado.items_rev');
  new.updated_at := now();
  if new.deleted then new.data := jsonb_strip_nulls(jsonb_build_object('u', new.data->'u')); end if;
  return new;
end $$;
revoke all on function privado.items_antes() from public, anon, authenticated;
create trigger items_antes before insert or update on public.items for each row execute function privado.items_antes();

alter table public.items enable row level security;
revoke all on public.items from anon, authenticated;
grant select, insert, update on public.items to authenticated;
create policy "leer lo propio" on public.items for select to authenticated using ((select auth.uid()) = user_id);
create policy "crear lo propio" on public.items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "cambiar lo propio" on public.items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Fotos de capturas: privadas, en una carpeta por usuario
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('fotos', 'fotos', false, 1048576, array['image/jpeg','image/png','image/webp']);
create function privado.cupo_fotos() returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) < 500 from storage.objects o where o.bucket_id = 'fotos' and o.name like auth.uid()::text || '/%'
$$;
revoke all on function privado.cupo_fotos() from public, anon;
grant execute on function privado.cupo_fotos() to authenticated;
create policy "fotos: leer las propias" on storage.objects for select to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: subir las propias" on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text and privado.cupo_fotos());
create policy "fotos: borrar las propias" on storage.objects for delete to authenticated using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
