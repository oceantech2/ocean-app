# Contract: API Proposal · Equipe

Base: `/api/proposal/equipe`  
Auth: Bearer JWT `app=proposal` (mesmo do painel)

## GET /portfolio

Query: `mes` (1–12, opcional), `ano` (opcional) — mês do KPI de previsão; default mês/ano atuais.  
Filtros da lista (opcionais): `status_operacional`, `empresa`, `previsao_mes`, `previsao_ano`, `consultor_usuario_id`, `prioridade` (`alta`|`media`|`baixa`|`sem`).

Resposta:

```json
{
  "kpis": {
    "vagas_ativas": 0,
    "valor_total_liquido": "0.00",
    "previsao_fechamento_count": 0,
    "previsao_mes": 11,
    "previsao_ano": 2026
  },
  "por_prioridade": [
    { "prioridade": "alta", "quantidade": 0 },
    { "prioridade": "media", "quantidade": 0 },
    { "prioridade": "baixa", "quantidade": 0 },
    { "prioridade": "sem", "quantidade": 0 }
  ],
  "vagas": [
    {
      "vaga_id": 1,
      "titulo": "...",
      "empresa": "...",
      "status_operacional": "aberta",
      "prioridade": null,
      "previsao_fechamento": null,
      "valor_liquido": null,
      "consultor_usuario_id": 1,
      "consultor_nome": "...",
      "observacoes": null
    }
  ],
  "filtros": {
    "empresas": ["..."],
    "consultores": [{ "id": 1, "nome": "..." }]
  }
}
```

Só vagas `status=aberta`, `interna_ocean=false`. Ordenação: `previsao_fechamento` ASC NULLS LAST, depois título.

## PATCH /vagas/{vaga_id}

Body parcial: prioridade, observacoes, previsao_fechamento, status_operacional, valor_liquido, faturamento_status, consultor_usuario_id, interna_ocean.  
Cria linha `vaga_equipe` se não existir.  
404 se vaga inexistente.  
Resposta: objeto condução + metadados da vaga (mesmo shape de item da lista).

## GET /faturamento

Query: `mes`, `ano` opcionais.  
Lista vagas (ativas + encerradas no período se aplicável) com valor_liquido e faturamento_status; totais por status. Exclui internas.

## GET /spec-sends

Query: `vaga_id` opcional.  
Lista envios mais recentes primeiro.

## POST /spec-sends

Body: vaga_id, titulo, enviado_em, empresa?, situacao?, notas?.  
Valida vaga existente e não interna.

## PATCH /spec-sends/{id} / DELETE /spec-sends/{id}

Atualização parcial / exclusão com confirmação no cliente.

## GET /desempenho

Query: `mes`, `ano` opcionais.  
Agregados: vagas ativas por consultor; contagem de spec-sends no período; soma valor líquido ativo; fechamentos (vagas encerradas no período) se disponível via `encerrada_em`.
