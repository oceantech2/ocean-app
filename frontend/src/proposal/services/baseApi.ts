// Painel do Consultor lido da Base de Dados (briefing de 08/12/2026).
// Fica num arquivo próprio para não misturar com o módulo Equipe antigo (feature 107), que lia o banco de vagas.
import { proposalHttp } from './proposalApi';

export interface PainelDocs {
  obs: Record<string, { text: string }>;
  pri: Record<string, { p: string }>;
  prev: Record<string, { mes: string }>;
  fat: Record<string, { em: string; pg: string }>;
  ord: Record<string, { ids: string[] }>;
}

export interface EnvelopeBase {
  lido_em: string | null;
  erro: string | null;
  pode_editar: boolean;
  painel: PainelDocs;
}

export interface OutplacementBase {
  nome: string;
  ultima: string;
  proxima: string;
  resumo: string;
  atualizado: string;
}

export interface VagaBase {
  id: string;
  vaga: string;
  vaga_exib: string;
  empresa: string;
  tipo: 'Recrutamento' | 'Outplacement' | string;
  prioridade: string;
  situacao: string;
  consultores: string;
  valor_total: number | null;
  valor_emitido: number;
  valor_liquido: number | null;
  status: string;
  link: string;
  abertura: string;
  outplacement?: OutplacementBase;
}

export interface PortfolioBase extends EnvelopeBase {
  resumo: { ativas: number; valor: number };
  vagas: VagaBase[];
}

export interface CobrancaBase {
  chave: string;
  id: string;
  obs_id: string;
  vaga: string;
  vaga_exib: string;
  empresa: string;
  tipo: string;
  valor: number | null;
  aprovacao: string;
  conclusao: string;
  consultores: string;
  link: string;
  aberta: boolean;
  situacao: string;
  mes: string;
}

export interface FaturamentoBase extends EnvelopeBase {
  resumo: { n: number; total: number; retainer: number };
  linhas: CobrancaBase[];
}

export interface SpecSendBase {
  id: string;
  nome: string;
  cargo: string;
  empresa: string;
  ultimas: string[];
  resumo: string;
  ingles: string;
  outros: string;
  mobilidade: string;
  mobdet: string;
  min: number | null;
  max: number | null;
  local: string;
  target: string[];
}

export interface SpecSendPagina extends EnvelopeBase {
  total: number;
  linhas: SpecSendBase[];
}

export interface IndicadorBase {
  indicador: string;
  meta: number;
  realizado: number | null;
  conferencia: string;
  obs: string;
}

export interface CardDesempenho {
  consultor: string;
  area: string;
  indicadores: IndicadorBase[];
  prioridades: string;
  resultados: string;
  desenvolvimento: string;
}

export interface DesempenhoBase extends EnvelopeBase {
  semana: string;
  semanas: string[];
  cards: CardDesempenho[];
  tem_lancamentos: boolean;
}

const BASE = '/proposal/equipe/base';

export async function obterPortfolioBase(atualizar = false) {
  const { data } = await proposalHttp.get<PortfolioBase>(`${BASE}/portfolio`, { params: { atualizar } });
  return data;
}

export async function obterFaturamentoBase(atualizar = false) {
  const { data } = await proposalHttp.get<FaturamentoBase>(`${BASE}/faturamento`, { params: { atualizar } });
  return data;
}

export async function obterSpecSendBase(atualizar = false) {
  const { data } = await proposalHttp.get<SpecSendPagina>(`${BASE}/spec-send`, { params: { atualizar } });
  return data;
}

export async function obterDesempenhoBase(semana?: string, atualizar = false) {
  const { data } = await proposalHttp.get<DesempenhoBase>(`${BASE}/desempenho`, { params: { semana, atualizar } });
  return data;
}

export async function gravarDocPainel(colecao: keyof PainelDocs, chave: string, dados: Record<string, unknown>) {
  const { data } = await proposalHttp.put(`${BASE}/painel/${colecao}/${encodeURIComponent(chave)}`, dados);
  return data;
}

// ---------- formatação (igual ao artefato) ----------
export const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const moedaOuTraco = (v: number | null | undefined) => (v == null ? '—' : brl.format(v));
export const dataBR = (isoDate: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : isoDate || '—';
};
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const rotuloMes = (ym: string) => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym || '');
  if (!m) return '—';
  const nome = MESES[Number(m[2]) - 1] || ym;
  return Number(m[1]) === new Date().getFullYear() ? nome : `${nome} ${m[1]}`;
};
export const normTxt = (s: string) =>
  String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
