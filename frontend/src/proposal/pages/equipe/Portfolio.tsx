import { FormEvent, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import EquipeLayout from './EquipeLayout';
import {
  atualizarVagaEquipe,
  mensagemErro,
  obterPortfolioEquipe,
  PortfolioEquipe,
  StatusOperacional,
  VagaEquipeItem,
  VagaEquipePatch,
} from '../../services/proposalApi';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const campo =
  'px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#359cef]';

function rotuloPrioridade(p: string | null | undefined) {
  if (!p) return 'Sem prioridade';
  return p === 'alta' ? 'Alta' : p === 'media' ? 'Média' : p === 'baixa' ? 'Baixa' : p;
}

function rotuloStatus(s: StatusOperacional) {
  if (s === 'kickoff') return 'Kick-off';
  if (s === 'on_hold') return 'On-hold';
  return 'Aberta';
}

function formatarMoeda(v: string | null | undefined) {
  const n = Number(v || 0);
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function Portfolio() {
  const hoje = new Date();
  const [mesKpi, setMesKpi] = useState(hoje.getMonth() + 1);
  const [anoKpi] = useState(hoje.getFullYear());
  const [status, setStatus] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [consultor, setConsultor] = useState('');
  const [prioridade, setPrioridade] = useState('');
  const [previsaoMes, setPrevisaoMes] = useState('');
  const [data, setData] = useState<PortfolioEquipe | null>(null);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState<VagaEquipeItem | null>(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    setLoading(true);
    obterPortfolioEquipe({
      mes: mesKpi,
      ano: anoKpi,
      status_operacional: status || undefined,
      empresa: empresa || undefined,
      consultor_usuario_id: consultor ? Number(consultor) : undefined,
      prioridade: prioridade || undefined,
      previsao_mes: previsaoMes ? Number(previsaoMes) : undefined,
      previsao_ano: previsaoMes ? anoKpi : undefined,
    })
      .then(setData)
      .catch((e) => toast.error(mensagemErro(e, 'Não foi possível carregar o Portfolio')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesKpi, anoKpi, status, empresa, consultor, prioridade, previsaoMes]);

  const limparFiltros = () => {
    setStatus('');
    setEmpresa('');
    setConsultor('');
    setPrioridade('');
    setPrevisaoMes('');
  };

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    setSalvando(true);
    const form = e.target as HTMLFormElement;
    const fd = new FormData(form);
    const payload: VagaEquipePatch = {
      prioridade: String(fd.get('prioridade') || ''),
      status_operacional: String(fd.get('status_operacional') || 'aberta') as StatusOperacional,
      observacoes: String(fd.get('observacoes') || ''),
      faturamento_status: String(fd.get('faturamento_status') || 'pendente') as VagaEquipePatch['faturamento_status'],
      interna_ocean: fd.get('interna_ocean') === 'on',
    };
    const prev = String(fd.get('previsao_fechamento') || '');
    if (prev) payload.previsao_fechamento = prev;
    else payload.limpar_previsao = true;
    const valor = String(fd.get('valor_liquido') || '').trim();
    if (valor) payload.valor_liquido = Number(valor.replace(',', '.'));
    else payload.limpar_valor = true;
    try {
      await atualizarVagaEquipe(editando.vaga_id, payload);
      toast.success('Condução atualizada');
      setEditando(null);
      carregar();
    } catch (err) {
      toast.error(mensagemErro(err, 'Não foi possível salvar'));
    } finally {
      setSalvando(false);
    }
  };

  const maxPrio = Math.max(1, ...(data?.por_prioridade.map((p) => p.quantidade) || [1]));

  return (
    <EquipeLayout>
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-[#374c68]">Portfolio</h2>
        <p className="mt-1 text-sm text-[#374c68]/65 max-w-3xl">
          Vagas que estamos conduzindo, da mais urgente para a menos urgente. Vêm do cadastro de Vagas do
          painel; as vagas internas da Ocean não entram.
        </p>
      </div>

      {loading && !data ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#359cef]" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Vagas ativas</p>
              <p className="mt-2 text-3xl font-semibold text-[#374c68]">{data?.kpis.vagas_ativas ?? '—'}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Valor total (líquido)</p>
              <p className="mt-2 text-3xl font-semibold text-[#374c68]">
                {data ? formatarMoeda(data.kpis.valor_total_liquido) : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Previsão de fechamento</p>
                <select
                  className={`${campo} py-1`}
                  value={mesKpi}
                  aria-label="Mês da previsão"
                  onChange={(e) => setMesKpi(Number(e.target.value))}
                >
                  {MESES.map((nome, i) => (
                    <option key={nome} value={i + 1}>
                      {nome}
                    </option>
                  ))}
                </select>
              </div>
              <p className="mt-2 text-3xl font-semibold text-[#374c68]">
                {data?.kpis.previsao_fechamento_count ?? '—'}
              </p>
              <p className="text-xs text-gray-500 mt-1">vagas com previsão em {MESES[mesKpi - 1]}</p>
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm mb-6">
            <h3 className="font-semibold text-[#374c68]">Vagas ativas por prioridade</h3>
            <p className="text-sm text-gray-500 mb-4">
              Alta, Média e Baixa, definidas aqui no painel. Vagas sem prioridade aparecem como &quot;Sem
              prioridade&quot;.
            </p>
            <div className="space-y-3">
              {(data?.por_prioridade || []).map((p) => (
                <div key={p.prioridade} className="flex items-center gap-3">
                  <span className="w-28 text-sm text-gray-600 shrink-0">{rotuloPrioridade(p.prioridade === 'sem' ? null : p.prioridade)}</span>
                  <div className="flex-1 h-3 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#359cef]"
                      style={{ width: `${(p.quantidade / maxPrio) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 text-sm font-medium text-right text-[#374c68]">{p.quantidade}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <h3 className="font-semibold text-[#374c68]">Vagas</h3>
            <p className="text-sm text-gray-500 mb-4">
              Abertas, em Kick-off e On-hold. Ordenadas da mais perto de fechar. Prioridade, observações e
              previsão ficam só neste módulo.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
              <select className={campo} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
                <option value="">Status: Todos</option>
                <option value="aberta">Aberta</option>
                <option value="kickoff">Kick-off</option>
                <option value="on_hold">On-hold</option>
              </select>
              <select className={campo} value={empresa} onChange={(e) => setEmpresa(e.target.value)} aria-label="Empresa">
                <option value="">Empresa: Todas</option>
                {(data?.filtros.empresas || []).map((em) => (
                  <option key={em} value={em}>
                    {em}
                  </option>
                ))}
              </select>
              <select
                className={campo}
                value={previsaoMes}
                onChange={(e) => setPrevisaoMes(e.target.value)}
                aria-label="Previsão de fechamento"
              >
                <option value="">Previsão: Todas</option>
                {MESES.map((nome, i) => (
                  <option key={nome} value={i + 1}>
                    {nome}
                  </option>
                ))}
              </select>
              <select
                className={campo}
                value={consultor}
                onChange={(e) => setConsultor(e.target.value)}
                aria-label="Consultor"
              >
                <option value="">Consultor: Todos</option>
                {(data?.filtros.consultores || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
              <select
                className={campo}
                value={prioridade}
                onChange={(e) => setPrioridade(e.target.value)}
                aria-label="Prioridade"
              >
                <option value="">Prioridade: Todas</option>
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
                <option value="sem">Sem prioridade</option>
              </select>
              <button
                type="button"
                onClick={limparFiltros}
                className="px-3 py-2 rounded-lg border border-gray-300 text-sm text-[#374c68] hover:bg-gray-50"
              >
                Limpar filtros
              </button>
            </div>

            {loading ? (
              <div className="flex justify-center py-10">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#359cef]" />
              </div>
            ) : !data?.vagas.length ? (
              <div className="text-center py-12 text-gray-500">Nenhuma vaga ativa no Portfolio</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-600">
                    <tr>
                      <th className="px-3 py-3 font-medium">Vaga</th>
                      <th className="px-3 py-3 font-medium">Empresa</th>
                      <th className="px-3 py-3 font-medium">Status</th>
                      <th className="px-3 py-3 font-medium">Prioridade</th>
                      <th className="px-3 py-3 font-medium">Previsão</th>
                      <th className="px-3 py-3 font-medium">Valor</th>
                      <th className="px-3 py-3 font-medium">Consultor</th>
                      <th className="px-3 py-3 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.vagas.map((v) => (
                      <tr key={v.vaga_id} className="hover:bg-gray-50">
                        <td className="px-3 py-3 font-medium text-[#374c68]">{v.titulo}</td>
                        <td className="px-3 py-3 text-gray-600">{v.empresa || '—'}</td>
                        <td className="px-3 py-3">{rotuloStatus(v.status_operacional)}</td>
                        <td className="px-3 py-3">{rotuloPrioridade(v.prioridade)}</td>
                        <td className="px-3 py-3">
                          {v.previsao_fechamento
                            ? new Date(v.previsao_fechamento + 'T12:00:00').toLocaleDateString('pt-BR', {
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—'}
                        </td>
                        <td className="px-3 py-3">{v.valor_liquido ? formatarMoeda(v.valor_liquido) : '—'}</td>
                        <td className="px-3 py-3">{v.consultor_nome}</td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setEditando(v)}
                            className="text-[#359cef] hover:underline font-medium"
                          >
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Fechar" onClick={() => setEditando(null)} />
          <form
            onSubmit={salvar}
            className="relative w-full max-w-lg rounded-xl bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="text-lg font-semibold text-[#374c68]">Condução — {editando.titulo}</h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm space-y-1">
                <span className="text-gray-600">Prioridade</span>
                <select name="prioridade" defaultValue={editando.prioridade || ''} className={`${campo} w-full`}>
                  <option value="">Sem prioridade</option>
                  <option value="alta">Alta</option>
                  <option value="media">Média</option>
                  <option value="baixa">Baixa</option>
                </select>
              </label>
              <label className="text-sm space-y-1">
                <span className="text-gray-600">Status operacional</span>
                <select
                  name="status_operacional"
                  defaultValue={editando.status_operacional}
                  className={`${campo} w-full`}
                >
                  <option value="aberta">Aberta</option>
                  <option value="kickoff">Kick-off</option>
                  <option value="on_hold">On-hold</option>
                </select>
              </label>
              <label className="text-sm space-y-1">
                <span className="text-gray-600">Previsão de fechamento</span>
                <input
                  type="date"
                  name="previsao_fechamento"
                  defaultValue={editando.previsao_fechamento || ''}
                  className={`${campo} w-full`}
                />
              </label>
              <label className="text-sm space-y-1">
                <span className="text-gray-600">Valor líquido</span>
                <input
                  name="valor_liquido"
                  defaultValue={editando.valor_liquido || ''}
                  className={`${campo} w-full`}
                  inputMode="decimal"
                />
              </label>
              <label className="text-sm space-y-1 col-span-2">
                <span className="text-gray-600">Faturamento</span>
                <select
                  name="faturamento_status"
                  defaultValue={editando.faturamento_status}
                  className={`${campo} w-full`}
                >
                  <option value="pendente">Pendente</option>
                  <option value="faturado">Faturado</option>
                  <option value="nao_aplica">Não se aplica</option>
                </select>
              </label>
              <label className="text-sm space-y-1 col-span-2">
                <span className="text-gray-600">Observações</span>
                <textarea
                  name="observacoes"
                  rows={3}
                  defaultValue={editando.observacoes || ''}
                  className={`${campo} w-full`}
                />
              </label>
              <label className="col-span-2 flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" name="interna_ocean" defaultChecked={editando.interna_ocean} />
                Marcar como vaga interna Ocean (sai do Equipe)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditando(null)} className="px-4 py-2 text-sm rounded-lg border">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="px-4 py-2 text-sm rounded-lg bg-[#374c68] text-white hover:bg-[#2c3d54] disabled:opacity-60"
              >
                {salvando ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </EquipeLayout>
  );
}
