# Quickstart: Ocean · Equipe

## Pré-requisitos

- `docker compose up -d` (API **8001**)
- `cd frontend && npm run dev` (painel na porta do Proposal / host configurado)
- Usuário com `acesso_proposal` e login no Consultant Panel
- Ao menos 2 vagas abertas de cliente no menu Vagas

## Validar Portfolio

1. Abrir **Equipe** → aba Portfolio.
2. Conferir KPIs (vagas ativas ≥ 1).
3. Editar prioridade Alta e previsão no mês atual em uma vaga; salvar.
4. Recarregar: gráfico conta Alta; KPI de previsão do mês inclui a vaga.
5. Filtrar por prioridade Alta; limpar filtros.
6. Marcar outra vaga como `interna_ocean`; ela some do Portfolio.

## Validar demais abas

1. **Faturamento**: preencher valor líquido; ver total.
2. **Spec-send**: registrar envio ligado a uma vaga; listar.
3. **Desempenho**: totais coerentes com Portfolio/Spec-send no período.

## Validar isolamento do site

1. Abrir a vaga no site (`/vagas/...`).
2. Confirmar que prioridade, observação e previsão **não** aparecem.

## Checagens técnicas

```bash
docker exec -w /app ocean_backend python -m compileall app
cd frontend && npx tsc --noEmit
```
