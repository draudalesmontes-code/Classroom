-- Expand slide_animations.effect check constraint to support full Google Slides animation set
alter table public.slide_animations
  drop constraint if exists slide_animations_effect_check;

alter table public.slide_animations
  add constraint slide_animations_effect_check check (
    effect in (
      'none',
      'appear',
      'fade-in',
      'fade-out',
      'fly-in-left',
      'fly-in-right',
      'fly-in-bottom',
      'fly-in-top',
      'zoom-in',
      'zoom-out',
      'fade',
      'fly_in',
      'zoom',
      'wipe',
      'spin'
    )
  );
