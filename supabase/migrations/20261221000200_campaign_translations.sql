-- Spanish versions of the campaign's single-language texts (description, prize name, prize description).
-- Shape: {"es": {"description": "...", "prize_name": "...", "prize_description": "..."}}.
-- The base columns stay the Papiamentu text; missing translations fall back to them.
alter table public.campaigns add column translations jsonb not null default '{}'::jsonb
  check (jsonb_typeof(translations) = 'object');
