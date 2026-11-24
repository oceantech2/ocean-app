import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { mcpErpService, PedidoClaudeErp } from '../services/api';
import { mensagemErro } from '../utils/erros';

const PERMISSOES = [
  'Consultar NFs, contas a pagar, fornecedores, bônus, férias, DH, fluxo e relatórios',
  'Criar e editar lançamentos financeiros em seu nome (somente se você for admin)',
  'Somente o que o ERP já permite: visualizador só lê; páginas ocultas continuam ocultas',
];

export default function ConectarClaude() {
  const [params] = useSearchParams();
  const pedido = params.get('pedido') ?? '';
  const [dados, setDados] = useState<PedidoClaudeErp | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!pedido) {
      setErro('Pedido de conexão expirado ou inválido. Conecte novamente pelo Claude.');
      return;
    }
    mcpErpService
      .obterPedido(pedido)
      .then(setDados)
      .catch((e) => setErro(mensagemErro(e, 'Não foi possível carregar o pedido de conexão')));
  }, [pedido]);

  const responder = async (aprovar: boolean) => {
    setEnviando(true);
    try {
      window.location.assign(await mcpErpService.consentir(pedido, aprovar));
    } catch (e) {
      toast.error(mensagemErro(e, 'Não foi possível concluir a conexão'));
      setEnviando(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center px-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <img src="/logo.png" alt="Ocean" className="h-16 w-auto mx-auto mb-3" />
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-gray-100">Conectar ao Claude</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">ERP financeiro</p>
        </div>

        {erro ? (
          <div className="text-center space-y-4">
            <p className="text-gray-700 dark:text-gray-300">{erro}</p>
            <Link to="/dashboard" className="text-sm text-blue-700 dark:text-blue-400 hover:underline">
              Ir para o ERP
            </Link>
          </div>
        ) : !dados ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-700" />
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-gray-700 dark:text-gray-300">
              <strong>{dados.cliente_nome}</strong> quer acessar o ERP financeiro em nome de{' '}
              <strong>{dados.usuario}</strong>. Ele poderá:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700 dark:text-gray-300">
              {PERMISSOES.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Excluir lançamentos e alterar segurança continuam só no ERP. Você pode desconectar a qualquer
              momento em Segurança.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => responder(false)}
                disabled={enviando}
                className="flex-1 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 font-semibold hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => responder(true)}
                disabled={enviando}
                className="flex-1 py-2 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 disabled:bg-gray-400 transition"
              >
                {enviando ? 'Conectando...' : 'Permitir'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
