import { useEffect, useState } from 'react';

// "Atualizado há N min" e botão de atualizar à mão (briefing: cache no servidor, 60 s).
export default function BarraBase({
  lidoEm,
  erro,
  atualizando,
  onAtualizar,
}: {
  lidoEm: string | null | undefined;
  erro?: string | null;
  atualizando: boolean;
  onAtualizar: () => void;
}) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000);
    return () => clearInterval(t);
  }, []);
  let texto = '';
  if (lidoEm) {
    const min = Math.max(0, Math.floor((Date.now() - new Date(lidoEm).getTime()) / 60000));
    texto = min < 1 ? 'Atualizado agora' : `Atualizado há ${min} min`;
  }
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-[#374c68]/70 mb-4">
      <span>Fonte: Base de Dados{texto ? ` · ${texto}` : ''}</span>
      <button
        type="button"
        onClick={onAtualizar}
        disabled={atualizando}
        className="px-2.5 py-1 rounded-md border border-gray-300 bg-white text-[#374c68] hover:bg-gray-50 disabled:opacity-50"
      >
        {atualizando ? 'Atualizando…' : 'Atualizar'}
      </button>
      {erro && (
        <span className="text-amber-700">
          A última leitura da Base falhou ({erro}); mostrando os dados anteriores.
        </span>
      )}
    </div>
  );
}
