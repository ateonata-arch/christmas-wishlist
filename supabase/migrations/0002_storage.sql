-- Public-read bucket for wishlist photos. There are deliberately NO storage.objects policies:
-- browsers cannot write to storage directly; uploads go through the server (/api/upload),
-- which checks the session, file type, magic bytes and size before using the service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wishlist-images', 'wishlist-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
