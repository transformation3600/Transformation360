-- ============================================================================
-- TRANSFORMATION 360 — 0010 : niveau quotidien sans montant cible
-- Le montant de base 0 représente le niveau « Libre » ; les dépôts quotidiens
-- restent saisis et évalués à leur montant réel.
-- ============================================================================

create or replace function public.t360_level_ok(p_frequency public.challenge_frequency, p_base int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_frequency
    when 'daily' then p_base in (0, 25, 50, 100)
    when 'weekly' then p_base in (100, 250, 500, 1000, 1500)
    when 'monthly' then p_base in (5000, 10000, 15000, 20000)
  end;
$$;

alter table public.savings_entries
  drop constraint savings_entries_expected_amount_check,
  drop constraint savings_amount_matches_answer,
  add constraint savings_entries_expected_amount_nonnegative check (expected_amount >= 0),
  add constraint savings_entries_base_amount_nonnegative check (base_amount >= 0),
  add constraint savings_amount_matches_answer check (
    (answer = 'yes' and expected_amount > 0 and amount = expected_amount)
    or (answer = 'free' and amount > 0)
    or (answer = 'no' and amount = 0)
  );

create or replace function public.mark_savings(
  p_frequency public.challenge_frequency,
  p_index int,
  p_answer public.savings_answer,
  p_amount int default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_participant();
  v_today date := private.today_wat();
  v_count int := private.period_count(p_frequency);
  v_end date;
  v_base int;
  v_expected int;
  v_amount int;
  v_limit date;
begin
  if p_index is null or p_index < 1 or p_index > v_count then
    raise exception 'PERIOD_INVALID';
  end if;
  v_end := private.period_end(p_frequency, p_index);

  if private.period_start(p_frequency, p_index) > v_today then
    raise exception 'PERIOD_NOT_STARTED';
  end if;

  v_limit := case
    when p_index < v_count then private.period_end(p_frequency, p_index + 1)
    else v_end + 7
  end;
  if v_today > v_limit then
    raise exception 'PERIOD_LOCKED';
  end if;

  select e.base_amount into v_base
  from (
    select en.frequency, en.base_amount, en.effective_from,
           lead(en.effective_from) over (order by en.effective_from, en.created_at) as next_from
    from public.challenge_enrollments en
    where en.user_id = v_uid
  ) e
  where e.frequency = p_frequency
    and v_end >= e.effective_from
    and (e.next_from is null or v_end < e.next_from)
  order by e.effective_from desc
  limit 1;

  if v_base is null then
    raise exception 'NO_LEVEL_FOR_PERIOD';
  end if;
  if v_base = 0 and p_answer = 'yes' then
    raise exception 'LEVEL_INVALID';
  end if;

  v_expected := v_base * p_index;
  v_amount := case p_answer
    when 'yes' then v_expected
    when 'no' then 0
    else p_amount
  end;
  if p_answer = 'free' and (v_amount is null or v_amount <= 0 or v_amount > 100000000) then
    raise exception 'AMOUNT_INVALID';
  end if;

  insert into public.savings_entries as s
    (user_id, frequency, period_index, answer, amount, expected_amount, base_amount)
  values (v_uid, p_frequency, p_index, p_answer, v_amount, v_expected, v_base)
  on conflict (user_id, frequency, period_index) do update
    set answer = excluded.answer,
        amount = excluded.amount,
        expected_amount = excluded.expected_amount,
        base_amount = excluded.base_amount,
        marked_at = now();
end;
$$;
