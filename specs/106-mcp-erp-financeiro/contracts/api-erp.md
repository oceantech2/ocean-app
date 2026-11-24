# Contrato: API usada pelo frontend ERP (MCP)

Autenticação: Bearer do ERP (`app=erp`), dependency `require_erp` / usuário ativo com `acesso_erp`.

## Pedido e consentimento

### `GET /api/mcp-erp/oauth/pedido?pedido=`

Retorna: `client_name`, `usuario`, `mcp_url`, resumo do que o Claude poderá fazer (texto pt-BR).

### `POST /api/mcp-erp/oauth/consentir`

Body: `{ "pedido": "...", "aprovar": true|false }`  
Resposta: `{ "redirect_url": "..." }` (volta ao Claude com `code`/`state` ou `error=access_denied`).

## Conexões

### `GET /api/mcp-erp/conexoes`

`{ "mcp_url": "...", "conexoes": [ { "id", "client_name", "criado_em", "ultimo_uso_em" } ] }`

### `DELETE /api/mcp-erp/conexoes/{id}`

Revoga a conexão `recurso=erp` do usuário autenticado; `204`.
