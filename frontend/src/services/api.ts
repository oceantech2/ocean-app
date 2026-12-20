import axios from 'axios';
import {
  AcessoProposalFornecedor,
  CancelamentoIgnorado,
  LiberacaoProposalResultado,
  LoginResponse,
  UsuarioAppCreatePayload,
  UsuarioAppUpdatePayload,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8001/api';

// Criar instância do axios
const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor para adicionar token JWT
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

const AUTH_STORAGE_KEYS = [
  'access_token',
  'usuario',
  'papel',
  'permissoes',
  'paginas_visibilidade',
  'acesso_proposal',
] as const;

function clearAuthStorage() {
  for (const key of AUTH_STORAGE_KEYS) {
    localStorage.removeItem(key);
  }
}

function isAuthTokenRequest(url?: string): boolean {
  if (!url) return false;
  return url.includes('/auth/token');
}

// Interceptor de resposta: redireciona para login somente quando a sessão autenticada expirou
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const detail = error.response?.data?.detail ?? '';
    const requestUrl = error.config?.url ?? '';
    // Não tratar 401 do próprio login (credenciais/2FA) como sessão expirada
    if (
      status === 401 &&
      detail !== '2FA_REQUIRED' &&
      !isAuthTokenRequest(requestUrl) &&
      localStorage.getItem('access_token')
    ) {
      clearAuthStorage();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// A aba precisa ser aberta de forma síncrona no clique; abrir depois do await faz o navegador bloquear como pop-up.
async function abrirArquivoEmNovaAba(path: string, nomeArquivo?: string | null) {
  const janela = window.open('', '_blank');
  try {
    const res = await api.get(path, { responseType: 'blob' });
    const type = (res.headers['content-type'] as string) || 'application/octet-stream';
    const url = URL.createObjectURL(new Blob([res.data], { type }));
    if (janela) {
      janela.location.href = url;
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = nomeArquivo || 'arquivo';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  } catch (e: any) {
    janela?.close();
    const data = e?.response?.data;
    if (data instanceof Blob) {
      try {
        e.response.data = JSON.parse(await data.text());
      } catch {
        // corpo não é JSON; mantém o erro original
      }
    }
    throw e;
  }
}

// Auth Service
export const authService = {
  login: async (username: string, password: string, totpCode?: string): Promise<LoginResponse> => {
    const formData = new URLSearchParams();
    formData.append('username', username);
    formData.append('password', password);
    if (totpCode) formData.append('totp_code', totpCode);

    const response = await api.post('/auth/token', formData, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    // Persistência parcial só no 200; setAuth no Login completa papel/permissões/páginas
    localStorage.setItem('access_token', response.data.access_token);
    localStorage.setItem('usuario', response.data.usuario);

    return response.data;
  },

  logout: () => {
    clearAuthStorage();
  },

  getCurrentUser: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },

  proposalSso: async (): Promise<{ codigo: string; expira_em: string }> => {
    const response = await api.post('/auth/proposal-sso');
    return response.data;
  },
};

// Acesso de fornecedores ao Proposal (admin)
export const proposalAcessosService = {
  listar: () => api.get<AcessoProposalFornecedor[]>('/proposal-acessos/'),
  liberar: (fornecedorIds: number[]) =>
    api.post<{ resultados: LiberacaoProposalResultado[] }>('/proposal-acessos/liberar', { fornecedor_ids: fornecedorIds }),
  novoConvite: (fornecedorId: number) =>
    api.post<{ token: string; expira_em: string; usuario: string }>(`/proposal-acessos/${fornecedorId}/convite`),
  revogar: (fornecedorId: number) => api.post(`/proposal-acessos/${fornecedorId}/revogar`),
};

// Colaboradores
export const colaboradoresService = {
  listar: (skip = 0, limit = 100, ativo?: boolean, opts?: { tipo?: 'colaborador' | 'fornecedor'; elegivel_equipe?: boolean }) =>
    api.get('/colaboradores', {
      params: {
        skip,
        limit,
        ativo,
        tipo: opts?.tipo,
        elegivel_equipe: opts?.elegivel_equipe,
      },
    }),

  obter: (id: number) =>
    api.get(`/colaboradores/${id}`),

  criar: (dados: any) =>
    api.post('/colaboradores', dados),

  atualizar: (id: number, dados: any) =>
    api.put(`/colaboradores/${id}`, dados),

  deletar: (id: number) =>
    api.delete(`/colaboradores/${id}`),

  excluirPermanente: (id: number) =>
    api.delete(`/colaboradores/${id}/permanente`),

  importarXlsx: (arquivo: File) => {
    const fd = new FormData();
    fd.append('file', arquivo);
    return api.post('/colaboradores/importar-xlsx', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  exportarXlsx: async () => {
    const res = await api.get('/colaboradores/exportar-xlsx', { responseType: 'blob' });
    const url = window.URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'colaboradores_ocean.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};

/** Alias da coleção unificada — Férias e demais telas novas usam /fornecedores. */
export const fornecedoresService = {
  listar: (skip = 0, limit = 100, ativo?: boolean, opts?: { tipo?: 'colaborador' | 'fornecedor'; elegivel_equipe?: boolean }) =>
    api.get('/fornecedores', {
      params: {
        skip,
        limit,
        ativo,
        tipo: opts?.tipo,
        elegivel_equipe: opts?.elegivel_equipe,
      },
    }),

  obter: (id: number) =>
    api.get(`/fornecedores/${id}`),

  criar: (dados: any) =>
    api.post('/fornecedores', dados),

  atualizar: (id: number, dados: any) =>
    api.put(`/fornecedores/${id}`, dados),

  deletar: (id: number) =>
    api.delete(`/fornecedores/${id}`),
};

// NFs
function normalizarPayloadNf(dados: Record<string, unknown>) {
  const out = { ...dados };
  for (const k of ['numero', 'data_emissao', 'data_vencimento', 'data_ent_pgto', 'data_pagamento']) {
    if (k in out && (out[k] === '' || out[k] === undefined)) out[k] = null;
  }
  if ('valor_imposto' in out && (out.valor_imposto === '' || out.valor_imposto === undefined)) {
    out.valor_imposto = null;
  }
  return out;
}

export const nfsService = {
  listar: (skip = 0, limit = 100, mes?: number, ano?: number, status?: string, incluir_arquivadas = false, fornecedor_id?: number) =>
    api.get('/nfs', { params: { skip, limit, mes, ano, status_filtro: status, incluir_arquivadas, fornecedor_id } }),

  arquivar: (id: number, arquivada: boolean) =>
    api.put(`/nfs/${id}`, { arquivada }),

  obter: (id: number) =>
    api.get(`/nfs/${id}`),

  criar: (dados: any) =>
    api.post('/nfs', normalizarPayloadNf(dados)),

  atualizar: (id: number, dados: any) =>
    api.put(`/nfs/${id}`, normalizarPayloadNf(dados)),

  deletar: (id: number) =>
    api.delete(`/nfs/${id}`),

  resumo: (mes?: number, ano?: number) =>
    api.get('/nfs/resumo/total', { params: { mes, ano } }),

  importarXlsx: (arquivo: File, on_conflict?: 'reject' | 'update') => {
    const fd = new FormData();
    fd.append('file', arquivo);
    return api.post<{
      ok: number;
      atualizados: number;
      erros: Array<{
        linha?: number;
        numero?: string;
        motivo?: 'duplicado_arquivo' | 'duplicado_cadastro' | 'conflito_origem' | string;
        origem_existente?: 'manual' | 'maggo' | string;
        nf_id?: number;
      }>;
      cancelamentos_ignorados?: CancelamentoIgnorado[];
    }>(
      '/nfs/importar-xlsx',
      fd,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        params: on_conflict ? { on_conflict } : undefined,
      },
    );
  },

  deletarTodas: (params?: { mes?: number; ano?: number }) =>
    api.delete('/nfs/todas', { params }),

  exportarXlsx: async (params?: { mes?: number; ano?: number }) => {
    const res = await api.get('/nfs/exportar-xlsx', { params, responseType: 'blob' });
    const url = window.URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nfs_ocean.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  uploadAnexo: (nfId: number, arquivo: File) => {
    const fd = new FormData();
    fd.append('arquivo', arquivo);
    return api.post(`/nfs/${nfId}/anexo`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },

  downloadAnexo: (nfId: number, nome?: string | null) =>
    abrirArquivoEmNovaAba(`/nfs/${nfId}/anexo`, nome),

  deleteAnexo: (nfId: number) =>
    api.delete(`/nfs/${nfId}/anexo`),
};

// Contas
export type ContaPagarCreatePayload = {
  descricao: string;
  categoria?: string | null;
  subcategoria?: string | null;
  valor: number;
  data_vencimento?: string | null;
  data_pagamento?: string | null;
  fornecedor_id?: number | null;
  caixa?: string | null;
  tipo_despesa?: 'fixo' | 'variavel' | 'imposto_das';
  repetir_meses?: number | null;
};

export type ContaPagarUpdatePayload = Partial<Omit<ContaPagarCreatePayload, 'repetir_meses'>> & {
  pago?: boolean;
};

export const contasService = {
  listar: (skip = 0, limit = 100, categoria?: string, pago?: boolean, subcategoria?: string) =>
    api.get('/contas', { params: { skip, limit, categoria, pago, subcategoria } }),

  obter: (id: number) =>
    api.get(`/contas/${id}`),

  catalogoCategorias: () =>
    api.get('/contas/categorias'),

  criarCategoria: (nome: string) =>
    api.post('/contas/categorias', { nome }),

  atualizarCategoria: (id: number, nome: string) =>
    api.patch(`/contas/categorias/${id}`, { nome }),

  excluirCategoria: (id: number) =>
    api.delete(`/contas/categorias/${id}`),

  criarSubcategoriaRh: (nome: string) =>
    api.post('/contas/categorias/subcategorias-rh', { nome }),

  atualizarSubcategoriaRh: (id: number, nome: string) =>
    api.patch(`/contas/categorias/subcategorias-rh/${id}`, { nome }),

  excluirSubcategoriaRh: (id: number) =>
    api.delete(`/contas/categorias/subcategorias-rh/${id}`),

  criar: (dados: ContaPagarCreatePayload) =>
    api.post('/contas', dados),

  atualizar: (id: number, dados: ContaPagarUpdatePayload) =>
    api.put(`/contas/${id}`, dados),

  editarDatasLote: (
    ids: number[],
    datas: { data_vencimento?: string; data_pagamento?: string },
  ) =>
    api.post<{ processados: number; ignorados: number }>('/contas/acoes/editar-datas', {
      ids,
      ...datas,
    }),

  deletar: (id: number) =>
    api.delete(`/contas/${id}`),

  importarXlsx: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post('/contas/importar-xlsx', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },

  exportarXlsx: async (params?: {
    categoria?: string;
    subcategoria?: string;
    pago?: boolean;
    mes?: number;
    ano?: number;
  }) => {
    const res = await api.get('/contas/exportar-xlsx', { params, responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `contas_${params?.ano || 'todos'}${params?.mes ? '_' + String(params.mes).padStart(2, '0') : ''}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  },

  uploadComprovante: (contaId: number, arquivo: File) => {
    const fd = new FormData();
    fd.append('arquivo', arquivo);
    return api.post(`/contas/${contaId}/comprovante`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },

  downloadComprovante: (contaId: number, nome?: string | null) =>
    abrirArquivoEmNovaAba(`/contas/${contaId}/comprovante`, nome),

  removerComprovante: (contaId: number) =>
    api.delete(`/contas/${contaId}/comprovante`),
};

// Bônus / Comissões
export const bonusService = {
  listar: (skip = 0, limit = 100, colaborador_id?: number, mes?: number, ano?: number, nf_id?: number, tipo?: 'comissao' | 'bonus') =>
    api.get('/bonus', { params: { skip, limit, colaborador_id, mes, ano, nf_id, tipo: tipo || 'comissao' } }),

  obter: (id: number) =>
    api.get(`/bonus/${id}`),

  criar: (dados: any) =>
    api.post('/bonus', dados),

  atualizar: (id: number, dados: any) =>
    api.put(`/bonus/${id}`, dados),

  excluir: (id: number) =>
    api.delete(`/bonus/${id}`),

  liberar: (id: number) =>
    api.post(`/bonus/${id}/liberar`),

  pagar: (id: number) =>
    api.post(`/bonus/${id}/pagar`),

  liberarLote: (ids: number[]) =>
    api.post<{ processados: number; ignorados: number }>('/bonus/acoes/liberar', { ids }),

  pagarLote: (ids: number[]) =>
    api.post<{ processados: number; ignorados: number }>('/bonus/acoes/pagar', { ids }),
};

// Férias
export const feriasService = {
  listar: (skip = 0, limit = 100, colaborador_id?: number, ano?: number) =>
    api.get('/ferias', { params: { skip, limit, colaborador_id, ano } }),

  obter: (id: number) =>
    api.get(`/ferias/${id}`),

  criar: (dados: any) =>
    api.post('/ferias', dados),

  criarColetivas: (dados: { ano: number; data_inicio: string; data_fim: string; colaborador_ids: number[]; aprovado: boolean }) =>
    api.post<{ criados: number; dias: number; ignorados: number[] }>('/ferias/coletivas', dados),

  atualizar: (id: number, dados: any) =>
    api.put(`/ferias/${id}`, dados),

  deletar: (id: number) =>
    api.delete(`/ferias/${id}`),
};

// DH
export const dhService = {
  listar: (skip = 0, limit = 100, mes?: number, ano?: number, colaborador?: string) =>
    api.get('/dh', { params: { skip, limit, mes, ano, colaborador } }),

  obter: (id: number) =>
    api.get(`/dh/${id}`),

  criar: (dados: any) =>
    api.post('/dh', dados),

  deletar: (id: number) =>
    api.delete(`/dh/${id}`),

  marcarEnviado: (id: number, enviado_para: 'financeiro' | 'ceo') =>
    api.put(`/dh/${id}/marcar-enviado`, {}, { params: { enviado_para } }),
};

// Relatórios
export const relatoriosService = {
  faturamentoLiquidoMes: (ano: number) =>
    api.get('/relatorios/faturamento-liquido-mes', { params: { ano } }),

  fechamentosPorTipo: (ano?: number, mes?: number) =>
    api.get('/relatorios/fechamentos-por-tipo', { params: { ano, mes } }),

  faturamentoPorCliente: (ano?: number, limite?: number) =>
    api.get('/relatorios/faturamento-por-cliente', { params: { ano, limite } }),

  bonusMensal: (ano: number) =>
    api.get('/relatorios/bonus-mensal', { params: { ano } }),

  propostasEnviadas: (ano?: number) =>
    api.get('/relatorios/propostas-enviadas', { params: { ano } }),

  contratosAssinados: (ano?: number) =>
    api.get('/relatorios/contratos-assinados', { params: { ano } }),

  placementPorConsultor: (ano?: number) =>
    api.get('/relatorios/placement-por-consultor', { params: { ano } }),

  resumoFinanceiro: (ano?: number, mes?: number, mesAte?: number) => {
    const params: Record<string, number> = {};
    if (ano != null) params.ano = ano;
    if (mes != null) params.mes = mes;
    if (mesAte != null) params.mes_ate = mesAte;
    return api.get('/relatorios/resumo-financeiro', { params });
  },

  dreMensal: (ano: number) =>
    api.get('/relatorios/dre-mensal', { params: { ano } }),

  /** `faixa` (ex.: trimestre) só é usada quando `mes` é null. */
  pipelineReceita: (ano: number, mes?: number | null, faixa?: { de: number; ate: number } | null) => {
    const params: Record<string, number> = { ano };
    if (mes != null) params.mes = mes;
    else if (faixa) Object.assign(params, { mes_de: faixa.de, mes_ate: faixa.ate });
    return api.get('/relatorios/pipeline-receita', { params });
  },

  receitaCaixa: (ano: number, mes?: number | null, faixa?: { de: number; ate: number } | null) => {
    const params: Record<string, number> = { ano };
    if (mes != null) params.mes = mes;
    else if (faixa) Object.assign(params, { mes_de: faixa.de, mes_ate: faixa.ate });
    return api.get('/relatorios/receita-caixa', { params });
  },

  /** Estoque global — sem ano/mês */
  agingRecebiveis: () => api.get('/relatorios/aging-recebiveis'),

  /** Próximo recebimento (estoque global, vencimento ≥ hoje) */
  proximoRecebimento: () => api.get('/relatorios/proximo-recebimento'),

  custoPorCategoria: (ano: number, mesAte: number, mesDe: number = 1) =>
    api.get('/relatorios/custo-por-categoria', {
      params: { ano, mes_ate: mesAte, mes_de: mesDe },
    }),
};

// Auditoria
export const auditoriaService = {
  listar: (skip = 0, limit = 100, entidade?: string, usuario?: string, acao?: string) =>
    api.get('/auditoria', { params: { skip, limit, entidade, usuario, acao } }),
  limpar: () => api.delete('/auditoria'),
};

// Metas financeiras
export const metasService = {
  listar: (ano?: number) =>
    api.get('/metas', { params: { ano } }),

  progresso: (mes: number, ano: number) =>
    api.get('/metas/progresso', { params: { mes, ano } }),

  definir: (mes: number, ano: number, valor_meta: number) =>
    api.put('/metas', { mes, ano, valor_meta }),

  obterPeriodo: (mes: number, ano: number) =>
    api.get('/metas/periodo', { params: { mes, ano } }),

  salvarPeriodo: (payload: {
    mes: number;
    ano: number;
    meta_liquida: number;
    aliquota_periodo: number;
    confirmar_atualizacao_massa?: boolean;
  }) => api.put('/metas/periodo', payload),
};

// Documentos do colaborador
export const documentosService = {
  listar: (colaboradorId: number) =>
    api.get(`/documentos/colaborador/${colaboradorId}`),

  upload: (colaboradorId: number, arquivo: File) => {
    const fd = new FormData();
    fd.append('arquivo', arquivo);
    return api.post(`/documentos/colaborador/${colaboradorId}`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Retorna a URL de download (com o token embutido não é possível via <a>, então baixamos via blob)
  download: async (documentoId: number, nomeOriginal: string) => {
    const res = await api.get(`/documentos/download/${documentoId}`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeOriginal;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  deletar: (documentoId: number) =>
    api.delete(`/documentos/${documentoId}`),
};

// Alertas
export const alertasService = {
  preview: () => api.get('/alertas'),
  enviar: () => api.post('/alertas/enviar'),
};

// Configurações (usuários do app)
export const configuracoesService = {
  listar: () => api.get('/configuracoes'),
  criar: (dados: UsuarioAppCreatePayload) => api.post('/configuracoes', dados),
  atualizar: (id: number, dados: UsuarioAppUpdatePayload) => api.put(`/configuracoes/${id}`, dados),
  deletar: (id: number) => api.delete(`/configuracoes/${id}`),
  obterPaginasVisibilidade: () => api.get<{ paginas: Record<string, boolean> }>('/configuracoes/paginas-visibilidade'),
  atualizarPaginasVisibilidade: (paginas: Record<string, boolean>) =>
    api.put<{ paginas: Record<string, boolean> }>('/configuracoes/paginas-visibilidade', { paginas }),
  obterLimiarAlertaFluxo: () =>
    api.get<{ limiar_percentual: number }>('/configuracoes/limiar-alerta-fluxo'),
  salvarLimiarAlertaFluxo: (limiar_percentual: number) =>
    api.put<{ limiar_percentual: number }>('/configuracoes/limiar-alerta-fluxo', { limiar_percentual }),
  listarImpostosProposta: () => api.get<ImpostoProposta[]>('/configuracoes/imposto-proposta'),
  salvarImpostoProposta: (dados: { ano: number; mes: number; percentual: number }) =>
    api.put<ImpostoProposta>('/configuracoes/imposto-proposta', dados),
};

export interface ImpostoProposta {
  ano: number;
  mes: number;
  percentual: number;
  atualizado_em: string | null;
  atualizado_por: string | null;
}

// Saldos (Fluxo de Caixa / Conta Investimento)
export const saldosService = {
  listar: (mes?: number, ano?: number, conta?: string) =>
    api.get('/saldos', { params: { mes, ano, conta } }),
  criar: (dados: any) => api.post('/saldos', dados),
  atualizar: (id: number, dados: any) => api.put(`/saldos/${id}`, dados),
  deletar: (id: number) => api.delete(`/saldos/${id}`),
};

// Impostos
export const impostosService = {
  listar: (ano?: number) => api.get('/impostos', { params: { ano } }),
  deContas: (ano: number) => api.get('/impostos/de-contas', { params: { ano } }),
  criar: (dados: any) => api.post('/impostos', dados),
  atualizar: (id: number, dados: any) => api.put(`/impostos/${id}`, dados),
  deletar: (id: number) => api.delete(`/impostos/${id}`),
};

// 2FA
export const twofaService = {
  status: () => api.get('/auth/2fa/status'),
  setup: () => api.post('/auth/2fa/setup'),
  ativar: (codigo: string) => {
    const fd = new FormData();
    fd.append('codigo', codigo);
    return api.post('/auth/2fa/ativar', fd, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  },
  desativar: () => api.post('/auth/2fa/desativar'),
};

// Conector Claude MCP do ERP (feature 106)
export type PedidoClaudeErp = {
  cliente_nome: string;
  usuario: string;
  mcp_url: string;
};

export type ConexaoClaudeErp = {
  id: number;
  cliente_nome: string;
  criado_em: string | null;
  ultimo_uso_em: string | null;
};

export const mcpErpService = {
  obterPedido: async (pedido: string) => {
    const { data } = await api.get<PedidoClaudeErp>('/mcp-erp/oauth/pedido', { params: { pedido } });
    return data;
  },
  consentir: async (pedido: string, aprovar: boolean) => {
    const { data } = await api.post<{ redirect_url: string }>('/mcp-erp/oauth/consentir', { pedido, aprovar });
    return data.redirect_url;
  },
  listarConexoes: async () => {
    const { data } = await api.get<{ mcp_url: string; items: ConexaoClaudeErp[] }>('/mcp-erp/conexoes');
    return data;
  },
  desconectar: (id: number) => api.delete(`/mcp-erp/conexoes/${id}`),
};

// Patrimônio
export const patrimonioService = {
  listar: (params?: { colaborador_id?: number; status?: string; tipo?: string }) =>
    api.get('/patrimonio', { params }),

  criar: (dados: any) =>
    api.post('/patrimonio', dados),

  atualizar: (id: number, dados: any) =>
    api.put(`/patrimonio/${id}`, dados),

  deletar: (id: number) =>
    api.delete(`/patrimonio/${id}`),
};

export const contasCorrentesService = {
  listar: (ativas = true) => api.get('/contas-correntes', { params: { ativas } }),
  criar: (dados: { nome: string; banco: string; agencia?: string; numero?: string }) =>
    api.post('/contas-correntes', dados),
  atualizar: (id: number, dados: Record<string, unknown>) =>
    api.put(`/contas-correntes/${id}`, dados),
};

// Fluxo de Caixa — Movimentos Manuais
export const fluxoMovimentosService = {
  listar: (mes?: number, ano?: number, conta?: string) =>
    api.get('/fluxo-movimentos', { params: { mes, ano, conta } }),

  criar: (dados: {
    tipo: 'receita' | 'despesa';
    descricao: string;
    valor: number;
    data_movimento: string;
    conta: string;
  }) =>
    api.post('/fluxo-movimentos', dados),

  deletar: (id: number) =>
    api.delete(`/fluxo-movimentos/${id}`),

  transferir: (dados: {
    origem: string;
    destino: string;
    valor: number;
    data_movimento: string;
    observacao?: string;
  }) =>
    api.post('/fluxo-transferencias', dados),

  desfazerTransferencia: (parId: string) =>
    api.delete(`/fluxo-transferencias/${parId}`),
};

// Histórico Colaboradores
export const historicoService = {
  listar: (colaboradorId: number) =>
    api.get(`/historico/${colaboradorId}`),

  criar: (colaboradorId: number, dados: { cargo: string; salario: number; data_inicio: string; data_fim?: string; observacao?: string }) =>
    api.post(`/historico/${colaboradorId}`, dados),

  deletar: (historicoId: number) =>
    api.delete(`/historico/${historicoId}`),
};

// Arquivos NFs
export const arquivosNfsService = {
  listar: () => api.get('/arquivos-nfs/'),
  upload: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post('/arquivos-nfs/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  downloadUrl: (nome: string) => `${API_BASE_URL}/arquivos-nfs/download/${encodeURIComponent(nome)}`,
  deletar: (nome: string) => api.delete(`/arquivos-nfs/${encodeURIComponent(nome)}`),
};

export default api;
