import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import EquipeLayout from './EquipeLayout';
import { mensagemErro, obterDesempenhoEquipe } from '../../services/proposalApi';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

function moeda(v: string) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function Desempenho() {
  const hoje = new Date();
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [ano, setAno] = useState(hoje.getFullYear());
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<ReturnType<typeof obterDesempenhoEquipe>> | null>(null);

  useEffect(() => {
    setLoading(true);
    obterDesempenhoEquipe({ mes, ano })
      .then(setData)
      .catch((e) => toast.error(mensagemErro(e, 'Não foi possível carregar o desempenho')))
      .finally(() => setLoading(false));
  }, [mes, ano]);

  return (
    <EquipeLayout>
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-semibold text-[#374c68]">Desempenho</h2>
          <p className="text-sm text-gray-500">Indicadores da equipe a partir do Portfolio e Spec-send.</p>
        </div>
        <div className="flex gap-2">
          <select
            className="px-3 py-2 border rounded-lg text-sm"
            value={mes}
            onChange={(e) => setMes(Number(e.target.value))}
            aria-label="Mês"
          >
            {MESES.map((n, i) => (
              <option key={n} value={i + 1}>
                {n}
              </option>
            ))}
          </select>
          <input
            type="number"
            className="px-3 py-2 border rounded-lg text-sm w-24"
            value={ano}
            onChange={(e) => setAno(Number(e.target.value))}
            aria-label="Ano"
          />
        </div>
      </div>

      {loading || !data ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#359cef]" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Vagas ativas</p>
              <p className="mt-2 text-2xl font-semibold">{data.vagas_ativas}</p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Valor líquido</p>
              <p className="mt-2 text-2xl font-semibold">{moeda(data.valor_total_liquido)}</p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Spec-sends no período</p>
              <p className="mt-2 text-2xl font-semibold">{data.spec_sends_periodo}</p>
            </div>
            <div className="rounded-xl border bg-white p-4 shadow-sm">
              <p className="text-xs uppercase text-gray-500">Encerradas no período</p>
              <p className="mt-2 text-2xl font-semibold">{data.vagas_encerradas_periodo}</p>
            </div>
          </div>
          <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
            {data.por_consultor.length === 0 ? (
              <div className="text-center py-12 text-gray-500">Sem dados de consultores no período</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-3 py-3 font-medium">Consultor</th>
                    <th className="px-3 py-3 font-medium">Vagas ativas</th>
                    <th className="px-3 py-3 font-medium">Valor líquido</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.por_consultor.map((c) => (
                    <tr key={c.consultor}>
                      <td className="px-3 py-3 font-medium">{c.consultor}</td>
                      <td className="px-3 py-3">{c.vagas_ativas}</td>
                      <td className="px-3 py-3">{moeda(c.valor_liquido)}</td>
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
