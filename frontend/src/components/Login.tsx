import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { authService } from '../services/api';
import { useAuthStore } from '../store';
import CampoSenha from './CampoSenha';

const MSG_CREDENCIAIS = 'Usuário ou senha incorretos';
const MSG_REDE = 'Não foi possível conectar. Tente novamente.';
const MSG_GENERICA = 'Não foi possível entrar. Tente novamente.';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [precisa2fa, setPrecisa2fa] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((state) => state.setAuth);
  const voltar =
    typeof (location.state as { voltar?: unknown } | null)?.voltar === 'string'
      ? (location.state as { voltar: string }).voltar
      : '/dashboard';

  // FR-008: limpar sessão residual ao abrir o login
  useEffect(() => {
    useAuthStore.getState().logout();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await authService.login(username, password, precisa2fa ? totpCode : undefined);
      setAuth(
        response.usuario,
        response.access_token,
        response.papel,
        response.permissoes,
        response.paginas_visibilidade ?? null,
        response.acesso_proposal ?? false,
      );
      toast.success('Login realizado com sucesso!');
      navigate(voltar.startsWith('/') ? voltar : '/dashboard', { replace: true });
    } catch (error: any) {
      if (!error.response) {
        toast.error(MSG_REDE);
        return;
      }
      const detail = error.response?.data?.detail;
      if (detail === '2FA_REQUIRED') {
        setPrecisa2fa(true);
        toast('Digite o código do seu app autenticador', { icon: '🔐' });
      } else if (detail === 'Código 2FA inválido') {
        toast.error('Código 2FA inválido');
      } else if (error.response?.status === 401) {
        toast.error(MSG_CREDENCIAIS);
      } else {
        toast.error(typeof detail === 'string' && detail ? detail : MSG_GENERICA);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy flex items-center justify-center px-4">
      <div className="bg-white rounded-lg shadow-xl ring-1 ring-black/5 p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <img
            src="/site/img/ocean-logo-wordmark.png"
            alt="Ocean Talent Solutions"
            className="h-10 w-auto mx-auto mb-5"
          />
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent-strong">Ocean ERP</p>
          <h1 className="font-display text-2xl font-semibold text-navy mt-1">Gestão Financeira</h1>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-sm text-navy font-medium mb-2">Usuário</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2.5 text-sm border border-line rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-accent"
              placeholder="Seu usuário"
              required
            />
          </div>

          <div>
            <label className="block text-sm text-navy font-medium mb-2">Senha</label>
            <CampoSenha
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 text-sm border border-line rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-accent"
              placeholder="Sua senha"
              required
            />
          </div>

          {precisa2fa && (
            <div>
              <label className="block text-sm text-navy font-medium mb-2">Código de verificação (2FA)</label>
              <input
                type="text"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full px-4 py-2.5 text-sm border border-line rounded-md shadow-sm focus:outline-none focus:ring-1 focus:ring-accent tracking-widest font-mono"
                placeholder="000000"
                autoFocus
                required
              />
              <p className="text-sm text-gray-600 mt-1">Código de 6 dígitos do app autenticador</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-accent text-white text-sm font-semibold py-2.5 rounded-md hover:bg-accent-strong disabled:bg-line transition-colors"
          >
            {loading ? 'Entrando...' : precisa2fa ? 'Verificar e entrar' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}
