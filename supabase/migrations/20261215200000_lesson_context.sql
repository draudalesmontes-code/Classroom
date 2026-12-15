-- Optional lesson context for a plan. Null means the teacher skipped it.
-- Later outline, slide, and image calls read this through one helper.

alter table plans add column lesson_context jsonb;

alter table plans add constraint plans_lesson_context_object
  check (lesson_context is null or jsonb_typeof(lesson_context) = 'object');
