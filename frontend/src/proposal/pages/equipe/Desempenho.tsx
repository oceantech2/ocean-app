import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import EquipeLayout from './EquipeLayout';
import BarraBase from './BarraBase';
import { mensagemErro } from '../../services/proposalApi';
import { DesempenhoBase, obterDesempenhoBase } from '../../services/baseApi';

// Desempenho lido das abas Desempenho e Notas_Semana da Base. Por enquanto só leitura: lançar resultados e
// prioridades continua no artefato até a gravação na Base (com trava e releitura da chave) entrar no painel.
const semanaBR = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[3]}/${m[2]}` : s;
};

function Itens({ texto }: { texto: string }) {
  const partes = String(texto || '')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!partes.length) return <span className="text-gray-400">—</span>;
  return (
    <ul className="space-y-1">
      {partes.map((l, i) => {
        const feito = /^✓\s*/.test(l);
        const t = l.replace(/^✓\s*/, '').replace(/^[-•]\s*/, '');
        return (
          <li key={i} className={feito ? 'line-through text-gray-400' : ''}>
            • {t}
          </li>
        );
      })}
    </ul>
  );
}

export default function Desempenho() {
  const [data, setData] = useState<DesempenhoBase | null>(null);
  const [loading, setLoading] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [semana, setSemana] = useState<string | undefined>(undefined);
  const [cons, setCons] = useState('');

  const carregar = (atualizar = false) => {
    if (atualizar) setAtualizando(true);
    obterDesempenhoBase(semana, atualizar)
      .then(setData)
      .catch((e) => toast.error(mensagemErro(e, 'Não foi possível ler a Base de Dados')))
      .finally(() => {
        setLoading(false);
        setAtualizando(false);
      });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => carregar(), [semana]);

  const cards = (data?.cards || []).filter((c) => !cons || c.consultor === cons);

  return (
    <EquipeLayout>
      <h2 className="text-xl font-semibold text-[#374c68] mb-1">Desempenho</h2>
      <p className="text-sm text-gray-500 mb-3">Resultados e prioridades da semana, por consultor.</p>
      <BarraBase lidoEm={data?.lido_em} erro={data?.erro} atualizando={atualizando} onAtualizar={() => carregar(true)} />
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#359cef]" />
        </div>
      ) : !data ? (
        <div className="text-center py-12 text-gray-500">Não foi possível ler a Base de Dados.</div>
      ) : (
        <>
          <div className="flex flex-wrap gap-4 mb-4 text-sm text-gray-600">
            <label className="flex items-center gap-2">
              Semana
              <select className="px-2 py-1 border border-gray-300 rounded-md bg-white" value={data.semana} onChange={(e) => setSemana(e.target.value)}>
                {data.semanas.map((s) => (
                  <option key={s} value={s}>Semana de {semanaBR(s)}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              Consultor
              <select className="px-2 py-1 border border-gray-300 rounded-md bg-white" value={cons} onChange={(e) => setCons(e.target.value)}>
                <option value="">Todos</option>
                {(data.cards || []).map((c) => (
                  <option key={c.consultor} value={c.consultor}>{c.consultor}</option>
                ))}
              </select>
            </label>
          </div>
          {!data.tem_lancamentos && <p className="text-sm text-gray-500 mb-4">Nada lançado para essa semana ainda.</p>}
          <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((c) => (
              <div key={c.consultor} className="rounded-xl border bg-white p-4 shadow-sm">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="font-semibold text-[#374c68]">{c.consultor}</h3>
                  <span className="text-xs text-gray-500">{c.area}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                  {c.indicadores.map((i) => {
                    const real = i.realizado ?? 0;
                    const pct = i.meta > 0 ? Math.min(100, (100 * real) / i.meta) : 0;
                    const ok = i.realizado != null && i.meta > 0 && real >= i.meta;
                    return (
                      <div key={i.indicador} className="border rounded-lg p-2" title={i.obs || i.conferencia}>
                        <div className="text-[11px] text-gray-500 truncate">{i.indicador}</div>
                        <div className="text-lg font-semibold">
                          {i.realizado ?? '—'}
                          <span className="text-xs font-normal text-gray-500"> / {i.meta}</span>
                        </div>
                        <div className="h-1.5 rounded bg-gray-200 overflow-hidden mt-1">
                          <div className={`h-full ${ok ? 'bg-green-700' : 'bg-slate-400'}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="border-t pt-3 text-sm">
                  <div className="text-xs uppercase tracking-wide text-gray-500 mb-1">Prioridades</div>
                  <Itens texto={c.prioridades} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </EquipeLayout>
  );
}
