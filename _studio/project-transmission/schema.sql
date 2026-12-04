-- Applied to the hosted database as project_transmission_initial.
-- No customer data or credentials belong in this repository.
create schema if not exists takecut_private;
revoke all on schema takecut_private from public, anon, authenticated;
grant usage on schema takecut_private to authenticated;

create table takecut_private.administrators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table takecut_private.administrators enable row level security;
revoke all on takecut_private.administrators from public, anon, authenticated;

-- A live session and a verified owner identity are required, not user metadata.
create function takecut_private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from takecut_private.administrators a
    join auth.users u on u.id = a.user_id
    join auth.sessions s on s.user_id = u.id
    where a.user_id = auth.uid()
      and lower(u.email) = 'takecutedit@gmail.com'
      and u.email_confirmed_at is not null
      and s.id::text = (auth.jwt() ->> 'session_id')
      and (s.not_after is null or s.not_after > now())
  );
$$;
revoke all on function takecut_private.is_owner() from public, anon;
grant execute on function takecut_private.is_owner() to authenticated;

create table public.project_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  email text not null check (length(email) between 3 and 254),
  name text not null check (length(btrim(name)) between 1 and 150),
  whatsapp text not null check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  instagram_or_website text check (length(instagram_or_website) <= 500),
  business_type text not null check (business_type in ('Empresa','Infoprodutor','Negócio local','Criador de conteúdo','Outro')),
  business_type_other text check (length(business_type_other) <= 500),
  video_objective text not null check (video_objective in ('Vender produto/serviço','Anúncios (tráfego pago)','Conteúdo para redes sociais','Fortalecer marca','Outro')),
  video_objective_other text check (length(video_objective_other) <= 500),
  recorded_material text not null check (recorded_material in ('Sim, já tenho tudo','Tenho parcialmente','Não tenho nada')),
  video_idea text not null check (length(btrim(video_idea)) between 1 and 10000),
  estimated_budget text check (estimated_budget in ('Até R$300','R$300 - R$800','R$800 - R$2.000','Acima de R$2.000')),
  deadline text not null check (deadline in ('Urgente (até 3 dias)','Essa semana','Sem pressa')),
  status text not null default 'Novo' check (status in ('Novo','Em análise','Contato realizado','Em negociação','Orçamento enviado','Fechado','Perdido')),
  admin_notes text check (length(admin_notes) <= 10000),
  source_page text check (length(source_page) <= 200),
  cta_location text check (length(cta_location) <= 60),
  submission_token uuid not null unique,
  payload_hash text not null,
  check (business_type <> 'Outro' or length(btrim(business_type_other)) > 0 and business_type_other is not null),
  check (video_objective <> 'Outro' or length(btrim(video_objective_other)) > 0 and video_objective_other is not null)
);
create index project_requests_created_idx on public.project_requests(created_at desc);
create index project_requests_status_idx on public.project_requests(status);
create index project_requests_budget_idx on public.project_requests(estimated_budget);
alter table public.project_requests enable row level security;
alter table public.project_requests force row level security;
revoke all on public.project_requests from public, anon, authenticated;
grant select (id,created_at,updated_at,email,name,whatsapp,instagram_or_website,business_type,business_type_other,video_objective,video_objective_other,recorded_material,video_idea,estimated_budget,deadline,status,admin_notes,source_page,cta_location) on public.project_requests to authenticated;
grant update (status,admin_notes) on public.project_requests to authenticated;
grant delete on public.project_requests to authenticated;
grant all on public.project_requests to service_role;
create policy owner_read on public.project_requests for select to authenticated
  using ((select takecut_private.is_owner()) and created_at > now() - interval '30 days');
create policy owner_update on public.project_requests for update to authenticated
  using ((select takecut_private.is_owner()) and created_at > now() - interval '30 days')
  with check ((select takecut_private.is_owner()) and created_at > now() - interval '30 days');
create policy owner_delete on public.project_requests for delete to authenticated
  using ((select takecut_private.is_owner()));
create function takecut_private.stamp_request() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
revoke all on function takecut_private.stamp_request() from public, anon, authenticated;
create trigger stamp_request before update on public.project_requests
for each row execute function takecut_private.stamp_request();

-- Only hashes of rate-limit subjects, never raw IPs. The server chooses limits.
create table public.request_rate_limits (
  subject_hash text primary key,
  window_start timestamptz not null default now(),
  attempts integer not null default 1
);
alter table public.request_rate_limits enable row level security;
revoke all on public.request_rate_limits from public, anon, authenticated;
grant all on public.request_rate_limits to service_role;
create function public.consume_request_limit(subject text, max_attempts integer, window_seconds integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  insert into public.request_rate_limits as r(subject_hash) values (subject)
  on conflict (subject_hash) do update set
    attempts = case when r.window_start < now() - make_interval(secs => window_seconds) then 1 else r.attempts + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => window_seconds) then now() else r.window_start end
  returning attempts into n;
  return n <= max_attempts;
end;
$$;
revoke all on function public.consume_request_limit(text,integer,integer) from public, anon, authenticated;
grant execute on function public.consume_request_limit(text,integer,integer) to service_role;

create extension if not exists pg_cron;
select cron.schedule('takecut-retention-30-days', '*/15 * * * *',
  $job$delete from public.project_requests where created_at <= now() - interval '30 days';
  delete from public.request_rate_limits where window_start < now() - interval '1 day';
  delete from cron.job_run_details where end_time < now() - interval '7 days';$job$);
