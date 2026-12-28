-- =====================================================================
-- Finanças da casa: backup automático semanal (dentro do Supabase)
-- Cole tudo no SQL Editor e clique em Run. Rodar de novo não duplica nada.
--
-- O que faz:
--   * Todo domingo às 3h (horário de Brasília) copia todos os lançamentos
--     para a tabela registros_backup, marcando a data da cópia.
--   * Guarda as 8 cópias mais recentes (uns 2 meses) e apaga as antigas.
--   * A tabela de cópias não pode ser lida nem alterada pelo app nem pela
--     internet: só por você, aqui no painel do Supabase.
-- Espaço usado: menos de 1 MB com o volume atual de dados.
-- =====================================================================

-- 1) Tabela das cópias ---------------------------------------------------
create table if not exists public.registros_backup (
  copia_em      timestamptz not null,
  colecao       text        not null,
  id            text        not null,
  dados         jsonb       not null,
  atualizado_em timestamptz,
  primary key (copia_em, colecao, id)
);

-- Sem nenhuma regra de acesso: o app e a internet não enxergam esta tabela
alter table public.registros_backup enable row level security;
revoke all on public.registros_backup from anon, authenticated;

-- 2) Função que faz a cópia ----------------------------------------------
create or replace function public.fazer_backup()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  agora timestamptz := now();
begin
  insert into registros_backup (copia_em, colecao, id, dados, atualizado_em)
  select agora, colecao, id, dados, atualizado_em from registros;

  -- mantém só as 8 cópias mais recentes
  delete from registros_backup
  where copia_em < (
    select min(c) from (
      select distinct copia_em as c from registros_backup order by c desc limit 8
    ) as recentes
  );
end;
$$;

revoke all on function public.fazer_backup() from public;
revoke all on function public.fazer_backup() from anon, authenticated;

-- 3) Agendamento semanal -------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;

-- domingo, 06:00 UTC = 03:00 em Brasília (se já existir, é atualizado)
select cron.schedule('financas-backup-semanal', '0 6 * * 0', $$select public.fazer_backup()$$);

-- 4) Primeira cópia agora, para já começar protegido ----------------------
select public.fazer_backup();

-- 5) Conferir: deve aparecer uma linha com a data de hoje -----------------
select copia_em, count(*) as lancamentos
from public.registros_backup
group by copia_em
order by copia_em desc;
