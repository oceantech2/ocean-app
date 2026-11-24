# Quickstart: validar o conector MCP do ERP

## Pré-requisitos

- `docker compose up -d` (API `http://localhost:8001`)
- Frontend: `cd frontend && npm run dev` → `http://localhost:5193`
- Usuário ERP admin: `docker exec -it ocean_backend python scripts/criar_admin.py <login>`
- Variáveis: `MCP_PUBLIC_URL=http://localhost:8001`, `ERP_APP_URL=http://localhost:5193`

## 1. Descoberta

1. `POST /api/mcp-erp` sem token → `401` com `resource_metadata` apontando para `.../oauth-protected-resource/api/mcp-erp`
2. `GET /.well-known/oauth-protected-resource/api/mcp-erp` → resource `/api/mcp-erp`, scope `erp`
3. `GET /.well-known/oauth-authorization-server/api/mcp-erp` → endpoints `/api/mcp-erp/oauth/*`

## 2. OAuth no navegador

1. MCP Inspector → URL `http://localhost:8001/api/mcp-erp`
2. Login ERP em `/conectar-claude` → Permitir
3. Segurança → seção Claude: endereço + conexão listada

## 3. Ferramentas

- `listar_contas` / `listar_nfs` → batem com o ERP
- `criar_conta` como admin → cria; como visualizador → `isError` permissão
- `resumo_financeiro` → mesmos números do dashboard/relatório
- `marcar_dh_enviado` → estado igual à tela DH

## 4. Isolamento

- Token MCP-ERP em `/api/auth/me` ou `/api/mcp` → recusado
- Token ERP ou MCP-painel em `/api/mcp-erp` → `401`
- Desconectar em Segurança → próxima chamada `401`
- Remover `acesso_erp` → próxima chamada `401`

## 5. Script

`docker exec -w /app ocean_backend python scripts/smoke_mcp_erp.py <login> [<login_visualizador>]`

## 6. Build

- `python -m compileall -q backend/app`
- `cd frontend && npx tsc --noEmit && npx vite build`
