import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { nfsService, contasCorrentesService, impostosService, bonusService, colaboradoresService } from '../services/api';
import { mensagemErro, detalheObjeto } from '../utils/erros';
import CampoObservacao from '../components/CampoObservacao';
import {
  ContaCorrente, NF, Bonus, ComissaoLinhaForm, Colaborador, CancelamentoIgnorado, SituacaoNF,
} from '../types';
import { caixaInicialForm, rotuloContaOrigem } from '../utils/fluxoCaixaMovimentos';
import { aplicarCalculoFiscal, calcularImpostoLiquido, codigoSlot1, validarAliquota } from '../utils/nfValores';
import { anosCompetencia, mapaAliquotas, textoTooltipAliquota } from '../utils/aliquotaMes';
import type { VisaoReceita } from '../utils/metaPeriodo';
import { cardsResumoReceber, type ChaveCardReceber } from '../utils/resumoReceber';
import { usePageFilters, useAuthStore, useNotifStore } from '../store';
import Pagination from '../components/Pagination';
import ComissoesLinhasForm from '../components/ComissoesLinhasForm';
import { exportarCSV } from '../utils/export';
import { ACCEPT_NF, motivoArquivoNf } from '../utils/anexoNf';
import toast from 'react-hot-toast';
import ActionButton from '../components/ActionButton';
import Modal from '../components/Modal';
import BarraFiltros, {
  CampoFiltro, FILTRO_INPUT, FiltroIntervaloData, FiltroIntervaloValor, SecaoFiltros, type ChipFiltro,
} from '../components/BarraFiltros';
import {
  INTERVALO_VALOR_VAZIO, SEM_VALOR, dentroDoIntervaloData, dentroDoIntervaloValor, descreverIntervalo,
  intervaloDataAtivo, intervaloValorAtivo, moedaBR, opcoesDistintas, type IntervaloData, type IntervaloValor,
} from '../utils/filtrosAvancados';
import { anosPermitidosContasPagar } from '../utils/contasPagarFiltroMes';
import { PAGE_TITLE_STICKY_CLASS } from '../utils/pageHeaderSticky';

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const ANO_ATUAL = new Date().getFullYear();
const OPCOES_PAGINA = [15, 25, 50, 100];

function tipoLabel(tipo: string) {
  if (tipo === 'parcelamento') return 'Parcela';
  if (tipo === 'sucesso') return 'Sucesso';
  return 'Retainer';
}

function tipoColor(tipo: string) {
  if (tipo === 'parcelamento') return 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400';
  if (tipo === 'sucesso') return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400';
  return 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400';
}

function rowBg(status: string) {
  if (status === 'paga') return 'bg-green-50 dark:bg-[#15241c] hover:bg-green-100 dark:hover:bg-[#1c3328]';
  if (status === 'pendente') return 'bg-yellow-50 dark:bg-[#242015] hover:bg-yellow-100 dark:hover:bg-[#332c18]';
  if (status === 'cancelada') return 'bg-red-50 dark:bg-[#241515] hover:bg-red-100 dark:hover:bg-[#331c1c]';
  return 'bg-orange-50 dark:bg-[#241c15] hover:bg-orange-100 dark:hover:bg-[#332818]';
}

function stickyBg(status: string) {
  if (status === 'paga') return 'bg-green-50 dark:bg-[#15241c] group-hover:bg-green-100 dark:group-hover:bg-[#1c3328]';
  if (status === 'pendente') return 'bg-yellow-50 dark:bg-[#242015] group-hover:bg-yellow-100 dark:group-hover:bg-[#332c18]';
  if (status === 'cancelada') return 'bg-red-50 dark:bg-[#241515] group-hover:bg-red-100 dark:group-hover:bg-[#331c1c]';
  return 'bg-orange-50 dark:bg-[#241c15] group-hover:bg-orange-100 dark:group-hover:bg-[#332818]';
}

function statusColor(s: string) {
  if (s === 'paga') return 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-400';
  if (s === 'vencida') return 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-400';
  if (s === 'cancelada') return 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400';
  return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-400';
}
function statusLabel(s: string) {
  if (s === 'paga') return 'Recebida';
  if (s === 'vencida') return 'Vencida';
  if (s === 'cancelada') return 'Cancelada';
  return 'Pendente';
}

function origemLabel(origem?: string | null) {
  return origem === 'manual' ? 'Manual' : 'Maggo';
}

function motivoImportLabel(motivo?: string) {
  if (motivo === 'conflito_origem') return 'Conflito de origem (já existe em Maggo)';
  if (motivo === 'duplicado_cadastro') return 'Duplicado no cadastro Manual';
  if (motivo === 'duplicado_arquivo') return 'Duplicado no arquivo';
  return motivo || 'erro';
}

const MSG_DATA_PAGAMENTO = 'Informe a data de pagamento para marcar como recebido.';
const MSG_CONFIRMAR_CANCELAMENTO =
  'Cancelar esta conta? Receita, imposto e todas as comissões vinculadas deixarão de ser considerados nos cálculos.';

type PagamentoEstado = 'pendente' | 'recebido' | 'cancelada';

const ROTULO_CANCELAMENTO_IGNORADO: Record<CancelamentoIgnorado['motivo'], string> = {
  recebida_no_ocean: 'Recebida no Ocean, cancelada na planilha',
  reativada_no_ocean: 'Reativada no Ocean, cancelada na planilha',
};

function estadoPagamentoInicial(nf: NF): PagamentoEstado {
  if (nf.status === 'cancelada') return 'cancelada';
  return nf.data_pagamento ? 'recebido' : 'pendente';
}

function situacaoPayload(estado: PagamentoEstado): SituacaoNF {
  if (estado === 'recebido') return 'recebida';
  return estado;
}
const MSG_NF_EXIGE_EMISSAO = 'Informe a data de emissão junto com o número da NF.';

function bonusToLinha(b: Bonus): ComissaoLinhaForm {
  return {
    id: b.id,
    colaborador_id: b.colaborador_id,
    mes: b.mes,
    ano: b.ano,
    atividades: b.atividades?.length ? b.atividades : (b.etapa ? [b.etapa] : []),
    percentual: b.percentual ?? 0,
    liberado: b.liberado,
    pago: b.pago,
  };
}

function validarComissoes(linhas: ComissaoLinhaForm[]): string | null {
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const vazio = !l.colaborador_id && !l.atividades.length && !l.percentual;
    if (vazio) continue;
    if (!l.colaborador_id || !l.atividades.length || !l.percentual) {
      return `Comissão linha ${i + 1}: preencha fornecedor, atividade e percentual`;
    }
    if (l.percentual <= 0) return `Comissão linha ${i + 1}: percentual deve ser maior que zero`;
  }
  return null;
}

function comissoesPayload(linhas: ComissaoLinhaForm[]) {
  return linhas
    .filter((l) => l.colaborador_id && l.atividades.length && l.percentual > 0)
    .map((l) => ({
      id: l.id,
      colaborador_id: l.colaborador_id,
      mes: l.mes,
      ano: l.ano,
      atividades: l.atividades,
      percentual: l.percentual,
    }));
}

const FORM_INICIAL = {
  numero: '', razao_social: '', posicao: '', candidato: '',
  valor_bruto: '', aliquota_imposto: '', valor_imposto: '', valor_liquido: '',
  data_ent_pgto: '', data_emissao: '', data_vencimento: '',
  data_pagamento: '',
  pagamento_estado: 'pendente' as PagamentoEstado,
  caixa: '',
  tipo: 'retainer' as 'retainer' | 'sucesso' | 'parcelamento',
  id_vaga: '', observacoes: '',
};

const INPUT = 'border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm w-full';
const INPUT_RO = INPUT + ' bg-gray-50 dark:bg-gray-900/40 text-gray-600 dark:text-gray-400 cursor-not-allowed';

type ColunaGrade = { label: string; campo: string | null; className: string; width: string };

const COLUNAS_TODAS: ColunaGrade[] = [
  { label: 'ID', campo: 'id_vaga', width: '4.5rem', className: '' },
  { label: 'Projeto', campo: 'posicao', width: '8.5rem', className: 'sticky left-0 z-[2] shadow-[4px_0_8px_-4px_rgba(0,0,0,0.12)]' },
  { label: 'Modelo', campo: 'tipo', width: '6.5rem', className: '' },
  { label: 'Bruto', campo: 'valor_bruto', width: '6.5rem', className: '' },
  { label: 'Imposto', campo: 'valor_imposto', width: '5.5rem', className: '' },
  { label: 'Líquido', campo: 'valor_liquido', width: '6.5rem', className: '' },
  { label: 'Data de aprovação', campo: 'data_ent_pgto', width: '6.5rem', className: '' },
  { label: 'Observações', campo: 'observacoes', width: '12rem', className: '' },
  { label: 'NF', campo: 'numero', width: '4.5rem', className: '' },
  { label: 'Nota fiscal', campo: null, width: '7rem', className: '' },
  { label: 'Emissão', campo: 'data_emissao', width: '5.5rem', className: '' },
  { label: 'Vencimento', campo: 'data_vencimento', width: '5.5rem', className: '' },
  { label: 'Pagamento', campo: 'data_pagamento', width: '5.5rem', className: '' },
  { label: 'Lançamento', campo: 'criado_em', width: '7rem', className: '' },
  { label: 'Conta corrente', campo: 'caixa', width: '7rem', className: '' },
  { label: 'Status', campo: 'status', width: '5.5rem', className: '' },
  { label: 'Ações', campo: null, width: '8rem', className: 'sticky right-0 z-[2] shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.12)]' },
];

const CAMPO_VALOR_OCULTO: Record<VisaoReceita, string> = { liquido: 'valor_bruto', bruto: 'valor_liquido' };

const CAMPOS_DATA_RECEBER: { valor: keyof NF; rotulo: string }[] = [
  { valor: 'data_ent_pgto', rotulo: 'Aprovação' },
  { valor: 'data_emissao', rotulo: 'Emissão' },
  { valor: 'data_vencimento', rotulo: 'Vencimento' },
  { valor: 'data_pagamento', rotulo: 'Pagamento' },
  { valor: 'criado_em', rotulo: 'Lançamento' },
];
const INTERVALO_DATA_RECEBER: IntervaloData = { campo: 'data_ent_pgto', de: '', ate: '' };

const ESTILO_CARD_RECEBER: Record<ChaveCardReceber, { caixa: string; rotulo: string; valor: string }> = {
  total: {
    caixa: 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800',
    rotulo: 'text-blue-600 dark:text-blue-400',
    valor: 'text-blue-700 dark:text-blue-300',
  },
  recebido: {
    caixa: 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800',
    rotulo: 'text-green-600 dark:text-green-400',
    valor: 'text-green-700 dark:text-green-300',
  },
  pendente: {
    caixa: 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800',
    rotulo: 'text-yellow-700 dark:text-yellow-400',
    valor: 'text-yellow-700 dark:text-yellow-300',
  },
  vencido: {
    caixa: 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800',
    rotulo: 'text-red-600 dark:text-red-400',
    valor: 'text-red-700 dark:text-red-300',
  },
};

function colunasDaVisao(visao: VisaoReceita): ColunaGrade[] {
  return COLUNAS_TODAS.filter((c) => c.campo !== CAMPO_VALOR_OCULTO[visao]);
}

const TABELA_CLASSE = 'w-full text-sm border-collapse table-fixed min-w-[1324px]';

export default function NFs() {
  const papel = useAuthStore((s) => s.papel);
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkHandled = useRef(false);
  const { nfsMes, nfsAno, nfsStatus, nfsSemNumero, nfsVisao, setNfsFilters, setNfsVisao } = usePageFilters();
  const colunas = colunasDaVisao(nfsVisao);
  const triggerNotifRefresh = useNotifStore((s) => s.triggerNotifRefresh);
  const triggerCalendarioRefresh = useNotifStore((s) => s.triggerCalendarioRefresh);

  const [nfs, setNfs] = useState<NF[]>([]);
  const [aliquotaPorMes, setAliquotaPorMes] = useState<Record<string, number>>({});
  const [contasCorrentes, setContasCorrentes] = useState<ContaCorrente[]>([]);
  const [loading, setLoading] = useState(true);
  const [resumo, setResumo] = useState<any>(null);
  const [pagina, setPagina] = useState(0);
  const [itensPorPagina, setItensPorPagina] = useState(100);
  const [sortField, setSortField] = useState<string>('data_emissao');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    if (sortField === CAMPO_VALOR_OCULTO[nfsVisao]) {
      setSortField(nfsVisao === 'bruto' ? 'valor_bruto' : 'valor_liquido');
    }
  }, [nfsVisao, sortField]);

  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<NF | null>(null);
  const [criando, setCriando] = useState(false);
  const [form, setForm] = useState({ ...FORM_INICIAL });
  const [salvando, setSalvando] = useState(false);
  const [mostrarArquivadas, setMostrarArquivadas] = useState(false);
  const [conflitoNfId, setConflitoNfId] = useState<number | null>(null);
  const [arquivoNfForm, setArquivoNfForm] = useState<File | null>(null);
  const [uploadingAnexo, setUploadingAnexo] = useState<number | null>(null);
  const anexoInputRef = useRef<HTMLInputElement>(null);
  const importXlsxRef = useRef<HTMLInputElement>(null);
  const [importandoXlsx, setImportandoXlsx] = useState(false);
  const [importPendente, setImportPendente] = useState<File | null>(null);
  const [dialogImportConflito, setDialogImportConflito] = useState(false);
  const [cancelamentosIgnorados, setCancelamentosIgnorados] = useState<CancelamentoIgnorado[] | null>(null);

  const [pagarModal, setPagarModal] = useState<NF | null>(null);
  const [comissoesLinhas, setComissoesLinhas] = useState<ComissaoLinhaForm[]>([]);
  const [fornecedores, setFornecedores] = useState<Colaborador[]>([]);
  const [dataPagamentoForm, setDataPagamentoForm] = useState('');
  const [caixaReceberForm, setCaixaReceberForm] = useState('');
  const [busca, setBusca] = useState('');
  const [filtroTipo, setFiltroTipo] = useState<'' | NF['tipo']>('');
  const [filtroFornecedor, setFiltroFornecedor] = useState('');
  const [intervaloData, setIntervaloData] = useState<IntervaloData>(INTERVALO_DATA_RECEBER);
  const [intervaloValor, setIntervaloValor] = useState<IntervaloValor>(INTERVALO_VALOR_VAZIO);
  const [filtroOrigem, setFiltroOrigem] = useState<'' | 'manual' | 'maggo'>('');
  const [filtroConta, setFiltroConta] = useState('');
  const [filtroAnexo, setFiltroAnexo] = useState<'' | 'com' | 'sem'>('');
  const headScrollRef = useRef<HTMLDivElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const syncingScroll = useRef(false);

  useEffect(() => {
    contasCorrentesService.listar(true).then((res) => setContasCorrentes(res.data || [])).catch(() => setContasCorrentes([]));
    // Inclui inativos: bônus e comissões continuam podendo usar fornecedor inativado
    colaboradoresService.listar(0, 500).then((res) => setFornecedores(res.data || [])).catch(() => setFornecedores([]));
  }, []);

  useEffect(() => {
    if (deepLinkHandled.current || papel !== 'admin') return;
    const editId = searchParams.get('edit');
    if (!editId) return;
    deepLinkHandled.current = true;
    const id = parseInt(editId, 10);
    if (isNaN(id)) return;
    nfsService.obter(id).then((res) => abrirEditar(res.data)).catch(() => toast.error('Conta a receber não encontrada'));
  }, [papel, searchParams]);

  useEffect(() => { carregarNFs(); setPagina(0); }, [nfsMes, nfsAno, nfsStatus, nfsSemNumero, mostrarArquivadas, filtroFornecedor]);
  useEffect(() => { setPagina(0); }, [busca, filtroTipo, filtroOrigem, filtroConta, filtroAnexo, intervaloData, intervaloValor]);

  const carregarNFs = async () => {
    try {
      setLoading(true);
      const semNumero = nfsSemNumero || nfsStatus === 'sem_nf';
      const [nfsRes, resumoRes] = await Promise.all([
        nfsService.listar(
          0,
          500,
          semNumero ? undefined : (nfsMes !== '' ? nfsMes : undefined),
          semNumero ? undefined : (nfsAno || undefined),
          semNumero ? undefined : (nfsStatus || undefined),
          mostrarArquivadas,
          filtroFornecedor ? Number(filtroFornecedor) : undefined,
        ),
        nfsService.resumo(
          semNumero ? undefined : (nfsMes !== '' ? nfsMes : undefined),
          semNumero ? undefined : (nfsAno || undefined),
        ).catch(() => null),
      ]);
      const lista = Array.isArray(nfsRes.data) ? nfsRes.data : [];
      const visiveis = semNumero
        ? lista.filter((n: NF) => n.status !== 'cancelada' && !(n.numero ?? '').trim())
        : lista;
      setNfs(visiveis);
      setResumo(resumoRes?.data ?? null);
      const anos = anosCompetencia(visiveis);
      try {
        if (anos.length === 0) {
          setAliquotaPorMes({});
        } else {
          const respostas = await Promise.all(anos.map((ano) => impostosService.deContas(ano)));
          const itens = respostas.flatMap((r) => (Array.isArray(r.data) ? r.data : []));
          setAliquotaPorMes(mapaAliquotas(itens));
        }
      } catch {
        setAliquotaPorMes({});
      }
      const headers = nfsRes.headers || {};
      const maggoStatus = headers['x-ocean-maggo-status'];
      // Colisões Maggo×Manual: só diagnóstico no header X-Ocean-Maggo-Ignorados (sem toast dedicado — 053)
      if (maggoStatus === 'unavailable') {
        toast('Fonte Maggo indisponível — exibindo registros locais', { icon: '⚠️' });
      }
    } catch (e: any) {
      setNfs([]);
      setAliquotaPorMes({});
      setResumo(null);
      toast.error(mensagemErro(e, 'Erro ao carregar Contas a Receber'));
    } finally {
      setLoading(false);
    }
  };

  const verAnexoNf = (nf: NF) => {
    nfsService.downloadAnexo(nf.id, nf.anexo_nome)
      .catch((e) => toast.error(mensagemErro(e, 'Não foi possível abrir a nota fiscal')));
  };

  const abrirUploadAnexo = (nf: NF) => {
    setUploadingAnexo(nf.id);
    anexoInputRef.current?.click();
  };

  const handleAnexoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo || !uploadingAnexo) return;
    const motivo = motivoArquivoNf(arquivo);
    if (motivo) {
      toast.error(motivo);
      setUploadingAnexo(null);
      return;
    }
    try {
      await nfsService.uploadAnexo(uploadingAnexo, arquivo);
      toast.success('Nota fiscal vinculada!');
      carregarNFs();
    } catch (err: any) {
      toast.error(mensagemErro(err, 'Erro ao anexar nota fiscal'));
    } finally {
      setUploadingAnexo(null);
    }
  };

  const removerAnexoNf = async (nf: NF) => {
    if (!confirm(`Remover a nota fiscal de "${nf.posicao || nf.razao_social}"?`)) return;
    try {
      await nfsService.deleteAnexo(nf.id);
      toast.success('Nota fiscal removida');
      if (editando?.id === nf.id) setEditando({ ...editando, anexo_nome: undefined });
      carregarNFs();
    } catch (err: any) {
      toast.error(mensagemErro(err, 'Erro ao remover nota fiscal'));
    }
  };

  const fecharModal = () => {
    setModalAberto(false);
    setCriando(false);
    setConflitoNfId(null);
    setArquivoNfForm(null);
    setComissoesLinhas([]);
    if (searchParams.has('edit')) {
      const next = new URLSearchParams(searchParams);
      next.delete('edit');
      setSearchParams(next, { replace: true });
    }
  };

  const carregarLinhasNf = async (nfId: number) => {
    try {
      const comissoesRes = await bonusService.listar(0, 100, undefined, undefined, undefined, nfId, 'comissao');
      setComissoesLinhas((comissoesRes.data as Bonus[]).map(bonusToLinha));
    } catch {
      setComissoesLinhas([]);
    }
  };

  const abrirEditar = (nf: NF) => {
    setCriando(false);
    setConflitoNfId(null);
    setEditando(nf);
    setComissoesLinhas([]);
    const caixaForm = nf.caixa && nf.caixa !== 'investimento' && contasCorrentes.some((c) => c.ativo && c.codigo === nf.caixa)
      ? nf.caixa
      : codigoSlot1(contasCorrentes);
    setForm({
      numero: nf.numero || '', razao_social: nf.razao_social, posicao: nf.posicao || '',
      candidato: nf.candidato || '', valor_bruto: String(nf.valor_bruto),
      aliquota_imposto: nf.aliquota_imposto == null ? '' : String(nf.aliquota_imposto),
      valor_imposto: nf.valor_imposto == null ? '' : String(nf.valor_imposto),
      valor_liquido: String(nf.valor_liquido),
      data_ent_pgto: nf.data_ent_pgto || '',
      id_vaga: nf.id_vaga || '',
      observacoes: nf.observacoes || '',
      data_emissao: nf.data_emissao || '',
      data_vencimento: nf.data_vencimento || '', data_pagamento: nf.data_pagamento || '',
      pagamento_estado: estadoPagamentoInicial(nf),
      caixa: caixaForm,
      tipo: (nf.tipo === 'sucesso' || nf.tipo === 'parcelamento' ? nf.tipo : 'retainer'),
    });
    setModalAberto(true);
    setArquivoNfForm(null);
    carregarLinhasNf(nf.id);
  };

  const abrirCriar = () => {
    setCriando(true);
    setEditando(null);
    setConflitoNfId(null);
    setArquivoNfForm(null);
    setComissoesLinhas([]);
    setForm({ ...FORM_INICIAL, caixa: codigoSlot1(contasCorrentes) });
    setModalAberto(true);
  };

  const abrirExistentePorId = async (nfId: number) => {
    try {
      const res = await nfsService.obter(nfId);
      abrirEditar(res.data);
      setConflitoNfId(null);
    } catch (e: any) {
      toast.error(mensagemErro(e, 'Não foi possível abrir a conta existente'));
    }
  };

  const tratarConflitoNumero = (e: any): boolean => {
    const d = detalheObjeto(e);
    if (e?.response?.status !== 409 || !d?.nf_id) return false;
    if (d.code === 'NF_NUMERO_ORIGEM_CONFLITO') {
      const num = d.numero || form.numero;
      const origem = d.origem_existente === 'manual' ? 'Manual' : d.origem_existente === 'maggo' ? 'Maggo' : (d.origem_existente || 'outra origem');
      toast.error(
        d.message ||
          `O número ${num} já existe na origem ${origem}. A mesma nota não pode vir de duas origens.`,
      );
      setConflitoNfId(d.nf_id);
      return true;
    }
    if (d.code === 'NF_NUMERO_DUPLICADO') {
      const num = d.numero || form.numero;
      toast.error(d.message || `Já existe uma conta a receber com o número ${num}.`);
      setConflitoNfId(d.nf_id);
      return true;
    }
    return false;
  };

  const concluirImportNfs = (data: {
    ok: number;
    atualizados: number;
    erros?: Array<{ linha?: number; numero?: string; motivo?: string }>;
    cancelamentos_ignorados?: CancelamentoIgnorado[];
  }) => {
    const { ok, atualizados, erros, cancelamentos_ignorados } = data;
    if (ok > 0 || atualizados > 0) {
      toast.success(`${ok} criada(s), ${atualizados} atualizada(s)`);
      carregarNFs();
      triggerNotifRefresh();
    }
    if (cancelamentos_ignorados && cancelamentos_ignorados.length > 0) {
      setCancelamentosIgnorados(cancelamentos_ignorados);
    }
    if (erros && erros.length > 0) {
      const resumo = erros
        .slice(0, 8)
        .map((er) => `L${er.linha ?? '?'}: ${er.numero || '—'} — ${motivoImportLabel(er.motivo)}`)
        .join('\n');
      toast.error(`${erros.length} linha(s) com erro na importação`);
      console.warn('Erros importação NFs:\n' + resumo, erros);
    } else if (ok === 0 && atualizados === 0 && !cancelamentos_ignorados?.length) {
      toast('Nenhuma linha importada', { icon: 'ℹ️' });
    }
  };

  const importarNfsXlsx = async (arquivo: File, on_conflict?: 'reject' | 'update') => {
    try {
      setImportandoXlsx(true);
      const res = await nfsService.importarXlsx(arquivo, on_conflict);
      setDialogImportConflito(false);
      setImportPendente(null);
      concluirImportNfs(res.data);
    } catch (e: any) {
      const d = detalheObjeto(e);
      if (e?.response?.status === 422 && d?.code === 'NF_IMPORT_ON_CONFLICT_REQUIRED') {
        setImportPendente(arquivo);
        setDialogImportConflito(true);
        return;
      }
      toast.error(mensagemErro(e, 'Erro ao importar arquivo Excel'));
    } finally {
      setImportandoXlsx(false);
    }
  };

  const aplicarFormPosMaisUmReceber = () => {
    setCriando(true);
    setEditando(null);
    setArquivoNfForm(null);
    setConflitoNfId(null);
    setForm((prev) => ({
      ...prev,
      pagamento_estado: 'pendente',
      data_pagamento: '',
      numero: '',
      data_emissao: '',
    }));
    // comissoesLinhas: mantém o estado do form (cópia já usada no create)
  };

  const salvar = async (continuar = false) => {
    const numeroTrim = form.numero.trim();
    if (numeroTrim && !form.data_emissao) {
      toast.error(MSG_NF_EXIGE_EMISSAO);
      return;
    }
    const erroComissao = validarComissoes(comissoesLinhas);
    if (erroComissao) {
      toast.error(erroComissao);
      return;
    }
    const erroAliquota = validarAliquota(form.aliquota_imposto);
    if (erroAliquota) {
      toast.error(erroAliquota);
      return;
    }
    const comissoes = comissoesPayload(comissoesLinhas);
    if (criando) {
      if (!form.razao_social.trim() || !form.valor_bruto) {
        toast.error('Preencha empresa, método de pagamento e valor bruto');
        return;
      }
      const recebido = form.pagamento_estado === 'recebido';
      const criarCancelada = form.pagamento_estado === 'cancelada';
      if (recebido && !form.data_pagamento) {
        toast.error(MSG_DATA_PAGAMENTO);
        return;
      }
      const aliquotaPayload = form.aliquota_imposto.trim() === '' ? null : parseFloat(form.aliquota_imposto);
      const brutoNum = parseFloat(form.valor_bruto);
      const { imposto, liquido } = calcularImpostoLiquido(brutoNum, aliquotaPayload);
      try {
        setSalvando(true);
        setConflitoNfId(null);
        const res = await nfsService.criar({
          numero: numeroTrim || null,
          razao_social: form.razao_social.trim(),
          posicao: form.posicao.trim() || null,
          valor_bruto: brutoNum,
          valor_imposto: imposto,
          valor_liquido: liquido,
          aliquota_imposto: aliquotaPayload,
          data_ent_pgto: form.data_ent_pgto || null,
          id_vaga: form.id_vaga.trim() || null,
          observacoes: form.observacoes.trim() || null,
          data_emissao: form.data_emissao || null,
          data_vencimento: form.data_vencimento || null,
          tipo: form.tipo,
          data_pagamento: recebido ? form.data_pagamento : null,
          caixa: form.caixa || codigoSlot1(contasCorrentes),
          ...(criarCancelada ? { situacao: 'cancelada' } : {}),
          comissoes,
        });
        const novaId = res.data?.id;
        let anexoOk = true;
        if (arquivoNfForm && novaId) {
          const motivo = motivoArquivoNf(arquivoNfForm);
          if (motivo) {
            anexoOk = false;
            toast.error(`${motivo}. A conta foi criada sem o arquivo.`);
          } else {
            try {
              await nfsService.uploadAnexo(novaId, arquivoNfForm);
            } catch (err: any) {
              anexoOk = false;
              toast.error(mensagemErro(err, 'Conta criada, mas a nota fiscal não foi anexada'));
            }
          }
        }
        if (anexoOk) toast.success('Conta a receber criada!');
        carregarNFs();
        triggerNotifRefresh();
        triggerCalendarioRefresh();
        if (continuar) {
          aplicarFormPosMaisUmReceber();
        } else {
          fecharModal();
        }
      } catch (e: any) {
        if (!tratarConflitoNumero(e)) toast.error(mensagemErro(e, 'Erro ao criar'));
      } finally { setSalvando(false); }
      return;
    }

    if (!editando) return;
    const isManual = editando.origem === 'manual';
    const recebido = form.pagamento_estado === 'recebido';
    const cancelada = form.pagamento_estado === 'cancelada';
    const estavaCancelada = editando.status === 'cancelada';
    if (recebido && !form.data_pagamento) {
      toast.error(MSG_DATA_PAGAMENTO);
      return;
    }
    if (cancelada && editando.status === 'paga') {
      toast.error('Volte a conta para Pendente e salve antes de cancelar.');
      return;
    }
    if (cancelada && !estavaCancelada && !window.confirm(MSG_CONFIRMAR_CANCELAMENTO)) return;
    const dataPagamento = recebido ? (form.data_pagamento || null) : null;
    const aliquotaPayload = form.aliquota_imposto.trim() === '' ? null : parseFloat(form.aliquota_imposto);
    try {
      setSalvando(true);
      setConflitoNfId(null);
      const dados: Record<string, unknown> = {
        numero: numeroTrim || null,
        id_vaga: form.id_vaga.trim() || null,
        observacoes: form.observacoes.trim() || null,
        data_emissao: form.data_emissao || null,
        data_vencimento: form.data_vencimento || null,
        aliquota_imposto: aliquotaPayload,
        situacao: situacaoPayload(form.pagamento_estado),
      };
      if (!cancelada) {
        dados.data_pagamento = dataPagamento;
        dados.caixa = form.caixa || codigoSlot1(contasCorrentes);
      }
      if (isManual) {
        if (!form.razao_social.trim() || !form.valor_bruto) {
          toast.error('Preencha empresa, método de pagamento e valor bruto');
          setSalvando(false);
          return;
        }
        Object.assign(dados, {
          razao_social: form.razao_social.trim(),
          posicao: form.posicao || null,
          candidato: form.candidato || null,
          valor_bruto: parseFloat(form.valor_bruto),
          data_ent_pgto: form.data_ent_pgto || null,
          tipo: form.tipo,
        });
      }
      dados.comissoes = comissoes;
      await nfsService.atualizar(editando.id, dados);
      if (arquivoNfForm) {
        const motivo = motivoArquivoNf(arquivoNfForm);
        if (motivo) {
          toast.error(`${motivo}. Os demais dados foram salvos.`);
        } else {
          try {
            await nfsService.uploadAnexo(editando.id, arquivoNfForm);
          } catch (err: any) {
            toast.error(mensagemErro(err, 'Conta atualizada, mas a nota fiscal não foi anexada'));
            setModalAberto(false);
            setArquivoNfForm(null);
            setComissoesLinhas([]);
            carregarNFs();
            return;
          }
        }
      }
      if (cancelada && !estavaCancelada) toast.success('Conta cancelada');
      else if (estavaCancelada && !cancelada) toast.success('Conta reativada');
      else toast.success('Conta a receber atualizada!');
      fecharModal();
      carregarNFs();
      triggerNotifRefresh();
      triggerCalendarioRefresh();
    } catch (e: any) {
      if (!tratarConflitoNumero(e)) toast.error(mensagemErro(e, 'Erro ao salvar'));
    } finally { setSalvando(false); }
  };

  const abrirPagar = (nf: NF) => {
    setDataPagamentoForm(new Date().toISOString().split('T')[0]);
    setCaixaReceberForm(caixaInicialForm(nf.caixa, contasCorrentes));
    setPagarModal(nf);
  };

  const confirmarPagamento = async () => {
    if (!pagarModal) return;
    if (!dataPagamentoForm) {
      toast.error(MSG_DATA_PAGAMENTO);
      return;
    }
    if (!caixaReceberForm) {
      toast.error('Selecione a conta corrente');
      return;
    }
    try {
      await nfsService.atualizar(pagarModal.id, {
        data_pagamento: dataPagamentoForm,
        caixa: caixaReceberForm,
      });
      toast.success('Marcada como recebida!');
      setPagarModal(null);
      carregarNFs(); triggerNotifRefresh(); triggerCalendarioRefresh();
    } catch (e: any) {
      toast.error(mensagemErro(e, 'Erro ao registrar recebimento'));
    }
  };

  const arquivarNF = async (nf: NF) => {
    const acao = nf.arquivada ? 'desarquivar' : 'arquivar';
    try {
      await nfsService.arquivar(nf.id, !nf.arquivada);
      toast.success(`Registro ${acao}do`);
      carregarNFs();
    } catch { toast.error(`Erro ao ${acao}`); }
  };

  const excluirNF = async (nf: NF) => {
    const rotulo = nf.numero || nf.razao_social || 'esta conta';
    if (!window.confirm(`Excluir "${rotulo}"?`)) return;
    try {
      await nfsService.deletar(nf.id);
      toast.success('Conta excluída');
      carregarNFs();
      triggerNotifRefresh();
      triggerCalendarioRefresh();
    } catch (e: unknown) {
      toast.error(mensagemErro(e, 'Erro ao excluir'));
    }
  };

  const salvarObservacao = async (nf: NF, observacoes: string | null) => {
    try {
      await nfsService.atualizar(nf.id, { observacoes });
      setNfs((atual) => atual.map((n) => (n.id === nf.id ? { ...n, observacoes } : n)));
    } catch (e) {
      toast.error(mensagemErro(e, 'Erro ao salvar a observação'));
      throw e;
    }
  };

  const alternarOrdenacao = (campo: string) => {
    if (sortField === campo) { setSortDir((d) => d === 'asc' ? 'desc' : 'asc'); }
    else { setSortField(campo); setSortDir('asc'); }
    setPagina(0);
  };

  const exportarXlsx = () => {
    nfsService.exportarXlsx({ mes: nfsMes !== '' ? nfsMes : undefined, ano: nfsAno || undefined });
  };

  const exportar = () => {
    exportarCSV(nfs.map((n) => ({
      ID: n.id_vaga || '',
      NF: n.numero || '',
      Projeto: n.posicao || '',
      Empresa: n.razao_social,
      Origem: origemLabel(n.origem),
      Modelo: tipoLabel(n.tipo),
      Bruto: n.valor_bruto,
      Imposto: n.valor_imposto ?? '',
      Líquido: n.valor_liquido,
      'Data de aprovação': n.data_ent_pgto || '',
      Observações: n.observacoes || '',
      Emissão: n.data_emissao || '',
      Vencimento: n.data_vencimento || '',
      Pagamento: n.data_pagamento || '',
      'Conta corrente': rotuloContaOrigem(n.caixa, contasCorrentes),
      Status: statusLabel(n.status),
    })), `contas_receber_${nfsAno}`);
  };

  const fmt = (v: number) => v?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) ?? 'R$ 0,00';
  const dash = (v?: string | null) => v || '—';
  const fmtImposto = (v?: number | null) => (v == null ? '—' : fmt(v));

  const nfsFiltradas = (() => {
    const termo = busca.trim().toLowerCase();
    const base = nfs.filter((n) => {
      if (termo && ![n.razao_social, n.posicao, n.candidato, n.numero, n.id_vaga].some((v) => (v ?? '').toLowerCase().includes(termo))) return false;
      if (filtroTipo && n.tipo !== filtroTipo) return false;
      if (filtroOrigem && (n.origem === 'manual' ? 'manual' : 'maggo') !== filtroOrigem) return false;
      if (filtroConta && (n.caixa || SEM_VALOR) !== filtroConta) return false;
      if (filtroAnexo && !!n.anexo_nome !== (filtroAnexo === 'com')) return false;
      if (!dentroDoIntervaloData(n[intervaloData.campo as keyof NF] as string | null | undefined, intervaloData.de, intervaloData.ate)) return false;
      if (!dentroDoIntervaloValor(nfsVisao === 'bruto' ? n.valor_bruto : n.valor_liquido, intervaloValor)) return false;
      return true;
    });
    return [...base].sort((a, b) => {
      const mult = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'criado_em') {
        const ta = a.criado_em ? new Date(a.criado_em).getTime() : 0;
        const tb = b.criado_em ? new Date(b.criado_em).getTime() : 0;
        if (ta !== tb) return mult * (ta - tb);
        return mult * (a.id - b.id);
      }
      const va = (a as any)[sortField] ?? '';
      const vb = (b as any)[sortField] ?? '';
      if (typeof va === 'number' && typeof vb === 'number') return mult * (va - vb);
      return mult * String(va).localeCompare(String(vb));
    });
  })();

  const paginados = nfsFiltradas.slice(pagina * itensPorPagina, (pagina + 1) * itensPorPagina);

  const opcoesFornecedor = [...fornecedores].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const anosFiltro = anosPermitidosContasPagar(ANO_ATUAL);
  const opcoesConta = opcoesDistintas(nfs.map((n) => n.caixa), (c) => rotuloContaOrigem(c, contasCorrentes));
  const rotuloCampoData = CAMPOS_DATA_RECEBER.find((c) => c.valor === intervaloData.campo)?.rotulo ?? '';
  const rotuloValor = nfsVisao === 'bruto' ? 'Valor bruto' : 'Valor líquido';

  const chipsFiltros: ChipFiltro[] = [
    intervaloDataAtivo(intervaloData) && {
      chave: 'data',
      rotulo: `${rotuloCampoData}: ${descreverIntervalo(intervaloData.de, intervaloData.ate)}`,
      onRemover: () => setIntervaloData({ ...intervaloData, de: '', ate: '' }),
    },
    intervaloValorAtivo(intervaloValor) && {
      chave: 'valor',
      rotulo: `${rotuloValor}: ${descreverIntervalo(intervaloValor.min, intervaloValor.max, moedaBR)}`,
      onRemover: () => setIntervaloValor(INTERVALO_VALOR_VAZIO),
    },
    filtroOrigem && { chave: 'origem', rotulo: `Origem: ${origemLabel(filtroOrigem)}`, onRemover: () => setFiltroOrigem('') },
    filtroConta && {
      chave: 'conta',
      rotulo: `Conta: ${opcoesConta.find((o) => o.valor === filtroConta)?.rotulo ?? filtroConta}`,
      onRemover: () => setFiltroConta(''),
    },
    filtroAnexo && {
      chave: 'anexo',
      rotulo: filtroAnexo === 'com' ? 'Com nota fiscal anexada' : 'Sem nota fiscal anexada',
      onRemover: () => setFiltroAnexo(''),
    },
    mostrarArquivadas && { chave: 'arquivadas', rotulo: 'Incluindo arquivadas', onRemover: () => setMostrarArquivadas(false) },
  ].filter((c): c is ChipFiltro => !!c);

  const podeLimparFiltros = nfsMes !== '' || nfsAno !== ANO_ATUAL || !!nfsStatus || nfsSemNumero
    || !!busca || !!filtroTipo || !!filtroFornecedor || chipsFiltros.length > 0;

  const limparFiltros = () => {
    setNfsFilters('', ANO_ATUAL, '');
    setBusca('');
    setFiltroTipo('');
    setFiltroFornecedor('');
    setIntervaloData(INTERVALO_DATA_RECEBER);
    setIntervaloValor(INTERVALO_VALOR_VAZIO);
    setFiltroOrigem('');
    setFiltroConta('');
    setFiltroAnexo('');
    setMostrarArquivadas(false);
    setPagina(0);
  };

  const sincronizarScroll = (origem: 'head' | 'body') => {
    if (syncingScroll.current) return;
    const head = headScrollRef.current;
    const body = bodyScrollRef.current;
    if (!head || !body) return;
    syncingScroll.current = true;
    if (origem === 'head') body.scrollLeft = head.scrollLeft;
    else head.scrollLeft = body.scrollLeft;
    syncingScroll.current = false;
  };

  useEffect(() => {
    const body = bodyScrollRef.current;
    if (!body) return;
    const onWheel = (e: WheelEvent) => {
      const horizontal = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horizontal) return;
      const dx = e.shiftKey && Math.abs(e.deltaX) < 1 ? e.deltaY : e.deltaX;
      if (!dx) return;
      e.preventDefault();
      body.scrollLeft += dx;
      if (headScrollRef.current) headScrollRef.current.scrollLeft = body.scrollLeft;
    };
    body.addEventListener('wheel', onWheel, { passive: false });
    return () => body.removeEventListener('wheel', onWheel);
  }, [loading, nfs.length]);

  const SortIcon = ({ campo }: { campo: string }) => (
    <span className="ml-1 text-xs opacity-50">{sortField === campo ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span>
  );

  return (
    <div className="space-y-6">
      <div className={`${PAGE_TITLE_STICKY_CLASS} rounded-lg shadow-md p-6 flex items-center justify-between flex-wrap gap-3`}>
        <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100 whitespace-nowrap">
          Contas a Receber — <span className="text-lg font-normal text-gray-500 dark:text-gray-400">{nfs.length} registro(s)</span>
        </h1>
        <div className="flex gap-2 flex-wrap justify-end items-center">
          <div className="flex items-center rounded-lg border border-gray-200 dark:border-gray-600 overflow-hidden text-sm" role="group" aria-label="Visão de valor">
            {(['liquido', 'bruto'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setNfsVisao(v)}
                aria-pressed={nfsVisao === v}
                className={`px-3 py-2 ${nfsVisao === v ? 'bg-blue-600 text-white' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200'}`}
              >
                {v === 'liquido' ? 'Líquido' : 'Bruto'}
              </button>
            ))}
          </div>
          {nfs.length > 0 && (
            <ActionButton variant="exportar-csv" context="header" label="Exportar CSV" onClick={exportar} />
          )}
          <ActionButton variant="exportar-xlsx" context="header" label="Exportar Excel (.xlsx)" onClick={exportarXlsx} />
          <ActionButton variant="exportar-pdf" context="header" label="Exportar PDF" onClick={() => window.print()} />
          {papel === 'admin' && (
            <>
              <input
                ref={importXlsxRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) importarNfsXlsx(f);
                }}
              />
              <ActionButton
                variant="importar"
                context="header"
                label={importandoXlsx ? 'Importando…' : 'Importar Excel'}
                onClick={() => importXlsxRef.current?.click()}
                disabled={importandoXlsx}
              />
              <ActionButton variant="criar" context="header" label="Nova conta a receber" onClick={abrirCriar} />
            </>
          )}
        </div>
      </div>

      {resumo && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {cardsResumoReceber(resumo, nfsVisao).map((card) => {
            const estilo = ESTILO_CARD_RECEBER[card.chave];
            return (
              <div key={card.chave} className={`${estilo.caixa} border rounded-lg p-4`}>
                <p className={`text-xs font-medium ${estilo.rotulo}`}>
                  {card.rotulo} <span className="font-normal opacity-75">· {nfsVisao === 'bruto' ? 'bruto' : 'líquido'}</span>
                </p>
                <p className={`text-xl font-bold mt-1 ${estilo.valor}`}>{fmt(card.valor)}</p>
                <p className={`text-xs ${estilo.rotulo}`}>{card.quantidade} registro(s)</p>
              </div>
            );
          })}
        </div>
      )}

      <BarraFiltros
        podeLimpar={podeLimparFiltros}
        onLimpar={limparFiltros}
        chips={chipsFiltros}
        resumo={nfsFiltradas.length !== nfs.length ? `${nfsFiltradas.length} de ${nfs.length}` : undefined}
        maisFiltros={(
          <>
            <SecaoFiltros titulo="Datas">
              <FiltroIntervaloData id="nfs-filtro-data" campos={CAMPOS_DATA_RECEBER} valor={intervaloData} onChange={setIntervaloData} />
            </SecaoFiltros>
            <SecaoFiltros titulo={rotuloValor}>
              <FiltroIntervaloValor id="nfs-filtro-valor" rotulo="Valor" valor={intervaloValor} onChange={setIntervaloValor} />
            </SecaoFiltros>
            <SecaoFiltros titulo="Detalhes">
              <CampoFiltro label="Origem" htmlFor="nfs-filtro-origem">
                <select id="nfs-filtro-origem" className={FILTRO_INPUT} value={filtroOrigem} onChange={(e) => setFiltroOrigem(e.target.value as '' | 'manual' | 'maggo')}>
                  <option value="">Todas</option>
                  <option value="manual">Manual</option>
                  <option value="maggo">Maggo</option>
                </select>
              </CampoFiltro>
              <CampoFiltro label="Conta corrente" htmlFor="nfs-filtro-conta">
                <select id="nfs-filtro-conta" className={`${FILTRO_INPUT} max-w-[12rem]`} value={filtroConta} onChange={(e) => setFiltroConta(e.target.value)}>
                  <option value="">Todas</option>
                  {opcoesConta.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
                </select>
              </CampoFiltro>
              <CampoFiltro label="Nota fiscal" htmlFor="nfs-filtro-anexo">
                <select id="nfs-filtro-anexo" className={FILTRO_INPUT} value={filtroAnexo} onChange={(e) => setFiltroAnexo(e.target.value as '' | 'com' | 'sem')}>
                  <option value="">Todas</option>
                  <option value="com">Anexada</option>
                  <option value="sem">Não anexada</option>
                </select>
              </CampoFiltro>
              <label className="flex items-center gap-2 cursor-pointer py-2">
                <input type="checkbox" checked={mostrarArquivadas} onChange={(e) => setMostrarArquivadas(e.target.checked)} className="rounded" />
                <span className="text-sm text-gray-600 dark:text-gray-300">Incluir arquivadas</span>
              </label>
            </SecaoFiltros>
          </>
        )}
      >
        <CampoFiltro label="Período" htmlFor="nfs-filtro-mes">
          <div className="flex items-center gap-2">
            <select
              id="nfs-filtro-mes"
              aria-label="Mês de aprovação"
              className={FILTRO_INPUT}
              value={nfsMes}
              onChange={(e) => setNfsFilters(e.target.value === '' ? '' : parseInt(e.target.value), nfsAno, nfsSemNumero ? 'sem_nf' : nfsStatus)}
              disabled={nfsSemNumero}
            >
              <option value="">Todos os meses</option>
              {MESES.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
            </select>
            <select
              aria-label="Ano de aprovação"
              className={FILTRO_INPUT}
              value={nfsAno}
              onChange={(e) => setNfsFilters(nfsMes, parseInt(e.target.value), nfsSemNumero ? 'sem_nf' : nfsStatus)}
              disabled={nfsSemNumero}
            >
              {anosFiltro.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        </CampoFiltro>
        <CampoFiltro label="Status" htmlFor="nfs-filtro-status">
          <select
            id="nfs-filtro-status"
            className={FILTRO_INPUT}
            value={nfsSemNumero || nfsStatus === 'sem_nf' ? 'sem_nf' : nfsStatus}
            onChange={(e) => setNfsFilters(nfsMes, nfsAno, e.target.value)}
          >
            <option value="">Todos</option>
            <option value="pendente">Pendente</option>
            <option value="paga">Recebida</option>
            <option value="vencida">Vencida</option>
            <option value="sem_nf">Sem NF</option>
            <option value="cancelada">Cancelada</option>
          </select>
        </CampoFiltro>
        <CampoFiltro label="Modelo" htmlFor="nfs-filtro-tipo">
          <select
            id="nfs-filtro-tipo"
            className={FILTRO_INPUT}
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value as '' | NF['tipo'])}
          >
            <option value="">Todos</option>
            <option value="retainer">Retainer</option>
            <option value="sucesso">Sucesso</option>
            <option value="parcelamento">Parcela</option>
          </select>
        </CampoFiltro>
        <CampoFiltro label="Fornecedor" htmlFor="nfs-filtro-fornecedor">
          <select
            id="nfs-filtro-fornecedor"
            className={`${FILTRO_INPUT} max-w-[14rem]`}
            value={filtroFornecedor}
            onChange={(e) => setFiltroFornecedor(e.target.value)}
            title="Contas com comissão ou bônus do fornecedor"
          >
            <option value="">Todos</option>
            {opcoesFornecedor.map((f) => <option key={f.id} value={String(f.id)}>{f.nome}{f.ativo ? '' : ' (inativo)'}</option>)}
          </select>
        </CampoFiltro>
        <CampoFiltro label="Buscar" htmlFor="nfs-filtro-busca">
          <input
            id="nfs-filtro-busca"
            type="search"
            className={`${FILTRO_INPUT} w-56`}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Cliente, projeto, candidato, NF ou ID"
          />
        </CampoFiltro>
      </BarraFiltros>

      <input
        ref={anexoInputRef}
        type="file"
        accept={ACCEPT_NF}
        className="hidden"
        onChange={handleAnexoFile}
      />

      <div className="relative z-0 isolate bg-white dark:bg-gray-800 rounded-lg shadow-md overflow-hidden h-[36rem] flex flex-col">
        <div className="shrink-0 flex items-center justify-between gap-3 flex-wrap px-4 py-2 border-b border-gray-100 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400">
          <div className="flex gap-3 items-center">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-green-200 inline-block"></span>Recebida</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-yellow-200 inline-block"></span>Pendente</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-orange-200 inline-block"></span>Vencida</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-200 inline-block"></span>Cancelada</span>
          </div>
          <label className="flex items-center gap-2">
            Exibir
            <select className="border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded px-2 py-1 text-xs" value={itensPorPagina} onChange={(e) => { setItensPorPagina(Number(e.target.value)); setPagina(0); }}>
              {OPCOES_PAGINA.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            por página
          </label>
        </div>
        {loading ? (
          <div className="flex-1 p-8 text-center text-gray-500 dark:text-gray-400 flex flex-col items-center justify-center">
            <div className="inline-block w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-2" />
            <p>Carregando...</p>
          </div>
        ) : nfsFiltradas.length === 0 ? (
          <div className="flex-1 p-8 text-center text-gray-400 dark:text-gray-500 flex items-center justify-center">Nenhuma conta a receber encontrada</div>
        ) : (
          <>
            <div
              ref={headScrollRef}
              className="nfs-grade-head shrink-0"
              onScroll={() => sincronizarScroll('head')}
            >
              <table className={TABELA_CLASSE}>
                <colgroup>
                  {colunas.map((c) => <col key={c.label} style={{ width: c.width }} />)}
                </colgroup>
                <thead>
                  <tr>
                    {colunas.map(({ label, campo, className }) => (
                      <th
                        key={label}
                        title={label}
                        onClick={campo ? () => alternarOrdenacao(campo) : undefined}
                        className={`px-2 py-2.5 align-middle text-center text-gray-600 dark:text-gray-300 font-medium bg-gray-100 dark:bg-gray-700 ${className} ${campo ? 'cursor-pointer select-none hover:text-blue-600 dark:hover:text-blue-400' : ''}`}
                      >
                        <span className="inline-flex items-center justify-center gap-0.5 w-full min-w-0">
                          <span className="line-clamp-2 break-words leading-tight whitespace-normal text-center min-w-0">{label}</span>
                          {campo && <SortIcon campo={campo} />}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
              </table>
            </div>
            <div
              ref={bodyScrollRef}
              className="nfs-grade-body flex-1 min-h-0"
              onScroll={() => sincronizarScroll('body')}
            >
            <table className={TABELA_CLASSE}>
              <colgroup>
                {colunas.map((c) => <col key={c.label} style={{ width: c.width }} />)}
              </colgroup>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {paginados.map((nf) => {
                  const tipImposto = textoTooltipAliquota(nf, aliquotaPorMes);
                  return (
                  <tr key={nf.id} className={`${rowBg(nf.status)} transition-colors ${nf.arquivada ? 'text-gray-400 dark:text-gray-500' : ''} group`}>
                    <td className="px-2 py-2.5 text-xs font-mono text-gray-600 dark:text-gray-300 truncate" title={nf.id_vaga || ''}>{dash(nf.id_vaga)}</td>
                    <td className={`px-2 py-2.5 text-gray-700 dark:text-gray-300 max-w-[8.5rem] sticky left-0 z-[1] shadow-[4px_0_8px_-4px_rgba(0,0,0,0.12)] ${stickyBg(nf.status)}`}>
                      <div className="font-medium text-gray-800 dark:text-gray-100 truncate" title={nf.posicao || ''}>{dash(nf.posicao)}</div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 truncate" title={nf.razao_social}>{nf.razao_social}</div>
                    </td>
                    <td className="px-2 py-2.5 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${tipoColor(nf.tipo)}`}>
                        {tipoLabel(nf.tipo)}
                      </span>
                    </td>
                    {nfsVisao === 'bruto' && (
                      <td className="px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 whitespace-nowrap tabular-nums">{fmt(nf.valor_bruto)}</td>
                    )}
                    <td className="px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 whitespace-nowrap tabular-nums">
                      <span tabIndex={0} title={tipImposto} aria-label={tipImposto} className="outline-none">
                        {fmtImposto(nf.valor_imposto)}
                      </span>
                    </td>
                    {nfsVisao === 'liquido' && (
                      <td className="px-2 py-2.5 text-right text-gray-700 dark:text-gray-300 whitespace-nowrap tabular-nums">{fmt(nf.valor_liquido)}</td>
                    )}
                    <td className="px-2 py-2.5 text-gray-500 dark:text-gray-400 text-xs whitespace-nowrap">{dash(nf.data_ent_pgto)}</td>
                    <td className="px-2 py-1.5 align-middle">
                      <CampoObservacao
                        valor={nf.observacoes}
                        editavel={papel === 'admin'}
                        rotulo={`Observações de ${nf.posicao || nf.razao_social}`}
                        onSalvar={(texto) => salvarObservacao(nf, texto)}
                      />
                    </td>
                    <td className="px-2 py-2.5 font-mono font-medium text-gray-800 dark:text-gray-200 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <span>{nf.numero || '—'}</span>
                        {nf.arquivada && <span className="text-[10px] bg-gray-200 dark:bg-gray-600 text-gray-500 dark:text-gray-400 px-1 rounded">Arq.</span>}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-xs">
                      {nf.anexo_nome ? (
                        <div className="flex flex-col gap-0.5 items-start">
                          <button
                            type="button"
                            onClick={() => verAnexoNf(nf)}
                            className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline max-w-full"
                            title={nf.anexo_nome}
                          >
                            <span>📎</span>
                            <span className="max-w-[5.5rem] truncate">{nf.anexo_nome}</span>
                          </button>
                          {papel === 'admin' && !nf.arquivada && (
                            <div className="flex gap-1">
                              <button type="button" onClick={() => abrirUploadAnexo(nf)} className="text-gray-400 hover:text-blue-600 dark:hover:text-blue-400" title="Substituir nota fiscal">Substituir</button>
                              <button type="button" onClick={() => removerAnexoNf(nf)} className="text-gray-400 hover:text-red-600 dark:hover:text-red-400" title="Remover nota fiscal">Remover</button>
                            </div>
                          )}
                        </div>
                      ) : papel === 'admin' && !nf.arquivada ? (
                        <button type="button" onClick={() => abrirUploadAnexo(nf)} className="text-gray-400 hover:text-blue-600 dark:hover:text-blue-400" title="Anexar nota fiscal">+ Anexar</button>
                      ) : (
                        <span className="text-gray-300 dark:text-gray-600">—</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-gray-500 dark:text-gray-400 text-xs whitespace-nowrap">{dash(nf.data_emissao)}</td>
                    <td className="px-2 py-2.5 text-gray-500 dark:text-gray-400 text-xs whitespace-nowrap">{dash(nf.data_vencimento)}</td>
                    <td className="px-2 py-2.5 text-xs whitespace-nowrap">
                      {nf.data_pagamento
                        ? <span className="text-green-700 dark:text-green-400 font-medium">{nf.data_pagamento}</span>
                        : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="px-2 py-2.5 text-gray-500 dark:text-gray-400 text-xs whitespace-nowrap">
                      {nf.criado_em ? new Date(nf.criado_em).toLocaleString('pt-BR') : '—'}
                    </td>
                    <td className="px-2 py-2.5 text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap">{rotuloContaOrigem(nf.caixa, contasCorrentes)}</td>
                    <td className="px-2 py-2.5 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 rounded-full text-xs font-medium ${statusColor(nf.status)}`}>{statusLabel(nf.status)}</span>
                      {nf.revisar_cancelamento && (
                        <span
                          className="block mt-1 w-fit px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                          title="Cancelada com recebimento — revisar"
                        >
                          Revisar
                        </span>
                      )}
                    </td>
                    <td className={`px-2 py-2.5 sticky right-0 z-[1] shadow-[-4px_0_8px_-4px_rgba(0,0,0,0.12)] ${stickyBg(nf.status)}`}>
                      {papel === 'admin' && (
                        <div className="flex gap-1 items-center justify-end flex-nowrap">
                          <ActionButton
                            variant="fluxo"
                            context="row"
                            label="Recebido"
                            onClick={() => abrirPagar(nf)}
                            disabled={nf.status === 'paga' || nf.status === 'cancelada' || !!nf.arquivada}
                          />
                          <ActionButton
                            variant="editar"
                            context="row"
                            label="Editar"
                            onClick={() => abrirEditar(nf)}
                            disabled={!!nf.arquivada}
                          />
                          <ActionButton
                            variant={nf.arquivada ? 'exibir' : 'arquivar'}
                            context="row"
                            label={nf.arquivada ? 'Exibir' : 'Arquivar'}
                            onClick={() => arquivarNF(nf)}
                          />
                          <ActionButton
                            variant="excluir"
                            context="row"
                            label="Excluir"
                            onClick={() => excluirNF(nf)}
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            <div className="shrink-0">
              <Pagination total={nfsFiltradas.length} pagina={pagina} tamanho={itensPorPagina} onChange={setPagina} />
            </div>
          </>
        )}
      </div>

      {modalAberto && (editando || criando) && (() => {
        const isManual = criando || editando?.origem === 'manual';
        const maggoEditavel = papel === 'admin';
        const oceanEditavel = papel === 'admin';
        return (
        <Modal
          maxWidth="max-w-2xl"
          headerClassName="px-6 py-4 border-b dark:border-gray-700"
          bodyClassName="px-6 py-4 overscroll-contain"
          footerClassName="px-6 py-4 border-t dark:border-gray-700 flex justify-end gap-3 bg-white dark:bg-gray-800 text-sm"
          header={(
            <>
              <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">
                {criando ? 'Nova conta a receber' : 'Editar Conta a Receber'}
              </h2>
              {!criando && (
                <p className="text-xs text-gray-500 mt-1">
                  Origem: {origemLabel(editando?.origem)}
                  {isManual
                    ? ' — dados Maggo e Ocean editáveis'
                    : ' — dados Maggo e Ocean editáveis no Ocean (correção não atualiza a Maggo)'}
                </p>
              )}
              {!criando && editando?.revisar_cancelamento && (
                <p className="text-xs mt-2 rounded-md px-2 py-1.5 bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
                  Cancelada com recebimento — revisar. Escolha <strong>Recebida</strong> para voltar a considerar
                  esta conta, ou <strong>Pendente</strong> e salve para depois cancelar de novo sem o recebimento.
                </p>
              )}
            </>
          )}
          footer={(
            <>
              <button onClick={fecharModal} className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">Cancelar</button>
              {papel === 'admin' && criando && (
                <button
                  type="button"
                  onClick={() => salvar(true)}
                  disabled={salvando}
                  title="Salvar e cadastrar mais um"
                  aria-label="Salvar e cadastrar mais um"
                  className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
                >
                  +1
                </button>
              )}
              {papel === 'admin' && (
                <button onClick={() => salvar(false)} disabled={salvando} className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {salvando ? 'Salvando...' : 'Salvar'}
                </button>
              )}
            </>
          )}
        >
              <div className="grid grid-cols-2 gap-4">
              <p className="col-span-2 text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">Dados Maggo</p>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Projeto</label>
                <input
                  className={maggoEditavel ? INPUT : INPUT_RO}
                  value={form.posicao}
                  readOnly={!maggoEditavel}
                  disabled={!maggoEditavel}
                  onChange={(e) => setForm({ ...form, posicao: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Modelo *</label>
                {maggoEditavel ? (
                  <select
                    className={INPUT}
                    value={form.tipo}
                    onChange={(e) => setForm({ ...form, tipo: e.target.value as 'retainer' | 'sucesso' | 'parcelamento' })}
                  >
                    <option value="retainer">Retainer</option>
                    <option value="sucesso">Sucesso</option>
                    <option value="parcelamento">Parcela</option>
                  </select>
                ) : (
                  <input className={INPUT_RO} value={tipoLabel(editando!.tipo)} readOnly disabled />
                )}
              </div>
              <div className="col-span-2">
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Empresa *</label>
                <input
                  className={maggoEditavel ? INPUT : INPUT_RO}
                  value={form.razao_social}
                  readOnly={!maggoEditavel}
                  disabled={!maggoEditavel}
                  onChange={(e) => setForm({ ...form, razao_social: e.target.value })}
                />
              </div>
              {!criando && (
                <div className="col-span-2">
                  <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Candidato</label>
                  <input
                    className={maggoEditavel ? INPUT : INPUT_RO}
                    value={form.candidato}
                    readOnly={!maggoEditavel}
                    disabled={!maggoEditavel}
                    onChange={(e) => setForm({ ...form, candidato: e.target.value })}
                  />
                </div>
              )}
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Valor bruto *</label>
                <input
                  type="number"
                  step="0.01"
                  className={maggoEditavel ? INPUT : INPUT_RO}
                  value={form.valor_bruto}
                  readOnly={!maggoEditavel}
                  disabled={!maggoEditavel}
                  onChange={(e) => {
                    const valor_bruto = e.target.value;
                    const calc = aplicarCalculoFiscal(valor_bruto, form.aliquota_imposto);
                    setForm({ ...form, valor_bruto, ...calc });
                  }}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Alíquota (imposto) %</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  className={maggoEditavel ? INPUT : INPUT_RO}
                  value={form.aliquota_imposto}
                  readOnly={!maggoEditavel}
                  disabled={!maggoEditavel}
                  onChange={(e) => {
                    const aliquota_imposto = e.target.value;
                    const calc = aplicarCalculoFiscal(form.valor_bruto, aliquota_imposto);
                    setForm({ ...form, aliquota_imposto, ...calc });
                  }}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Imposto</label>
                <input
                  type="number"
                  step="0.01"
                  className={INPUT_RO}
                  value={form.valor_imposto}
                  readOnly
                  disabled
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Valor líquido</label>
                <input
                  type="number"
                  step="0.01"
                  className={INPUT_RO}
                  value={form.valor_liquido}
                  readOnly
                  disabled
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data de aprovação</label>
                <input
                  type="date"
                  className={maggoEditavel ? INPUT : INPUT_RO}
                  value={form.data_ent_pgto}
                  readOnly={!maggoEditavel}
                  disabled={!maggoEditavel}
                  onChange={(e) => setForm({ ...form, data_ent_pgto: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Observações</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  aria-label="Observações"
                  className={`${oceanEditavel ? INPUT : INPUT_RO} resize-none !text-xs`}
                  value={form.observacoes}
                  readOnly={!oceanEditavel}
                  disabled={!oceanEditavel}
                  onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
                />
              </div>

              <p className="col-span-2 text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500 mt-2">Dados Ocean</p>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">NF</label>
                <input
                  className={oceanEditavel ? INPUT : INPUT_RO}
                  value={form.numero}
                  readOnly={!oceanEditavel}
                  disabled={!oceanEditavel}
                  onChange={(e) => setForm({ ...form, numero: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">ID da vaga (opcional, conferido na Base de Dados)</label>
                <input
                  aria-label="ID da vaga"
                  maxLength={20}
                  className={oceanEditavel ? INPUT : INPUT_RO}
                  value={form.id_vaga}
                  readOnly={!oceanEditavel}
                  disabled={!oceanEditavel}
                  onChange={(e) => setForm({ ...form, id_vaga: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Nota fiscal (PDF, JPEG ou PNG, máx. 2 MB)</label>
                {editando?.anexo_nome && (
                  <div className="flex items-center gap-2 mb-1">
                    <button
                      type="button"
                      onClick={() => verAnexoNf(editando)}
                      className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {editando.anexo_nome}
                    </button>
                    {papel === 'admin' && (
                      <button type="button" onClick={() => removerAnexoNf(editando)} className="text-xs text-red-600 dark:text-red-400 hover:underline">
                        Remover
                      </button>
                    )}
                  </div>
                )}
                {papel === 'admin' && (
                  <>
                    <input
                      type="file"
                      accept={ACCEPT_NF}
                      className="block w-full text-xs text-gray-500 dark:text-gray-400 file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border file:border-gray-200 dark:file:border-gray-600 file:bg-white dark:file:bg-gray-700 file:text-gray-700 dark:file:text-gray-200"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        e.target.value = '';
                        if (!f) {
                          setArquivoNfForm(null);
                          return;
                        }
                        const motivo = motivoArquivoNf(f);
                        if (motivo) {
                          toast.error(motivo);
                          setArquivoNfForm(null);
                          return;
                        }
                        setArquivoNfForm(f);
                      }}
                    />
                    {arquivoNfForm && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Selecionado: {arquivoNfForm.name}</p>
                    )}
                  </>
                )}
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data de emissão{form.numero.trim() ? ' *' : ''}</label>
                <input
                  type="date"
                  className={oceanEditavel ? INPUT : INPUT_RO}
                  value={form.data_emissao}
                  readOnly={!oceanEditavel}
                  disabled={!oceanEditavel}
                  onChange={(e) => setForm({ ...form, data_emissao: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Vencimento</label>
                <input
                  type="date"
                  className={oceanEditavel ? INPUT : INPUT_RO}
                  value={form.data_vencimento}
                  readOnly={!oceanEditavel}
                  disabled={!oceanEditavel}
                  onChange={(e) => setForm({ ...form, data_vencimento: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Pagamento</label>
                <select
                  className={oceanEditavel ? INPUT : INPUT_RO}
                  value={form.pagamento_estado}
                  disabled={!oceanEditavel}
                  onChange={(e) => {
                    const v = e.target.value as PagamentoEstado;
                    setForm({
                      ...form,
                    pagamento_estado: v,
                    data_pagamento: v === 'recebido'
                      ? (form.data_pagamento || new Date().toISOString().split('T')[0])
                      : (v === 'cancelada' ? form.data_pagamento : ''),
                    caixa: form.caixa || codigoSlot1(contasCorrentes),
                    });
                  }}
                >
                  <option value="pendente">Pendente</option>
                  <option value="recebido">Recebida</option>
                  <option value="cancelada" disabled={!criando && editando?.status === 'paga'}>Cancelada</option>
                </select>
                {!criando && editando?.status === 'paga' && oceanEditavel && (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                    Para cancelar, volte a conta para Pendente e salve.
                  </p>
                )}
              </div>
              {!criando && (
                <div>
                  <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Status</label>
                  <input className={INPUT_RO} value={statusLabel(editando!.status)} readOnly disabled />
                </div>
              )}
              {form.pagamento_estado === 'recebido' && (
                <div>
                  <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data de pagamento *</label>
                  <input
                    type="date"
                    className={oceanEditavel ? INPUT : INPUT_RO}
                    value={form.data_pagamento}
                    readOnly={!oceanEditavel}
                    disabled={!oceanEditavel}
                    onChange={(e) => setForm({ ...form, data_pagamento: e.target.value })}
                  />
                </div>
              )}
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Conta corrente *</label>
                <select
                  className={oceanEditavel ? INPUT : INPUT_RO}
                  value={form.caixa || codigoSlot1(contasCorrentes)}
                  onChange={(e) => setForm({ ...form, caixa: e.target.value })}
                  disabled={!oceanEditavel}
                >
                  {contasCorrentes.filter((c) => c.ativo).map((c) => (
                    <option key={c.codigo} value={c.codigo}>{c.nome}</option>
                  ))}
                </select>
              </div>
              </div>
              <ComissoesLinhasForm
                valorLiquido={parseFloat(form.valor_liquido) || 0}
                linhas={comissoesLinhas}
                onChange={setComissoesLinhas}
                fornecedores={fornecedores}
                readOnly={papel !== 'admin'}
              />
              {conflitoNfId && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => abrirExistentePorId(conflitoNfId)}
                    className="text-sm text-blue-600 dark:text-blue-400 underline hover:no-underline"
                  >
                    Abrir existente
                  </button>
                </div>
              )}
        </Modal>
        );
      })()}

      {pagarModal && (
        <Modal
          maxWidth="max-w-sm"
          bodyClassName="p-6 space-y-4"
          footerClassName="p-6 border-t dark:border-gray-700 flex justify-end gap-3 text-sm"
          header={(
            <>
              <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">Marcar como recebido</h2>
              <p className="text-sm text-gray-500 mt-1">{pagarModal.posicao || '—'} — {pagarModal.razao_social}</p>
            </>
          )}
          footer={(
            <>
              <button onClick={() => setPagarModal(null)} className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">Cancelar</button>
              <button onClick={confirmarPagamento} className="px-5 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">
                Confirmar recebimento
              </button>
            </>
          )}
        >
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data de pagamento *</label>
                <input
                  type="date"
                  className={INPUT}
                  value={dataPagamentoForm}
                  onChange={(e) => setDataPagamentoForm(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Conta corrente *</label>
                <select
                  className={INPUT}
                  value={caixaReceberForm}
                  onChange={(e) => setCaixaReceberForm(e.target.value)}
                >
                  {contasCorrentes.filter((c) => c.ativo).map((c) => (
                    <option key={c.codigo} value={c.codigo}>{c.nome}</option>
                  ))}
                </select>
              </div>
        </Modal>
      )}

      {dialogImportConflito && importPendente && (
        <Modal
          maxWidth="max-w-md"
          bodyClassName="p-0"
          footerClassName="p-6 flex flex-wrap justify-end gap-3 text-sm"
          header={(
            <>
              <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">Números já cadastrados (Manual)</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                Alguns números deste arquivo já existem em lançamentos Manual. Deseja rejeitar essas linhas ou atualizar as contas existentes?
                Linhas cujo número já existe em Maggo serão sempre rejeitadas (conflito de origem).
              </p>
            </>
          )}
          footer={(
            <>
              <button
                type="button"
                className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                onClick={() => { setDialogImportConflito(false); setImportPendente(null); }}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700"
                disabled={importandoXlsx}
                onClick={() => importPendente && importarNfsXlsx(importPendente, 'reject')}
              >
                Rejeitar
              </button>
              <button
                type="button"
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                disabled={importandoXlsx}
                onClick={() => importPendente && importarNfsXlsx(importPendente, 'update')}
              >
                Atualizar
              </button>
            </>
          )}
        >
          {null}
        </Modal>
      )}

      {cancelamentosIgnorados && cancelamentosIgnorados.length > 0 && (
        <Modal
          maxWidth="max-w-lg"
          bodyClassName="px-6 py-4"
          footerClassName="p-6 flex justify-end text-sm"
          header={(
            <>
              <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">Cancelamentos não aplicados</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                A planilha marca estas contas como canceladas, mas o Ocean manteve a situação atual. Revise cada uma se necessário.
              </p>
            </>
          )}
          footer={(
            <button
              type="button"
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              onClick={() => setCancelamentosIgnorados(null)}
            >
              Fechar
            </button>
          )}
        >
          <ul className="divide-y divide-gray-100 dark:divide-gray-700 text-sm">
            {cancelamentosIgnorados.map((c) => (
              <li key={`${c.nf_id}-${c.linha ?? ''}`} className="py-2 flex justify-between gap-4">
                <span className="text-gray-700 dark:text-gray-200">
                  Linha {c.linha ?? '?'} — NF {c.numero || '—'}
                </span>
                <span className="text-gray-500 dark:text-gray-400 text-right">{ROTULO_CANCELAMENTO_IGNORADO[c.motivo]}</span>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}
