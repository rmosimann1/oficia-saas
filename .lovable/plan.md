

## Plano: Controle de Permissões e Níveis de Usuário

### Nota importante sobre segurança

Por questões de segurança (prevenção de escalação de privilégios), os roles serão armazenados em uma tabela separada `user_roles` em vez de na tabela `profiles`, seguindo as melhores práticas do sistema. A API no frontend (`useAuth`) retornará `role` de forma transparente, como solicitado.

---

### 1. Banco de Dados (Migration)

- Criar enum `app_role` com valores `'admin'` e `'user'`
- Criar tabela `user_roles` (`id`, `user_id` referenciando `auth.users`, `role app_role`, unique constraint em `user_id + role`)
- Habilitar RLS na `user_roles`
- Criar função `has_role(uuid, app_role)` com `SECURITY DEFINER` para consultas sem recursão
- Criar políticas RLS: admins podem ler todos os roles; usuários autenticados podem ler o próprio
- Criar trigger para atribuir `role = 'user'` automaticamente a novos usuários
- Inserir os dois usuários existentes com role `'user'`, e configurar `rmosimann1@gmail.com` como `'admin'`

### 2. Hook `useAuth` — Carregar role

- Após obter sessão, consultar `user_roles` para buscar o role do usuário logado
- Expor `role: 'admin' | 'user' | null` no retorno do hook
- API: `const { user, role, isAdmin, loading, signOut } = useAuth()`

### 3. Componente `AdminRoute`

- Criar componente wrapper similar ao `ProtectedRoute`, mas que verifica `role === 'admin'`
- Se não-admin: redirecionar para `/` com toast de acesso negado

### 4. Rotas protegidas por admin

- Envolver `/configuracoes/ia` com `AdminRoute`
- Envolver nova rota `/configuracoes/usuarios` com `AdminRoute`

### 5. Navegação condicional (`Layout.tsx`)

- Mostrar link "Configurações" e "Usuários" apenas quando `role === 'admin'`
- Links de Ofícios e Novo Ofício permanecem visíveis para todos

### 6. Página de Gerenciamento de Usuários

- Nova página `/configuracoes/usuarios` (somente admin)
- Listar todos os perfis com email e role
- Botão "Convidar Usuário" que gera link de convite via edge function (usando `auth.admin.inviteUserByEmail` com service role key)

### 7. Edge Function de Convite

- Criar `supabase/functions/invite-user/index.ts`
- Receber `{ email }` no body
- Verificar se o chamador é admin (via `has_role`)
- Usar `supabase.auth.admin.inviteUserByEmail(email)` com service role key
- Retornar sucesso/erro

### 8. Remover cadastro público

- Na tela `Auth.tsx`, remover o botão "Não tem conta? Cadastre-se" e o fluxo de signup público, já que agora novos usuários entram apenas por convite

### Arquivos afetados

| Ação | Arquivo |
|------|---------|
| Criar | `supabase/migrations/xxx_user_roles.sql` |
| Criar | `src/components/AdminRoute.tsx` |
| Criar | `src/pages/GerenciamentoUsuarios.tsx` |
| Criar | `supabase/functions/invite-user/index.ts` |
| Editar | `src/hooks/useAuth.tsx` |
| Editar | `src/components/Layout.tsx` |
| Editar | `src/App.tsx` |
| Editar | `src/pages/Auth.tsx` |

