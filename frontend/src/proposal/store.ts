import { create } from 'zustand';
import { obterMinhaSessao, PAPEL_KEY, TOKEN_KEY, USUARIO_KEY } from './services/proposalApi';

interface ProposalAuthState {
  isAuthenticated: boolean;
  usuario: string | null;
  papel: string | null;
  /** Modelos e Equipe. `null` enquanto o servidor não respondeu. */
  acessoEquipe: boolean | null;
  carregarAcesso: () => Promise<void>;
  login: (token: string, usuario: string, papel: string) => void;
  logout: () => void;
}

export const useProposalAuthStore = create<ProposalAuthState>((set) => ({
  isAuthenticated: !!localStorage.getItem(TOKEN_KEY),
  usuario: localStorage.getItem(USUARIO_KEY),
  papel: localStorage.getItem(PAPEL_KEY),
  acessoEquipe: null,
  carregarAcesso: async () => {
    try {
      const sessao = await obterMinhaSessao();
      set({ acessoEquipe: sessao.acesso_equipe === true });
    } catch {
      set({ acessoEquipe: false });
    }
  },
  login: (token, usuario, papel) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USUARIO_KEY, usuario);
    localStorage.setItem(PAPEL_KEY, papel);
    set({ isAuthenticated: true, usuario, papel, acessoEquipe: null });
  },
  logout: () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USUARIO_KEY);
    localStorage.removeItem(PAPEL_KEY);
    set({ isAuthenticated: false, usuario: null, papel: null, acessoEquipe: null });
  },
}));
