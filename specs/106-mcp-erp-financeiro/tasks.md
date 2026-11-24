# Tasks: Claude Desktop conectado ao ERP financeiro (MCP)

**Input**: Documentos de design em `/specs/106-mcp-erp-financeiro/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Não solicitados na spec; validação por compileall, smoke_mcp_erp.py e quickstart.

**Organization**: Tarefas agrupadas por user story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo
- **[Story]**: US1…US4

---

## Phase 1: Setup

- [x] T001 Adicionar `ERP_APP_URL` (padrão `http://localhost:5193`) e helpers `mcp_erp_resource_url()` / `mcp_erp_issuer_url()` / `erp_app_url()` em `backend/app/config.py`

---

## Phase 2: Foundational

- [x] T002 Em `backend/app/models/__init__.py`: coluna `recurso` em `McpConexao` (`painel`|`erp`, default `painel`) + CheckConstraint
- [x] T003 Em `backend/app/main.py` (`_migrar`): `ALTER TABLE mcp_conexoes ADD COLUMN IF NOT EXISTS recurso …` com default `painel` e CHECK se aplicável
- [x] T004 Criar `backend/app/services/mcp_erp_auth.py`: metadados resource/AS path-based, JWT `app=mcp_erp`, pedido `mcp_erp_pedido`, validação `acesso_erp` + `recurso='erp'`, reuso de hash/PKCE/registro/cliente de `mcp_auth` onde fizer sentido, listagem/revogação filtradas por recurso
- [x] T005 Criar esqueleto `backend/app/services/mcp_erp_ferramentas.py` (registro Ferramenta, execução com `origem_auditoria="Claude"`, conversão de erros, `link_erp`)

**Checkpoint**: config, modelo, auth ERP e esqueleto de ferramentas.

---

## Phase 3: User Story 1 — Conectar Claude ao ERP (P1) 🎯 MVP

**Goal**: OAuth, endpoint MCP, consentimento no ERP, seção Segurança.

**Independent Test**: quickstart 1, 2 e 4.

- [x] T006 [US1] Criar `backend/app/api/routes/mcp_erp_oauth.py`: well-known path-based, register/authorize/token/revoke/pedido/consentir, conexões (auth ERP)
- [x] T007 [US1] Criar `backend/app/api/routes/mcp_erp_servidor.py`: `POST /api/mcp-erp` JSON-RPC (espelho 103) delegando a `mcp_erp_ferramentas`
- [x] T008 [US1] Registrar roteadores em `backend/app/main.py`
- [x] T009 [P] [US1] Tipos e funções MCP ERP em `frontend/src/services/api.ts`
- [x] T010 [US1] Criar `frontend/src/pages/ConectarClaude.tsx` (Permitir/Cancelar, pedido expirado, spinner/toast)
- [x] T011 [US1] Rota protegida `/conectar-claude` em `frontend/src/App.tsx` (fora do Layout ou com Layout mínimo adequado ao consentimento)
- [x] T012 [US1] Seção "Claude" em `frontend/src/pages/Seguranca.tsx`: mcp_url, copiar, conexões, desconectar com confirm

**Checkpoint**: Claude conecta no resource ERP e desconecta pela Segurança.

---

## Phase 4: User Story 2 — Consultas financeiras (P1)

**Independent Test**: quickstart passo 3 (leituras).

- [x] T013 [US2] Ferramentas NFs: `listar_nfs`, `ver_nf`, `resumo_nfs`
- [x] T014 [US2] Ferramentas contas: `listar_contas`, `ver_conta`
- [x] T015 [US2] Ferramentas fornecedores: `listar_fornecedores`, `ver_fornecedor`
- [x] T016 [US2] Ferramentas bônus, férias, DH (listar/ver)
- [x] T017 [US2] Ferramentas fluxo/relatórios: `resumo_financeiro`, `dre_mensal`, `aging_recebiveis`, `pipeline_receita`, `listar_movimentos_fluxo` (conforme rotas existentes)

**Checkpoint**: consultas equivalentes ao ERP.

---

## Phase 5: User Story 3 — Criar/editar (admin) (P1)

**Independent Test**: quickstart criar_conta + visualizador recusado.

- [x] T018 [US3] `criar_nf` / `editar_nf` com mesclagem parcial
- [x] T019 [US3] `criar_conta` / `editar_conta` com mesclagem parcial
- [x] T020 [US3] `criar_fornecedor` / `editar_fornecedor`
- [x] T021 [US3] criar/editar bônus, férias, DH + `marcar_dh_enviado`

**Checkpoint**: escritas admin com auditoria via Claude; visualizador bloqueado pelas rotas.

---

## Phase 6: User Story 4 — Visualizador só leitura (P2)

- [x] T022 [US4] Garantir que tools de escrita falham para `visualizador` com mensagem do ERP; smoke com segundo login opcional
- [x] T023 [US4] Bloquear ferramentas de módulos com página oculta (`ler_paginas_visibilidade`) quando aplicável

---

## Phase 7: Polish

- [x] T024 [P] Documentar `ERP_APP_URL` e conector `/api/mcp-erp` em `.env.deploy.example` e `CLAUDE.md`
- [x] T025 Script `backend/scripts/smoke_mcp_erp.py` (fluxo OAuth ERP + tools leitura + isolamento + refresh)
- [x] T026 Validação: `python -m compileall -q backend/app`, `npx tsc --noEmit`, `npx vite build` em `frontend/`

---

## Dependencies

- Setup → Foundational → US1 → (US2 ∥ US3 após US1) → US4 → Polish
- US2 e US3 podem avançar em paralelo após T005/T008

## Parallel examples

- T009 ∥ T006/T007 após contratos claros
- T013–T017 em paralelo por arquivo de rota alvo (mesmo `mcp_erp_ferramentas.py` → serializar edições)
- T018–T021 após leituras do mesmo módulo
