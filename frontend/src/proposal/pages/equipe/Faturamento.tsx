import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import EquipeLayout from './EquipeLayout';
import { mensagemErro, obterFaturamentoEquipe, VagaEquipeItem } from '../../services/proposalApi';

function moeda(v: string) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function Faturamento() {
  const [loading, setLoading] = useState(true);
  const [valorTotal, setValorTotal] = useState('0');
  const [totais, setTotais] = useState<Record<string, string>>({});
  const [vagas, setVagas] = useState<VagaEquipeItem[]>([]);

  useEffect(() => {
    setLoading(true);
    obterFaturamentoEquipe()
      .then((r) => {
        setValorTotal(r.valor_total);
        setTotais(r.totais);
        setVagas(r.vagas);
      })
      .catch((e) => toast.error(mensagemErro(e, 'Não foi possível carregar o faturamento')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <EquipeLayout>
      <h2 className="text-xl font-semibold text-[#374c68] mb-1">Faturamento</h2>
      <p className="text-sm text-gray-500 mb-6">Acompanhamento do valor líquido do portfólio Equipe.</p>
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#359cef]" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Total</p>
              <p className="mt-2 text-2xl font-semibold">{moeda(valorTotal)}</p>
            </div>
            {(['pendente', 'faturado', 'nao_aplica'] as const).map((k) => (
              <div key={k} className="rounded-xl border bg-white p-4 shadow-sm">
                <p className="text-xs uppercase text-gray-500">
                  {k === 'pendente' ? 'Pendente' : k === 'faturado' ? 'Faturado' : 'N/A'}
                </p>
                <p className="mt-2 text-2xl font-semibold">{moeda(totais[k] || '0')}</p>
              </div>
            ))}
          </div>
          <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
            {vagas.length === 0 ? (
              <div className="text-center py-12 text-gray-500">Nenhum valor no portfólio ainda</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-3 py-3 font-medium">Vaga</th>
                    <th className="px-3 py-3 font-medium">Empresa</th>
                    <th className="px-3 py-3 font-medium">Status fat.</th>
                    <th className="px-3 py-3 font-medium">Valor líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {vagas.map((v) => (
                    <tr key={v.vaga_id}>
                      <td className="px-3 py-3">{v.titulo}</td>
                      <td className="px-3 py-3">{v.empresa || '—'}</td>
                      <td className="px-3 py-3">{v.faturamento_status}</td>
                      <td className="px-3 py-3">{v.valor_liquido ? moeda(v.valor_liquido) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </EquipeLayout>
  );
}
