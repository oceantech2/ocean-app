# Contrato: protocolo MCP do ERP

Endpoint: `POST {MCP_PUBLIC_URL}/api/mcp-erp`  
Autenticação: `Authorization: Bearer <access_token>` com `app=mcp_erp` e `aud` = resource.  
`401` com `WWW-Authenticate: Bearer resource_metadata="{B}/.well-known/oauth-protected-resource/api/mcp-erp"`.

## Transporte

- Streamable HTTP sem sessão; corpo JSON-RPC 2.0 (objeto ou lote)
- Respostas `application/json`; notificações → `202` sem corpo
- `GET` / `DELETE` → `405`

## Métodos

| Método | Comportamento |
|--------|---------------|
| `initialize` | Negocia versão (mesmas da 103); `instructions` em pt-BR descrevendo o ERP financeiro |
| `ping` | `{}` |
| `tools/list` | Lista ferramentas de `mcp_erp_ferramentas` |
| `tools/call` | Executa ferramenta; `isError` em falhas de negócio |
| outros | `-32601` |

Versões aceitas: `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`.
