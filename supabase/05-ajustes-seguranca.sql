-- =====================================================================
-- Finanças da casa: ajustes de segurança do banco (dezembro de 2026)
-- Cole tudo no SQL Editor e clique em Run. Pode rodar de novo sem problema.
--
-- O que faz:
--   Remove permissões que o Supabase concede por padrão e que o app não usa:
--   TRUNCATE (esvaziar a tabela sem passar pelas regras de acesso),
--   REFERENCES e TRIGGER. O app continua lendo e gravando normalmente.
-- =====================================================================

revoke truncate, references, trigger on public.registros        from anon, authenticated;
revoke truncate, references, trigger on public.membros          from anon, authenticated;
revoke truncate, references, trigger on public.registros_backup from anon, authenticated;

-- Garante, de novo, que só usuários logados executam eh_membro()
-- e que ninguém de fora executa fazer_backup().
revoke all on function public.eh_membro()    from public, anon;
grant execute on function public.eh_membro() to authenticated;
revoke all on function public.fazer_backup() from public, anon, authenticated;


-- CONFERÊNCIA 1: permissões nas tabelas -----------------------------------
-- Esperado: registros -> authenticated com SELECT, INSERT, UPDATE, DELETE;
--           nenhuma linha para anon; nenhuma para membros e registros_backup.
select table_name as tabela, grantee as papel,
       string_agg(privilege_type, ', ' order by privilege_type) as permissoes
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('registros', 'membros', 'registros_backup')
  and grantee in ('anon', 'authenticated')
group by table_name, grantee
order by table_name, grantee;
