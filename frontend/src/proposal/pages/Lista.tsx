import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import ProposalLayout from '../components/ProposalLayout';
import CampoObservacao from '../../components/CampoObservacao';
import { useConsultores } from '../hooks/useConsultores';
import StatusBadge from '../components/StatusBadge';
import {
  excluirProposta,
  FiltrosPropostas,
  listarAutores,
  listarPropostas,
  mensagemErro,
  ModeloId,
  salvarObservacoesProposta,
  PropostaListItem,
  StatusProposta,
} from '../services/proposalApi';
import { MODELOS } from '../modelos';
import { formatarDataISO } from '../modelos/formatacao';
import { resumoProjetos } from '../modelos/formatoProposta';
import { rotuloIdiomaMoeda } from '../modelos/idioma';
import { useProposalAuthStore } from '../store';
import { IconExcluir, IconExibir, IconLink } from '../../components/actionIcons';
import Tooltip from '../../components/Tooltip';
import ThOrdenavel from '../../components/ThOrdenavel';
import { useOrdenacao, campoDe } from '../../utils/ordenacao';
import {
  copiarTexto,
  formatarData,
  mensagemConfirmacaoExclusao,
  montarLinkPublico,
  STATUS_LABEL,
} from '../utils/propostaCalculo';

const FILTROS_STATUS: Array<{ valor: StatusProposta | ''; label: string }> = [
  { valor: '', label: 'Todos os status' },
  ...(Object.keys(STATUS_LABEL) as StatusProposta[]).map((s) => ({ valor: s, label: STATUS_LABEL[s] })),
];

const FILTROS_MODELO: Array<{ valor: FiltrosPropostas['modelo']; label: string }> = [
  { valor: '', label: 'Todas as divisões' },
  ...(Object.keys(MODELOS) as ModeloId[]).map((id) => ({ valor: id, label: MODELOS[id].nome })),
  { valor: 'simples', label: 'Proposta simples' },
];

const FILTROS_VAZIOS: FiltrosPropostas = {
  status: '',
  empresa: '',
  modelo: '',
  projeto: '',
  data_de: '',
  data_ate: '',
  criado_por: '',
};

const botaoIcone =
  'inline-flex items-center justify-center p-1.5 rounded-md transition disabled:opacity-50 disabled:cursor-not-allowed';

export default function Lista() {
  const papel = useProposalAuthStore((s) => s.papel);
  const isAdmin = papel === 'admin';
  const usuario = useProposalAuthStore((s) => s.usuario);
  const nomeDe = useConsultores();
  const [filtros, setFiltros] = useState<FiltrosPropostas>(FILTROS_VAZIOS);
  const [filtrosAplicados, setFiltrosAplicados] = useState<FiltrosPropostas>(FILTROS_VAZIOS);
  const [autores, setAutores] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [recarga, setRecarga] = useState(0);
  const [itens, setItens] = useState<PropostaListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(100);
  const [loading, setLoading] = useState(true);
  const [excluindo, setExcluindo] = useState<number | null>(null);
  const ordem = useOrdenacao();

  const temFiltro = Object.values(filtros).some((v) => v.trim() !== '');

  useEffect(() => {
    const t = setTimeout(() => {
      setFiltrosAplicados(filtros);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [filtros]);

  useEffect(() => {
    listarAutores()
      .then(setAutores)
      .catch(() => setAutores([]));
  }, []);

  useEffect(() => {
    let ativo = true;
    setLoading(true);
    listarPropostas({ ...filtrosAplicados, page })
      .then((r) => {
        if (!ativo) return;
        setItens(r.items);
        setTotal(r.total);
        setPageSize(r.page_size);
      })
      .catch((e) => ativo && toast.error(mensagemErro(e, 'Não foi possível carregar as propostas')))
      .finally(() => ativo && setLoading(false));
    return () => {
      ativo = false;
    };
  }, [filtrosAplicados, page, recarga]);

  const alterarFiltro = (campo: keyof FiltrosPropostas, valor: string) => {
    setFiltros((f) => ({ ...f, [campo]: valor }));
  };

  const copiarLink = async (codigo: string) => {
    if (await copiarTexto(montarLinkPublico(codigo))) toast.success('Link copiado');
    else toast.error('Não foi possível copiar o link');
  };

  const excluir = async (p: PropostaListItem) => {
    if (!window.confirm(mensagemConfirmacaoExclusao(p.cliente_nome, p.status))) return;
    setExcluindo(p.id);
    try {
      await excluirProposta(p.id);
      toast.success('Proposta excluída');
    } catch (e) {
      toast.error(mensagemErro(e, 'Não foi possível excluir a proposta'));
    } finally {
      setExcluindo(null);
      setRecarga((n) => n + 1);
    }
  };

  const salvarObservacoes = async (p: PropostaListItem, texto: string | null) => {
    try {
      await salvarObservacoesProposta(p.id, texto);
      setItens((atual) => atual.map((i) => (i.id === p.id ? { ...i, observacoes_internas: texto } : i)));
    } catch (e) {
      toast.error(mensagemErro(e, 'Não foi possível salvar a observação'));
      throw e;
    }
  };

  const paginas = Math.max(1, Math.ceil(total / pageSize));
  const campo =
    'h-9 w-full rounded-md border border-[#cccccc] bg-white px-3 text-sm text-[#374c68] shadow-sm transition placeholder:text-[#7d7d7d] focus:outline-none focus:ring-1 focus:ring-[#359cef]';

  return (
    <ProposalLayout larguraTotal>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#2976b1]">Gestão</p>
          <h1 className="proposal-display text-2xl font-semibold tracking-tight text-[#374c68] lg:text-3xl">
            Propostas
          </h1>
          <p className="mt-1 text-sm text-[#6f6f6f]">
            {loading ? 'Carregando…' : `${total} proposta${total === 1 ? '' : 's'}`}
          </p>
        </div>
        <Link
          to="/nova"
          className="inline-flex items-center justify-center rounded-md bg-[#359cef] px-4 py-2.5 text-sm font-medium text-white shadow transition-colors hover:bg-[#2976b1] self-start sm:self-auto"
        >
          Nova proposta
        </Link>
      </div>

      <div className="mb-4 rounded-lg bg-white p-4 ring-1 ring-[#374c68]/5 sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            value={filtros.empresa}
            onChange={(e) => alterarFiltro('empresa', e.target.value)}
            placeholder="Empresa"
            aria-label="Filtrar por empresa"
            className={campo}
          />
          <select
            value={filtros.modelo}
            onChange={(e) => alterarFiltro('modelo', e.target.value)}
            aria-label="Filtrar por divisão"
            className={campo}
          >
            {FILTROS_MODELO.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.label}
              </option>
            ))}
          </select>
          <input
            value={filtros.projeto}
            onChange={(e) => alterarFiltro('projeto', e.target.value)}
            placeholder="Projeto"
            aria-label="Filtrar por projeto"
            className={campo}
          />
          <select
            value={filtros.status}
            onChange={(e) => alterarFiltro('status', e.target.value)}
            aria-label="Filtrar por status"
            className={campo}
          >
            {FILTROS_STATUS.map((f) => (
              <option key={f.valor} value={f.valor}>
                {f.label}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm text-[#6f6f6f]">
            <span className="whitespace-nowrap">Data de</span>
            <input
              type="date"
              value={filtros.data_de}
              onChange={(e) => alterarFiltro('data_de', e.target.value)}
              className={`${campo} flex-1 min-w-0`}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-[#6f6f6f]">
            <span>até</span>
            <input
              type="date"
              value={filtros.data_ate}
              onChange={(e) => alterarFiltro('data_ate', e.target.value)}
              className={`${campo} flex-1 min-w-0`}
            />
          </label>
          <select
            value={filtros.criado_por}
            onChange={(e) => alterarFiltro('criado_por', e.target.value)}
            aria-label="Filtrar por quem criou"
            className={campo}
          >
            <option value="">Criado por: todos</option>
            {autores.map((a) => (
              <option key={a} value={a}>
                {nomeDe(a)}
              </option>
            ))}
          </select>
          {temFiltro && (
            <button
              type="button"
              onClick={() => setFiltros(FILTROS_VAZIOS)}
              className="h-9 rounded-md border border-[#cccccc] px-3 text-sm text-[#374c68] transition hover:bg-[#eef2f6]"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg bg-white ring-1 ring-[#374c68]/5">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#374c68]/20 border-t-[#359cef]" />
          </div>
        ) : itens.length === 0 ? (
          <div className="px-6 py-20 text-center text-[#6f6f6f]">
            {temFiltro ? 'Nenhuma proposta encontrada com esses filtros' : 'Nenhuma proposta ainda'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-[#e7e9ec] bg-[#f1f3f5] text-left text-[#6f6f6f]">
                <tr>
                  {[
                    ['cliente_nome', 'Empresa'], ['modelo_nome', 'Divisão'], ['projeto_nome', 'Projeto'],
                    ['data', 'Data'], ['validade', 'Validade'], ['status', 'Status'], ['criado_por_usuario', 'Criado por'],
                    ['observacoes_internas', 'Observações'],
                  ].map(([c, h]) => (
                    <ThOrdenavel key={c} campo={c} ordem={ordem} className="px-4 py-3 font-medium">{h}</ThOrdenavel>
                  ))}
                  <th className="px-4 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e7e9ec]">
                {ordem.ordenar(itens, (p, c) => {
                  if (c === 'data') return p.data_proposta || p.emitida_em;
                  if (c === 'status') return STATUS_LABEL[p.status];
                  if (c === 'criado_por_usuario') return p.criado_por_usuario && nomeDe(p.criado_por_usuario);
                  return campoDe(p, c);
                }).map((p) => (
                  <tr key={p.id} className="transition-colors hover:bg-[#eef2f6]/70">
                    <td className="px-4 py-3 font-medium text-[#263343] break-words">{p.cliente_nome}</td>
                    <td className="px-4 py-3 text-[#6f6f6f]">
                      {p.modelo_nome}
                      {p.moeda && <div className="text-xs text-[#7d7d7d]">{rotuloIdiomaMoeda(p)}</div>}
                    </td>
                    <td className="px-4 py-3 text-[#6f6f6f] break-words">
                      {resumoProjetos(p.projeto_nome, p.projetos_total)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[#6f6f6f]">
                      {p.data_proposta ? formatarDataISO(p.data_proposta) : formatarData(p.emitida_em)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[#6f6f6f]">{formatarData(p.validade)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-[#6f6f6f] break-words" title={p.criado_por_usuario || undefined}>
                      {p.criado_por_usuario ? nomeDe(p.criado_por_usuario) : '—'}
                    </td>
                    <td className="px-4 py-2 w-[18rem] min-w-[14rem]">
                      <CampoObservacao
                        valor={p.observacoes_internas}
                        editavel={isAdmin || p.criado_por_usuario === usuario}
                        rotulo={`Observações da proposta de ${p.cliente_nome}`}
                        onSalvar={(texto) => salvarObservacoes(p, texto)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Tooltip texto="Copiar link">
                          <button
                            type="button"
                            onClick={() => copiarLink(p.codigo)}
                            aria-label="Copiar link"
                            className={`${botaoIcone} bg-[#eef2f6] text-[#2976b1] hover:bg-[#b8ddf8]/40`}
                          >
                            <IconLink className="w-4 h-4" />
                          </button>
                        </Tooltip>
                        <Tooltip texto="Ver proposta">
                          <Link
                            to={`/propostas/${p.id}`}
                            aria-label="Ver proposta"
                            className={`${botaoIcone} bg-[#e7e9ec] text-[#374c68] hover:bg-[#cccccc]/50`}
                          >
                            <IconExibir className="w-4 h-4" />
                          </Link>
                        </Tooltip>
                        {isAdmin && (
                          <Tooltip texto="Excluir proposta">
                            <button
                              type="button"
                              onClick={() => excluir(p)}
                              disabled={excluindo === p.id}
                              aria-label="Excluir proposta"
                              className={`${botaoIcone} bg-red-50 text-red-600 hover:bg-red-100`}
                            >
                              {excluindo === p.id ? (
                                <div className="w-4 h-4 animate-spin rounded-full border-b-2 border-red-600" />
                              ) : (
                                <IconExcluir className="w-4 h-4" />
                              )}
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {paginas > 1 && (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <button
            onClick={() => setPage((p) => p - 1)}
            disabled={page <= 1}
            className="rounded-md border border-[#cccccc] px-3 py-1.5 text-[#374c68] transition hover:bg-white disabled:opacity-40"
          >
            Anterior
          </button>
          <span className="text-[#6f6f6f]">
            Página {page} de {paginas}
          </span>
          <button
            onClick={() => setPage((p) => p + 1)}
            disabled={page >= paginas}
            className="rounded-md border border-[#cccccc] px-3 py-1.5 text-[#374c68] transition hover:bg-white disabled:opacity-40"
          >
            Próxima
          </button>
        </div>
      )}
    </ProposalLayout>
  );
}
