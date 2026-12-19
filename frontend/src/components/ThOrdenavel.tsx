import { ReactNode } from 'react';
import type { Ordenacao } from '../utils/ordenacao';

interface Props {
  campo: string;
  ordem: Ordenacao;
  className?: string;
  children: ReactNode;
}

export default function ThOrdenavel({ campo, ordem, className, children }: Props) {
  const ativo = ordem.campo === campo;
  return (
    <th
      className={className}
      aria-sort={ativo ? (ordem.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => ordem.alternar(campo)}
        title="Ordenar por esta coluna"
        className="inline-flex items-center gap-1 text-inherit font-inherit hover:text-gray-900 dark:hover:text-white"
      >
        {children}
        <span aria-hidden className={`text-xs ${ativo ? 'opacity-80' : 'opacity-40'}`}>
          {ativo ? (ordem.dir === 'asc' ? '▲' : '▼') : '⇅'}
        </span>
      </button>
    </th>
  );
}
