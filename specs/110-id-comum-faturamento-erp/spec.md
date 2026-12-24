# Especificação: ID comum entre o artefato da equipe e o ERP

**Status**: Implementada
**Data**: 2026-12-21, atualizada em 2026-12-24

## Pedido

- "Adicionar campo ID nas Contas a Receber (não precisa dar ID para todas, apenas deixar o campo
  disponível para linkar com as vagas do portfolio)."
- "O id não tem na planilha, deve ser criado para que tenha uma forma deles no artefato deles e no
  ERP verem que se trata do mesmo item."

## O que foi verificado

O ID da **vaga** já existe:

- O artefato "Painel Ocean Equipe" lê a coluna `ID Vaga` das abas `Vagas` e `Cobranças` da Base de
  Dados. Ele mostra esse ID como primeira coluna do Portfolio e do Faturamento, e não lista vaga sem ID.
- O servidor do Ocean App lê a mesma coluna (`backend/app/services/base_dados.py`).
- Vagas publicadas no site usam o mesmo código (ex.: V0045 a V0052).
- Conferido na planilha em 2026-12-24: a aba `Vagas` tem a coluna `ID Vaga` (de V0001 a V0066).
- A aba `Cobranças` repete o `ID Vaga` em cada pagamento e não tem coluna de ID próprio.

Com isso, o campo "ID" das Contas a Receber já é conferido contra a aba `Vagas`.

## Decisão (Matheus, 2026-12-24)

A identificação é uma só: o **ID da vaga**. Todas as cobranças e todos os pagamentos às pessoas
envolvidas na mesma vaga mostram o mesmo ID, para se ver a qual vaga cada pagamento pertence.
Não se cria ID por pagamento e não se altera a planilha nem o artefato.

## Histórias de usuário

1. Quem usa o ERP vê, em cada conta a receber, a qual vaga do portfolio ela pertence.
2. Quem olha a comissão ou o bônus de cada pessoa vê o ID da vaga que gerou o pagamento.

## Requisitos

- **FR-001**: A conta a receber aceita o ID da vaga, opcional. (feito)
- **FR-002**: O ID informado precisa existir na aba `Vagas`. (feito)
- **FR-003**: Comissão e bônus ligados a uma conta a receber mostram o ID dessa conta, na tela e no
  CSV. Mudar o ID na conta muda em todos. (feito)
- **FR-004**: Pagamento sem conta a receber ligada fica sem ID. (feito)

## Fora do escopo

- Alterar a planilha, o script da Base ou o artefato.
- Preencher ID em contas antigas.
