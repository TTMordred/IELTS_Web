-- Cumulative updates for an existing IELTS Hub database.
-- Run this entire file in Supabase SQL Editor after the base schema.
-- Keep future changes in this file and make every section safe to rerun.
begin;

alter table public.writing_entries add column if not exists image_url text;

-- Teacher review

-- Only the student can read this table. Reviewers use the scoped functions below.
create table if not exists public.writing_reviews (
  entry_id uuid primary key references public.writing_entries(id) on delete cascade,
  token uuid unique,
  expires_at timestamptz,
  revision integer not null default 0,
  essay text not null check (octet_length(essay) <= 250000),
  feedback text not null default '' check (length(feedback) <= 10000),
  scores numeric[] not null default array[null,null,null,null]::numeric[],
  updated_at timestamptz
);
alter table public.writing_reviews enable row level security;
revoke all on public.writing_reviews from public, anon, authenticated;
grant select on public.writing_reviews to authenticated;
drop policy if exists review_owner on public.writing_reviews;
create policy review_owner on public.writing_reviews for select to authenticated
  using (exists (select 1 from public.writing_entries e where e.id = entry_id and e.user_id = auth.uid()));

create or replace function public.share_writing(p_entry uuid, p_active boolean)
returns public.writing_reviews language plpgsql security definer set search_path = '' as $$
declare
  original text;
  result public.writing_reviews;
begin
  select essay_content into original from public.writing_entries
    where id = p_entry and user_id = auth.uid();
  if not found then raise exception 'Entry unavailable'; end if;
  if p_active then
    insert into public.writing_reviews(entry_id, essay, token, expires_at)
    values (p_entry, coalesce(original,''), gen_random_uuid(), now() + interval '7 days')
    on conflict (entry_id) do update set token = excluded.token, expires_at = excluded.expires_at
    returning * into result;
  else
    update public.writing_reviews set token = null, expires_at = null
      where entry_id = p_entry returning * into result;
  end if;
  return result;
end $$;

create or replace function public.open_writing_review(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'topic', e.topic, 'task_type', e.task_type, 'sub_type', e.sub_type,
    'question_text', e.question_text, 'image_url', e.image_url,
    'essay', r.essay, 'feedback', r.feedback, 'scores', r.scores,
    'revision', r.revision, 'expires_at', r.expires_at)
  from public.writing_reviews r join public.writing_entries e on e.id = r.entry_id
  where r.token = p_token and r.expires_at > now()
$$;

-- Reject stale saves from a second tab instead of replacing newer corrections.
create or replace function public.save_writing_review(
  p_token uuid, p_revision integer, p_essay text, p_feedback text, p_scores numeric[]
) returns integer language plpgsql security definer set search_path = '' as $$
declare next_revision integer;
begin
  if array_ndims(p_scores) is distinct from 1 or cardinality(p_scores) <> 4
    or exists (select from unnest(p_scores) s where s < 0 or s > 9 or s * 2 <> trunc(s * 2))
    then raise exception 'Invalid scores'; end if;
  update public.writing_reviews set essay = p_essay, feedback = p_feedback,
    scores = p_scores, revision = revision + 1, updated_at = now()
    where token = p_token and expires_at > now() and revision = p_revision
    returning revision into next_revision;
  return next_revision;
end $$;

revoke execute on function public.share_writing(uuid,boolean) from public, anon;
grant execute on function public.share_writing(uuid,boolean) to authenticated;
revoke execute on function public.open_writing_review(uuid), public.save_writing_review(uuid,integer,text,text,numeric[]) from public;
grant execute on function public.open_writing_review(uuid), public.save_writing_review(uuid,integer,text,text,numeric[]) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
