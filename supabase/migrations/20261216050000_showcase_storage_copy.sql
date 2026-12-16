-- O dono precisa copiar a foto da vitrine para o bucket público.
-- Fotos de clientes e da equipe interna continuam impedidas nesse bucket.

drop policy if exists "salon media insert own" on storage.objects;
create policy "salon media insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and coalesce((storage.foldername(name))[2], '') not in ('clients', 'internal')
  );

drop policy if exists "salon media update own" on storage.objects;
create policy "salon media update own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and coalesce((storage.foldername(name))[2], '') not in ('clients', 'internal')
  );

drop policy if exists "salon media delete own" on storage.objects;
create policy "salon media delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'salon-media'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
