import { useState, useEffect, useCallback } from 'react';
import { ConexaoClaudeErp, mcpErpService, twofaService } from '../services/api';
import { mensagemErro } from '../utils/erros';
import { useAuthStore } from '../store';
import toast from 'react-hot-toast';

function formatarData(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pt-BR');
  } catch {
    return iso;
  }
}

export default function Seguranca() {
  const papel = useAuthStore((s) => s.papel);
  const isAdmin = papel === 'admin';

  const [ativo, setAtivo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [secret, setSecret] = useState('');
  const [uri, setUri] = useState('');
  const [codigo, setCodigo] = useState('');
  const [processando, setProcessando] = useState(false);

  const [mcpUrl, setMcpUrl] = useState('');
  const [conexoes, setConexoes] = useState<ConexaoClaudeErp[]>([]);
  const [loadingClaude, setLoadingClaude] = useState(true);

  const carregarClaude = useCallback(async () => {
    try {
      setLoadingClaude(true);
      const dados = await mcpErpService.listarConexoes();
      setMcpUrl(dados.mcp_url);
      setConexoes(dados.items);
    } catch (e) {
      toast.error(mensagemErro(e, 'Erro ao carregar conexões do Claude'));
    } finally {
      setLoadingClaude(false);
    }
  }, []);

  useEffect(() => {
    carregarClaude();
  }, [carregarClaude]);

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    carregarStatus();
  }, [isAdmin]);

  const carregarStatus = async () => {
    try {
      const res = await twofaService.status();
      setAtivo(res.data.twofa_ativo);
    } catch {
      // silencioso
    } finally {
      setLoading(false);
    }
  };

  const iniciarSetup = async () => {
    try {
      setProcessando(true);
      const res = await twofaService.setup();
      setSecret(res.data.secret);
      setUri(res.data.otpauth_uri);
    } catch {
      toast.error('Erro ao iniciar configuração');
    } finally {
      setProcessando(false);
    }
  };

  const ativar = async () => {
    if (!codigo.trim()) { toast.error('Digite o código do app'); return; }
    try {
      setProcessando(true);
      await twofaService.ativar(codigo.trim());
      toast.success('2FA ativado com sucesso!');
      setAtivo(true);
      setSecret(''); setUri(''); setCodigo('');
    } catch (e: any) {
      toast.error(mensagemErro(e, 'Código inválido'));
    } finally {
      setProcessando(false);
    }
  };

  const desativar = async () => {
    if (!confirm('Desativar a autenticação em duas etapas?')) return;
    try {
      setProcessando(true);
      await twofaService.desativar();
      toast.success('2FA desativado');
      setAtivo(false);
    } catch {
      toast.error('Erro ao desativar');
    } finally {
      setProcessando(false);
    }
  };

  const copiarMcp = async () => {
    try {
      await navigator.clipboard.writeText(mcpUrl);
      toast.success('Endereço do conector copiado');
    } catch {
      toast.error('Não foi possível copiar');
    }
  };

  const desconectar = async (id: number, nome: string) => {
    if (!confirm(`Desconectar "${nome}"? O Claude perderá o acesso na próxima ação.`)) return;
    try {
      await mcpErpService.desconectar(id);
      toast.success('Conexão desconectada');
      await carregarClaude();
    } catch (e) {
      toast.error(mensagemErro(e, 'Erro ao desconectar'));
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
        <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100">Segurança</h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          Conector do Claude e autenticação em duas etapas
        </p>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 space-y-4">
        <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100">Claude · ERP financeiro</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Adicione este endereço como conector personalizado no Claude Desktop. Após conectar, o Claude
          age com as suas permissões do ERP.
        </p>
        {loadingClaude ? (
          <div className="flex justify-center py-4">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <input
                readOnly
                value={mcpUrl}
                className="flex-1 border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm font-mono"
              />
              <button
                type="button"
                onClick={copiarMcp}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
              >
                Copiar
              </button>
            </div>
            <div>
              <h3 className="text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">Conexões ativas</h3>
              {conexoes.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400">Nenhuma conexão ativa.</p>
              ) : (
                <ul className="space-y-2">
                  {conexoes.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-3 border border-gray-100 dark:border-gray-700 rounded-lg px-3 py-2"
                    >
                      <div className="text-sm">
                        <div className="font-medium text-gray-800 dark:text-gray-100">{c.cliente_nome}</div>
                        <div className="text-gray-500 dark:text-gray-400 text-xs">
                          Conectado em {formatarData(c.criado_em)} · Último uso {formatarData(c.ultimo_uso_em)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => desconectar(c.id, c.cliente_nome)}
                        className="text-sm px-3 py-1.5 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg"
                      >
                        Desconectar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>

      {isAdmin && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-4">
            Autenticação em duas etapas (2FA)
          </h2>
          {loading ? (
            <p className="text-gray-500 dark:text-gray-400">Carregando...</p>
          ) : ativo ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-green-500"></span>
                <span className="font-medium text-green-700 dark:text-green-400">2FA está ativo</span>
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                A cada login será solicitado o código de 6 dígitos do seu app autenticador
                (Google Authenticator, Authy, Microsoft Authenticator, etc).
              </p>
              <button onClick={desativar} disabled={processando} className="px-4 py-2 bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 rounded-lg hover:bg-red-200 disabled:opacity-50">
                Desativar 2FA
              </button>
            </div>
          ) : !secret ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-gray-400"></span>
                <span className="font-medium text-gray-600 dark:text-gray-400">2FA está desativado</span>
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Ative a verificação em duas etapas para proteger o acesso aos dados financeiros.
              </p>
              <button onClick={iniciarSetup} disabled={processando} className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {processando ? 'Gerando...' : 'Configurar 2FA'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <h3 className="font-semibold text-gray-700 dark:text-gray-200">Passo 1 — Adicione a chave no seu app autenticador</h3>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Abra o app autenticador, escolha &quot;inserir chave manualmente&quot; e use:
              </p>
              <div className="bg-gray-100 dark:bg-gray-700 rounded-lg p-3 font-mono text-sm text-gray-800 dark:text-gray-100 break-all select-all">
                {secret}
              </div>
              <p className="text-xs text-gray-400 dark:text-gray-500 break-all">
                URI: {uri}
              </p>

              <h3 className="font-semibold text-gray-700 dark:text-gray-200 pt-2">Passo 2 — Confirme o código gerado</h3>
              <div className="flex items-end gap-3">
                <div>
                  <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Código de 6 dígitos</label>
                  <input
                    className="border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm w-40 tracking-widest font-mono"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                  />
                </div>
                <button onClick={ativar} disabled={processando} className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  Ativar
                </button>
                <button onClick={() => { setSecret(''); setUri(''); setCodigo(''); }} className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
