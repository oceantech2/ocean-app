# Contrato: ferramentas do conector ERP

Todas executam como o usuário da conexão (`recurso=erp`), chamando rotas do ERP. Resultado em `content[0].text` como JSON. Erros → `isError: true` com mensagem do ERP. Links: `link_erp` = `{ERP_APP_URL}` + path da tela.

Módulos ocultos pela visibilidade de páginas → recusa com mensagem clara. Escrita: só se o papel for `admin` (mesma regra das rotas com `require_admin`).

## NFs (contas a receber)

| Ferramenta | Anotações | Entrada | Rota |
|------------|-----------|---------|------|
| `listar_nfs` | leitura | `mes`, `ano`, `status`, `busca`, `pagina` | `nfs.listar_nfs` |
| `ver_nf` | leitura | `id` | `nfs.obter_nf` |
| `resumo_nfs` | leitura | `mes`, `ano` | `nfs.resumo_nfs` |
| `criar_nf` | escrita | campos de `NFCreate` | `nfs.criar_nf` |
| `editar_nf` | escrita | `id` + campos parciais | `nfs.atualizar_nf` |

## Contas a pagar

| Ferramenta | Anotações | Entrada | Rota |
|------------|-----------|---------|------|
| `listar_contas` | leitura | filtros de período/status/tipo já usados na rota | `contas.listar_contas` |
| `ver_conta` | leitura | `id` | `contas.obter_conta` |
| `criar_conta` | escrita | campos de criação da rota | `contas.criar_conta` |
| `editar_conta` | escrita | `id` + campos parciais | `contas.atualizar_conta` |

## Fornecedores

| Ferramenta | Anotações | Entrada | Rota |
|------------|-----------|---------|------|
| `listar_fornecedores` | leitura | `ativo`, `busca` | `colaboradores` listar |
| `ver_fornecedor` | leitura | `id` | obter |
| `criar_fornecedor` | escrita | campos do formulário | criar |
| `editar_fornecedor` | escrita | `id` + parciais | atualizar |

## Bônus / Férias / DH

| Ferramenta | Anotações | Entrada | Rota |
|------------|-----------|---------|------|
| `listar_bonus` / `ver_bonus` / `criar_bonus` / `editar_bonus` | leitura/escrita | filtros e campos das rotas | `bonus.*` |
| `listar_ferias` / `ver_ferias` / `criar_ferias` / `editar_ferias` | leitura/escrita | idem | `ferias.*` |
| `listar_dh` / `ver_dh` / `criar_dh` / `editar_dh` | leitura/escrita | idem | `dh.*` |
| `marcar_dh_enviado` | escrita | `id`, `destino` (`financeiro`\|`ceo`) | `dh.marcarEnviado` equivalente |

## Fluxo e relatórios (somente leitura)

| Ferramenta | Anotações | Entrada | Rota |
|------------|-----------|---------|------|
| `resumo_financeiro` | leitura | `mes`, `ano` | `relatorios.resumo_financeiro` |
| `dre_mensal` | leitura | período | `relatorios.dre_mensal` |
| `aging_recebiveis` | leitura | conforme rota | `relatorios.aging_recebiveis` |
| `pipeline_receita` | leitura | conforme rota | `relatorios.pipeline_receita` |
| `listar_movimentos_fluxo` | leitura | período | rota de fluxo/saldos existente |

## Fora do conector

Excluir registros, import/export XLSX, anexos/comprovantes, CRUD de categorias, patrimônio, contratos, calendário, auditoria como ferramenta, segurança/usuários/configuração.
