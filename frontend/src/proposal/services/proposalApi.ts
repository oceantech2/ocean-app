import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8001/api';

export const TOKEN_KEY = 'proposal_access_token';
export const USUARIO_KEY = 'proposal_usuario';
export const PAPEL_KEY = 'proposal_papel';
// Endereço a reabrir depois do login quando a sessão expira no meio da navegação
export const VOLTAR_KEY = 'proposal_voltar';

export type StatusProposta = 'aguardando' | 'visualizada' | 'assinada' | 'cancelada' | 'expirada';

export type ModeloId =
  | 'ocean'
  | 'executive-search'
  | 'offshore-talent'
  | 'outsourcing'
  | 'outplacement-development';
export type SetorId =
  | 'oil-gas'
  | 'energia'
  | 'infraestrutura'
  | 'mineracao'
  | 'tecnologia'
  | 'industria-servicos'
  | 'outros';
// Catálogo fixo de serviços do modelo Ocean (feature 105); a ordem canônica fica em ocean/v1/conteudo.ts
export type ServicoId =
  | 'inteligencia-de-mercado'
  | 'recrutamento-e-selecao'
  | 'assessment'
  | 'outplacement'
  | 'solucoes-personalizadas';
export type TipoInvestimento = 'retainer' | 'sucesso' | 'valor-fechado';
export type TaxaTipo = 'percentual' | 'valor';
export type Moeda = 'BRL' | 'USD';
export type Idioma = 'pt-BR' | 'en-US';

export interface Investimento {
  tipo: TipoInvestimento;
  taxa_tipo: TaxaTipo;
  taxa: string;
  entrada: number | null;
}

export interface Projeto {
  nome: string;
  investimentos: Investimento[];
}

export interface PropostaListItem {
  id: number;
  codigo: string;
  modelo: ModeloId | 'simples';
  modelo_nome: string;
  moeda: Moeda | null;
  idioma: Idioma | null;
  cliente_nome: string;
  // Formato novo: nome do primeiro projeto
  projeto_nome: string | null;
  projetos_total: number;
  data_proposta: string | null;
  cnpj: string | null;
  total: string | null;
  emitida_em: string;
  validade: string;
  status: StatusProposta;
  criado_por_usuario: string | null;
  observacoes_internas?: string | null;
}

export interface PropostaAssinatura {
  nome: string;
  email: string;
  assinada_em: string;
  ip: string;
  user_agent: string | null;
  conteudo_hash: string;
}

export interface AlteracaoCampo {
  campo: string;
  anterior: string | number | boolean | Investimento | Projeto | null;
  novo: string | number | boolean | Investimento | Projeto | null;
}

export interface PropostaEdicao {
  versao: number;
  editada_em: string;
  editado_por_usuario: string;
  alteracoes: AlteracaoCampo[];
}

export interface Proposta extends PropostaListItem {
  modelo_versao: number | null;
  setor: SetorId | null;
  consultor_nome: string | null;
  consultor_cargo: string | null;
  consultor_telefone: string | null;
  consultor_email: string | null;
  projeto_escopo: string | null;
  // Formato antigo (Executive Search v1/v2)
  garantia_meses: number | null;
  investimentos: Investimento[] | null;
  // Formato novo
  projetos: Projeto[] | null;
  shortlist: string | null;
  sla: string | null;
  garantia: string | null;
  validade_dias: number | null;
  // Modelo Ocean: serviços escolhidos e observações editadas ({imposto} é preenchido na página); null = padrão
  servicos?: ServicoId[] | null;
  observacoes_investimento?: string[] | null;
  observacoes_garantias?: string[] | null;
  // Imposto vigente no último salvamento; null = proposta anterior ao imposto mensal (exibe 19,55%)
  imposto_percentual: string | null;
  valor: string | null;
  imposto_ativo: boolean;
  aliquota: string | null;
  valor_imposto: string | null;
  visualizada_em: string | null;
  cancelada_em: string | null;
  assinatura: PropostaAssinatura | null;
  versao: number;
  atualizada_em: string | null;
  versao_visualizada_em: string | null;
  edicoes: PropostaEdicao[];
}

export interface PropostaListResponse {
  items: PropostaListItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface PropostaPayload {
  cliente_nome: string;
  cnpj: string;
  valor: string;
  imposto_ativo: boolean;
  aliquota: string | null;
  validade: string | null;
}

export interface PropostaModeloPayload {
  modelo: ModeloId;
  idioma: Idioma;
  moeda: Moeda;
  cliente_nome: string;
  data_proposta: string;
  setor: SetorId | '';
  consultor_nome: string;
  consultor_cargo: string;
  consultor_telefone: string;
  consultor_email: string;
  projeto_escopo: string | null;
  projetos: Projeto[];
  shortlist: string | null;
  sla: string | null;
  garantia: string | null;
  validade_dias: number;
  servicos?: ServicoId[];
  observacoes_investimento?: string[] | null;
  observacoes_garantias?: string[] | null;
}

export interface ConsultorPublico {
  nome: string;
  cargo: string;
  telefone: string;
  telefone_digitos: string;
  email: string;
}

export interface PropostaPublicaData {
  status: StatusProposta;
  pode_assinar: boolean;
  mensagem?: string;
  modelo?: ModeloId | 'simples';
  modelo_versao?: number;
  moeda?: Moeda;
  idioma?: Idioma | null;
  data_proposta?: string;
  setor?: SetorId;
  consultor?: ConsultorPublico;
  projeto_nome?: string | null;
  projeto_escopo?: string | null;
  garantia_meses?: number | null;
  investimentos?: Investimento[] | null;
  projetos?: Projeto[] | null;
  shortlist?: string | null;
  sla?: string | null;
  garantia?: string | null;
  servicos?: ServicoId[] | null;
  observacoes_investimento?: string[] | null;
  observacoes_garantias?: string[] | null;
  imposto_percentual?: string | null;
  cliente_nome?: string;
  cnpj?: string;
  valor?: string;
  imposto_ativo?: boolean;
  aliquota?: string | null;
  valor_imposto?: string | null;
  total?: string;
  emitida_em?: string;
  validade?: string;
  versao?: number;
  atualizada_em?: string | null;
  assinatura?: { nome: string; assinada_em: string } | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  usuario: string;
  papel: string;
}

export const proposalHttp = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

proposalHttp.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

proposalHttp.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const detail = error.response?.data?.detail;
    const semAcesso = status === 403 && detail === 'Usuário sem acesso ao Proposal';
    const isLogin = String(error.config?.url || '').includes('/proposal/auth/token');
    if ((status === 401 || semAcesso) && !isLogin) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USUARIO_KEY);
      localStorage.removeItem(PAPEL_KEY);
      if (window.location.pathname !== '/login') {
        sessionStorage.setItem(VOLTAR_KEY, `${window.location.pathname}${window.location.search}`);
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  },
);

const publicHttp = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

export async function login(username: string, password: string, totpCode?: string): Promise<LoginResponse> {
  const form = new URLSearchParams();
  form.append('username', username);
  form.append('password', password);
  if (totpCode) form.append('totp_code', totpCode);
  const { data } = await proposalHttp.post<LoginResponse>('/proposal/auth/token', form, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  return data;
}

export async function entrarSso(codigo: string): Promise<LoginResponse> {
  const { data } = await publicHttp.post<LoginResponse>('/proposal/auth/sso', { codigo });
  return data;
}

export async function obterMinhaSessao(): Promise<{ usuario: string; papel: string; acesso_equipe: boolean }> {
  const { data } = await proposalHttp.get<{ usuario: string; papel: string; acesso_equipe: boolean }>('/proposal/auth/me');
  return data;
}

export async function consultarConvite(token: string): Promise<{ usuario: string }> {
  const { data } = await publicHttp.post<{ usuario: string }>('/proposal/auth/convite/consultar', { token });
  return data;
}

export async function aceitarConvite(token: string, senha: string): Promise<LoginResponse> {
  const { data } = await publicHttp.post<LoginResponse>('/proposal/auth/convite/aceitar', { token, senha });
  return data;
}

export async function criarProposta(payload: PropostaModeloPayload): Promise<Proposta> {
  const { data } = await proposalHttp.post<Proposta>('/proposal/propostas/', payload);
  return data;
}

export async function obterProposta(id: number | string): Promise<Proposta> {
  const { data } = await proposalHttp.get<Proposta>(`/proposal/propostas/${id}`);
  return data;
}

export interface FiltrosPropostas {
  status: StatusProposta | '';
  empresa: string;
  modelo: ModeloId | 'simples' | '';
  projeto: string;
  data_de: string;
  data_ate: string;
  criado_por: string;
}

export async function listarPropostas(
  params: Partial<FiltrosPropostas> & { page?: number } = {},
): Promise<PropostaListResponse> {
  const { page, ...filtros } = params;
  const query = Object.fromEntries(
    Object.entries(filtros)
      .map(([chave, valor]) => [chave, typeof valor === 'string' ? valor.trim() : valor])
      .filter(([, valor]) => valor),
  );
  const { data } = await proposalHttp.get<PropostaListResponse>('/proposal/propostas/', {
    params: { ...query, page: page || 1 },
  });
  return data;
}

/** login → nome do consultor. */
export async function listarConsultores(): Promise<Record<string, string>> {
  const { data } = await proposalHttp.get<Record<string, string>>('/proposal/propostas/consultores');
  return data;
}

export async function salvarObservacoesProposta(id: number, texto: string | null): Promise<void> {
  await proposalHttp.put(`/proposal/propostas/${id}/observacoes`, { texto });
}

export async function salvarObservacoesVaga(id: number, texto: string | null): Promise<void> {
  await proposalHttp.put(`/proposal/vagas/${id}/observacoes`, { texto });
}

export async function listarAutores(): Promise<string[]> {
  const { data } = await proposalHttp.get<string[]>('/proposal/propostas/autores');
  return data;
}

export async function excluirProposta(id: number | string): Promise<void> {
  await proposalHttp.delete(`/proposal/propostas/${id}`);
}

export async function editarProposta(
  id: number | string,
  payload: PropostaPayload | PropostaModeloPayload,
): Promise<Proposta & { alterada: boolean }> {
  const { data } = await proposalHttp.put<Proposta & { alterada: boolean }>(`/proposal/propostas/${id}`, payload);
  return data;
}

export interface ImpostoVigente {
  percentual: string;
  ano: number | null;
  mes: number | null;
  origem: 'mes' | 'anterior' | 'padrao';
}

export async function obterImpostoVigente(): Promise<ImpostoVigente> {
  const { data } = await proposalHttp.get<ImpostoVigente>('/proposal/propostas/imposto-vigente');
  return data;
}

export async function cancelarProposta(id: number | string): Promise<Proposta> {
  const { data } = await proposalHttp.post<Proposta>(`/proposal/propostas/${id}/cancelar`);
  return data;
}

export interface ModeloPropostaPayload {
  divisao: ModeloId;
  nome: string;
  idioma: Idioma;
  moeda: Moeda;
  setor: SetorId | '';
  projeto_escopo: string | null;
  projetos: Projeto[];
  shortlist: string | null;
  sla: string | null;
  garantia: string | null;
  validade_dias: number;
  servicos?: ServicoId[];
  observacoes_investimento?: string[] | null;
  observacoes_garantias?: string[] | null;
}

export interface ModeloProposta extends Omit<ModeloPropostaPayload, 'setor'> {
  id: number;
  divisao_nome: string;
  setor: SetorId | null;
  criado_por_usuario: string;
  criado_em: string | null;
  atualizado_por_usuario: string | null;
  atualizado_em: string | null;
}

export interface ModeloPropostaListResponse {
  items: ModeloProposta[];
  total: number;
  page: number;
  page_size: number;
}

export async function listarModelosProposta(
  params: { divisao?: ModeloId | ''; nome?: string; page?: number; page_size?: number } = {},
): Promise<ModeloPropostaListResponse> {
  const query = Object.fromEntries(
    Object.entries(params)
      .map(([chave, valor]) => [chave, typeof valor === 'string' ? valor.trim() : valor])
      .filter(([, valor]) => valor),
  );
  const { data } = await proposalHttp.get<ModeloPropostaListResponse>('/proposal/modelos/', { params: query });
  return data;
}

export async function obterModeloProposta(id: number | string): Promise<ModeloProposta> {
  const { data } = await proposalHttp.get<ModeloProposta>(`/proposal/modelos/${id}`);
  return data;
}

export async function criarModeloProposta(payload: ModeloPropostaPayload): Promise<ModeloProposta> {
  const { data } = await proposalHttp.post<ModeloProposta>('/proposal/modelos/', payload);
  return data;
}

export async function editarModeloProposta(id: number | string, payload: ModeloPropostaPayload): Promise<ModeloProposta> {
  const { data } = await proposalHttp.put<ModeloProposta>(`/proposal/modelos/${id}`, payload);
  return data;
}

export async function excluirModeloProposta(id: number | string): Promise<void> {
  await proposalHttp.delete(`/proposal/modelos/${id}`);
}

export type AreaVaga = 'financas' | 'tecnologia' | 'comercial' | 'rh' | 'operacoes';
export type NivelVaga = 'gerencia' | 'diretoria' | 'vp' | 'c-level' | 'especialista' | 'coordenacao';
export type StatusVaga = 'aberta' | 'encerrada';

export interface VagaPayload {
  titulo: string;
  area: AreaVaga | '';
  nivel: NivelVaga | '';
  localidade: string;
  resumo: string;
  descricao: string | null;
  responsabilidades: string | null;
  requisitos: string;
  diferenciais: string | null;
  cliente: string | null;
  codigo_planilha: string | null;
}

export interface Vaga extends Omit<VagaPayload, 'area' | 'nivel'> {
  id: number;
  slug: string;
  area: AreaVaga;
  nivel: NivelVaga;
  status: StatusVaga;
  criado_por_usuario: string;
  criado_em: string | null;
  atualizado_por_usuario: string | null;
  atualizado_em: string | null;
  encerrada_em: string | null;
  candidaturas_total: number;
  candidaturas_pendentes: number;
  pode_editar: boolean;
  observacoes_internas?: string | null;
}

export interface Candidatura {
  id: number;
  nome: string;
  email: string;
  telefone: string;
  linkedin: string | null;
  localidade: string;
  cargo_atual: string;
  empresa_atual: string;
  cargo_2: string | null;
  empresa_2: string | null;
  cargo_3: string | null;
  empresa_3: string | null;
  idade: number | null;
  nacionalidade: string | null;
  formacao: string | null;
  experiencia: string | null;
  ingles: string | null;
  outros_idiomas: string | null;
  pretensao_min: string;
  pretensao_max: string;
  disponibilidade: string | null;
  mobilidade: string | null;
  curriculo_nome: string | null;
  /** Link do Google Drive depois que a planilha salvou o arquivo */
  curriculo_url?: string | null;
  criada_em: string | null;
  planilha_status: 'enviada' | 'pendente';
  planilha_enviada_em: string | null;
  planilha_erro: string | null;
}

export async function listarVagas(params: { status?: StatusVaga | ''; busca?: string } = {}): Promise<Vaga[]> {
  const query = Object.fromEntries(
    Object.entries(params)
      .map(([chave, valor]) => [chave, typeof valor === 'string' ? valor.trim() : valor])
      .filter(([, valor]) => valor),
  );
  const { data } = await proposalHttp.get<{ items: Vaga[] }>('/proposal/vagas/', { params: query });
  return data.items;
}

export async function obterVaga(id: number | string): Promise<Vaga> {
  const { data } = await proposalHttp.get<Vaga>(`/proposal/vagas/${id}`);
  return data;
}

export async function criarVaga(payload: VagaPayload): Promise<Vaga> {
  const { data } = await proposalHttp.post<Vaga>('/proposal/vagas/', payload);
  return data;
}

export async function editarVaga(id: number | string, payload: VagaPayload): Promise<Vaga> {
  const { data } = await proposalHttp.put<Vaga>(`/proposal/vagas/${id}`, payload);
  return data;
}

export async function mudarStatusVaga(id: number | string, acao: 'encerrar' | 'reabrir'): Promise<Vaga> {
  const { data } = await proposalHttp.post<Vaga>(`/proposal/vagas/${id}/${acao}`);
  return data;
}

export async function excluirVaga(id: number | string): Promise<void> {
  await proposalHttp.delete(`/proposal/vagas/${id}`);
}

export async function listarCandidaturas(vagaId: number | string): Promise<Candidatura[]> {
  const { data } = await proposalHttp.get<Candidatura[]>(`/proposal/vagas/${vagaId}/candidaturas`);
  return data;
}

export async function reenviarPlanilha(vagaId: number | string): Promise<{ enviadas: number; pendentes: number }> {
  const { data } = await proposalHttp.post<{ enviadas: number; pendentes: number }>(
    `/proposal/vagas/${vagaId}/reenviar-planilha`,
  );
  return data;
}

export async function baixarCurriculo(candidaturaId: number | string): Promise<Blob> {
  const { data } = await proposalHttp.get<Blob>(`/proposal/vagas/candidaturas/${candidaturaId}/curriculo`, {
    responseType: 'blob',
  });
  return data;
}

export interface PerfilConsultor {
  nome: string | null;
  cargo: string | null;
  telefone: string | null;
  email: string | null;
  atualizado_em?: string | null;
}

export async function obterPerfil(): Promise<PerfilConsultor> {
  const { data } = await proposalHttp.get<PerfilConsultor>('/proposal/perfil');
  return data;
}

export async function salvarPerfil(payload: PerfilConsultor): Promise<PerfilConsultor> {
  const { data } = await proposalHttp.put<PerfilConsultor>('/proposal/perfil', payload);
  return data;
}

// Conector do Claude (feature 103)
export interface PedidoClaude {
  cliente_nome: string;
  usuario: string;
  mcp_url: string;
}

export interface ConexaoClaude {
  id: number;
  cliente_nome: string;
  criado_em: string;
  ultimo_uso_em: string | null;
}

export interface ConexoesClaude {
  mcp_url: string;
  items: ConexaoClaude[];
}

export async function obterPedidoClaude(pedido: string): Promise<PedidoClaude> {
  const { data } = await proposalHttp.get<PedidoClaude>('/mcp/oauth/pedido', { params: { pedido } });
  return data;
}

export async function responderPedidoClaude(pedido: string, aprovar: boolean): Promise<string> {
  const { data } = await proposalHttp.post<{ redirect_url: string }>('/mcp/oauth/consentir', { pedido, aprovar });
  return data.redirect_url;
}

export async function listarConexoesClaude(): Promise<ConexoesClaude> {
  const { data } = await proposalHttp.get<ConexoesClaude>('/mcp/conexoes');
  return data;
}

export async function desconectarClaude(id: number): Promise<void> {
  await proposalHttp.delete(`/mcp/conexoes/${id}`);
}

// Equipe (feature 107)
export type PrioridadeEquipe = 'alta' | 'media' | 'baixa' | null;
export type StatusOperacional = 'aberta' | 'kickoff' | 'on_hold';
export type FaturamentoStatus = 'pendente' | 'faturado' | 'nao_aplica';

export interface VagaEquipeItem {
  vaga_id: number;
  titulo: string;
  empresa: string;
  status_publicacao: string;
  status_operacional: StatusOperacional;
  prioridade: PrioridadeEquipe;
  previsao_fechamento: string | null;
  valor_liquido: string | null;
  faturamento_status: FaturamentoStatus;
  consultor_usuario_id: number | null;
  consultor_nome: string;
  observacoes: string | null;
  interna_ocean: boolean;
}

export interface PortfolioEquipe {
  kpis: {
    vagas_ativas: number;
    valor_total_liquido: string;
    previsao_fechamento_count: number;
    previsao_mes: number;
    previsao_ano: number;
  };
  por_prioridade: { prioridade: string; quantidade: number }[];
  vagas: VagaEquipeItem[];
  filtros: { empresas: string[]; consultores: { id: number; nome: string }[] };
}

export interface VagaEquipePatch {
  prioridade?: string | null;
  observacoes?: string | null;
  previsao_fechamento?: string | null;
  limpar_previsao?: boolean;
  status_operacional?: StatusOperacional;
  valor_liquido?: number | null;
  limpar_valor?: boolean;
  faturamento_status?: FaturamentoStatus;
  consultor_usuario_id?: number | null;
  interna_ocean?: boolean;
}

export async function obterPortfolioEquipe(params: Record<string, string | number | undefined> = {}): Promise<PortfolioEquipe> {
  const query = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
  const { data } = await proposalHttp.get<PortfolioEquipe>('/proposal/equipe/portfolio', { params: query });
  return data;
}

export async function atualizarVagaEquipe(vagaId: number, payload: VagaEquipePatch): Promise<VagaEquipeItem> {
  const { data } = await proposalHttp.patch<VagaEquipeItem>(`/proposal/equipe/vagas/${vagaId}`, payload);
  return data;
}

export async function obterFaturamentoEquipe(params: { mes?: number; ano?: number } = {}) {
  const { data } = await proposalHttp.get<{
    totais: Record<string, string>;
    valor_total: string;
    vagas: VagaEquipeItem[];
  }>('/proposal/equipe/faturamento', { params });
  return data;
}

export interface SpecSendItem {
  id: number;
  vaga_id: number;
  vaga_titulo: string;
  empresa: string;
  titulo: string;
  situacao: string;
  enviado_em: string;
  notas: string | null;
  criado_por_usuario: string;
  criado_em: string | null;
}

export async function listarSpecSends(vagaId?: number): Promise<SpecSendItem[]> {
  const { data } = await proposalHttp.get<{ items: SpecSendItem[] }>('/proposal/equipe/spec-sends', {
    params: vagaId ? { vaga_id: vagaId } : undefined,
  });
  return data.items;
}

export async function criarSpecSend(payload: {
  vaga_id: number;
  titulo: string;
  enviado_em: string;
  empresa?: string;
  situacao?: string;
  notas?: string;
}): Promise<SpecSendItem> {
  const { data } = await proposalHttp.post<SpecSendItem>('/proposal/equipe/spec-sends', payload);
  return data;
}

export async function excluirSpecSend(id: number): Promise<void> {
  await proposalHttp.delete(`/proposal/equipe/spec-sends/${id}`);
}

export async function obterDesempenhoEquipe(params: { mes?: number; ano?: number } = {}) {
  const { data } = await proposalHttp.get<{
    mes: number;
    ano: number;
    vagas_ativas: number;
    valor_total_liquido: string;
    spec_sends_periodo: number;
    vagas_encerradas_periodo: number;
    por_consultor: { consultor: string; vagas_ativas: number; valor_liquido: string }[];
  }>('/proposal/equipe/desempenho', { params });
  return data;
}

export async function consultarPublica(codigo: string): Promise<PropostaPublicaData> {
  // Com sessão do Proposal na mesma origem, a abertura pela Ocean não conta como visualização do cliente
  const token = localStorage.getItem(TOKEN_KEY);
  const { data } = await publicHttp.get<PropostaPublicaData>(`/public/propostas/${encodeURIComponent(codigo)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  return data;
}

export async function assinarPublica(
  codigo: string,
  payload: { nome: string; email: string; aceite: boolean; versao: number | undefined },
): Promise<PropostaPublicaData> {
  const { data } = await publicHttp.post<PropostaPublicaData>(
    `/public/propostas/${encodeURIComponent(codigo)}/assinar`,
    payload,
  );
  return data;
}

export function mensagemErro(error: unknown, padrao: string): string {
  const err = error as { response?: { data?: { detail?: unknown } } };
  if (!err?.response) return 'Não foi possível conectar. Tente novamente.';
  const detail = err.response.data?.detail;
  return typeof detail === 'string' && detail ? detail : padrao;
}
