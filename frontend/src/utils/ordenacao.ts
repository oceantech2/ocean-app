import { useState } from 'react';

export type Direcao = 'asc' | 'desc';
export type ValorOrdenavel = string | number | boolean | Date | null | undefined;

const COLLATOR = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

const vazio = (v: ValorOrdenavel) => v === null || v === undefined || v === '';

function comparar(a: ValorOrdenavel, b: ValorOrdenavel): number {
  const na = typeof a === 'boolean' ? Number(a) : a instanceof Date ? a.getTime() : a;
  const nb = typeof b === 'boolean' ? Number(b) : b instanceof Date ? b.getTime() : b;
  if (typeof na === 'number' && typeof nb === 'number') return na - nb;
  return COLLATOR.compare(String(na), String(nb));
}

export function useOrdenacao(inicial?: { campo: string; dir?: Direcao }) {
  const [campo, setCampo] = useState<string | null>(inicial?.campo ?? null);
  const [dir, setDir] = useState<Direcao>(inicial?.dir ?? 'asc');

  const alternar = (c: string) => {
    if (campo === c) setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setCampo(c);
      setDir('asc');
    }
  };

  /** Valores vazios ficam sempre no fim, em qualquer direção. */
  const ordenar = <T,>(itens: T[], valor: (item: T, campo: string) => ValorOrdenavel): T[] => {
    if (!campo) return itens;
    const mult = dir === 'asc' ? 1 : -1;
    return [...itens].sort((x, y) => {
      const vx = valor(x, campo);
      const vy = valor(y, campo);
      const ex = vazio(vx);
      const ey = vazio(vy);
      if (ex || ey) return ex === ey ? 0 : ex ? 1 : -1;
      return mult * comparar(vx, vy);
    });
  };

  return { campo, dir, alternar, ordenar };
}

export type Ordenacao = ReturnType<typeof useOrdenacao>;

/** Lê um campo simples do objeto, para colunas sem regra especial. */
export const campoDe = (item: unknown, campo: string): ValorOrdenavel =>
  (item as Record<string, ValorOrdenavel>)[campo];
