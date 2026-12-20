-- Allow teacher-uploaded and document-extracted slide images with mandatory source lines.
alter table public.slide_images
  drop constraint if exists slide_images_source_kind_check;

alter table public.slide_images
  add constraint slide_images_source_kind_check
  check (source_kind in ('openverse', 'wikimedia', 'ai', 'upload', 'document'));
