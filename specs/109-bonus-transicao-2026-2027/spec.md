# Especificação: Bônus — nova lógica (Transição 2026-2027)

**Branch**: `109-bonus-transicao-2026-2027`

**Criada em**: 2026-12-21

**Status**: Rascunho — **bloqueada** aguardando o protótipo

**Entrada**: "Bônus: implementar nova lógica (Painel admin > Remuneração > Transição 2026-2027 > Protótipo)"

## O que falta para especificar

O protótipo citado não foi encontrado no repositório, nos artefatos acessíveis por esta conta (inclusive o
"Painel Ocean Equipe", que não tem a seção Remuneração) nem no Notion. Nenhuma regra nova foi inventada
nem implementada.

- [NEEDS CLARIFICATION: onde está o protótipo? Enviar link com acesso de leitura, arquivo ou capturas de tela]
- [NEEDS CLARIFICATION: a partir de quando a regra nova vale e o que acontece com comissões e bônus já lançados ou pagos]
- [NEEDS CLARIFICATION: a regra nova substitui comissão, bônus ou os dois]

## Como funciona hoje (ponto de partida)

- Cada lançamento é do tipo `comissao` ou `bonus`, ligado a um fornecedor, um mês/ano e, opcionalmente, uma Conta a Receber.
- **Comissão**: percentual informado × valor líquido da Conta a Receber; registra as atividades (lead, venda, condução, placement).
- **Bônus**: valor digitado, sem percentual nem atividades.
- Cada lançamento tem os estados "liberado" e "pago", com as respectivas datas.

## Cenários de usuário *(a detalhar com o protótipo)*

### História 1 — Calcular a remuneração pela regra nova (Prioridade: P1)

Quem administra lança a comissão ou o bônus de uma Conta a Receber e o sistema calcula o valor pela regra
da transição, sem conta feita por fora.

**Teste independente**: lançar os exemplos do protótipo e conferir que os valores batem centavo a centavo.

**Cenários de aceite**: dependem do protótipo.

### Casos de borda a responder

- Conta a Receber emitida antes da data de corte e recebida depois.
- Lançamento antigo editado depois da mudança: recalcula ou mantém o valor?
- Conta cancelada com lançamento já liberado ou pago.

## Requisitos

### Requisitos funcionais

- **FR-001**: Valores já pagos NÃO podem ser recalculados sem confirmação explícita.
- **FR-002**: A regra nova DEVE ser aplicada pelo servidor, para a tela e o conector do Claude calcularem igual.
- **FR-003**: As demais regras (faixas, percentuais, quem recebe, metas) serão definidas pelo protótipo.

### Entidades

- **Lançamento de remuneração** (comissão ou bônus): fornecedor, competência, valor, percentual, atividades, liberação e pagamento.
- **Conta a Receber**: base de cálculo (valor líquido) e datas.

## Critérios de sucesso

- **SC-001**: 100% dos exemplos do protótipo reproduzidos com diferença de zero centavo.
- **SC-002**: Nenhum lançamento já pago muda de valor sem ação explícita de quem administra.

## Premissas

- A tela atual de Bônus/Comissões continua sendo o lugar de lançamento, salvo se o protótipo disser o contrário.
