import { useEffect, useState } from 'react';

type Props = {
  valor?: string | null;
  editavel: boolean;
  /** Rejeitar a promise mantém o texto digitado na caixa. */
  onSalvar: (texto: string | null) => Promise<void>;
  rotulo: string;
};

/** Caixa de texto livre dentro de uma célula de tabela; salva ao sair do campo. */
export default function CampoObservacao({ valor, editavel, onSalvar, rotulo }: Props) {
  const [texto, setTexto] = useState(valor ?? '');
  useEffect(() => { setTexto(valor ?? ''); }, [valor]);

  if (!editavel) {
    return (
      <div className="text-[11px] leading-snug text-gray-600 dark:text-gray-300 whitespace-pre-wrap break-words line-clamp-3" title={valor ?? ''}>
        {valor || '—'}
      </div>
    );
  }

  const salvar = async () => {
    const novo = texto.trim();
    if (novo === (valor ?? '')) return;
    try {
      await onSalvar(novo || null);
    } catch {
      // o texto digitado fica na caixa para o usuário tentar de novo
    }
  };

  return (
    <textarea
      rows={2}
      maxLength={500}
      value={texto}
      aria-label={rotulo}
      title={texto}
      placeholder="Escrever..."
      onChange={(e) => setTexto(e.target.value)}
      onBlur={salvar}
      onClick={(e) => e.stopPropagation()}
      className="w-full resize-none text-[11px] leading-snug rounded border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 px-1.5 py-1"
    />
  );
}
