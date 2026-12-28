# Finanças da casa

Controle financeiro doméstico para usar a dois (ou mais), no computador e no celular. Substitui a planilha do mês: entradas, contas fixas, cartões, compras parceladas, assinaturas e gastos do dia a dia, com tudo sincronizado em tempo real entre os aparelhos.

É um site estático (HTML, CSS e JavaScript puro, sem build) que guarda os dados no [Supabase](https://supabase.com) e pode ser publicado de graça no Netlify ou no Cloudflare Pages. Também funciona como app instalável (PWA).

**Quer só ver como é?** Baixe o repositório e abra `demo/index.html` com dois cliques (login `demo` / senha `demo`). A demonstração não usa internet nem banco: os dados ficam só no seu navegador.

![Tela do mês no computador](docs/img/tela-mes.png)

<p>
  <img src="docs/img/categorias.png" width="32%" alt="Gastos por categoria">
  <img src="docs/img/detalhar-fatura.png" width="32%" alt="Detalhar fatura do cartão">
  <img src="docs/img/parcelas.png" width="32%" alt="Parcelas em andamento">
</p>

*Imagens da versão de demonstração, com dados fictícios.*

## O que ele faz

- **Mês a mês:** entradas, contas fixas, faturas de cartão, gastos avulsos; quanto entra, quanto sai, quanto já foi pago e quanto falta.
- **Alertas:** contas vencidas e não pagas, contas que vencem nos próximos dias, categorias perto do limite.
- **Cartões:** dia de vencimento e de fechamento; a fatura informada pelo banco convive com o que foi cadastrado no app.
- **Parcelas:** compras parceladas no cartão ou em dinheiro/Pix/boleto, com quanto falta e quando terminam.
- **Assinaturas:** cobranças recorrentes no cartão, com histórico de preço (um reajuste não altera os meses anteriores).
- **Categorias com gráficos:** quanto foi para cada categoria no mês, comparação com o mês anterior e limite por categoria.
- **Detalhar fatura:** lançar o que compõe a fatura por categoria, à mão ou importando o CSV do banco (lido no próprio aparelho).
- **Busca geral** em todos os meses, **próximos meses** já comprometidos com parcelas e fixas.
- **Exportar para Excel**, **backup em arquivo** (.json) com lembrete, e **backup semanal automático** dentro do banco.
- **Tema claro e escuro**, funciona offline para consulta, instalável no celular.

## Estrutura do repositório

| Pasta | O que tem |
|---|---|
| `app/` | O app de verdade. É esta pasta que você publica. |
| `demo/` | A mesma interface com um banco falso no navegador. Abre direto no PC. |
| `supabase/` | Scripts SQL para criar o banco, o backup semanal e as permissões. |
| `docs/` | Guia de uso e guia técnico em PDF, e as imagens deste README. |
| `ferramentas/` | Fonte usada para gerar a biblioteca de Excel em `app/lib/`. |

As bibliotecas (supabase-js, Chart.js, write-excel-file) ficam dentro de `app/lib/`, servidas pelo próprio site, sem depender de CDN. As licenças delas estão em [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## Instalação (de 30 a 40 minutos)

O passo a passo completo está no [Guia técnico](docs/guia-tecnico.pdf). Resumo:

### 1. Banco (Supabase)

1. Crie uma conta em [supabase.com](https://supabase.com) e um projeto novo.
2. Em **SQL Editor**, rode os scripts da pasta `supabase/`, nesta ordem:
   - `01-estrutura.sql`: **antes de rodar**, troque os e-mails de exemplo pelos e-mails de quem vai usar o app.
   - `03-backup-semanal.sql`: backup automático todo domingo, guardando as 8 últimas cópias.
   - `05-ajustes-seguranca.sql`: remove permissões que o app não usa.
   - `04-restaurar-backup.sql` não é para rodar agora: são consultas para quando precisar restaurar.
   - (Não existe script 02: ele carregava dados pessoais e não faz parte da versão pública.)
3. Em **Authentication → Users**, crie um usuário para cada pessoa (mesmos e-mails do passo 2), com *Auto Confirm*.
4. Em **Authentication → Sign In / Providers**, desligue *Allow new users to sign up* e defina senha mínima de 10 caracteres.
5. Anote a **Project URL** (só até `.supabase.co`) e a **Publishable key** (*Project Settings → API Keys*).

> Nunca use a chave *secret* (ou *service_role*) no site. A publishable key pode ficar no navegador: quem protege os dados são as regras RLS do script 01.

### 2. Arquivos

1. Em `app/`, copie `config.exemplo.js` para `config.js` e cole a URL e a chave.
2. Em `app/_headers`, troque `SEU-PROJETO.supabase.co` pelo endereço do seu projeto (duas ocorrências: `https://` e `wss://`).

O `config.js` está no `.gitignore` e não deve ir para o GitHub.

### 3. Publicação

- **Netlify:** em [app.netlify.com](https://app.netlify.com), *Add new project → Deploy manually* e arraste a pasta `app` inteira.
- **Cloudflare Pages:** *Workers & Pages → Create → Pages → Drag and drop* e arraste a pasta `app` inteira.

Depois, no Supabase, em *Authentication → URL Configuration*, coloque o endereço publicado em *Site URL* e em *Redirect URLs* (sem curinga), para o link de "esqueci a senha" funcionar.

Ao publicar uma atualização, mude o nome do cache em `app/sw.js` (por exemplo, `financas-v6` → `financas-v7`) para os aparelhos pegarem a versão nova.

## Segurança

- Só e-mails cadastrados na tabela `membros` leem ou gravam dados (RLS em todas as operações).
- Cadastro público desligado; senha mínima de 10 caracteres.
- `_headers` com Content-Security-Policy restrita (só o próprio site e o seu Supabase), sem scripts inline, `X-Frame-Options: DENY` e outros cabeçalhos.
- Sem dependência de CDN: as bibliotecas vêm do próprio site.
- A demonstração não acessa nenhum servidor e tem `noindex`.

Encontrou um problema de segurança? Abra uma *issue* sem detalhes sensíveis pedindo um contato, em vez de publicar a falha.

## Limites dos planos gratuitos

- **Supabase:** 500 MB de banco (uma casa usa poucos MB por ano). Projetos gratuitos **pausam após 7 dias sem uso**; basta abrir o painel e reativar.
- **Netlify:** 300 créditos por mês; cada publicação gasta 15. Para a demo, prefira o Cloudflare Pages, que não cobra por publicação.

## Documentação

- [Guia de uso](docs/guia-de-uso.pdf): como usar cada tela no dia a dia.
- [Guia técnico](docs/guia-tecnico.pdf): arquitetura, banco, instalação, publicação, backup e restauração, problemas comuns.

## Licença

[MIT](LICENSE). As bibliotecas incluídas têm as próprias licenças, todas MIT, listadas em [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
