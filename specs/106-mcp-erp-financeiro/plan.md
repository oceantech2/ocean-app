# Implementation Plan: Claude Desktop conectado ao ERP financeiro (MCP)

**Branch**: `106-mcp-erp-financeiro` | **Date**: 2026-11-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/106-mcp-erp-financeiro/spec.md`

## Summary

O backend passa a expor um segundo servidor MCP em `/api/mcp-erp` (mesmo transporte JSON-RPC da feature 103) e um servidor de autorização OAuth 2.1 path-based (`/.well-known/.../api/mcp-erp`, endpoints em `/api/mcp-erp/oauth/*`). A autorização redireciona para `{ERP_APP_URL}/conectar-claude` no frontend do Ocean App (login ERP + 2FA). O token JWT usa `app="mcp_erp"` e `aud` = URL do MCP-ERP. As conexões reutilizam `mcp_*` com coluna `recurso='erp'`. As ferramentas em `mcp_erp_ferramentas.py` chamam as rotas financeiras existentes (NFs, contas, fornecedores, bônus, férias, DH, fluxo, relatórios), com escrita só para admin e sem exclusões/anexos. A página Segurança ganha a seção do conector Claude do ERP.

## Technical Context

**Language/Version**: Python 3.11 (FastAPI, SQLAlchemy 2, Pydantic 2.5, python-jose) + TypeScript 5 / React 18

**Primary Dependencies**: nenhuma nova (protocolo MCP à mão, como na 103)

**Storage**: PostgreSQL — coluna `recurso` em `mcp_conexoes` via `_migrar` + `create_all`/ALTER; RLS já existente nas tabelas `mcp_*`

**Testing**: `python -m compileall`, script de fumaça `smoke_mcp_erp.py`, `npx tsc --noEmit`, `npx vite build`, roteiro [quickstart.md](./quickstart.md)

**Target Platform**: API Render; frontend ERP Vercel (`ocean-app-seven.vercel.app` / app.oceantalentsolutions.com); Claude Desktop remoto

**Project Type**: Aplicação web (backend + frontend ERP)

**Performance Goals**: latência equivalente à rota ERP + 1 consulta de conexão

**Constraints**: isolamento de tokens (FR-006); portas 8001/5193/5433/6380 inalteradas; sem SDK `mcp`

**Scale/Scope**: dezenas de usuários ERP; ~20–25 ferramentas; 2 roteadores + 2 serviços + UI Segurança + página consentimento

## Constitution Check

| Princípio | Avaliação | Status |
|-----------|-----------|--------|
| I. Idioma Português | Artefatos e descrições das ferramentas em pt-BR | ✅ |
| II. Domínio Financeiro Interno | Escopo NFs/contas/fornecedores/bônus/férias/DH/fluxo/relatórios; papéis admin/visualizador | ✅ |
| III. Clareza Antes de Implementar | Spec + Clarifications + research | ✅ |
| IV. Consistência com o Produto | Consentimento no visual do ERP; Segurança com confirm/toast; auditoria existente | ✅ |
| V. Simplicidade e Escopo Fechado | Reusa tabelas/padrão 103; sem deletes/anexos; sem deps novas | ✅ |

**Re-check pós-design**: ok.

## Project Structure

### Documentation (this feature)

```text
specs/106-mcp-erp-financeiro/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── oauth.md
│   ├── mcp-protocolo.md
│   ├── mcp-ferramentas.md
│   └── api-erp.md
├── checklists/
└── tasks.md
```

### Source Code (repository root)

```text
backend/app/
├── config.py                      # + ERP_APP_URL, mcp_erp_resource_url(), mcp_erp_issuer_url()
├── models/__init__.py             # + McpConexao.recurso
├── main.py                        # ALTER recurso; RLS se necessário; include roteadores mcp-erp
├── services/
│   ├── mcp_auth.py                # parametrizar recurso painel|erp OU helpers compartilhados
│   ├── mcp_erp_auth.py            # NOVO (ou extensão): validação acesso_erp, JWT mcp_erp, escopo erp
│   └── mcp_erp_ferramentas.py     # NOVO: ferramentas financeiras
└── api/routes/
    ├── mcp_erp_oauth.py           # NOVO: well-known path-based + oauth + conexoes
    └── mcp_erp_servidor.py        # NOVO: POST /api/mcp-erp

frontend/src/
├── App.tsx                        # rota /conectar-claude
├── pages/ConectarClaude.tsx       # NOVO: Permitir/Cancelar (ERP)
├── pages/Seguranca.tsx            # + seção Claude ERP
└── services/api.ts                # + pedido/consentir/conexoes MCP ERP
```

**Structure Decision**: Espelho da 103 sob prefixo `mcp-erp`, consentimento e UI no frontend ERP (não em `proposal/`).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Segundo servidor OAuth/MCP | Spec exige conector separado e isolamento de tokens | Só adicionar tools no `/api/mcp` misturaria Proposal e ERP |
| Protocolo MCP à mão | Mesmo conflito de SDK da 103 | Atualizar stack fora do escopo |
