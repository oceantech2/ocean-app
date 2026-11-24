# Contract: UI Equipe (Consultant Panel)

## Navegação

- Item de menu lateral **Equipe** (ícone distinto de Vagas).
- Rotas:
  - `/equipe` → redirect `/equipe/portfolio`
  - `/equipe/portfolio`
  - `/equipe/faturamento`
  - `/equipe/spec-send`
  - `/equipe/desempenho`
- Abas horizontais no topo do conteúdo (rótulos iguais ao artefato).
- Menu **Vagas** inalterado.

## Portfolio

1. Título “Portfolio” + texto de apoio (vagas em condução; origem Base/vagas do painel; internas não entram).
2. Três cards: Vagas ativas | Valor total (líquido) | Previsão de fechamento (com select de mês).
3. Bloco “Vagas ativas por prioridade” (barras ou segmentos Alta/Média/Baixa/Sem).
4. Bloco “Vagas”: filtros Status, Empresa, Previsão, Consultor, Prioridade + Limpar filtros.
5. Tabela/lista: vaga, empresa, status operacional, prioridade, previsão, valor, consultor; clique abre edição inline ou drawer/modal dos campos Equipe.
6. Loading spinner; erro com toast/mensagem; vazio com texto.

## Faturamento / Spec-send / Desempenho

- Mesmo shell de abas; estados loading/vazio/erro.
- Spec-send: botão “Registrar envio” + formulário modal (vaga, título, data, situação, notas).
- Visual: classes do Proposal (fundo `#f1f3f5`, cards brancos, accent ocean) — não obrigatório tema escuro do artefato.
