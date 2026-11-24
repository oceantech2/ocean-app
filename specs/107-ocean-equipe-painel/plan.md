# Implementation Plan: Ocean · Equipe no painel do consultor

**Branch**: `107-ocean-equipe-painel` | **Date**: 2026-11-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/107-ocean-equipe-painel/spec.md`

## Summary

Novo módulo **Equipe** no Consultant Panel (rotas `/equipe/*` + API `/api/proposal/equipe`), espelhando o artefato Ocean · Equipe: abas Portfolio, Faturamento, Spec-send e Desempenho. Dados de condução (prioridade, observações, previsão, status operacional, valor líquido, consultor responsável, flag interna) ficam em tabela `vaga_equipe` 1:1 com `vagas`, sem vazar para rotas públicas. Spec-sends em tabela própria. Portfolio agrega KPIs/gráfico/lista; demais abas leem/escrevem sobre o mesmo domínio. Visual segue o ProposalLayout atual (não o tema escuro do artefato).

## Technical Context

**Language/Version**: Python 3.11 (FastAPI, SQLAlchemy, Pydantic) + TypeScript / React 18 (Vite)

**Primary Dependencies**: stack existente (Recharts já no frontend do ERP — reutilizar no Proposal se bundle permitir, ou barras CSS simples no Portfolio para evitar puxar Recharts só no painel; decisão em research)

**Storage**: PostgreSQL — tabelas `vaga_equipe` e `equipe_spec_sends`; migração em `_migrar` no `main.py` (padrão do projeto)

**Testing**: `python -m compileall`, `npx tsc --noEmit`, roteiro manual em [quickstart.md](./quickstart.md)

**Target Platform**: API Render; painel `consultantpanel.oceantalentsolutions.com` (Vercel)

**Project Type**: Web (backend + frontend Proposal)

**Performance Goals**: Portfolio carrega KPIs + lista em uso normal &lt; 3 s com dezenas de vagas (SC-001/SC-002)

**Constraints**: Portas 8001/5193; token `app=proposal`; campos Equipe nunca nas rotas `/api/public/vagas`; pt-BR

**Scale/Scope**: dezenas de vagas ativas; 4 abas; 1 menu novo; ~2 tabelas; 1 roteador proposal

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Avaliação | Status |
|-----------|-----------|--------|
| I. Idioma Português | Spec/plan/tasks/UI em pt-BR | ✅ |
| II. Domínio Financeiro Interno | Estende Proposal (fora do ERP), como 102/103; valor líquido é operacional de recrutamento, sem integrar ERP nesta fase | ⚠️ justificado |
| III. Clareza Antes de Implementar | Assumptions na spec cobrem abas inferidas do artefato; Portfolio detalhado | ✅ |
| IV. Consistência com o Produto | ProposalLayout, toast, padrões de lista/filtro; tema claro do painel | ✅ |
| V. Simplicidade e Escopo Fechado | Sem ERP, sem e-mail automático de Spec-send, sem metas em Desempenho | ✅ |

**Re-check pós-design**: sem novas violações. Segredos não entram nos artefatos.

## Project Structure

### Documentation (this feature)

```text
specs/107-ocean-equipe-painel/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api-equipe.md
│   └── ui-equipe.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/app/
├── models/__init__.py              # + VagaEquipe, EquipeSpecSend
├── schemas.py                      # + schemas Equipe
├── main.py                         # migração + include_router
├── services/
│   └── equipe.py                   # NOVO: filtros, agregações Portfolio/Desempenho
└── api/routes/
    └── proposal_equipe.py          # NOVO: /api/proposal/equipe

frontend/src/proposal/
├── App.tsx                         # rotas /equipe
├── components/ProposalLayout.tsx   # item de menu Equipe
├── pages/equipe/
│   ├── EquipeLayout.tsx            # abas
│   ├── Portfolio.tsx
│   ├── Faturamento.tsx
│   ├── SpecSend.tsx
│   └── Desempenho.tsx
└── services/proposalApi.ts         # + equipe*
```

**Structure Decision**: Web app existente (backend + frontend Proposal); sem novo projeto.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Domínio fora do ERP financeiro | Equipe é operação do Consultant Panel | Colocar no ERP misturaria recrutamento com NFs/contas |
