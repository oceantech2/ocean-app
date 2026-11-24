# Contrato: OAuth 2.1 do conector ERP

Base API: `{B}` = `MCP_PUBLIC_URL`. Resource: `{R}` = `{B}/api/mcp-erp`. Issuer AS: `{I}` = `{R}`.

## Descoberta

### `GET /.well-known/oauth-protected-resource/api/mcp-erp`

```json
{
  "resource": "{R}",
  "authorization_servers": ["{I}"],
  "scopes_supported": ["erp"],
  "bearer_methods_supported": ["header"],
  "resource_name": "Ocean · ERP Financeiro"
}
```

### `GET /.well-known/oauth-authorization-server/api/mcp-erp`

```json
{
  "issuer": "{I}",
  "authorization_endpoint": "{B}/api/mcp-erp/oauth/authorize",
  "token_endpoint": "{B}/api/mcp-erp/oauth/token",
  "registration_endpoint": "{B}/api/mcp-erp/oauth/register",
  "revocation_endpoint": "{B}/api/mcp-erp/oauth/revoke",
  "response_types_supported": ["code"],
  "grant_types_supported": ["authorization_code", "refresh_token"],
  "code_challenge_methods_supported": ["S256"],
  "token_endpoint_auth_methods_supported": ["none", "client_secret_post", "client_secret_basic"],
  "revocation_endpoint_auth_methods_supported": ["none", "client_secret_post", "client_secret_basic"],
  "scopes_supported": ["erp"]
}
```

## Endpoints OAuth

Espelham a feature 103 sob `/api/mcp-erp/oauth/*`:

| Método | Caminho | Notas |
|--------|---------|-------|
| POST | `/register` | RFC 7591; scope concedido sempre `erp` |
| GET | `/authorize` | PKCE S256; `resource` se presente = `{R}`; redirect para `{ERP_APP_URL}/conectar-claude?pedido=…` |
| POST | `/token` | `authorization_code` / `refresh_token`; access JWT `app=mcp_erp`, `aud={R}` |
| POST | `/revoke` | RFC 7009 |
| GET | `/pedido` | sessão ERP; detalhe do pedido |
| POST | `/consentir` | sessão ERP; cria conexão `recurso=erp` |

`redirect_uri`: mesmos da 103 (Claude, loopback, `MCP_REDIRECT_URIS`).
