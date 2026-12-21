import { useCallback, useEffect, useState } from 'react';
import { listarConsultores } from '../services/proposalApi';

/** Devolve uma função login → nome do consultor; sem nome cadastrado, devolve o próprio login. */
export function useConsultores(): (login: string) => string {
  const [nomes, setNomes] = useState<Record<string, string>>({});

  useEffect(() => {
    let ativo = true;
    listarConsultores()
      .then((r) => ativo && setNomes(r))
      .catch(() => {
        // sem os nomes a tela segue mostrando o login
      });
    return () => {
      ativo = false;
    };
  }, []);

  return useCallback((login: string) => nomes[login] ?? login, [nomes]);
}
