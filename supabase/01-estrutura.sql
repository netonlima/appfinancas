-- =====================================================================
-- Finanças da casa: estrutura do banco
-- Cole tudo no SQL Editor do Supabase e clique em Run.
-- ANTES, troque os dois e-mails no passo 2 pelos de vocês.
-- =====================================================================

-- 1) Tabelas ----------------------------------------------------------
create table if not exists public.membros (
  email text primary key
);

create table if not exists public.registros (
  colecao       text        not null,
  id            text        not null,
  dados         jsonb       not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  primary key (colecao, id)
);

alter table public.membros   enable row level security;
alter table public.registros enable row level security;

-- Função que diz se quem está logado está na lista de membros
create or replace function public.eh_membro()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.membros m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.eh_membro() from public;
revoke all on function public.eh_membro() from anon;
grant execute on function public.eh_membro() to authenticated;

-- Regras de acesso: só membros logados leem e alteram
drop policy if exists "membros leem"    on public.registros;
drop policy if exists "membros criam"   on public.registros;
drop policy if exists "membros alteram" on public.registros;
drop policy if exists "membros apagam"  on public.registros;

create policy "membros leem"    on public.registros for select to authenticated using (public.eh_membro());
create policy "membros criam"   on public.registros for insert to authenticated with check (public.eh_membro());
create policy "membros alteram" on public.registros for update to authenticated using (public.eh_membro()) with check (public.eh_membro());
create policy "membros apagam"  on public.registros for delete to authenticated using (public.eh_membro());

revoke all on public.registros from anon;
revoke all on public.membros   from anon, authenticated;
grant select, insert, update, delete on public.registros to authenticated;

-- 2) Quem pode acessar: TROQUE pelos e-mails de vocês ------------------
insert into public.membros (email) values
  ('SEU_EMAIL@exemplo.com'),
  ('EMAIL_DA_SEGUNDA_PESSOA@exemplo.com')
on conflict do nothing;

-- 3) Atualização em tempo real entre os aparelhos ----------------------
do $$
begin
  alter publication supabase_realtime add table public.registros;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
