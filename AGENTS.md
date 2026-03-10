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
- `Dashboard` consulta tabela `oficios` e aplica filtros por assunto/tema/número/período/meio/destinatário/remetente.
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
