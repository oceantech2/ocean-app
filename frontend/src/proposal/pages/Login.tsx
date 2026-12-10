import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { login, VOLTAR_KEY } from '../services/proposalApi';
import { useProposalAuthStore } from '../store';
import CampoSenha from '../../components/CampoSenha';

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
  const salvarSessao = useProposalAuthStore((s) => s.login);

  useEffect(() => {
    const mensagem = (location.state as { mensagem?: string } | null)?.mensagem;
    if (mensagem) {
      toast.error(mensagem, { id: 'login-redirecionado' });
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate]);

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const r = await login(username, password, precisa2fa ? totpCode : undefined);
      salvarSessao(r.access_token, r.usuario, r.papel);
      const voltar = (location.state as { voltar?: string } | null)?.voltar ?? sessionStorage.getItem(VOLTAR_KEY);
      sessionStorage.removeItem(VOLTAR_KEY);
      navigate(voltar?.startsWith('/') && !voltar.startsWith('//') ? voltar : '/', { replace: true });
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

  const inputCls =
    'w-full rounded-md border border-[#cccccc] bg-white px-4 py-2.5 text-sm text-[#374c68] shadow-sm focus:outline-none focus:ring-1 focus:ring-[#359cef]';

  return (
    <div className="proposal-login flex min-h-screen items-center justify-center bg-[#374c68] px-4">
      <div className="w-full max-w-md rounded-lg bg-white p-8 shadow-xl ring-1 ring-black/5">
        <div className="mb-8 text-center">
          <img src="/site/img/ocean-logo-wordmark.png" alt="Ocean Talent Solutions" className="mx-auto mb-5 h-10 w-auto" />
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#2976b1]">Ocean Talent</p>
          <h1 className="proposal-display text-2xl font-semibold text-[#374c68]">
            Consultant Panel
          </h1>
        </div>

        <form onSubmit={entrar} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-[#374c68]">Usuário</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputCls}
              placeholder="Seu usuário ou e-mail"
              autoComplete="username"
              required
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-[#374c68]">Senha</label>
            <CampoSenha
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
              placeholder="Sua senha"
              autoComplete="current-password"
              required
            />
          </div>

          {precisa2fa && (
            <div>
              <label className="mb-2 block text-sm font-medium text-[#374c68]">Código de verificação (2FA)</label>
              <input
                type="text"
                inputMode="numeric"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={`${inputCls} font-mono tracking-widest`}
                placeholder="000000"
                autoFocus
                required
              />
              <p className="mt-1 text-sm text-[#6f6f6f]">Código de 6 dígitos do app autenticador</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-[#359cef] py-2.5 text-sm font-semibold text-white transition hover:bg-[#2976b1] disabled:bg-[#cccccc]"
          >
            {loading ? 'Entrando...' : precisa2fa ? 'Verificar e entrar' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}
