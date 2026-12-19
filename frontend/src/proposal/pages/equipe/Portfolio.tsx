import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import EquipeLayout from './EquipeLayout';
import BarraBase from './BarraBase';
import ThOrdenavel from '../../../components/ThOrdenavel';
import { useOrdenacao, campoDe } from '../../../utils/ordenacao';
import { mensagemErro } from '../../services/proposalApi';
import {
  brl,
  gravarDocPainel,
  MESES,
  moedaOuTraco,
  dataBR,
  normTxt,
  obterPortfolioBase,
  PainelDocs,
  PortfolioBase,
  rotuloMes,
  VagaBase,
} from '../../services/baseApi';

// Portfolio lido da aba Vagas da Base (+ Outplacement, fase 1). Prioridade, previsão, observações e ordem ficam no banco do painel.
const PRIOS = ['Alta', 'Média', 'Baixa'];
const COR_PRIO: Record<string, string> = {
  Alta: 'text-red-600',
  Média: 'text-yellow-600',
  Baixa: 'text-slate-500',
};
const COR_SIT: Record<string, string> = {
  'Em andamento': 'bg-amber-100 text-amber-900 border-amber-200',
  'Kick-off': 'bg-sky-100 text-sky-900 border-sky-200',
  'On-hold': 'bg-gray-100 text-gray-700 border-gray-200',
};
const ANO = new Date().getFullYear();
const mesKey = (i: number) => `${ANO}-${String(i + 1).padStart(2, '0')}`;
const campo = 'px-2 py-1 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#359cef]';

export default function Portfolio() {
  const [data, setData] = useState<PortfolioBase | null>(null);
  const [painel, setPainel] = useState<PainelDocs | null>(null);
  const [loading, setLoading] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [prevSel, setPrevSel] = useState(mesKey(new Date().getMonth()));
  const ordCol = useOrdenacao();

  const carregar = (atualizar = false) => {
    if (atualizar) setAtualizando(true);
    obterPortfolioBase(atualizar)
      .then((r) => {
        setData(r);
        setPainel(r.painel);
      })
      .catch((e) => toast.error(mensagemErro(e, 'Não foi possível ler a Base de Dados')))
      .finally(() => {
        setLoading(false);
        setAtualizando(false);
      });
  };
  useEffect(() => carregar(), []);

  const pri = (v: VagaBase) => {
    const p = painel?.pri[v.id]?.p ?? v.prioridade ?? '';
    return p === 'Crítica' ? 'Alta' : p;
  };
  const prev = (v: VagaBase) => painel?.prev[v.id]?.mes || '';
  const obs = (v: VagaBase) => painel?.obs[v.id]?.text || '';

  const salvar = async (col: keyof PainelDocs, chave: string, dados: Record<string, unknown>) => {
    if (!painel) return;
    const antes = painel;
    setPainel({ ...painel, [col]: { ...painel[col], [chave]: dados } } as PainelDocs);
    try {
      await gravarDocPainel(col, chave, dados);
    } catch (e) {
      setPainel(antes);
      toast.error(mensagemErro(e, 'Não foi possível salvar. Tente de novo.'));
    }
  };

  const ordem = painel?.ord.portfolio?.ids || [];
  const lista = useMemo(() => {
    if (!data) return [];
    const toks = normTxt(q).split(/\s+/).filter(Boolean);
    const pos: Record<string, number> = {};
    ordem.forEach((id, i) => (pos[id] = i));
    return data.vagas
      .filter((v) => !tipo || v.tipo === tipo)
      .filter((v) => {
        if (!toks.length) return true;
        const hay = normTxt([v.id, v.vaga, v.empresa, v.consultores, v.situacao, v.status, obs(v)].join(' | '));
        return toks.every((t) => hay.includes(t));
      })
      .slice()
      .sort((a, b) => (pos[a.id] ?? 1e6) - (pos[b.id] ?? 1e6));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, painel, q, tipo]);

  const mover = (id: string, delta: number) => {
    if (!data) return;
    const atual = lista.map((v) => v.id).filter((x) => !x.startsWith('OUT:'));
    const i = atual.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= atual.length) return;
    atual.splice(j, 0, atual.splice(i, 1)[0]);
    salvar('ord', 'portfolio', { ids: atual });
  };

  const previsaoTotal = data
    ? data.vagas.filter((v) => prev(v) === prevSel).reduce((s, v) => s + (v.valor_liquido || 0), 0)
    : 0;
  const pode = !!data?.pode_editar;

  return (
    <EquipeLayout>
      <h2 className="text-xl font-semibold text-[#374c68] mb-1">Portfolio</h2>
      <p className="text-sm text-gray-500 mb-3">
        Vagas que estamos conduzindo, da aba Vagas da Base de Dados (Em andamento, Kick-off e On-hold). Vagas internas da
        Ocean não entram.
      </p>
      <BarraBase lidoEm={data?.lido_em} erro={data?.erro} atualizando={atualizando} onAtualizar={() => carregar(true)} />
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#359cef]" />
        </div>
      ) : !data ? (
        <div className="text-center py-12 text-gray-500">Não foi possível ler a Base de Dados.</div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Vagas ativas</p>
              <p className="mt-2 text-2xl font-semibold">{data.resumo.ativas}</p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Valor líquido (a receber)</p>
              <p className="mt-2 text-2xl font-semibold">{brl.format(data.resumo.valor)}</p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Previsão de fechamento</p>
              <div className="mt-2 flex items-center gap-3">
                <p className="text-2xl font-semibold">{brl.format(previsaoTotal)}</p>
                <select className={campo} value={prevSel} onChange={(e) => setPrevSel(e.target.value)} aria-label="Mês da previsão">
                  {MESES.map((m, i) => (
                    <option key={m} value={mesKey(i)}>{m}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-3 p-3 border-b text-sm">
              <input className={campo} placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar vaga" />
              <label className="flex items-center gap-2 text-gray-600">
                Tipo
                <select className={campo} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  <option value="">Todos</option>
                  <option value="Recrutamento">Recrutamento</option>
                  <option value="Outplacement">Outplacement</option>
                </select>
              </label>
              <span className="text-gray-500">
                {lista.length === data.vagas.length ? `${lista.length} vagas` : `${lista.length} de ${data.vagas.length} vagas`}
              </span>
            </div>
            {data.vagas.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                Nenhuma vaga ativa na aba Vagas da Base (Situação Em andamento, Kick-off ou On-hold).
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-600">
                    <tr>
                      {pode && <th className="px-2 py-3" aria-label="Mover" />}
                      {[
                        ['vaga_exib', 'Vaga'], ['empresa', 'Empresa'], ['abertura', 'Abertura'], ['prioridade', 'Prioridade'],
                        ['valor_liquido', 'Valor líquido (a receber)'], ['previsao', 'Previsão de fechamento'],
                        ['status', 'Status dos candidatos'], ['consultores', 'Consultores'], ['obs', 'Observações'],
                      ].map(([c, h]) => (
                        <ThOrdenavel key={c} campo={c} ordem={ordCol} className="px-3 py-3 font-medium">{h}</ThOrdenavel>
                      ))}
                      <th className="px-3 py-3 font-medium">Planilha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {ordCol.ordenar(lista, (v, c) => {
                      if (c === 'prioridade') return pri(v);
                      if (c === 'previsao') return prev(v);
                      if (c === 'obs') return obs(v);
                      return campoDe(v, c);
                    }).map((v) => {
                      const out = v.tipo === 'Outplacement';
                      const edita = pode && !out;
                      return (
                        <tr key={v.id} className="align-top">
                          {pode && (
                            <td className="px-2 py-3 whitespace-nowrap">
                              {!out && (
                                <>
                                  <button type="button" className="px-1 text-gray-400 hover:text-gray-700" onClick={() => mover(v.id, -1)} aria-label={`Subir ${v.id}`}>↑</button>
                                  <button type="button" className="px-1 text-gray-400 hover:text-gray-700" onClick={() => mover(v.id, 1)} aria-label={`Descer ${v.id}`}>↓</button>
                                </>
                              )}
                            </td>
                          )}
                          <td className="px-3 py-3 min-w-[14rem]">
                            <div className="font-medium text-[#374c68]">{v.vaga_exib}</div>
                            <span className={`inline-block mt-1 px-2 py-0.5 rounded-full border text-xs ${COR_SIT[v.situacao] || COR_SIT['On-hold']}`}>
                              {out ? 'Outplacement' : v.situacao}
                            </span>
                          </td>
                          <td className="px-3 py-3">{v.empresa || '—'}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{v.abertura ? dataBR(v.abertura) : '—'}</td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {edita ? (
                              <select
                                className={`${campo} font-semibold ${COR_PRIO[pri(v)] || ''}`}
                                value={pri(v)}
                                onChange={(e) => salvar('pri', v.id, { p: e.target.value })}
                                aria-label={`Prioridade da vaga ${v.id}`}
                              >
                                <option value="">Sem prioridade</option>
                                {PRIOS.map((p) => (
                                  <option key={p} value={p}>{p}</option>
                                ))}
                              </select>
                            ) : out ? '—' : (
                              <span className={`font-semibold ${COR_PRIO[pri(v)] || 'text-gray-500'}`}>{pri(v) || 'Sem prioridade'}</span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap font-semibold">
                            {moedaOuTraco(v.valor_liquido)}
                            {v.valor_emitido > 0 && v.valor_total != null && (
                              <div className="text-xs font-normal text-gray-500">de {brl.format(v.valor_total)}</div>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {edita ? (
                              <select className={campo} value={prev(v)} onChange={(e) => salvar('prev', v.id, { mes: e.target.value })} aria-label={`Previsão da vaga ${v.id}`}>
                                <option value="">—</option>
                                {MESES.map((m, i) => (
                                  <option key={m} value={mesKey(i)}>{m}</option>
                                ))}
                                {prev(v) && !prev(v).startsWith(String(ANO)) && <option value={prev(v)}>{rotuloMes(prev(v))}</option>}
                              </select>
                            ) : out ? '—' : rotuloMes(prev(v))}
                          </td>
                          <td className="px-3 py-3 min-w-[10rem]">
                            {out && v.outplacement ? (
                              <>
                                <div>{v.outplacement.resumo || '—'}</div>
                                <div className="text-xs text-gray-500 mt-1">
                                  Última sessão: {v.outplacement.ultima || '—'} · Próxima: {v.outplacement.proxima || '—'}
                                  {v.outplacement.atualizado ? ` · Atualizado em ${v.outplacement.atualizado}` : ''}
                                </div>
                              </>
                            ) : (
                              v.status || '—'
                            )}
                          </td>
                          <td className="px-3 py-3">{v.consultores || '—'}</td>
                          <td className="px-3 py-3 min-w-[12rem]">
                            {edita ? (
                              <textarea
                                className="w-full border border-transparent hover:border-gray-300 focus:border-gray-400 rounded-md px-2 py-1 text-sm resize-y"
                                rows={2}
                                defaultValue={obs(v)}
                                placeholder="Adicionar observação"
                                aria-label={`Observações da vaga ${v.id}`}
                                onBlur={(e) => {
                                  if (e.target.value !== obs(v)) salvar('obs', v.id, { text: e.target.value });
                                }}
                              />
                            ) : out ? '—' : (
                              <span className="whitespace-pre-wrap">{obs(v) || '—'}</span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {/^https:\/\/docs\.google\.com\//.test(v.link) ? (
                              <a href={v.link} target="_blank" rel="noopener noreferrer" className="underline text-[#374c68]">
                                Abrir ({v.id})
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </EquipeLayout>
  );
}
