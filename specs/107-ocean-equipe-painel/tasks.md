# Tasks: Ocean · Equipe no painel do consultor

**Input**: Design documents from `/specs/107-ocean-equipe-painel/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Não solicitados na spec — validação via quickstart + compileall/tsc

**Organization**: Por user story (P1 → P3)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo
- **[Story]**: US1…US7

## Phase 1: Setup

**Purpose**: Estrutura de arquivos do módulo

- [x] T001 Criar stub `backend/app/services/equipe.py` e `backend/app/api/routes/proposal_equipe.py`
- [x] T002 [P] Criar pasta `frontend/src/proposal/pages/equipe/` com placeholders das 4 páginas + `EquipeLayout.tsx`

---

## Phase 2: Foundational (Blocking)

**Purpose**: Modelo, migração, router e shell de UI — bloqueia todas as stories

- [x] T003 Modelos `VagaEquipe` e `EquipeSpecSend` em `backend/app/models/__init__.py` conforme data-model.md
- [x] T004 [P] Schemas Pydantic Equipe em `backend/app/schemas.py`
- [x] T005 Migração `_migrar` (CREATE TABLE + CHECKs) e `include_router` em `backend/app/main.py` prefix `/api/proposal/equipe`
- [x] T006 Serviço base em `backend/app/services/equipe.py`: obter/criar condução lazy, exclusão de internas, serialização de item
- [x] T007 Rotas stub autenticadas em `proposal_equipe.py` (portfolio/faturamento/spec-sends/desempenho + PATCH vaga)
- [x] T008 Menu Equipe + rotas em `frontend/src/proposal/components/ProposalLayout.tsx` e `frontend/src/proposal/App.tsx`
- [x] T009 `EquipeLayout.tsx` com abas Portfolio / Faturamento / Spec-send / Desempenho
- [x] T010 [P] Funções cliente `equipe*` em `frontend/src/proposal/services/proposalApi.ts`

**Checkpoint**: Foundation pronta

---

## Phase 3: US1 — Portfolio priorizado (P1) 🎯 MVP

**Goal**: KPIs, gráfico por prioridade, lista filtrável ordenada

**Independent Test**: quickstart seção Portfolio passos 1–5

- [x] T011 [US1] Implementar `GET /portfolio` com KPIs, `por_prioridade`, lista, filtros e ordenação em `services/equipe.py` + `proposal_equipe.py`
- [x] T012 [US1] Página `Portfolio.tsx`: cards KPI, select de mês, barras de prioridade, filtros, limpar filtros, tabela, loading/erro/vazio

---

## Phase 4: US2 — Editar prioridade/obs/previsão (P1)

**Goal**: Persistência exclusiva Equipe

**Independent Test**: editar, recarregar, site sem campos

- [x] T013 [US2] Completar `PATCH /vagas/{id}` com validação de prioridade/previsão/observações
- [x] T014 [US2] UI de edição (modal ou inline) em `Portfolio.tsx` ligada ao PATCH; toast de sucesso/erro

---

## Phase 5: US3 — Kick-off e On-hold (P1)

**Goal**: Status operacional na lista e filtros

**Independent Test**: mudar status e filtrar

- [x] T015 [US3] Incluir `status_operacional` no PATCH e no filtro do portfolio
- [x] T016 [US3] Controles de status na UI Portfolio (badge + seletor)

---

## Phase 6: US4 — Excluir vagas internas (P1)

**Goal**: Flag `interna_ocean` fora do Equipe

**Independent Test**: marcar interna some do Portfolio

- [x] T017 [US4] Filtro `interna_ocean=false` em todas as queries Equipe; PATCH permite marcar interna
- [x] T018 [US4] Ação “Marcar como interna Ocean” na UI de edição (com confirmação)

---

## Phase 7: US5 — Faturamento (P2)

**Goal**: Aba Faturamento com valores

**Independent Test**: quickstart Faturamento

- [x] T019 [US5] `GET /faturamento` + edição de `valor_liquido` / `faturamento_status` via PATCH
- [x] T020 [US5] Página `Faturamento.tsx`

---

## Phase 8: US6 — Spec-send (P2)

**Goal**: Registrar e listar envios

**Independent Test**: quickstart Spec-send

- [x] T021 [US6] CRUD `GET/POST/PATCH/DELETE /spec-sends` em `proposal_equipe.py` + serviço
- [x] T022 [US6] Página `SpecSend.tsx` com modal de registro

---

## Phase 9: US7 — Desempenho (P3)

**Goal**: Agregados read-only

**Independent Test**: quickstart Desempenho

- [x] T023 [US7] `GET /desempenho` agregações por consultor/período
- [x] T024 [US7] Página `Desempenho.tsx`

---

## Phase 10: Polish

- [x] T025 Garantir que `public_vagas` / serializers públicos não expõem campos Equipe
- [x] T026 [P] `python -m compileall app` no container e `npx tsc --noEmit` no frontend
- [x] T027 Revisar textos pt-BR e empty/error states conforme FR-014/FR-015

---

## Dependencies

- Phase 2 bloqueia todas as stories
- US1 → US2 → US3 (UI Portfolio compartilhada); US4 pode após T011
- US5 / US6 após Phase 2 (paralelas entre si)
- US7 após US1 e preferencialmente após US6 (dados de spec-send)

## Parallel examples

- T003 ∥ T004
- T019–T020 ∥ T021–T022 após foundation
- T025 ∥ T026

## Implementation strategy

1. MVP = Phase 2 + US1 + US2 (Portfolio editável)
2. Em seguida US3 + US4
3. Depois Faturamento e Spec-send
4. Desempenho por último
5. Polish e quickstart
