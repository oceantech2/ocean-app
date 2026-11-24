# Data Model: Claude Desktop conectado ao ERP financeiro (MCP)

Reaproveita as tabelas da feature 103 com uma coluna de segregação. RLS já habilitada em `mcp_*`.

## Alteração: `mcp_conexoes.recurso`

| Campo | Tipo | Regras |
|-------|------|--------|
| recurso | VARCHAR(20) NOT NULL | CHECK `recurso IN ('painel','erp')`; default/`server_default` = `'painel'` para linhas existentes |

- Conexões do Proposal (103): `recurso='painel'`
- Conexões deste conector: `recurso='erp'`
- Índice composto sugerido: `(usuario_id, recurso)` para listagem no ERP/Painel

**Conexão ERP válida**: `recurso='erp'`, `revogada_em IS NULL`, usuário `ativo`, `acesso_erp`, não `senha_pendente`.

## Tabelas inalteradas em estrutura

- **mcp_clientes**: registro dinâmico compartilhado (Claude registra de novo ao conectar no resource ERP).
- **mcp_tokens**: códigos e refresh ligados à conexão; sem mudança de colunas.

## Token de acesso (JWT, não persistido)

| Claim | Valor |
|-------|-------|
| `sub` | login (`usuarios_app.usuario`) |
| `uid` | `usuarios_app.id` |
| `cx` | `mcp_conexoes.id` |
| `app` | `"mcp_erp"` |
| `aud` | `{MCP_PUBLIC_URL}/api/mcp-erp` |
| `iss` | `{MCP_PUBLIC_URL}/api/mcp-erp` |
| `iat`/`exp` | emissão / +3600 s |

ERP web (`app="erp"`), Proposal (`app="proposal"`) e MCP painel (`app="mcp"`) recusam este token via `_exigir_app` / `aud`.

## Pedido de autorização (JWT)

`app="mcp_erp_pedido"`, 10 min: `cid`, `ru`, `cc`, `st`, `sc` (mesmo padrão do pedido do painel).

## Auditoria (`audit_logs`)

| Evento | acao | entidade | descricao |
|--------|------|----------|-----------|
| Permitir | `conectar` | `ConexaoClaudeErp` | "{client_name}" |
| Desconectar | `desconectar` | `ConexaoClaudeErp` | "{client_name}" |
| Criar/editar lançamento | `criar`/`editar` | entidade do módulo | "… · via Claude" |
| Ação de estado (ex. DH) | conforme rota | conforme rota | "… · via Claude" |
