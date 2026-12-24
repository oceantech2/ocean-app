import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { bonusService, colaboradoresService } from '../services/api';
import { mensagemErro } from '../utils/erros';
import { comissaoNoRecorte } from '../utils/comissoesPeriodo';
import { Bonus, Colaborador } from '../types';
import { usePageFilters, useAuthStore } from '../store';
import Pagination from '../components/Pagination';
import ThOrdenavel from '../components/ThOrdenavel';
import { useOrdenacao, campoDe } from '../utils/ordenacao';
import ImportCSV from '../components/ImportCSV';
import { exportarCSV } from '../utils/export';
import toast from 'react-hot-toast';
import ActionButton from '../components/ActionButton';
import Modal from '../components/Modal';
import {
  StatusLiberacaoFiltro, filtrarPorStatusLiberacao, elegiveisParaLiberar, elegiveisParaPagar, somaValores,
} from '../utils/bonusSelecao';
import { TABLE_SCROLL_CONTAINER_CLASS, TH_STICKY_CLASS } from '../utils/tableScroll';
import { PAGE_TITLE_STICKY_CLASS, PAGE_FILTERS_STICKY_CLASS } from '../utils/pageHeaderSticky';

const MESES_NOME = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const ITENS_POR_PAGINA = 100;
const SELECT = 'border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm';

type AbaRemuneracao = 'bonus' | 'comissao';

const ATIVIDADE_LABEL: Record<string, string> = {
  lead: 'Lead',
  venda: 'Venda',
  conducao: 'Condução',
  placement: 'Placement',
};

function atividadeBadges(b: Bonus) {
  const items = b.atividades?.length ? b.atividades : (b.etapa ? [b.etapa] : []);
  return items;
}

/** Comissões de conta a receber cancelada ficam visíveis, mas fora de todos os totais. */
function somaValida(lista: Bonus[]) {
  return lista.filter((b) => !b.nf_cancelada).reduce((s, b) => s + b.valor_bonus, 0);
}

export default function BonusPage() {
  const navigate = useNavigate();
  const papel = useAuthStore((s) => s.papel);
  const isAdmin = papel === 'admin';
  const {
    bonusColaboradorId, bonusAno, bonusRecorte, bonusMes, bonusTrimestre, setBonusFilters,
  } = usePageFilters();

  const [aba, setAba] = useState<AbaRemuneracao>('comissao');
  const [bonus, setBonus] = useState<Bonus[]>([]);
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagina, setPagina] = useState(0);
  const [importAberto, setImportAberto] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<number>>(new Set());
  const [processando, setProcessando] = useState(false);
  const [statusLiberacao, setStatusLiberacao] = useState<StatusLiberacaoFiltro>('todos');
  const [acaoMassa, setAcaoMassa] = useState<'liberar' | 'pagar' | null>(null);
  const ordem = useOrdenacao();

  const eBonus = aba === 'bonus';
  const rotulo = eBonus ? 'bônus' : 'comissão';
  const rotuloPlural = eBonus ? 'bônus' : 'comissões';

  useEffect(() => { carregarColaboradores(); }, []);
  useEffect(() => {
    carregarBonus();
    setPagina(0);
    setSelecionados(new Set());
  }, [bonusColaboradorId, bonusAno, aba]);
  useEffect(() => { setPagina(0); setSelecionados(new Set()); }, [bonusRecorte, bonusMes, bonusTrimestre, statusLiberacao]);

  const carregarColaboradores = async () => {
    try {
      // Inclui inativos: bônus e comissões de fornecedor inativado continuam aparecendo
      const res = await colaboradoresService.listar(0, 500);
      setColaboradores(res.data);
    } catch { /* ignore */ }
  };

  const carregarBonus = async () => {
    try {
      setLoading(true);
      const res = await bonusService.listar(
        0,
        500,
        bonusColaboradorId ? Number(bonusColaboradorId) : undefined,
        undefined,
        bonusAno || undefined,
        undefined,
        aba,
      );
      setBonus(res.data);
    } catch {
      toast.error(eBonus ? 'Erro ao carregar bônus' : 'Erro ao carregar comissões');
    } finally {
      setLoading(false);
    }
  };

  const bonusFiltrado = useMemo(
    () => filtrarPorStatusLiberacao(
      bonus.filter((b) => comissaoNoRecorte(b.mes, bonusRecorte, bonusMes, bonusTrimestre)),
      statusLiberacao,
    ),
    [bonus, bonusRecorte, bonusMes, bonusTrimestre, statusLiberacao],
  );

  const porColaborador = useMemo(() => {
    const acc: Record<number, { colaborador: Colaborador; bonus: Bonus[]; liberadoTotal: number }> = {};
    for (const col of colaboradores) {
      const bonusCol = bonusFiltrado.filter((b) => b.colaborador_id === col.id);
      if (bonusCol.length === 0) continue;
      const liberadoTotal = somaValida(bonusCol.filter((b) => b.liberado));
      acc[col.id] = { colaborador: col, bonus: bonusCol, liberadoTotal };
    }
    for (const b of bonusFiltrado) {
      if (acc[b.colaborador_id]) continue;
      const col: Colaborador = { id: b.colaborador_id, nome: `Fornecedor #${b.colaborador_id}`, cpf: '', ativo: true };
      const bonusCol = bonusFiltrado.filter((x) => x.colaborador_id === b.colaborador_id);
      acc[b.colaborador_id] = {
        colaborador: col,
        bonus: bonusCol,
        liberadoTotal: somaValida(bonusCol.filter((x) => x.liberado)),
      };
    }
    return acc;
  }, [colaboradores, bonusFiltrado]);

  const graficoDados = Array.from({ length: 12 }, (_, i) => ({
    mes: MESES_NOME[i],
    total: somaValida(bonus.filter((b) => b.mes === i + 1 && b.ano === bonusAno)),
  }));

  const totalAba = somaValida(bonusFiltrado);
  const colsList = Object.values(porColaborador);
  const colsPaginados = colsList.slice(pagina * ITENS_POR_PAGINA, (pagina + 1) * ITENS_POR_PAGINA);

  const toggleSelecionado = (id: number) => {
    setSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleGrupo = (ids: number[]) => {
    const todosMarcados = ids.every((id) => selecionados.has(id));
    setSelecionados((prev) => {
      const next = new Set(prev);
      if (todosMarcados) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  };

  const fmt = (v: number) => v?.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) ?? '-';

  const trocarAba = (next: AbaRemuneracao) => {
    if (next === aba) return;
    setAba(next);
    setPagina(0);
    setSelecionados(new Set());
  };

  const editar = (b: Bonus) => {
    if (!b.nf_id) {
      toast.error('Sem Conta a receber associada');
      return;
    }
    navigate(`/nfs?edit=${b.nf_id}`);
  };

  const excluirSemNf = async (b: Bonus) => {
    if (!confirm(`Excluir ${rotulo} de ${fmt(b.valor_bonus)} sem Conta a receber associada? Esta ação não pode ser desfeita.`)) return;
    try {
      await bonusService.excluir(b.id);
      toast.success(eBonus ? 'Bônus excluído' : 'Comissão excluída');
      carregarBonus();
    } catch (e: any) {
      toast.error(mensagemErro(e, 'Erro ao excluir'));
    }
  };

  const liberar = async (b: Bonus) => {
    if (!confirm(`Liberar ${rotulo} de ${fmt(b.valor_bonus)}?`)) return;
    try {
      await bonusService.liberar(b.id);
      toast.success(eBonus ? 'Bônus liberado' : 'Comissão liberada');
      carregarBonus();
    } catch (e: any) {
      toast.error(mensagemErro(e, 'Erro ao liberar'));
    }
  };

  const pagar = async (b: Bonus) => {
    if (!confirm(`Marcar como pago ${rotulo} de ${fmt(b.valor_bonus)}?`)) return;
    try {
      await bonusService.pagar(b.id);
      toast.success(eBonus ? 'Bônus pago' : 'Comissão paga');
      carregarBonus();
    } catch (e: any) {
      toast.error(mensagemErro(e, 'Erro ao pagar'));
    }
  };

  const paraLiberar = useMemo(() => elegiveisParaLiberar(bonus, selecionados), [bonus, selecionados]);
  const paraPagar = useMemo(() => elegiveisParaPagar(bonus, selecionados), [bonus, selecionados]);
  const itensAcaoMassa = acaoMassa === 'pagar' ? paraPagar : paraLiberar;

  useEffect(() => {
    if (!acaoMassa || processando) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAcaoMassa(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [acaoMassa, processando]);

  // Confirmação no modal do sistema: window.confirm pode ser bloqueado pelo navegador e falhar em silêncio.
  const executarAcaoMassa = async () => {
    if (!acaoMassa) return;
    const liberando = acaoMassa === 'liberar';
    const ids = itensAcaoMassa.map((b) => b.id);
    if (!ids.length) {
      setAcaoMassa(null);
      return;
    }
    try {
      setProcessando(true);
      const res = liberando ? await bonusService.liberarLote(ids) : await bonusService.pagarLote(ids);
      const { processados, ignorados } = res.data;
      const verbo = liberando ? 'liberado(s)' : 'pago(s)';
      toast.success(`${processados} ${verbo}${ignorados ? ` · ${ignorados} ignorado(s) (já processados)` : ''}`);
      setSelecionados(new Set());
      carregarBonus();
    } catch (e: any) {
      toast.error(mensagemErro(e, liberando ? 'Erro na liberação em massa' : 'Erro no pagamento em massa'));
    } finally {
      setProcessando(false);
      setAcaoMassa(null);
    }
  };

  const exportar = () => {
    if (eBonus) {
      exportarCSV(bonusFiltrado.map((b) => ({
        Fornecedor: colaboradores.find((c) => c.id === b.colaborador_id)?.nome || String(b.colaborador_id),
        Mês: MESES_NOME[b.mes - 1], Ano: b.ano,
        'Nº NF': b.numero_nf || '', ID: b.id_vaga || '', Cliente: b.cliente || '', Posição: b.posicao || '',
        Valor: b.valor_bonus,
        Liberado: b.liberado ? 'Sim' : 'Não', Pago: b.pago ? 'Sim' : 'Não',
        'Conta cancelada': b.nf_cancelada ? 'Sim' : 'Não',
      })), `bonus_${bonusAno}`);
      return;
    }
    exportarCSV(bonusFiltrado.map((b) => ({
      Fornecedor: colaboradores.find((c) => c.id === b.colaborador_id)?.nome || String(b.colaborador_id),
      Mês: MESES_NOME[b.mes - 1], Ano: b.ano,
      Atividade: atividadeBadges(b).join(', '),
      'Nº NF': b.numero_nf || '', ID: b.id_vaga || '', Cliente: b.cliente || '', Posição: b.posicao || '',
      'Percentual (%)': b.percentual, 'Valor Comissão': b.valor_bonus,
      Liberado: b.liberado ? 'Sim' : 'Não', Pago: b.pago ? 'Sim' : 'Não',
      'Conta cancelada': b.nf_cancelada ? 'Sim' : 'Não',
    })), `comissoes_${bonusAno}`);
  };

  const selecionadosCount = selecionados.size;
  const colunasComissao: [string, string][] = [
    ['mes_ano', 'Mês/Ano'], ['atividade', 'Atividade'], ['id_vaga', 'ID'], ['cliente', 'Cliente / Posição'], ['numero_nf', 'NF Ref.'],
    ['percentual', 'Percentual'], ['valor_bonus', 'Valor'], ['liberado', 'Liberado'], ['pago', 'Pago'],
  ];
  const colunasBonus: [string, string][] = [
    ['mes_ano', 'Mês/Ano'], ['id_vaga', 'ID'], ['cliente', 'Cliente / Posição'], ['numero_nf', 'NF Ref.'],
    ['valor_bonus', 'Valor'], ['liberado', 'Liberado'], ['pago', 'Pago'],
  ];
  const colunas = eBonus ? colunasBonus : colunasComissao;
  const linhasOrdenadas = (lista: Bonus[]) => {
    if (!ordem.campo) return [...lista].sort((a, b) => (a.ano !== b.ano ? a.ano - b.ano : a.mes - b.mes));
    return ordem.ordenar(lista, (b, campo) => {
      if (campo === 'mes_ano') return b.ano * 100 + b.mes;
      if (campo === 'atividade') return atividadeBadges(b).map((a) => ATIVIDADE_LABEL[a] || a).join(', ');
      if (campo === 'liberado') return b.liberado ? b.valor_bonus : 0;
      if (campo === 'pago') return Number(b.pago);
      return campoDe(b, campo);
    });
  };
  const idsExibidos = colsPaginados.flatMap(({ bonus: bList }) => bList.map((b) => b.id));
  const todosExibidosMarcados = idsExibidos.length > 0 && idsExibidos.every((id) => selecionados.has(id));
  const statusVazio = statusLiberacao === 'liberados'
    ? (eBonus ? ' liberado' : ' liberada')
    : statusLiberacao === 'nao_liberados'
      ? (eBonus ? ' não liberado' : ' não liberada')
      : '';

  return (
    <div className="space-y-6">
      <div className={`${PAGE_TITLE_STICKY_CLASS} rounded-lg shadow-md p-6 flex items-center justify-between flex-wrap gap-3`}>
        <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100 whitespace-nowrap">
          Bônus e Comissão — <span className="text-lg font-normal text-gray-500 dark:text-gray-400">Total: <strong className="text-green-700 dark:text-green-400">{fmt(totalAba)}</strong></span>
        </h1>
        <div className="flex gap-2 flex-wrap justify-end">
          {isAdmin && !eBonus && (
            <ActionButton variant="importar" context="header" label="Importar CSV" onClick={() => setImportAberto(true)} />
          )}
          {bonusFiltrado.length > 0 && (
            <ActionButton variant="exportar-csv" context="header" label="Exportar CSV" onClick={exportar} />
          )}
          <ActionButton variant="exportar-pdf" context="header" label="Exportar PDF" onClick={() => window.print()} />
        </div>
      </div>

      <div className={`${PAGE_FILTERS_STICKY_CLASS} rounded-lg shadow-md p-4 flex flex-wrap gap-3 items-end`}>
        <div>
          <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Fornecedor</label>
          <select className={SELECT} value={bonusColaboradorId} onChange={(e) => setBonusFilters(e.target.value === '' ? '' : parseInt(e.target.value), bonusAno)}>
            <option value="">Todos</option>
            {colaboradores.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.ativo ? '' : ' (inativo)'}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Ano</label>
          <input type="number" className={`${SELECT} w-24`} value={bonusAno} onChange={(e) => setBonusFilters(bonusColaboradorId, parseInt(e.target.value))} />
        </div>
        <div>
          <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Recorte</label>
          <select className={SELECT} value={bonusRecorte} onChange={(e) => setBonusFilters(bonusColaboradorId, bonusAno, e.target.value as 'ano' | 'mes' | 'trimestre')}>
            <option value="ano">Ano inteiro</option>
            <option value="mes">Mês</option>
            <option value="trimestre">Trimestre</option>
          </select>
        </div>
        {bonusRecorte === 'mes' && (
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Mês</label>
            <select className={SELECT} value={bonusMes} onChange={(e) => setBonusFilters(bonusColaboradorId, bonusAno, 'mes', parseInt(e.target.value))}>
              {MESES_NOME.map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
            </select>
          </div>
        )}
        {bonusRecorte === 'trimestre' && (
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Trimestre</label>
            <select className={SELECT} value={bonusTrimestre} onChange={(e) => setBonusFilters(bonusColaboradorId, bonusAno, 'trimestre', undefined, parseInt(e.target.value))}>
              <option value={1}>1º (jan–mar)</option>
              <option value={2}>2º (abr–jun)</option>
              <option value={3}>3º (jul–set)</option>
              <option value={4}>4º (out–dez)</option>
            </select>
          </div>
        )}
        <div>
          <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Status</label>
          <select className={SELECT} value={statusLiberacao} onChange={(e) => setStatusLiberacao(e.target.value as StatusLiberacaoFiltro)}>
            <option value="todos">Todos</option>
            <option value="liberados">Liberados</option>
            <option value="nao_liberados">Não liberados</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 dark:border-gray-700 pb-0">
        <button
          type="button"
          onClick={() => trocarAba('bonus')}
          className={`px-4 py-2 text-sm font-medium rounded-t-lg ${
            eBonus
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
        >
          Bônus
        </button>
        <button
          type="button"
          onClick={() => trocarAba('comissao')}
          className={`px-4 py-2 text-sm font-medium rounded-t-lg ${
            !eBonus
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
          }`}
        >
          Comissão
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
        <h2 className="text-lg font-semibold text-gray-700 dark:text-gray-200 mb-4">
          Evolução de {eBonus ? 'Bônus' : 'Comissões'} por Mês — {bonusAno}
        </h2>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={graficoDados}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
            <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip formatter={(v: any) => fmt(v)} />
            <Legend />
            <Bar dataKey="total" name={eBonus ? 'Total Bônus' : 'Total Comissões'} fill="#10B981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-8 text-center text-gray-500 dark:text-gray-400">Carregando...</div>
      ) : (
        <>
          <div className={`space-y-4 ${isAdmin && selecionadosCount > 0 ? 'pb-24' : ''}`}>
            {isAdmin && idsExibidos.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 px-1 cursor-pointer w-fit">
                <input
                  type="checkbox"
                  checked={todosExibidosMarcados}
                  onChange={() => toggleGrupo(idsExibidos)}
                />
                Selecionar todos exibidos ({idsExibidos.length})
              </label>
            )}
            {colsPaginados.map(({ colaborador, bonus: bList, liberadoTotal }) => {
              const totalCol = somaValida(bList);
              const idsGrupo = bList.map((b) => b.id);
              const grupoMarcado = idsGrupo.length > 0 && idsGrupo.every((id) => selecionados.has(id));
              return (
                <div key={colaborador.id} className="bg-white dark:bg-gray-800 rounded-lg shadow-md overflow-hidden">
                  <div className="bg-gray-50 dark:bg-gray-700 px-4 py-3 border-b border-gray-200 dark:border-gray-600 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {isAdmin && (
                        <input
                          type="checkbox"
                          checked={grupoMarcado}
                          onChange={() => toggleGrupo(idsGrupo)}
                          aria-label={`Selecionar todas de ${colaborador.nome}`}
                        />
                      )}
                      <h3 className="font-semibold text-gray-700 dark:text-gray-200">{colaborador.nome}</h3>
                    </div>
                    <div className="text-sm text-right">
                      <div className="font-medium text-green-700 dark:text-green-400">Total: {fmt(totalCol)}</div>
                      <div className="text-xs text-amber-700 dark:text-amber-400">Liberado: {fmt(liberadoTotal)}</div>
                    </div>
                  </div>
                  <div className={TABLE_SCROLL_CONTAINER_CLASS}>
                    <table className="w-full text-sm min-w-[900px]">
                      <thead className="border-b border-gray-200 dark:border-gray-600">
                        <tr>
                          {isAdmin && <th className={`${TH_STICKY_CLASS} px-3 py-2 w-8`} />}
                          {colunas.map(([campo, h]) => (
                            <ThOrdenavel key={campo} campo={campo} ordem={ordem} className={`${TH_STICKY_CLASS} px-3 py-2 text-gray-500 dark:text-gray-400 font-medium ${campo === 'percentual' || campo === 'valor_bonus' || campo === 'liberado' ? 'text-right' : 'text-left'}`}>{h}</ThOrdenavel>
                          ))}
                          <th className={`${TH_STICKY_CLASS} px-3 py-2`} />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                        {linhasOrdenadas(bList).map((b) => (
                          <tr
                            key={b.id}
                            className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 ${b.nf_cancelada ? 'opacity-60' : ''}`}
                            title={b.nf_cancelada ? 'Conta a receber cancelada — fora dos totais' : undefined}
                          >
                            {isAdmin && (
                              <td className="px-3 py-3">
                                <input type="checkbox" checked={selecionados.has(b.id)} onChange={() => toggleSelecionado(b.id)} />
                              </td>
                            )}
                            <td className="px-3 py-3 text-gray-700 dark:text-gray-300">{MESES_NOME[b.mes - 1]}/{b.ano}</td>
                            {!eBonus && (
                              <td className="px-3 py-3">
                                <div className="flex flex-wrap gap-1">
                                  {atividadeBadges(b).map((a) => (
                                    <span key={a} className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 rounded text-xs">
                                      {ATIVIDADE_LABEL[a] || a}
                                    </span>
                                  ))}
                                </div>
                              </td>
                            )}
                            <td className="px-3 py-3 text-xs text-gray-600 dark:text-gray-400 whitespace-nowrap">{b.id_vaga || '—'}</td>
                            <td className="px-3 py-3 text-xs text-gray-600 dark:text-gray-400">
                              <div>{b.cliente || '—'}</div>
                              {b.posicao && <div className="text-gray-400">{b.posicao}</div>}
                              {b.nf_cancelada && (
                                <span className="inline-block mt-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400">
                                  Conta cancelada
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-xs text-gray-500 dark:text-gray-400">{b.numero_nf || '—'}</td>
                            {!eBonus && (
                              <td className="px-3 py-3 text-right text-gray-600 dark:text-gray-400">{b.percentual}%</td>
                            )}
                            <td className="px-3 py-3 text-right font-medium text-green-700 dark:text-green-400">{fmt(b.valor_bonus)}</td>
                            <td className="px-3 py-3 text-right text-xs text-amber-700 dark:text-amber-400">
                              {b.liberado ? fmt(b.valor_bonus) : '—'}
                            </td>
                            <td className="px-3 py-3">
                              <span className={`text-xs px-2 py-0.5 rounded ${b.pago ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400'}`}>
                                {b.pago ? 'Pago' : 'Pendente'}
                              </span>
                            </td>
                            <td className="px-3 py-3">
                              {isAdmin && (
                                <div className="flex gap-1 items-center justify-end flex-nowrap">
                                  {!b.liberado && (
                                    <ActionButton variant="liberar" context="row" label="Liberar" onClick={() => liberar(b)} />
                                  )}
                                  {b.liberado && !b.pago && (
                                    <ActionButton variant="fluxo" context="row" label="Pagar" onClick={() => pagar(b)} />
                                  )}
                                  <ActionButton variant="editar" context="row" label="Editar" onClick={() => editar(b)} />
                                  {!b.nf_id && !b.liberado && !b.pago && (
                                    <ActionButton variant="excluir" context="row" label="Excluir" onClick={() => excluirSemNf(b)} />
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
            {colsList.length === 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-8 text-center text-gray-400 dark:text-gray-500">
                {eBonus ? `Nenhum bônus${statusVazio} encontrado` : `Nenhuma comissão${statusVazio} encontrada`}
              </div>
            )}
          </div>
          {colsList.length > ITENS_POR_PAGINA && (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md">
              <Pagination
                total={colsList.length}
                pagina={pagina}
                tamanho={ITENS_POR_PAGINA}
                onChange={(p) => {
                  setPagina(p);
                  setSelecionados(new Set());
                }}
              />
            </div>
          )}
        </>
      )}

      {isAdmin && selecionadosCount > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-3xl bg-white dark:bg-gray-800 border border-blue-200 dark:border-blue-800 rounded-xl shadow-2xl p-4 flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-blue-800 dark:text-blue-300">{selecionadosCount} selecionada(s)</span>
          <div className="flex flex-wrap gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setAcaoMassa('liberar')}
              disabled={processando || paraLiberar.length === 0}
              title={paraLiberar.length === 0 ? 'Nenhum item selecionado a liberar' : undefined}
              className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Liberar em massa ({paraLiberar.length})
            </button>
            <button
              type="button"
              onClick={() => setAcaoMassa('pagar')}
              disabled={processando || paraPagar.length === 0}
              title={paraPagar.length === 0 ? 'Nenhum item selecionado a pagar' : undefined}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Pagar em massa ({paraPagar.length})
            </button>
            <button
              type="button"
              onClick={() => setSelecionados(new Set())}
              disabled={processando}
              className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 text-sm disabled:opacity-50"
            >
              Limpar seleção
            </button>
          </div>
        </div>
      )}

      {acaoMassa && (
        <Modal
          titulo={acaoMassa === 'liberar' ? 'Liberar em massa' : 'Pagar em massa'}
          onBackdropClick={() => { if (!processando) setAcaoMassa(null); }}
          footer={(
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAcaoMassa(null)}
                disabled={processando}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 text-sm disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={executarAcaoMassa}
                disabled={processando || itensAcaoMassa.length === 0}
                autoFocus
                className={`px-4 py-2 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-2 ${acaoMassa === 'liberar' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-600 hover:bg-green-700'}`}
              >
                {processando && <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                Confirmar
              </button>
            </div>
          )}
        >
          <div className="text-sm text-gray-700 dark:text-gray-300 space-y-2">
            <p>
              {acaoMassa === 'liberar' ? 'Liberar' : 'Marcar como pago'}{' '}
              <strong>{itensAcaoMassa.length}</strong> {itensAcaoMassa.length === 1 ? rotulo : rotuloPlural} no valor total de{' '}
              <strong>{fmt(somaValores(itensAcaoMassa))}</strong>?
            </p>
            {selecionadosCount > itensAcaoMassa.length && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {selecionadosCount - itensAcaoMassa.length} item(ns) selecionado(s) já {acaoMassa === 'liberar' ? 'liberado(s)' : 'pago(s) ou não liberado(s)'} não será(ão) enviado(s).
              </p>
            )}
          </div>
        </Modal>
      )}

      {importAberto && !eBonus && (
        <ImportCSV
          titulo="comissões"
          colunas={['colaborador_id', 'mes', 'ano', 'etapa', 'percentual', 'valor_bonus', 'cliente', 'posicao', 'numero_nf']}
          mapear={(l) => {
            if (!l.colaborador_id || !l.mes || !l.ano || !l.percentual || !l.valor_bonus) {
              throw new Error('colaborador_id, mes, ano, percentual e valor_bonus são obrigatórios');
            }
            return {
              colaborador_id: parseInt(l.colaborador_id),
              mes: parseInt(l.mes),
              ano: parseInt(l.ano),
              etapa: l.etapa || 'lead',
              percentual: parseFloat(l.percentual),
              valor_bonus: parseFloat(l.valor_bonus),
              cliente: l.cliente || null,
              posicao: l.posicao || null,
              numero_nf: l.numero_nf || null,
            };
          }}
          criar={(dados) => bonusService.criar(dados)}
          onConcluido={carregarBonus}
          onFechar={() => setImportAberto(false)}
        />
      )}
    </div>
  );
}
