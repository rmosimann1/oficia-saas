# AGENTS.md

Guia operacional para agentes e ferramentas de IA (Codex, Lovable, Antigravity) neste repositório.

## Visão geral do projeto

- Projeto web React + TypeScript para controle formal de ofícios institucionais.
- Fluxo principal: autenticar usuário, listar ofícios, criar novo ofício com sugestão de IA opcional, visualizar detalhes, gerar PDF e (quando ativo) cancelar ofício.
- O sistema enfatiza numeração sequencial e imutabilidade lógica dos registros.
- Há área administrativa para:
- Configuração do prompt institucional da IA.
- Convite e exclusão de usuários.

## Stack e tecnologias identificadas

- Frontend:
- React 18 + TypeScript + Vite.
- React Router DOM (roteamento).
- TanStack React Query (consultas em gerenciamento de usuários).
- Tailwind CSS + shadcn/ui + Radix UI + Lucide.
- date-fns e `Intl.DateTimeFormat` para formatação de data.
- jsPDF para geração de documento.
- Backend/Data:
- Supabase (Auth, Postgres, RPC, Edge Functions).
- Tipagem gerada em `src/integrations/supabase/types.ts`.
- Edge Functions em Deno:
- `gerar-sugestao` (IA para rascunho de texto).
- `invite-user` (convite de usuário).
- `delete-user` (exclusão de usuário).
- Qualidade:
- ESLint + Vitest (cobertura atual mínima, apenas teste exemplo).

## Estrutura de pastas

- `src/main.tsx`: bootstrap React.
- `src/App.tsx`: composição global (QueryClient, toasts, rotas, AuthProvider).
- `src/pages/*`: páginas de fluxo.
- `Auth.tsx`, `UpdatePassword.tsx`, `Dashboard.tsx`, `NovoOficio.tsx`, `OficioDetalhe.tsx`, `ConfiguracoesIA.tsx`, `GerenciamentoUsuarios.tsx`.
- `src/components/*`: componentes de negócio e rotas protegidas.
- `Layout.tsx`, `OficioForm.tsx`, `OficioCard.tsx`, `ProtectedRoute.tsx`, `AdminRoute.tsx`.
- `src/components/ui/*`: biblioteca shadcn/ui local.
- `src/contexts/AuthContext.tsx`: estado de autenticação/sessão/papel.
- `src/hooks/*`: hooks utilitários (`useAuth`, `useConfiguracoesIA`, etc.).
- `src/integrations/supabase/*`: cliente Supabase e tipos do banco.
- `src/config/institucional.ts`: metadados institucionais (nome, endereço, logo).
- `supabase/migrations/*`: schema, funções SQL, RLS e políticas.
- `supabase/functions/*`: lógica server-side sensível (admin/IA).

## Fluxos principais do sistema

1. Login e sessão
- Usuário autentica em `/auth` com `supabase.auth.signInWithPassword`.
- `AuthContext` observa sessão via `onAuthStateChange` e carrega papel em `user_roles`.

2. Gate de senha inicial/recovery
- `AuthContext` marca `needsPasswordSetup` quando hash indica `invite/recovery` ou evento `PASSWORD_RECOVERY`.
- `ProtectedRoute` redireciona para `/update-password` enquanto isso não for resolvido.

3. Listagem e filtro de ofícios
- `Dashboard` consulta tabela `oficios` e aplica filtros por assunto/tema/assinatura/número/período/meio/destinatário/remetente.
- Filtro por número suporta lista (`7,12,15`) e intervalo (`1-20`).

4. Criação de ofício
- `OficioForm` pode chamar edge function `gerar-sugestao` para preencher `textoFinal`.
- Finalização chama RPC `criar_oficio` para gerar número sequencial e gravar registro.

5. Detalhe, PDF e cancelamento
- `OficioDetalhe` carrega registro por id.
- PDF é gerado client-side com jsPDF e logo externa da instituição.
- Cancelamento chama RPC `cancelar_oficio` (troca status para `cancelado`).

6. Administração
- `AdminRoute` restringe acesso por papel `admin`.
- `ConfiguracoesIA` lê/atualiza `configuracoes_ia`.
- `GerenciamentoUsuarios` lista perfis e papéis; convite via `invite-user`; exclusão via `delete-user`.

## Padrões de UI e componentes

- Padrão visual institucional centralizado em `src/index.css`:
- Classes utilitárias locais como `card-formal`, `btn-institucional`, `numero-oficio`, `badge-imutavel`.
- Paleta HSL por CSS variables (`--primary`, `--institucional`, etc.).
- Componentes de página usam `Layout` para header/nav/footer padrão.
- Navegação principal é condicional por papel (admin vê menus de configuração e usuários).
- Uso de toasts para feedback de sucesso/erro em quase todos os fluxos assíncronos.

## Padrões de dados / serviços / integração

- Front chama Supabase por três caminhos:
- Tabelas (`from(...).select/update/insert`).
- RPC SQL (`rpc("criar_oficio")`, `rpc("cancelar_oficio")`).
- Edge Functions (`functions.invoke(...)`).
- `src/integrations/supabase/client.ts` é ponto único do cliente no frontend.
- Tipos do banco estão acoplados ao estado atual das migrations em `types.ts`.
- Convenção de nomes:
- Páginas/Componentes React: `PascalCase`.
- Hooks: `useX`.
- Campos de banco e parâmetros RPC: `snake_case` com prefixo `p_` em SQL.
- Rotas em minúsculo (`/novo`, `/oficio/:id`, `/configuracoes/...`).

## Autenticação e autorização

- Auth principal via Supabase Auth com sessão persistida em `localStorage`.
- Papel de acesso em `public.user_roles` (`admin` | `user`).
- Função SQL `has_role` usada em políticas e verificações admin.
- Guardas de frontend:
- `ProtectedRoute`: exige sessão e checa fluxo de definição de senha.
- `AdminRoute`: exige `isAdmin`.
- Controle real deve permanecer no backend:
- RLS + políticas em tabelas.
- Validação de admin nas edge functions com token do usuário.
- Uso de `SUPABASE_SERVICE_ROLE_KEY` nas funções administrativas.

## Áreas sensíveis que exigem cautela

- Numeração/imutabilidade de ofícios:
- Tabela `oficios`, função `get_next_oficio_number`, RPC `criar_oficio`, restrições e políticas de update/delete.
- Cancelamento:
- RPC `cancelar_oficio` e qualquer lógica que altere status.
- Papéis e permissões:
- `user_roles`, função `has_role`, `AdminRoute`, policies de admin.
- Gestão de usuários:
- Edge functions `invite-user` e `delete-user` (uso de service role, prevenção de autoexclusão, preservação de ofícios).
- Prompt institucional e IA:
- Tabela `configuracoes_ia`, função `gerar-sugestao`, segredo `LOVABLE_API_KEY`.
- Configuração e segredos:
- `.env`, `supabase/config.toml`, políticas RLS e variáveis de ambiente.

## Regras para futuros agentes

- Faça mudanças pequenas, pontuais e reversíveis.
- Preserve os padrões existentes antes de introduzir novos.
- Evite alterações amplas sem solicitação explícita e contexto de impacto.
- Não altere autenticação, permissões, billing, integrações críticas, variáveis sensíveis ou políticas RLS sem instrução explícita.
- Não quebrar contratos existentes de RPC/edge functions sem plano de migração compatível.
- Ao identificar incerteza, documente claramente em vez de assumir.
- Sempre ler a estrutura atual (rotas, migrations, integrações) antes de propor mudança.
- Explique impacto técnico e de negócio antes de mudanças estruturais.
- Prefira orientação/documentação antes de refatorações grandes.
- Quando aplicável, também ofereça prompt claro para Lovable em vez de alterar código diretamente.

## Como propor mudanças com segurança

1. Mapear arquivos diretamente afetados (UI, hook, RPC, migration, função).
2. Validar impacto em auth/RLS/roles e em numeração de ofícios.
3. Definir menor mudança possível para atingir o objetivo.
4. Se envolver banco:
- Propor migration incremental e compatível com dados existentes.
- Explicar rollback.
5. Se envolver edge function:
- Revisar autenticação do chamador, validação de entrada e uso de segredos.
6. Descrever testes mínimos (manual e/ou automatizado) antes de concluir.

## O que fazer antes de alterar algo

- Ler `src/App.tsx` e confirmar rota/guarda relacionada.
- Ler `src/contexts/AuthContext.tsx` se a mudança tocar sessão/papel/password setup.
- Ler `src/integrations/supabase/types.ts` e migrations relacionadas se tocar dados.
- Verificar se existe RPC/edge function já cobrindo a necessidade antes de criar outra.
- Conferir padrões visuais em `src/index.css` antes de criar novos estilos.

## O que não alterar sem instrução explícita

- Regras de numeração sequencial e função `criar_oficio`.
- Políticas RLS e função `has_role`.
- Fluxo de convite/exclusão de usuários e uso de service role.
- Configuração de autenticação e redirecionamentos de `ProtectedRoute`/`AdminRoute`.
- Contratos de payload/retorno de edge functions já consumidas no frontend.
- Segredos e chaves em ambiente/Supabase.

## Incertezas e observações encontradas na análise

- Há sinais de evolução de modelo de dados: migrations antigas renomeiam `assunto -> tema` e migrations posteriores reintroduzem `assunto`. O frontend atual usa ambos os campos no fluxo de criação/listagem.
- `supabase/config.toml` está com `verify_jwt = false` para funções, enquanto o código das funções implementa verificação manual de token; manter cautela para não presumir que o runtime já bloqueia chamadas sem JWT.
- Alguns arquivos de UI mostram texto com caracteres corrompidos no terminal (possível questão de encoding local). Antes de alterações textuais em massa, confirmar codificação efetiva dos arquivos.
- `src/App.css` parece remanescente do template padrão e pode não refletir o estilo real em produção.

## Prompt base (quando optar por orientar Lovable em vez de editar)

Use este formato ao sugerir mudanças via prompt:

"Analise os arquivos X, Y e Z deste projeto e implemente apenas [mudança pontual].  
Restrições: não alterar autenticação, roles, RLS, RPC de numeração e edge functions administrativas.  
Preserve padrão visual existente (`card-formal`, `btn-institucional`, tokens CSS).  
Mostre diff por arquivo e riscos antes de aplicar mudanças estruturais."

## Atualizações recentes (março/2026)

### Integração de IA (gerar-sugestao)

- A edge function `gerar-sugestao` foi migrada do gateway da Lovable para OpenRouter.
- Endpoint atual: `https://openrouter.ai/api/v1/chat/completions`.
- Contrato de resposta para o frontend foi mantido: `{ sugestao }`.
- O frontend não precisa de alteração para consumir a sugestão.

### Secrets necessários no Supabase (Edge Functions)

Configurar em `Supabase Dashboard -> Edge Functions -> Secrets` (ou via CLI):

- `OPENROUTER_API_KEY` (obrigatório para `gerar-sugestao`)
- `OPENROUTER_MODEL` (opcional, recomendado; ex.: `google/gemini-3-flash-preview`)
- `OPENROUTER_SITE_URL` (opcional; ex.: URL da Vercel)
- `OPENROUTER_APP_NAME` (opcional; ex.: `Formal Flow Oficios`)

Observações:

- Sem `OPENROUTER_API_KEY`, a geração de sugestão falha.
- O modelo pode ser trocado sem mexer no código, apenas alterando `OPENROUTER_MODEL`.

### Estado atual de verify_jwt nas funções

Em `supabase/config.toml`, atualmente:

- `gerar-sugestao`: `verify_jwt = false`
- `invite-user`: `verify_jwt = false`
- `delete-user`: `verify_jwt = false`

Justificativa operacional atual:

- No ambiente atual, com `verify_jwt = true`, houve `401` no gateway antes da execução da função.
- As três funções mantêm validação manual de autenticação/autorização no código (incluindo checagem de admin onde aplicável).
- Se o comportamento do gateway mudar no futuro, reavaliar retorno para `verify_jwt = true`.

### Deploy operacional (resumo)

Para atualizar `gerar-sugestao`:

1. Ajustar secrets no Supabase.
2. Deploy da função:
- `npx supabase functions deploy gerar-sugestao`
3. Testar no app: `Novo Ofício -> Sugestão IA`.

## Multi-tenant (implementado em março/2026)

### Estado atual

- O projeto já possui base multi-tenant funcional no banco (mesma database, múltiplas organizações).
- O frontend já possui contexto de organização no `AuthContext` e seletor de organização no `Layout`.
- O isolamento de dados por organização está ativo para:
- `oficios`
- `configuracoes_ia`
- A numeração de ofícios agora é por `organization_id + ano`.

### Migrations aplicadas para multi-tenant

- `20260310143000_multitenant_foundation.sql`
- `20260310152000_fix_create_organization_ambiguity.sql`
- `20260310162000_phase2_org_isolation.sql`
- `20260310170000_phase3_org_numbering_and_rpc.sql`

### Tabelas novas (multi-tenant)

- `public.organizations`
- `public.organization_members`
- `public.org_oficio_counters`

### Colunas novas

- `public.profiles.current_organization_id`
- `public.oficios.organization_id`
- `public.configuracoes_ia.organization_id`

### Funções novas/revisadas

- `public.has_org_role(_user_id, _organization_id, _role)`
- `public.get_user_current_org_id(_user_id default auth.uid())`
- `public.create_organization(...)`
- `public.add_member_to_organization(...)`
- `public.set_org_next_oficio_number(...)`
- `public.set_current_organization(...)`
- `public.get_next_oficio_number(p_organization_id, p_ano)` (assinatura revisada)
- `public.criar_oficio(...)` (usa organização atual)
- `public.cancelar_oficio(p_id)` (valida organização atual)

## Playbook operacional (SaaS multi-tenant)

### 1) Criar nova organização

No SQL Editor, executar na ordem:

1. Buscar `user_id` do dono/admin inicial:
- `select id, email from auth.users where email = 'EMAIL_DO_ADMIN';`

2. Criar organização:
- `select * from public.create_organization('NOME_ORG', 'slug-org', 'UUID_OWNER'::uuid, 'trial', 3, 14);`

3. Validar:
- `select id, name, slug, plan, status, trial_oficio_limit, trial_ends_at from public.organizations where slug = 'slug-org';`

### 2) Adicionar (ou promover) admin na organização

No SQL Editor:

1. Garantir que o usuário existe:
- `select id, email from auth.users where email = 'EMAIL_ADMIN';`

2. Vincular como admin:
- `select public.add_member_to_organization('UUID_ORG'::uuid, 'UUID_USER'::uuid, 'admin');`

3. Confirmar vínculo:
- `select om.organization_id, om.user_id, om.role from public.organization_members om where om.organization_id = 'UUID_ORG'::uuid and om.user_id = 'UUID_USER'::uuid;`

### 3) Definir número inicial por ano (ex.: iniciar em 1)

No SQL Editor:

- `select public.set_org_next_oficio_number('UUID_ORG'::uuid, 2026, 1);`
- `select * from public.org_oficio_counters where organization_id = 'UUID_ORG'::uuid and ano = 2026;`

### 4) Excluir organização (procedimento seguro)

Importante:

- Com o estado atual do schema, `oficios` referencia `organizations` com `ON DELETE RESTRICT`.
- Portanto, uma organização com ofícios não poderá ser excluída sem tratar esses registros antes.
- Em produção, preferir desativar (`status = 'canceled'`) em vez de excluir.

Procedimento recomendado:

1. Verificar se há ofícios:
- `select count(*) from public.oficios where organization_id = 'UUID_ORG'::uuid;`

2. Se count > 0:
- Não excluir.
- Aplicar soft-offboarding:
`update public.organizations set status = 'canceled' where id = 'UUID_ORG'::uuid;`

3. Se count = 0 e exclusão for necessária:
- `delete from public.organizations where id = 'UUID_ORG'::uuid;`

4. Confirmar:
- `select id, slug from public.organizations where id = 'UUID_ORG'::uuid;`

### 5) Trocar organização atual de um usuário (suporte)

Via app:

- Usar seletor de organização no header (quando usuário pertence a 2+ organizações).

Via SQL Editor (suporte/manual):

- `update public.profiles set current_organization_id = 'UUID_ORG'::uuid where user_id = 'UUID_USER'::uuid;`

## Regras para operação multi-tenant

- Nunca executar `delete` direto em organização com ofícios ativos.
- Sempre validar `organization_members` e `profiles.current_organization_id` após onboarding.
- Sempre definir contador inicial do ano antes de liberar operação para cliente novo.
- Em incidentes, preferir rollback via tag/branch e não hotfix direto na `main`.
## Hotfix pós-go-live (11/03/2026)

### Problema identificado

- Admin com acesso a múltiplas organizações convidava usuário em uma organização, mas o usuário acabava operando na `default`.
- Remoção de usuário estava global (apagava `auth.users` diretamente), causando efeito colateral entre organizações.
- Tela de gerenciamento de usuários listava usuários globais, não membros da organização atual.

### Correções aplicadas

- `supabase/functions/invite-user/index.ts`
- Convite agora valida admin da organização atual (`has_org_role` + `get_user_current_org_id`).
- Usuário convidado (novo ou já existente) é vinculado em `organization_members` da organização atual.
- `profiles.current_organization_id` só é definido quando estiver `NULL` (não força troca indevida para usuários já ativos em outra org).

- `supabase/functions/delete-user/index.ts`
- Remoção agora é por organização atual (remove vínculo em `organization_members`).
- Só exclui globalmente (`auth.users`) se o usuário não tiver vínculo em nenhuma outra organização.
- Impede remover o único admin da organização.

- `src/pages/GerenciamentoUsuarios.tsx`
- Lista usuários apenas da organização atual.
- Mensagens de UI ajustadas para "remover da organização".

- `supabase/migrations/20260311113000_disable_default_org_auto_membership.sql`
- Remove trigger `on_auth_user_created_default_org_member` para impedir auto-vínculo de todo usuário novo na `default`.

### Deploy operacional deste hotfix

1. Push do código na `main`.
2. Aplicar migration:
- `npx supabase db push`
3. Deploy das edge functions:
- `npx supabase functions deploy invite-user`
- `npx supabase functions deploy delete-user`
4. Teste de regressão mínimo:
- Convidar usuário na organização A e confirmar que ele entra na A.
- Verificar que ele não aparece automaticamente em outra organização.
- Remover usuário da A e confirmar que não afeta vínculo em outras organizações.
## Atualização de domínio (março/2026)

- Domínio principal de produção: `https://oficia.ia.br`
- Subdomínio de cliente configurado: `https://acaert.oficia.ia.br`

### Supabase Auth (estado atual esperado)

- `Site URL`: `https://oficia.ia.br`
- Redirects permitidos incluem:
- `https://oficia.ia.br/*`
- `https://acaert.oficia.ia.br/*`
- `http://localhost:8080/*` (desenvolvimento local)

### DNS / Vercel

- Produção atende em `oficia.ia.br`
- `www.oficia.ia.br` pode redirecionar para domínio primário na Vercel
- Subdomínios de clientes exigem configuração em Cloudflare + Vercel (não apenas no Supabase)

### Secrets relacionados ao domínio

- `INVITE_REDIRECT_URL` deve apontar para `https://oficia.ia.br/update-password` (ou subdomínio do tenant quando aplicável)
- `OPENROUTER_SITE_URL` deve usar `https://oficia.ia.br`
### Regras de acesso por papel (estado atual)

- Usuario user pode visualizar todos os oficios da sua organizacao atual.
- Usuario user nao pode visualizar oficios de outras organizacoes.
- Usuario user so pode cancelar oficio criado por ele mesmo.
- Usuario admin pode visualizar todos os oficios da organizacao atual.
- Usuario admin pode cancelar qualquer oficio da organizacao atual.
- Nenhum papel de aplicacao (admin/user) deve ultrapassar o isolamento entre organizacoes definido por RLS.

## Atualizações recentes (abril/2026)

### Fluxo de status de ofício (Etapa 1)

- Migration aplicada: `supabase/migrations/20260415110000_status_workflow_em_elaboracao_aprovado.sql`.
- Status ativos no domínio de ofícios:
- `em_elaboracao`
- `aprovado`
- `cancelado`
- Regra de negócio:
- Ao gerar ofício, ele recebe numeração sequencial/imutável e entra em `em_elaboracao`.
- Em `em_elaboracao`, pode ser editado pelo criador e por admin, com campos específicos de edição.
- Ao aprovar, passa para `aprovado`, torna-se não editável e a data considerada passa a ser a data/hora da aprovação.
- Ofícios em `em_elaboracao` e `aprovado` podem ser cancelados conforme regra de papel.
- Não há exclusão de ofício.

### Ajustes de UI e mensagens do novo fluxo

- Botão na criação alterado de "Finalizar Ofício" para "Gerar Ofício".
- Tela de detalhes passa a refletir `em_elaboracao` no cabeçalho e expõe ação de aprovar quando aplicável.
- Listagens sinalizam status com cores:
- amarelo para `em_elaboracao`
- verde para `aprovado`
- vermelho para `cancelado`
- Texto de sucesso pós-geração recebeu destaque visual para "em elaboração" no mesmo padrão de badge amarelo da listagem.

### Pré-visualização de PDF antes da geração (Etapa 2)

- Implementado em `src/components/OficioForm.tsx`.
- Na tela `/novo`, ao lado de "Sugestão IA", existe botão "Visualizar PDF".
- A prévia renderiza o PDF em memória e exibe em modal (sem download obrigatório), preservando layout equivalente ao PDF final.
- Como o ofício ainda não foi gerado, a identificação no cabeçalho da prévia usa marcador de prévia (sem consumir numeração oficial).

### Ajustes ACAERT já incorporados no PDF

- Cabeçalho e rodapé em todas as páginas conforme padrão ACAERT.
- Remetente não é exibido no PDF.
- Linha de assunto em negrito, texto justificado, Arial 12, espaçamento 1,25.
- Data sem hora no PDF.
- Endereço do rodapé corrigido para número `906` e grafia `1º andar`.
- Campo "Assinatura" incluído no fluxo; no PDF exibe apenas o conteúdo (sem rótulo fixo e sem saudação inserida automaticamente).

### Mudanças de domínio recentes no formulário

- "Meio de Envio":
- "Protocolo" renomeado para "Portal".
- Adicionada opção "Whatsapp".