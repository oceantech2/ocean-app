# Research: Claude Desktop conectado ao ERP financeiro (MCP)

## 1. Relação com o conector do Proposal (feature 103)

- **Decision**: Conector **paralelo** em `/api/mcp-erp`, não extensão do `/api/mcp`. JWT com `app="mcp_erp"` e `aud` = URL do MCP-ERP. Consentimento no frontend do ERP. Ferramentas em módulo próprio (`mcp_erp_ferramentas.py`) chamando rotas do ERP.
- **Rationale**: Spec exige isolamento de credenciais e identidades (FR-001, FR-006); Proposal valida `acesso_proposal`, ERP valida `acesso_erp` + papel; misturar no mesmo resource confundiria descoberta OAuth e escopos.
- **Alternatives considered**: (a) mesmas ferramentas no `/api/mcp` — mistura papéis e telas de consentimento; (b) serviço Node separado — deploy e auth duplicados.

## 2. Protocolo MCP

- **Decision**: Reaproveitar o mesmo subconjunto Streamable HTTP sem sessão da feature 103 (JSON-RPC: `initialize`, `ping`, `tools/list`, `tools/call`), implementado à mão no FastAPI — sem SDK `mcp` (conflito de versões já documentado em 103).
- **Rationale**: Constitution V; o código de `mcp_servidor.py` pode ser espelhado/parametrizado para `/api/mcp-erp`.
- **Alternatives considered**: extrair biblioteca compartilhada na mesma PR — útil, mas só se não atrasar o MVP; preferir cópia parametrizada mínima (`recurso="erp"`) se a extração crescer demais.

## 3. OAuth 2.1 e descoberta

- **Decision**:
  - Resource: `{MCP_PUBLIC_URL}/api/mcp-erp`
  - Protected resource metadata: `/.well-known/oauth-protected-resource/api/mcp-erp` (`scopes_supported: ["erp"]`, `resource_name: "Ocean · ERP Financeiro"`)
  - Authorization server path-based: `/.well-known/oauth-authorization-server/api/mcp-erp` com `issuer` = `{MCP_PUBLIC_URL}/api/mcp-erp` e endpoints em `/api/mcp-erp/oauth/{register,authorize,token,revoke}`
  - Mesmas regras de `redirect_uri` (Claude, loopback, `MCP_REDIRECT_URIS`)
  - PKCE S256, refresh com rotação, JWT 1h, código 5 min, refresh 30 dias
- **Rationale**: Evita sobrescrever o AS metadata do painel (issuer na raiz); Claude resolve AS a partir do `authorization_servers` do resource.
- **Alternatives considered**: mesmo issuer/raiz com dois authorize — ambíguo no metadata único; tabelas OAuth 100% separadas — isolamento máximo, porém mais migração sem ganho real (clientes Claude já são por resource).

## 4. Modelo de dados

- **Decision**: Reutilizar `mcp_clientes`, `mcp_conexoes`, `mcp_tokens` com coluna nova `recurso` em `mcp_conexoes` (`painel` | `erp`, default `painel` para linhas existentes). Validação de conexão ERP exige `recurso='erp'`, usuário `ativo`, `acesso_erp`, não `senha_pendente`. Listagem no ERP filtra `recurso='erp'`.
- **Rationale**: Menos tabelas; clientes OAuth podem ser compartilhados na prática (Claude registra de novo por resource); conexões ficam segregadas pelo `recurso` + `aud` do JWT.
- **Alternatives considered**: tabelas `mcp_erp_*` — mais RLS/migração; coluna em `mcp_clientes` — desnecessária, o resource já separa o fluxo.

## 5. Login e consentimento no ERP

- **Decision**: `/api/mcp-erp/oauth/authorize` gera pedido JWT (`app="mcp_erp_pedido"`) e redireciona para `{ERP_APP_URL}/conectar-claude?pedido=…`. Página protegida do frontend ERP (mesma origem `localhost:5193`); usa sessão ERP (`access_token`). Endpoints `pedido`/`consentir`/`conexoes` exigem `require_erp` / usuário ERP. UI de conexões na página **Segurança** (endereço do conector + lista + desconectar).
- **Rationale**: Reaproveita login + 2FA do ERP; Segurança já é a área de autenticação do usuário.
- **Config**: `ERP_APP_URL` (padrão `http://localhost:5193`) para o redirect de authorize.
- **Alternatives considered**: consentimento no Proposal — errado (usuários sem `acesso_proposal`); HTML no backend — duplica login/2FA.

## 6. Ferramentas sobre rotas do ERP

- **Decision**: Cada ferramenta chama a função da rota ERP existente (`nfs`, `contas`, `colaboradores`, `bonus`, `ferias`, `dh`, `fluxo_movimentos`/`saldos`, `relatorios`), passando `db` e o usuário no formato esperado, com parâmetros explícitos. `HTTPException` → `isError`. Edição parcial por mesclagem sobre o registro atual. Escrita só quando a rota exige admin (mesmo `require_admin`). Respeitar páginas visíveis quando a rota já checa; se não checa, a camada MCP consulta `ler_paginas_visibilidade` antes de expor/executar ferramentas do módulo oculto.
- **Fora**: delete, import/export xlsx, upload/download de anexos/comprovantes, categorias (CRUD admin avançado), segurança/config, patrimônio, contratos.
- **Links**: `{ERP_APP_URL}` + path da página (`/nfs`, `/contas`, `/fornecedores`, `/bonus`, `/ferias`, `/dh`, `/fluxo-caixa`, `/dashboard`).
- **Rationale**: FR-004/FR-021/FR-024 — mesmas regras e mensagens.
- **Alternatives considered**: HTTP interno com token ERP — precisaria emitir token ERP a partir do MCP; duplicar regras nos serviços.

## 7. Auditoria

- **Decision**: Reutilizar `origem_auditoria` ContextVar com valor `"Claude"` (mesmo sufixo ` · via Claude`); conectar/desconectar em entidade `ConexaoClaudeErp` (ou `ConexaoClaude` com descrição contendo "ERP") para distinguir na auditoria.
- **Rationale**: Já existe infra da 103; sufixo único atende SC-006.

## 8. Configuração

- **Decision**: Reutilizar `MCP_PUBLIC_URL` e `MCP_REDIRECT_URIS`. Novo `ERP_APP_URL` (padrão `http://localhost:5193`). Helper `mcp_erp_resource_url()` → `{base}/api/mcp-erp`. Em produção: front Vercel `https://ocean-app-seven.vercel.app` (ou domínio app).
- **Rationale**: Um issuer/base de API; dois resources.
