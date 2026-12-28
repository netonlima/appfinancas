-- =====================================================================
-- Finanças da casa: como consultar e restaurar os backups automáticos
-- NÃO rode este arquivo inteiro de uma vez. Rode um bloco por vez,
-- selecionando o trecho no SQL Editor e clicando em Run.
-- =====================================================================


-- A) VER AS CÓPIAS EXISTENTES ---------------------------------------------
select copia_em, count(*) as lancamentos
from public.registros_backup
group by copia_em
order by copia_em desc;


-- B) VER SE O AGENDAMENTO ESTÁ RODANDO --------------------------------------
select status, start_time, return_message
from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'financas-backup-semanal')
order by start_time desc
limit 10;


-- C) RECUPERAR UM ÚNICO LANÇAMENTO APAGADO OU ALTERADO ----------------------
-- 1. Encontre o lançamento pelo nome (troque Energia pelo que procura):
select copia_em, colecao, id, dados
from public.registros_backup
where dados->>'nome' ilike '%Energia%'
order by copia_em desc;

-- 2. Copie a data (copia_em), a colecao e o id da linha certa e rode:
-- insert into public.registros (colecao, id, dados, atualizado_em)
-- select colecao, id, dados, now() from public.registros_backup
-- where copia_em = 'COLE_A_DATA_AQUI' and colecao = 'COLE_A_COLECAO' and id = 'COLE_O_ID'
-- on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();


-- D) VOLTAR TUDO PARA UMA CÓPIA (use só em último caso) ---------------------
-- Antes, guarda o estado atual numa tabela à parte (registros_antes_restauracao),
-- para poder desfazer. Troque COLE_A_DATA_AQUI pela data da cópia escolhida no
-- bloco A (copie exatamente como aparece) e tire os "--" do começo das linhas.
--
-- begin;
--   drop table if exists public.registros_antes_restauracao;
--   create table public.registros_antes_restauracao as select * from public.registros;
--   alter table public.registros_antes_restauracao enable row level security;
--   delete from public.registros;
--   insert into public.registros (colecao, id, dados, atualizado_em)
--   select colecao, id, dados, coalesce(atualizado_em, now())
--   from public.registros_backup
--   where copia_em = 'COLE_A_DATA_AQUI';
-- commit;


-- E) DESLIGAR O BACKUP AUTOMÁTICO (se um dia quiser) ------------------------
-- select cron.unschedule('financas-backup-semanal');
