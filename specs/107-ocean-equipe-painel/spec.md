# Feature Specification: Ocean · Equipe no painel do consultor

**Feature Branch**: `107-ocean-equipe-painel`

**Created**: 2026-11-24

**Status**: Draft

**Input**: User description: "Rodar o Speckit para copiar o artefato Claude Ocean · Equipe (https://claude.ai/artifact/QDzQG1yriSbkjX1JrCwpFT) para o painel do consultor. O artefato tem abas Portfolio, Faturamento, Spec-send e Desempenho; em Portfolio há KPIs de vagas ativas, valor total líquido e previsão de fechamento, gráfico de vagas por prioridade e tabela filtrável de vagas (status, empresa, previsão, consultor, prioridade), com prioridade/observações/previsão guardadas só neste painel; vagas vindas da Base de Relacionamento, excluindo vagas internas da Ocean."

## Contexto

O Consultant Panel já publica e acompanha vagas do site (feature 102). O time de recrutamento usa um painel operacional separado (**Ocean · Equipe**, protótipo em artefato Claude) para conduzir o portfólio de vagas de clientes: priorizar, prever fechamento, acompanhar valor líquido, faturamento, envio de specs e desempenho.

Esta feature traz esse painel operacional para dentro do Consultant Panel autenticado, com a mesma informação e fluxos do protótipo, usando as vagas já cadastradas no painel (equivalente à “Base de Relacionamento”) e campos operacionais que existem só neste módulo Equipe — sem republicar esses campos no site.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consultor abre o Portfolio Equipe e vê o portfólio priorizado (Priority: P1)

No menu do Consultant Panel há a entrada **Equipe** (ou “Ocean · Equipe”). Ao abrir, a aba **Portfolio** mostra: (1) três indicadores — vagas ativas, valor total líquido e previsão de fechamento do mês selecionado; (2) distribuição de vagas ativas por prioridade (Alta, Média, Baixa e Sem prioridade); (3) lista de vagas ativas (Aberta, Kick-off e On-hold), ordenada por padrão da mais perto de fechar para a mais longe, com filtros de status, empresa, previsão de fechamento, consultor e prioridade, e ação para limpar filtros.

**Why this priority**: É o núcleo do artefato e o que o time usa no dia a dia para conduzir vagas.

**Independent Test**: Com vagas de cliente cadastradas e ao menos uma com prioridade e previsão, abrir Equipe → Portfolio e conferir KPIs, gráfico e lista filtrável.

**Acceptance Scenarios**:

1. **Given** um consultor logado, **When** abre Equipe, **Then** vê a aba Portfolio com os três indicadores, a seção de prioridade e a lista de vagas.
2. **Given** vagas ativas com e sem prioridade, **When** a seção “Vagas ativas por prioridade” carrega, **Then** cada faixa (Alta, Média, Baixa, Sem prioridade) reflete a contagem correta; vagas sem prioridade entram em “Sem prioridade”.
3. **Given** a lista de vagas, **When** o consultor aplica um ou mais filtros, **Then** só as vagas que atendem a todos os filtros aparecem; **When** clica em “Limpar filtros”, **Then** volta ao conjunto completo da aba.
4. **Given** várias vagas com previsão de fechamento, **When** a lista carrega sem ordenação customizada, **Then** aparece primeiro a vaga com previsão mais próxima (e por último as sem previsão ou mais distantes, de forma consistente e documentada na interface).
5. **Given** o seletor de mês em “Previsão de fechamento” no indicador, **When** o consultor troca o mês, **Then** o valor do indicador passa a refletir só as vagas com previsão naquele mês.
6. **Given** falha ao carregar dados do Portfolio, **When** a tela tenta exibir gráfico ou lista, **Then** o usuário vê mensagem clara de erro e pode tentar de novo; os demais blocos que já carregaram não “somem” sem explicação.

---

### User Story 2 - Consultor edita prioridade, observação e previsão só no Equipe (Priority: P1)

Na lista ou no detalhe operacional da vaga no Equipe, o consultor define **prioridade** (Alta / Média / Baixa / vazia), **observações** internas e **previsão de fechamento** (mês/ano ou data de referência do mês). Esses dados são gravados só no módulo Equipe: não aparecem na página pública da vaga nem alteram o cadastro “de publicação” além do necessário para o vínculo.

**Why this priority**: O próprio protótipo deixa explícito que prioridade, observações e previsão “são guardadas só neste painel”.

**Independent Test**: Alterar prioridade e previsão de uma vaga no Equipe, recarregar a página e conferir persistência; abrir a vaga no site e confirmar que esses campos não aparecem.

**Acceptance Scenarios**:

1. **Given** uma vaga ativa no Portfolio, **When** o consultor define prioridade Alta e salva, **Then** a lista e o gráfico passam a contar essa vaga em Alta após atualização.
2. **Given** previsão e observação preenchidas, **When** outro consultor com acesso ao painel abre o Equipe, **Then** vê os mesmos valores (dados compartilhados da equipe, não pessoais).
3. **Given** campos operacionais preenchidos, **When** a vaga é vista no site ou no formulário público, **Then** prioridade, observação e previsão não são exibidas.
4. **Given** o consultor limpa a prioridade, **When** salva, **Then** a vaga volta a contar como “Sem prioridade”.

---

### User Story 3 - Status operacional Kick-off e On-hold no Portfolio (Priority: P1)

Além de Aberta (já existente na publicação), o Portfolio trata vagas em condução com status operacionais **Kick-off** e **On-hold** (pausada). Vagas **Encerradas** não entram na lista padrão de ativas do Portfolio. O cadastro/publicação no menu Vagas continua existindo; o Equipe é a visão de condução.

**Why this priority**: A lista do artefato é definida como “Abertas, em Kick-off e pausadas (On-hold)”.

**Independent Test**: Marcar uma vaga como On-hold no Equipe e ver que continua no Portfolio filtrável por esse status; encerrar a vaga no fluxo de publicação e ver que sai das ativas do Portfolio.

**Acceptance Scenarios**:

1. **Given** uma vaga Aberta, **When** o consultor a coloca em Kick-off ou On-hold no Equipe, **Then** o status operacional muda na lista e nos filtros.
2. **Given** filtro de status = On-hold, **When** aplicado, **Then** só vagas On-hold aparecem.
3. **Given** uma vaga Encerrada, **When** o Portfolio de ativas carrega, **Then** ela não entra nos indicadores de “vagas ativas” nem na lista padrão.

---

### User Story 4 - Exclusão de vagas internas da Ocean no Portfolio (Priority: P1)

O Portfolio mostra apenas vagas de clientes em condução. Vagas internas da Ocean (recrutamento interno) não entram nos KPIs, no gráfico nem na lista do Equipe.

**Why this priority**: Regra explícita do protótipo.

**Independent Test**: Ter uma vaga marcada como interna e uma de cliente; abrir Portfolio e ver só a de cliente.

**Acceptance Scenarios**:

1. **Given** vagas internas e de cliente, **When** o Portfolio carrega, **Then** só as de cliente entram.
2. **Given** o menu Vagas (publicação no site), **When** aberto, **Then** continua listando conforme as regras atuais da feature 102 (esta feature não remove a gestão de vagas internas dali, se existirem).

---

### User Story 5 - Aba Faturamento (Priority: P2)

A aba **Faturamento** mostra o acompanhamento financeiro das vagas/colocações do portfólio (valores líquidos, períodos e status de faturamento), alinhado ao valor total líquido do Portfolio, para a equipe ver o que já foi ou será faturado.

**Why this priority**: Segunda aba do artefato; depende dos dados de valor já usados no Portfolio.

**Independent Test**: Com ao menos uma vaga com valor líquido e informação de faturamento, abrir a aba e conferir totais e linhas coerentes com o Portfolio.

**Acceptance Scenarios**:

1. **Given** consultor na aba Faturamento, **When** a aba carrega com dados, **Then** vê resumo e lista/tabela do período sem precisar sair do Equipe.
2. **Given** ausência de lançamentos no período, **When** a aba carrega, **Then** vê estado vazio explicativo (não um erro genérico).

---

### User Story 6 - Aba Spec-send (Priority: P2)

A aba **Spec-send** permite registrar e acompanhar envios de specs (perfis/candidatos) a clientes ligados às vagas do portfólio: o que foi enviado, para qual vaga/empresa, quando e situação do envio.

**Why this priority**: Terceira aba do artefato; fluxo diário de recrutamento, mas secundário ao Portfolio.

**Independent Test**: Registrar um envio de spec ligado a uma vaga ativa e vê-lo listado na aba após recarregar.

**Acceptance Scenarios**:

1. **Given** uma vaga ativa de cliente, **When** o consultor registra um Spec-send, **Then** o envio aparece na lista da aba com vaga, empresa e data.
2. **Given** filtros ou busca da aba (se houver), **When** aplicados, **Then** a lista restringe corretamente.

---

### User Story 7 - Aba Desempenho (Priority: P3)

A aba **Desempenho** mostra indicadores de performance da equipe/consultores no portfólio (ex.: vagas ativas por consultor, fechamentos no período, envios de spec), somente leitura a partir dos dados já gravados nas outras abas.

**Why this priority**: Fecha o conjunto do artefato; agrega o que Portfolio, Faturamento e Spec-send já produzem.

**Independent Test**: Com dados nas outras abas, abrir Desempenho e ver agregados coerentes (totais batem com as fontes).

**Acceptance Scenarios**:

1. **Given** dados de Portfolio e Spec-send, **When** Desempenho carrega, **Then** os números exibidos são consistentes com essas fontes no mesmo período.
2. **Given** nenhum dado no período, **When** a aba carrega, **Then** estado vazio claro.

---

### Edge Cases

- Vaga sem empresa/cliente, sem previsão ou sem consultor responsável: aparece na lista com “—” nos campos vazios e continua filtrável (ex.: “Sem previsão” / “Sem consultor” quando fizer sentido).
- Troca rápida de filtros ou de mês do KPI: a UI não mostra dados de uma resposta antiga sobrepondo a mais recente.
- Consultor sem permissão no Proposal: não acessa Equipe (mesma autenticação do painel).
- Valor líquido ausente: entra no KPI de “valor total líquido” como zero daquela vaga, sem quebrar o total.
- Muitas vagas: lista permanece usável (scroll/paginação conforme padrão do painel).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O Consultant Panel MUST oferecer um módulo **Equipe** acessível a usuários autenticados do Proposal, com abas **Portfolio**, **Faturamento**, **Spec-send** e **Desempenho**.
- **FR-002**: A aba Portfolio MUST exibir indicadores de: quantidade de vagas ativas; soma do valor total líquido das vagas ativas; e quantidade (ou valor, conforme o mesmo critério do protótipo) ligada à previsão de fechamento do mês selecionado.
- **FR-003**: A aba Portfolio MUST exibir a distribuição de vagas ativas por prioridade (Alta, Média, Baixa, Sem prioridade).
- **FR-004**: A aba Portfolio MUST listar vagas ativas nos status operacionais Aberta, Kick-off e On-hold, com filtros por status, empresa, previsão de fechamento, consultor e prioridade, e ação “Limpar filtros”.
- **FR-005**: A ordenação padrão da lista MUST priorizar a vaga com previsão de fechamento mais próxima.
- **FR-006**: O sistema MUST permitir criar/editar **prioridade**, **observações** e **previsão de fechamento** por vaga no Equipe, persistidos de forma exclusiva desse módulo (não exibidos no site).
- **FR-007**: O sistema MUST permitir alterar o **status operacional** da vaga no Equipe entre Aberta, Kick-off e On-hold, sem confundir com o encerramento de publicação no site quando forem conceitos distintos — se o status de publicação for reutilizado, a regra de equivalência MUST estar documentada nas Assumptions e respeitada na UI.
- **FR-008**: Vagas internas da Ocean MUST ser excluídas de todos os blocos do Equipe (KPIs, gráficos, listas das quatro abas).
- **FR-009**: Cada vaga no Equipe MUST poder ter **valor líquido** (monetário) usado no KPI e na aba Faturamento.
- **FR-010**: Cada vaga no Equipe MUST poder ter **consultor responsável** para filtro e Desempenho (padrão sugerido: autor da vaga, editável no Equipe).
- **FR-011**: A aba Faturamento MUST apresentar visão de acompanhamento financeiro do portfólio (totais e detalhe por vaga/período).
- **FR-012**: A aba Spec-send MUST permitir registrar e listar envios de specs vinculados a vagas do portfólio.
- **FR-013**: A aba Desempenho MUST apresentar indicadores agregados da equipe/consultores a partir dos dados do Equipe.
- **FR-014**: Falhas de carga MUST mostrar mensagem compreensível; estados vazios MUST ser distintos de erro.
- **FR-015**: A experiência visual MUST seguir o padrão já estabelecido do Consultant Panel (layout, tipografia e feedback), preservando a estrutura de informação do protótipo (abas, KPIs, gráfico, filtros, lista) — não é obrigatório replicar o tema escuro do artefato.
- **FR-016**: O menu/cadastro atual de **Vagas** (publicação no site) MUST continuar disponível; Equipe é módulo adicional de condução.

### Key Entities

- **Vaga (publicação)**: já existe; título, cliente/empresa, status de publicação, autor, etc.
- **Condução Equipe (por vaga)**: prioridade, observações, previsão de fechamento, status operacional (Aberta / Kick-off / On-hold), valor líquido, consultor responsável, flag ou critério de “vaga interna Ocean”.
- **Spec-send**: registro de envio de spec (vaga, destinatário/empresa, data, situação, notas opcionais).
- **Indicadores de desempenho**: agregações derivadas (não precisam ser entidade persistida própria se forem calculadas).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Um consultor encontra o Portfolio Equipe e identifica vagas ativas priorizadas em menos de 1 minuto após o login no painel.
- **SC-002**: Alterar prioridade ou previsão de uma vaga reflete na lista e no gráfico em até 5 segundos após salvar (em uso normal).
- **SC-003**: 100% das vagas internas da Ocean ficam de fora do Equipe em verificação manual com amostra controlada.
- **SC-004**: Em teste com pelo menos 20 vagas ativas, filtros combinados e “Limpar filtros” produzem o resultado esperado em todas as combinações cobertas pelo roteiro de aceite.
- **SC-005**: As quatro abas são acessíveis a partir do Equipe sem sair do painel autenticado.
- **SC-006**: Prioridade, observações e previsão não aparecem em nenhuma página pública da vaga no site.

## Assumptions

- O artefato Claude é a referência de **informação e fluxos**; a implementação adapta o visual ao Consultant Panel existente (constitution: consistência com o produto).
- “Base de Relacionamento” = vagas de cliente já geridas no Consultant Panel (feature 102), não uma integração nova com sistema externo nesta entrega.
- “Vaga interna Ocean” = marcada explicitamente no cadastro/condução (campo/flag); na ausência de legado, vagas existentes começam como não internas (entram no Equipe) até alguém marcá-las.
- Status operacional Kick-off / On-hold convive com Aberta; Encerrada continua sendo o fim da condução ativa e da publicação no site conforme regras atuais — no Equipe, Encerrada sai da visão de ativas.
- Valor líquido e dados de Faturamento são informados/editados no Equipe nesta fase (sem integração obrigatória com o ERP financeiro).
- Spec-send nesta fase é registro operacional (histórico de envios), não dispara e-mail automático a menos que já exista infraestrutura reutilizável trivial; o foco é listar e gravar.
- Desempenho é somente leitura/agregação; não há metas editáveis nesta entrega.
- Permissões: qualquer usuário autenticado do Proposal com acesso ao painel usa o Equipe; não há papel novo.
- Código-fonte completo do artefato não estava exportável; requisitos das abas Faturamento, Spec-send e Desempenho foram inferidos pelos rótulos e pelo papel operacional típico, priorizando Portfolio como MVP detalhado.
