import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import EquipeLayout from './EquipeLayout';
import BarraBase from './BarraBase';
import ThOrdenavel from '../../../components/ThOrdenavel';
import { useOrdenacao, campoDe } from '../../../utils/ordenacao';
import { mensagemErro } from '../../services/proposalApi';
import {
  brl,
  dataBR,
  FaturamentoBase,
  gravarDocPainel,
  moedaOuTraco,
  obterFaturamentoBase,
  PainelDocs,
  rotuloMes,
} from '../../services/baseApi';

// Faturamento lido das abas Vagas e Cobranças da Base. Emissão, Pagamento e Observações ficam no banco do painel.
const campo = 'px-2 py-1 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#359cef]';

export default function Faturamento() {
  const [data, setData] = useState<FaturamentoBase | null>(null);
  const [painel, setPainel] = useState<PainelDocs | null>(null);
  const [loading, setLoading] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [mes, setMes] = useState('');
  const [cons, setCons] = useState('');
  const ordem = useOrdenacao();

  const carregar = (atualizar = false) => {
    if (atualizar) setAtualizando(true);
    obterFaturamentoBase(atualizar)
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

  const salvar = async (col: 'obs' | 'fat', chave: string, dados: Record<string, string>) => {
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

  const meses = useMemo(() => [...new Set((data?.linhas || []).map((r) => r.mes).filter(Boolean))].sort().reverse(), [data]);
  const consultores = useMemo(
    () => [...new Set((data?.linhas || []).flatMap((r) => r.consultores.split(', ')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [data],
  );
  const linhas = (data?.linhas || []).filter((r) => (!mes || r.mes === mes) && (!cons || r.consultores.split(', ').includes(cons)));
  const pode = !!data?.pode_editar;

  return (
    <EquipeLayout>
      <h2 className="text-xl font-semibold text-[#374c68] mb-1">Faturamento</h2>
      <p className="text-sm text-gray-500 mb-3">
        Cobranças das vagas Concluídas e os retainers das vagas ainda em andamento. Vem das abas Vagas e Cobranças da Base de Dados.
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
              <p className="text-xs uppercase text-gray-500">Vagas concluídas</p>
              <p className="mt-2 text-2xl font-semibold">{data.resumo.n}</p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Total das cobranças (líquido)</p>
              <p className="mt-2 text-2xl font-semibold">{brl.format(data.resumo.total)}</p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Retainer de vagas em andamento</p>
              <p className="mt-2 text-2xl font-semibold">{brl.format(data.resumo.retainer)}</p>
            </div>
          </div>
          <div className="rounded-xl border bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-3 p-3 border-b text-sm text-gray-600">
              <label className="flex items-center gap-2">
                Mês
                <select className={campo} value={mes} onChange={(e) => setMes(e.target.value)}>
                  <option value="">Todos</option>
                  {meses.map((m) => (
                    <option key={m} value={m}>{rotuloMes(m)}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2">
                Consultor
                <select className={campo} value={cons} onChange={(e) => setCons(e.target.value)}>
                  <option value="">Todos</option>
                  {consultores.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <span>{linhas.length} cobranças</span>
            </div>
            {data.linhas.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                Nenhuma vaga concluída ainda. As vagas aparecem aqui quando a Situação na aba Vagas da Base muda para Concluído.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-600">
                    <tr>
                      {[
                        ['vaga_exib', 'Vaga'], ['empresa', 'Empresa'], ['tipo', 'Tipo'], ['valor', 'Valor líquido'],
                        ['conclusao', 'Conclusão'], ['aprovacao', 'Aprovação'], ['emissao', 'Emissão'],
                        ['pagamento', 'Pagamento'], ['consultores', 'Consultores'], ['obs', 'Observações'],
                      ].map(([c, h]) => (
                        <ThOrdenavel key={c} campo={c} ordem={ordem} className="px-3 py-3 font-medium">{h}</ThOrdenavel>
                      ))}
                      <th className="px-3 py-3 font-medium">Planilha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {ordem.ordenar(linhas, (r, c) => {
                      if (c === 'emissao') return painel?.fat[r.obs_id]?.em;
                      if (c === 'pagamento') return painel?.fat[r.obs_id]?.pg;
                      if (c === 'obs') return painel?.obs[r.obs_id]?.text;
                      return campoDe(r, c);
                    }).map((r) => {
                      const fat = painel?.fat[r.obs_id] || { em: '', pg: '' };
                      const obs = painel?.obs[r.obs_id]?.text || '';
                      const data_ = (f: 'em' | 'pg') =>
                        pode ? (
                          <input
                            type="date"
                            className={campo}
                            defaultValue={fat[f] || ''}
                            aria-label={`${f === 'em' ? 'Emissão' : 'Pagamento'} da cobrança ${r.obs_id}`}
                            onBlur={(e) => {
                              const v = e.target.value;
                              if (v !== (fat[f] || '') && (!v || /^20\d{2}-\d{2}-\d{2}$/.test(v))) salvar('fat', r.obs_id, { ...fat, [f]: v });
                            }}
                          />
                        ) : fat[f] ? (
                          dataBR(fat[f])
                        ) : (
                          '—'
                        );
                      return (
                        <tr key={r.chave} className="align-top">
                          <td className="px-3 py-3 min-w-[10rem] font-medium text-[#374c68]">
                            {r.vaga_exib}
                            {r.aberta && <div className="text-xs font-normal text-gray-500">{r.situacao}</div>}
                          </td>
                          <td className="px-3 py-3">{r.empresa || '—'}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{r.tipo || '—'}</td>
                          <td className="px-3 py-3 whitespace-nowrap font-semibold">{moedaOuTraco(r.valor)}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{r.conclusao ? dataBR(r.conclusao) : '—'}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{r.aprovacao ? dataBR(r.aprovacao) : '—'}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{data_('em')}</td>
                          <td className="px-3 py-3 whitespace-nowrap">{data_('pg')}</td>
                          <td className="px-3 py-3">{r.consultores || '—'}</td>
                          <td className="px-3 py-3 min-w-[10rem]">
                            {pode ? (
                              <textarea
                                className="w-full border border-transparent hover:border-gray-300 focus:border-gray-400 rounded-md px-2 py-1 text-sm resize-y"
                                rows={2}
                                defaultValue={obs}
                                placeholder="Adicionar observação"
                                onBlur={(e) => {
                                  if (e.target.value !== obs) salvar('obs', r.obs_id, { text: e.target.value });
                                }}
                              />
                            ) : (
                              <span className="whitespace-pre-wrap">{obs || '—'}</span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {/^https:\/\/docs\.google\.com\//.test(r.link) ? (
                              <a href={r.link} target="_blank" rel="noopener noreferrer" className="underline text-[#374c68]">
                                Abrir ({r.id})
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
