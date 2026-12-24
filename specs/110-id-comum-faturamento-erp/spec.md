# Especificação: ID comum entre o artefato da equipe e o ERP

**Status**: Rascunho, aguardando confirmação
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

Com isso, o campo "ID" das Contas a Receber já é conferido contra a aba `Vagas` (commit `ca84573`,
ainda não publicado).

## O que o ID da vaga não resolve

Uma vaga pode ter várias cobranças (retainer, parcela, sucesso). Todas levam o mesmo ID, então ele
liga a conta à **vaga**, não a um **pagamento** específico. O artefato separa os pagamentos pela
posição da linha na aba `Cobranças` (`V0020`, `V0020-p2`), e essa posição muda se as linhas forem
reordenadas. Não serve como identificador no ERP.

## Histórias de usuário

1. Quem usa o ERP vê, em cada conta a receber, a qual vaga do portfolio ela pertence.
2. Se for confirmado o ID por pagamento: quem usa o ERP ou o artefato reconhece a mesma cobrança
   dos dois lados.

## Requisitos

- **FR-001**: A conta a receber aceita o ID da vaga, opcional. (feito)
- **FR-002**: O ID informado precisa existir na aba `Vagas`. (feito)
- **FR-003** [NEEDS CLARIFICATION: o ID precisa identificar a vaga ou cada pagamento?]
- **FR-004** [NEEDS CLARIFICATION: se for por pagamento, quem cria o ID? O caminho provável é uma
  coluna nova na aba `Cobranças`, preenchida pelo script da Base. Isso altera a planilha e o artefato,
  que são do Leandro.]

## Fora do escopo

- Alterar a planilha, o script da Base ou o artefato sem autorização.
- Preencher ID em contas antigas.
