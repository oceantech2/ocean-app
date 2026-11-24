# Research: Ocean · Equipe no painel do consultor

## 1. Onde guardar campos de condução

- **Decision**: Tabela `vaga_equipe` 1:1 com `vagas.id` (PK/FK).
- **Rationale**: Isola prioridade/observações/previsão/valor/status operacional da publicação no site; `public_vagas` e serializers atuais não precisam filtrar campos novos.
- **Alternatives considered**: Colunas extras em `vagas` — mais simples, mas aumenta risco de vazamento e mistura cadastro de site com condução.

## 2. Status operacional vs status de publicação

- **Decision**: `status_operacional` em `vaga_equipe`: `aberta` | `kickoff` | `on_hold`. Publicação continua `vagas.status` `aberta`|`encerrada`. Portfolio “ativas” = `vagas.status='aberta'` AND `interna_ocean=false` AND `status_operacional` ∈ {aberta, kickoff, on_hold}.
- **Rationale**: Encerrar no menu Vagas tira do site e do Portfolio; Kick-off/On-hold são só condução.
- **Alternatives considered**: Reutilizar só `vagas.status` com novos valores — quebraria CHECK e o site.

## 3. Vagas internas Ocean

- **Decision**: Boolean `interna_ocean` em `vaga_equipe` (default `false`). Linha `vaga_equipe` criada sob demanda (lazy) na primeira leitura/edição Equipe, ou ao listar Portfolio (LEFT JOIN com defaults).
- **Rationale**: Spec assume flag explícita; legado entra no Equipe até marcado.
- **Alternatives considered**: Heurística por cliente contendo “Ocean” — frágil.

## 4. Gráfico de prioridade no Proposal

- **Decision**: Barras/segmentos com HTML+Tailwind no Portfolio (sem adicionar Recharts ao bundle Proposal nesta fase).
- **Rationale**: Simplicidade; Recharts já está no ERP mas o entry Proposal é separado — evitar custo e acoplamento.
- **Alternatives considered**: Importar Recharts no Proposal — ok depois se o design pedir.

## 5. Previsão de fechamento

- **Decision**: Campo `previsao_fechamento` tipo `date` (primeiro dia do mês de previsão) ou `date` livre; KPI mensal filtra pelo mês/ano dessa data. UI do seletor de mês no KPI usa mês civil.
- **Rationale**: Casa com dropdown “Novembro” do artefato e filtro “Previsão de fechamento”.
- **Alternatives considered**: Só mês/ano inteiros — menos flexível para ordenar “mais perto de fechar”.

## 6. Consultor responsável

- **Decision**: `consultor_usuario_id` FK opcional para `usuarios_app`; default na criação lazy = `vagas.criado_por_id`. Filtro e Desempenho usam esse campo (fallback: `criado_por_usuario` texto).
- **Rationale**: Alinha ao filtro “Consultor” do artefato e permite reatribuir sem mudar autor de publicação.

## 7. Faturamento e Spec-send / Desempenho

- **Decision**: Faturamento = lista/agregação das vagas ativas/encerradas recentes com `valor_liquido` e opcional `faturamento_status` (`pendente`|`faturado`|`nao_aplica`) em `vaga_equipe`. Spec-send = CRUD em `equipe_spec_sends`. Desempenho = endpoints de agregação read-only.
- **Rationale**: Cobre as três abas sem ERP; editável no painel.
- **Alternatives considered**: Integração NFs/ERP — fora de escopo (Assumptions).

## 8. Navegação no painel

- **Decision**: Item de menu **Equipe** → `/equipe` (redirect Portfolio); sub-rotas `/equipe/portfolio`, `/equipe/faturamento`, `/equipe/spec-send`, `/equipe/desempenho`. Menu **Vagas** permanece.
- **Rationale**: FR-001 e FR-016; tabs internas no `EquipeLayout`.
