import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import EquipeLayout from './EquipeLayout';
import BarraBase from './BarraBase';
import { mensagemErro } from '../../services/proposalApi';
import { brl, normTxt, obterSpecSendBase, SpecSendBase, SpecSendPagina } from '../../services/baseApi';

// Spec-send lido da aba Spec-send da Base (quem tem a etiqueta Spec-send em Pessoas e não tem Opt-out).
function pretensao(r: SpecSendBase) {
  if (r.min == null && r.max == null) return 'Não informada';
  if (r.min != null && r.max != null) return `${brl.format(r.min)} – ${brl.format(r.max)}`;
  return r.max != null ? `ideal ${brl.format(r.max)}` : `mín. ${brl.format(r.min as number)}`;
}

function Lista({ itens }: { itens: string[] }) {
  if (!itens.length) return <>—</>;
  return (
    <ul className="list-disc pl-4 space-y-0.5">
      {itens.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  );
}

export default function SpecSend() {
  const [data, setData] = useState<SpecSendPagina | null>(null);
  const [loading, setLoading] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [q, setQ] = useState('');
  const [ordem, setOrdem] = useState<{ key: 'nome' | 'ideal'; dir: 1 | -1 }>({ key: 'nome', dir: 1 });

  const carregar = (atualizar = false) => {
    if (atualizar) setAtualizando(true);
    obterSpecSendBase(atualizar)
      .then(setData)
      .catch((e) => toast.error(mensagemErro(e, 'Não foi possível ler a Base de Dados')))
      .finally(() => {
        setLoading(false);
        setAtualizando(false);
      });
  };
  useEffect(() => carregar(), []);

  const todos = data?.linhas || [];
  const t = normTxt(q);
  const lista = todos
    .filter((r) => !t || normTxt([r.nome, r.cargo, r.empresa, r.ultimas.join(' '), r.target.join(' '), r.resumo].join(' ')).includes(t))
    .slice()
    .sort((a, b) => {
      const c = ordem.key === 'ideal' ? (a.max ?? -1) - (b.max ?? -1) : a.nome.localeCompare(b.nome, 'pt-BR');
      return (c || a.nome.localeCompare(b.nome, 'pt-BR')) * ordem.dir;
    });
  const alternar = (key: 'nome' | 'ideal') =>
    setOrdem((o) => (o.key === key ? { key, dir: (o.dir * -1) as 1 | -1 } : { key, dir: key === 'ideal' ? -1 : 1 }));
  const seta = (key: string) => (ordem.key === key ? (ordem.dir === 1 ? ' ▲' : ' ▼') : ' ⇅');

  return (
    <EquipeLayout>
      <h2 className="text-xl font-semibold text-[#374c68] mb-1">Spec-send</h2>
      <p className="text-sm text-gray-500 mb-3">
        Candidatos que oferecemos a empresas antes de existir uma vaga aberta. Entram as pessoas com a etiqueta Spec-send na aba
        Pessoas da Base de Dados; quem tem Opt-out não aparece.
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
              <p className="text-xs uppercase text-gray-500">Candidatos em Spec-send</p>
              <p className="mt-2 text-2xl font-semibold">{data.total}</p>
            </div>
          </div>
          <div className="rounded-xl border bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-3 p-3 border-b text-sm text-gray-600">
              <input
                className="px-2 py-1 border border-gray-300 rounded-md text-sm bg-white min-w-[18rem]"
                placeholder="Nome, empresa ou palavra do resumo"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Buscar candidato"
              />
              <span>{lista.length === todos.length ? `${lista.length} candidatos` : `${lista.length} de ${todos.length} candidatos`}</span>
            </div>
            {todos.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                Nenhum candidato em Spec-send ainda. Escreva Spec-send na coluna Etiquetas da aba Pessoas.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-600">
                    <tr>
                      <th className="px-3 py-3 font-medium cursor-pointer" onClick={() => alternar('nome')}>Candidato{seta('nome')}</th>
                      <th className="px-3 py-3 font-medium">3 últimas empresas</th>
                      <th className="px-3 py-3 font-medium">Empresas target</th>
                      <th className="px-3 py-3 font-medium">Resumo</th>
                      <th className="px-3 py-3 font-medium">Idiomas</th>
                      <th className="px-3 py-3 font-medium">Mobilidade</th>
                      <th className="px-3 py-3 font-medium cursor-pointer" onClick={() => alternar('ideal')}>Pretensão (mín – ideal){seta('ideal')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {lista.map((r) => (
                      <tr key={r.id} className="align-top">
                        <td className="px-3 py-3 min-w-[10rem]">
                          <div className="font-medium text-[#374c68]">{r.nome}</div>
                          {r.cargo && <div className="text-xs text-gray-500">{r.cargo}</div>}
                          {r.local && <div className="text-xs text-gray-500">{r.local}</div>}
                        </td>
                        <td className="px-3 py-3"><Lista itens={r.ultimas} /></td>
                        <td className="px-3 py-3"><Lista itens={r.target} /></td>
                        <td className="px-3 py-3 min-w-[14rem]">{r.resumo || '—'}</td>
                        <td className="px-3 py-3">
                          {r.ingles ? `Inglês: ${r.ingles}` : 'Inglês: não informado'}
                          {r.outros && <div className="text-xs text-gray-500">{r.outros}</div>}
                        </td>
                        <td className="px-3 py-3">
                          {r.mobilidade || '—'}
                          {r.mobdet && <div className="text-xs text-gray-500">{r.mobdet}</div>}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">{pretensao(r)}</td>
                      </tr>
                    ))}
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
