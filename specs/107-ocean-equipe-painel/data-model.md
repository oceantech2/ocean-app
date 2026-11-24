# Data Model: Ocean · Equipe

## vaga_equipe

Condução operacional 1:1 com `vagas`.

| Campo | Tipo | Regras |
|-------|------|--------|
| vaga_id | INT PK/FK → vagas.id ON DELETE CASCADE | 1:1 |
| prioridade | VARCHAR(10) NULL | NULL ou `alta`\|`media`\|`baixa` |
| observacoes | TEXT NULL | livre |
| previsao_fechamento | DATE NULL | data de referência (ordenar + filtrar mês) |
| status_operacional | VARCHAR(20) NOT NULL | `aberta`\|`kickoff`\|`on_hold`; default `aberta` |
| valor_liquido | NUMERIC(14,2) NULL | ≥ 0 se preenchido |
| faturamento_status | VARCHAR(20) NOT NULL | `pendente`\|`faturado`\|`nao_aplica`; default `pendente` |
| consultor_usuario_id | INT NULL FK → usuarios_app.id ON DELETE SET NULL | responsável Equipe |
| interna_ocean | BOOLEAN NOT NULL DEFAULT FALSE | se true, fora do Equipe |
| atualizado_em | TIMESTAMP NULL | |
| atualizado_por_usuario | VARCHAR(255) NULL | |

**Checks**: prioridade, status_operacional, faturamento_status; valor_liquido IS NULL OR valor_liquido >= 0.

**Defaults na ausência de linha**: tratar como prioridade null, status_operacional aberta, valor null, faturamento pendente, consultor = criado_por da vaga, interna false.

## equipe_spec_sends

| Campo | Tipo | Regras |
|-------|------|--------|
| id | INT PK | |
| vaga_id | INT FK → vagas.id ON DELETE CASCADE | obrigatório |
| empresa | VARCHAR(160) NULL | default: cliente da vaga |
| titulo | VARCHAR(200) NOT NULL | resumo do que foi enviado |
| situacao | VARCHAR(20) NOT NULL | `enviado`\|`aguardando`\|`descartado`; default `enviado` |
| enviado_em | DATE NOT NULL | |
| notas | TEXT NULL | |
| criado_por_usuario | VARCHAR(255) NOT NULL | |
| criado_em | TIMESTAMP NOT NULL | |

**Índice**: (vaga_id, enviado_em DESC).

## Relacionamentos

```text
vagas 1 ── 0..1 vaga_equipe
vagas 1 ── * equipe_spec_sends
usuarios_app 1 ── * vaga_equipe (consultor)
```

## Transições

- Publicação `aberta` → `encerrada`: some das ativas do Portfolio (sem apagar `vaga_equipe`).
- `status_operacional`: aberta ↔ kickoff ↔ on_hold livremente enquanto publicação aberta.
- `interna_ocean=true`: excluída de listagens/agregações Equipe imediatamente.
