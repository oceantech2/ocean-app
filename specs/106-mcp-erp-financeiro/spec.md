# Feature Specification: Claude Desktop conectado ao ERP financeiro (MCP)

**Feature Branch**: `106-mcp-erp-financeiro`

**Created**: 2026-11-24

**Status**: Draft

**Input**: User description: "Crie um MCP para o ERP também relacionado ao financeiro — utilize o Speckit. Conector Claude Desktop para usuários do Ocean App (ERP) consultarem e operarem o domínio financeiro (NFs, contas a pagar, fornecedores, bônus, férias, DH, fluxo de caixa e relatórios), com autenticação por usuário do ERP e mesmas permissões do painel."

## Contexto

A Ocean já oferece um conector Claude Desktop para o Consultant Panel (propostas e vagas). Os usuários do ERP financeiro interno (Ocean App) precisam do mesmo tipo de acesso: pedir em linguagem natural, pelo Claude Desktop, consultas e operações financeiras que hoje só fazem pela interface web — por exemplo, "quanto temos a pagar esta semana?", "liste as NFs do mês", "marque o DH como enviado ao financeiro" ou "qual o resumo do dashboard deste mês?".

Cada usuário do ERP (`admin` ou `visualizador`) conecta o Claude com o próprio login do ERP e autoriza o acesso. O Claude passa a agir com exatamente as mesmas permissões daquele usuário, inclusive a restrição de páginas visíveis e o bloqueio de escrita para `visualizador`.

Este conector é **separado** do conector do Consultant Panel: endereço próprio, login do ERP e ferramentas do domínio financeiro. As credenciais de um conector não servem no outro nem no ERP nem no painel.

## Clarifications

### Session 2026-11-24

- Q: Há ambiguidades críticas que bloqueiem o planejamento? → A: Não. Defaults da spec mantidos: conector separado do Proposal, consultas + escrita não destrutiva para admin, `visualizador` só leitura, módulos financeiros da constitution na fase 1; patrimônio/contratos/segurança/config fora.
- Q: Onde fica a tela de autorização? → A: No frontend do ERP (rota protegida própria), reutilizando o login do Ocean App — não no Consultant Panel.
- Q: Como isolar tokens do conector Proposal? → A: JWT com `app` e `aud` distintos do MCP do painel; validação de conexão/usuário específica do ERP.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Usuário do ERP conecta o Claude Desktop à própria conta (Priority: P1)

O usuário adiciona o conector do ERP no Claude Desktop (endereço exibido no ERP) e clica em "Conectar". Abre-se a tela do Ocean App: se não estiver logado, faz login normalmente; em seguida vê uma tela de autorização dizendo que o Claude quer acessar o ERP em nome dele e o que poderá fazer (consultas e, se for admin, operações não destrutivas). Ao clicar em "Permitir", volta ao Claude já conectado. Em Segurança ou na área de conta do ERP ele vê a conexão ativa e pode desconectá-la.

**Why this priority**: Sem conexão autenticada por usuário nenhuma outra história funciona, e é ela que garante que cada pessoa só faça o que o ERP já lhe permite.

**Independent Test**: Adicionar o endereço do conector no Claude Desktop, conectar com um usuário do ERP, conferir que o Claude lista as ferramentas financeiras; desconectar pelo ERP e conferir que o Claude perde o acesso.

**Acceptance Scenarios**:

1. **Given** um usuário ativo do ERP, **When** conecta o Claude Desktop e clica em "Permitir" na tela de autorização, **Then** volta ao Claude conectado e o Claude passa a enxergar as ações financeiras do ERP.
2. **Given** a tela de autorização aberta, **When** o usuário clica em "Cancelar", **Then** nenhuma conexão é criada e o Claude informa que o acesso foi negado.
3. **Given** um usuário não logado no ERP, **When** inicia a conexão, **Then** vê a tela de login do ERP e, após entrar, segue para a autorização sem precisar recomeçar.
4. **Given** um usuário inexistente, desativado ou sem senha, **When** tenta conectar, **Then** a conexão é recusada com mensagem clara.
5. **Given** uma conexão ativa, **When** o usuário abre a área do ERP que lista conexões Claude, **Then** vê o endereço do conector para copiar e as conexões (aplicativo, data de conexão e último uso).
6. **Given** uma conexão ativa, **When** o usuário clica em "Desconectar" e confirma, **Then** o Claude perde o acesso na próxima ação.
7. **Given** um usuário desativado depois de conectar, **When** o Claude tenta qualquer ação, **Then** a ação é recusada imediatamente.

---

### User Story 2 - Usuário consulta o financeiro pelo Claude (Priority: P1)

Com o Claude conectado, o usuário pergunta em linguagem natural por NFs (contas a receber), contas a pagar, fornecedores, bônus, férias, DHs, movimentos de fluxo de caixa e resumos/relatórios financeiros do período. O Claude responde com os mesmos dados que o ERP mostraria para aquele usuário (respeitando páginas que ele pode ver) e, quando útil, com o link para abrir o item no ERP.

**Why this priority**: Consultas são o uso mais frequente e de menor risco; já entregam valor (acompanhar pagamentos, recebíveis e indicadores) mesmo sem escrita.

**Independent Test**: Pedir ao Claude "liste as contas a pagar desta semana", "mostre as NFs de março", "resumo financeiro do mês", "liste os DHs pendentes"; conferir que os dados batem com o ERP para o mesmo usuário.

**Acceptance Scenarios**:

1. **Given** lançamentos cadastrados, **When** o usuário pede listagens com filtros de período, status ou termo (conforme cada módulo), **Then** o Claude recebe os mesmos registros que o ERP mostraria, com paginação quando a lista for longa.
2. **Given** um item específico (NF, conta, bônus, férias, DH, fornecedor), **When** o usuário pede os detalhes, **Then** o Claude recebe os dados exibidos no detalhe do ERP e o link para abrir no ERP.
3. **Given** o usuário pede um resumo ou relatório (dashboard, DRE, aging, receita, bônus mensal, etc.), **When** o Claude consulta, **Then** recebe os mesmos números e agregações que a tela correspondente do ERP no período pedido.
4. **Given** uma página ou módulo oculto para aquele usuário, **When** o Claude tenta consultar aquele módulo, **Then** a ação é recusada com a mesma regra de visibilidade do ERP.
5. **Given** um identificador inexistente, **When** o Claude pede o item, **Then** recebe a mensagem "não encontrado" do ERP.

---

### User Story 3 - Admin cria e edita lançamentos financeiros pelo Claude (Priority: P1)

O admin descreve ao Claude a criação ou alteração de NFs, contas a pagar, fornecedores, bônus, férias ou DHs. O Claude aplica as mesmas validações e regras do ERP; campos omitidos na edição mantêm o valor atual. Operações destrutivas (excluir) e alterações de segurança/configuração ficam de fora. O Claude devolve o identificador e o link do ERP para o admin revisar.

**Why this priority**: É o ganho de produtividade pedido no financeiro — lançar e ajustar registros por conversa, sem abrir cada tela.

**Independent Test**: Pedir ao Claude para criar uma conta a pagar; abrir o link no ERP e conferir os dados; pedir uma alteração e conferir; repetir com um usuário `visualizador` e conferir que a escrita é recusada.

**Acceptance Scenarios**:

1. **Given** um admin com permissão de escrita, **When** pede ao Claude para criar um registro com os campos obrigatórios do módulo, **Then** o registro é criado como no ERP e o Claude recebe o identificador e o link do ERP.
2. **Given** dados inválidos ou faltando, **When** o Claude tenta criar ou editar, **Then** nada é gravado e o Claude recebe a mesma mensagem de erro do ERP.
3. **Given** um registro existente, **When** o admin pede uma alteração parcial, **Then** só os campos pedidos mudam.
4. **Given** um usuário `visualizador`, **When** o Claude tenta criar ou editar, **Then** a ação é recusada com a mesma mensagem de permissão do ERP.
5. **Given** uma criação ou edição pelo Claude, **When** alguém consulta a auditoria, **Then** a ação aparece em nome do usuário e identificada como feita via Claude.
6. **Given** ações específicas já existentes no ERP (ex.: marcar DH como enviado ao financeiro ou ao CEO), **When** o admin pede pelo Claude, **Then** o estado muda exatamente como na tela do ERP.

---

### User Story 4 - Visualizador usa o Claude só para consulta (Priority: P2)

O `visualizador` conecta o Claude e consegue todas as consultas dos módulos que tem permissão de ver, mas nenhuma ferramenta de escrita é executada com sucesso; o Claude informa a restrição.

**Why this priority**: Garante o modelo de papéis do ERP sem precisar de um segundo produto.

**Independent Test**: Conectar com um `visualizador`, listar NFs com sucesso, tentar criar uma conta a pagar e conferir a recusa.

**Acceptance Scenarios**:

1. **Given** um `visualizador` conectado, **When** pede listagens e detalhes permitidos, **Then** recebe os dados normalmente.
2. **Given** um `visualizador` conectado, **When** pede qualquer criação, edição ou marcação de estado, **Then** a ação é recusada com a mensagem de somente leitura do ERP.

---

### Edge Cases

- **Sessão do Claude expirada**: o acesso se renova sozinho enquanto a conexão estiver ativa; após 30 dias sem uso, a conexão expira e o usuário precisa conectar de novo.
- **Mesmo usuário em vários computadores**: cada Claude Desktop conectado gera uma conexão própria, listada e desconectável individualmente.
- **Usuário desativado**: todas as conexões dele param na hora.
- **Pedido de autorização antigo ou adulterado**: a tela informa que o pedido expirou e orienta a conectar de novo pelo Claude.
- **Aplicativo que não é o Claude**: só são aceitos retornos para endereços oficiais do Claude, loopback local e endereços extras configurados pela Ocean.
- **Ação fora do escopo** (excluir lançamento, alterar usuários, mudar configuração, baixar comprovantes/arquivos): o Claude não tem essas ações; orienta a usar o ERP.
- **Muitos resultados**: listagens são paginadas; o Claude pode pedir as páginas seguintes.
- **Credencial do conector do Proposal**: MUST NOT funcionar neste conector do ERP, e vice-versa; nenhuma das duas serve para logar no ERP web.
- **Página oculta por configuração de visibilidade**: o Claude não consulta nem altera aquele módulo para aquele usuário.
- **Conflito de edição simultânea** pelo ERP e pelo Claude: vale a última gravação, como entre dois usuários no ERP.

## Requirements *(mandatory)*

### Functional Requirements

**Conexão e autenticação**

- **FR-001**: O sistema MUST oferecer um endereço público de conector do ERP que o Claude Desktop aceite como conector personalizado remoto, distinto do conector do Consultant Panel.
- **FR-002**: Conectar MUST exigir login do ERP (usuário e senha) e autorização explícita numa tela que mostra quem está conectando e o que o Claude poderá fazer no domínio financeiro.
- **FR-003**: Somente usuários ativos do ERP com senha definida MUST conseguir conectar; os demais são recusados com mensagem clara.
- **FR-004**: Toda ação do Claude MUST ser executada como o usuário que autorizou a conexão, com as mesmas permissões do ERP (`admin` com escrita onde o ERP permite; `visualizador` somente leitura) e as mesmas regras de páginas visíveis.
- **FR-005**: O sistema MUST reconferir a cada ação se a conexão continua ativa e se o usuário continua ativo; caso contrário, a ação é recusada na hora.
- **FR-006**: A credencial usada pelo Claude no conector do ERP MUST valer só para esse conector: MUST NOT servir para o ERP web, para o Consultant Panel nem para o conector MCP do Proposal; credenciais do ERP web e do Proposal MUST NOT servir para este conector.
- **FR-007**: A conexão MUST se manter ativa por até 30 dias sem uso, renovando-se automaticamente enquanto for usada.
- **FR-008**: O sistema MUST aceitar retornos de autorização apenas para os endereços oficiais do Claude, loopback local e endereços adicionais configurados pela Ocean.
- **FR-009**: O ERP MUST mostrar o endereço do conector (com ação de copiar) e as conexões ativas do usuário (aplicativo, data de conexão, último uso), com "Desconectar" mediante confirmação.
- **FR-010**: Conectar e desconectar MUST ser registrados na auditoria em nome do usuário.

**Consultas financeiras**

- **FR-011**: O Claude MUST poder listar e ver NFs (contas a receber) com os filtros de período/status já usados no ERP, com paginação.
- **FR-012**: O Claude MUST poder listar e ver contas a pagar com os filtros de período/status/tipo já usados no ERP, com paginação.
- **FR-013**: O Claude MUST poder listar e ver fornecedores/colaboradores ativos (e inativos quando o ERP já permitir filtrar), com os campos exibidos nas telas correspondentes.
- **FR-014**: O Claude MUST poder listar e ver bônus, férias e DHs com os filtros de período/status do ERP.
- **FR-015**: O Claude MUST poder consultar movimentos/saldos de fluxo de caixa e os resumos/relatórios financeiros já disponíveis no ERP para o usuário (incluindo indicadores do dashboard e relatórios agregados por período), sem inventar métricas novas.
- **FR-016**: Respostas de itens MUST incluir o link para abrir o registro no ERP quando o ERP tiver tela correspondente.

**Escrita não destrutiva (admin)**

- **FR-017**: O Claude MUST poder criar e editar NFs, contas a pagar, fornecedores, bônus, férias e DHs informando os campos do formulário do ERP; na edição, campos omitidos mantêm o valor atual.
- **FR-018**: O Claude MUST poder executar ações de estado já existentes nesses módulos (ex.: marcar DH como enviado ao financeiro ou ao CEO), com as mesmas regras do ERP.
- **FR-019**: Exclusão (incluindo soft delete), alteração de usuários/segurança, configuração do sistema, upload/download de arquivos e comprovantes, e qualquer ação destrutiva MUST NOT estar disponíveis ao Claude nesta fase.
- **FR-020**: Usuário `visualizador` MUST receber recusa em qualquer criação, edição ou ação de estado.

**Qualidade e auditoria**

- **FR-021**: Erros de validação, permissão ou item inexistente MUST ser devolvidos ao Claude com a mesma mensagem do ERP, sem gravar nada.
- **FR-022**: Criações, edições e ações de estado feitas pelo Claude MUST ser registradas na auditoria em nome do usuário e identificadas como feitas via Claude.
- **FR-023**: As descrições das ações e dos campos apresentadas ao Claude MUST estar em português e listar valores aceitos (status, tipos, períodos), para o Claude preencher corretamente sem tentativa e erro.
- **FR-024**: As regras de negócio, validações e mensagens MUST ser as já existentes no ERP; esta feature MUST NOT criar regras financeiras novas.

### Key Entities

- **Aplicativo conectado (ERP)**: aplicativo cliente (ex.: Claude) registrado para pedir acesso ao conector financeiro. Nome exibido, endereços de retorno permitidos, data de registro.
- **Conexão Claude do ERP**: autorização dada por um usuário do ERP a um aplicativo. Usuário, aplicativo, data de conexão, último uso, data de desconexão (quando houver).
- **Credenciais temporárias da conexão**: código de autorização de uso único (minutos) e credencial de renovação (até 30 dias sem uso), ligadas à conexão do ERP; armazenadas de forma que não possam ser reaproveitadas se vazarem do banco.
- **Usuário do ERP**: conta de `usuarios_app` com papel `admin` ou `visualizador` e páginas visíveis; é o ator em nome de quem o Claude opera.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Um usuário do ERP conecta o Claude Desktop à sua conta em menos de 2 minutos, sem ajuda técnica, seguindo apenas o endereço exibido no ERP.
- **SC-002**: 100% das ações feitas pelo Claude respeitam as mesmas permissões do ERP (0 escritas bem-sucedidas por `visualizador`; 0 acessos a módulos ocultos).
- **SC-003**: Uma conexão desconectada ou um usuário desativado perde o acesso pelo Claude já na ação seguinte (0 ações aceitas depois disso).
- **SC-004**: Uma consulta típica (ex.: contas a pagar da semana ou resumo do mês) é respondida por conversa em menos de 1 minuto, com os mesmos dados da tela do ERP.
- **SC-005**: Uma criação simples (ex.: conta a pagar) por conversa conclui em menos de 3 minutos, com os mesmos dados que teria se fosse criada no ERP.
- **SC-006**: 100% das criações, edições e ações de estado feitas pelo Claude aparecem na auditoria em nome do usuário e identificadas como via Claude.
- **SC-007**: 0 acessos ao ERP web, ao Proposal ou ao conector do Proposal usando a credencial deste conector financeiro.

## Assumptions

- Cada usuário usa o Claude Desktop com uma conta Claude que permite conectores personalizados; contratação e configuração da conta Claude estão fora do escopo.
- O conector é publicado junto com a API atual, num endereço público com HTTPS; em desenvolvimento, o teste usa túnel para expor a API local.
- O conector do ERP é independente do conector do Consultant Panel (feature 103): URLs, consentimento, tokens e ferramentas separados; a implementação pode reaproveitar o mesmo padrão de protocolo e OAuth, mas não mistura identidades nem escopos.
- Módulos da primeira fase: NFs, contas a pagar, fornecedores/colaboradores, bônus, férias, DH, fluxo de caixa (consulta) e resumos/relatórios já existentes. Patrimônio, contratos, calendário, auditoria como ferramenta MCP e segurança/configuração ficam fora desta fase (continuam só pelo ERP).
- Soft delete de fornecedores e exclusões de lançamentos continuam só pelo ERP.
- O Claude Desktop pede confirmação ao usuário antes de executar ações, conforme a configuração do próprio Claude; o sistema não acrescenta confirmação própria por ação.
- Não há chat embutido no ERP nem custo de uso de IA para a Ocean nesta feature; o processamento de linguagem é feito pela conta Claude de cada usuário.
- Limites de uso (ações por minuto) não fazem parte desta fase.
- Visibilidade de páginas e papéis `admin`/`visualizador` já existentes no ERP são a única fonte de autorização; não há perfil MCP paralelo.
