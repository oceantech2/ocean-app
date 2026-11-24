# Análise cruzada: spec × plan × tasks (106)

**Data**: 2026-11-24  
**Status**: PASS com ressalvas menores

## Cobertura

| Área | Spec | Plan/Contracts | Tasks | Nota |
|------|------|----------------|-------|------|
| Conexão OAuth ERP | US1, FR-001–010 | oauth.md, api-erp.md | T001–T012 | OK |
| Consultas | US2, FR-011–016 | mcp-ferramentas.md | T013–T017 | OK |
| Escrita admin | US3, FR-017–020 | mcp-ferramentas.md | T018–T021 | OK |
| Visualizador | US4 | plan + T022–T023 | OK |
| Isolamento tokens | FR-006, SC-007 | research §1/§3 | T025 | OK |
| Fora de escopo | FR-019 | ferramentas "Fora" | implícito | OK |

## Inconsistências / ambiguidades

1. **Baixa**: nomes exatos dos parâmetros de `criar_*` ficam para implementação a partir dos schemas Pydantic das rotas (contracts listam “campos da rota”).
2. **Baixa**: `listar_movimentos_fluxo` depende de qual rota de fluxo/saldos estiver estável — ajustar na implementação se o nome da função diferir.
3. **Nenhuma** contradição entre papéis admin/visualizador e tasks.

## Duplicações

- Nenhuma task duplica US; polish (T024–T026) é cross-cutting esperado.

## Prontidão

Pronto para `/speckit-implement`.
