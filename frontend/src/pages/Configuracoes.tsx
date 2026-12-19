import { useState, useEffect } from 'react';
import { configuracoesService, ImpostoProposta } from '../services/api';
import { mensagemErro } from '../utils/erros';
import { UsuarioApp, UsuarioAppUpdatePayload } from '../types';
import { useAuthStore } from '../store';
import { PAGINAS_PERMISSOES, PAGINAS_VISIBILIDADE_UI, paginaVisivelGlobal } from '../utils/paginasCatalogo';
import Modal from '../components/Modal';
import ThOrdenavel from '../components/ThOrdenavel';
import { useOrdenacao, campoDe } from '../utils/ordenacao';
import CampoSenha from '../components/CampoSenha';
import toast from 'react-hot-toast';
import { TABLE_SCROLL_CONTAINER_CLASS, TH_STICKY_CLASS } from '../utils/tableScroll';

const MENUS = PAGINAS_PERMISSOES.map((p) => ({ key: p.key, label: p.label }));

const PERMS_ADMIN = Object.fromEntries(MENUS.map((m) => [m.key, true]));
const PERMS_DEFAULT = Object.fromEntries(MENUS.map((m) => [m.key, false]));

function parsePerms(json?: string | null): Record<string, boolean> {
  try { return json ? { ...PERMS_DEFAULT, ...JSON.parse(json) } : { ...PERMS_DEFAULT }; }
  catch { return { ...PERMS_DEFAULT }; }
}

const FORM_INICIAL = {
  usuario: '',
  senha: '',
  papel: 'visualizador',
  permissoes: { ...PERMS_DEFAULT },
  acesso_erp: true,
  acesso_proposal: false,
};

const FERRAMENTAS = [
  { key: 'acesso_erp', label: 'Acesso ao ERP', badge: 'ERP' },
  { key: 'acesso_proposal', label: 'Acesso ao Consultant Panel', badge: 'Consultant Panel' },
] as const;

export default function ConfiguracoesPage() {
  const papel = useAuthStore((s) => s.papel);
  const paginasVisibilidadeStore = useAuthStore((s) => s.paginasVisibilidade);
  const setPaginasVisibilidade = useAuthStore((s) => s.setPaginasVisibilidade);
  const [usuarios, setUsuarios] = useState<UsuarioApp[]>([]);
  const ordem = useOrdenacao();
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<UsuarioApp | null>(null);
  const [form, setForm] = useState({ ...FORM_INICIAL });
  const [salvando, setSalvando] = useState(false);
  const [visibilidade, setVisibilidade] = useState<Record<string, boolean>>({});
  const [carregandoVisibilidade, setCarregandoVisibilidade] = useState(true);
  const [salvandoVisibilidade, setSalvandoVisibilidade] = useState(false);

  useEffect(() => { carregarUsuarios(); }, []);
  useEffect(() => { carregarVisibilidade(); }, []);

  const carregarUsuarios = async () => {
    try {
      setLoading(true);
      const res = await configuracoesService.listar();
      setUsuarios(res.data);
    } catch { toast.error('Erro ao carregar usuários'); }
    finally { setLoading(false); }
  };

  const carregarVisibilidade = async () => {
    try {
      setCarregandoVisibilidade(true);
      if (paginasVisibilidadeStore) {
        setVisibilidade({ ...paginasVisibilidadeStore });
        return;
      }
      const res = await configuracoesService.obterPaginasVisibilidade();
      setVisibilidade(res.data.paginas);
      setPaginasVisibilidade(res.data.paginas);
    } catch { toast.error('Erro ao carregar visibilidade de páginas'); }
    finally { setCarregandoVisibilidade(false); }
  };

  const toggleVisibilidade = (key: string) => {
    const pagina = PAGINAS_VISIBILIDADE_UI.find((p) => p.key === key);
    if (!pagina?.ocultavel) return;
    setVisibilidade((v) => ({ ...v, [key]: v[key] === false }));
  };

  const salvarVisibilidade = async () => {
    try {
      setSalvandoVisibilidade(true);
      const res = await configuracoesService.atualizarPaginasVisibilidade(visibilidade);
      setVisibilidade(res.data.paginas);
      setPaginasVisibilidade(res.data.paginas);
      toast.success('Visibilidade atualizada!');
    } catch (e: unknown) {
      toast.error(mensagemErro(e, 'Erro ao salvar visibilidade'));
    } finally {
      setSalvandoVisibilidade(false);
    }
  };

  const abrirCriar = () => {
    setEditando(null);
    setForm({ ...FORM_INICIAL, permissoes: { ...PERMS_DEFAULT } });
    setModalAberto(true);
  };

  const abrirEditar = (u: UsuarioApp) => {
    setEditando(u);
    setForm({
      usuario: u.usuario,
      senha: '',
      papel: u.papel,
      permissoes: u.papel === 'admin' ? { ...PERMS_ADMIN } : parsePerms(u.permissoes),
      acesso_erp: u.acesso_erp ?? true,
      acesso_proposal: u.acesso_proposal ?? false,
    });
    setModalAberto(true);
  };

  const togglePermissao = (key: string) => {
    if (!paginaVisivelGlobal(paginasVisibilidadeStore, key)) return;
    setForm((f) => ({ ...f, permissoes: { ...f.permissoes, [key]: !f.permissoes[key] } }));
  };

  const salvar = async () => {
    if (!form.usuario) { toast.error('Usuário obrigatório'); return; }
    if (!editando && !form.senha) { toast.error('Senha obrigatória para novo usuário'); return; }
    if (editando?.senha_pendente && form.acesso_erp && !form.senha) {
      toast.error('Defina uma senha para liberar o acesso ao ERP');
      return;
    }
    try {
      setSalvando(true);
      const permissoesJson = JSON.stringify(form.papel === 'admin' ? PERMS_ADMIN : form.permissoes);
      const acessos = { acesso_erp: form.acesso_erp, acesso_proposal: form.acesso_proposal };
      if (editando) {
        const dados: UsuarioAppUpdatePayload = { papel: form.papel, permissoes: permissoesJson, ...acessos };
        if (form.senha) dados.senha = form.senha;
        await configuracoesService.atualizar(editando.id, dados);
        toast.success('Usuário atualizado!');
      } else {
        await configuracoesService.criar({ usuario: form.usuario, senha: form.senha, papel: form.papel, permissoes: permissoesJson, ...acessos });
        toast.success('Usuário criado!');
      }
      setModalAberto(false);
      carregarUsuarios();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao salvar')); }
    finally { setSalvando(false); }
  };

  const desativar = async (u: UsuarioApp) => {
    if (!confirm(`${u.ativo ? 'Desativar' : 'Reativar'} usuário "${u.usuario}"?`)) return;
    try {
      await configuracoesService.atualizar(u.id, { ativo: !u.ativo });
      toast.success(u.ativo ? 'Usuário desativado' : 'Usuário reativado');
      carregarUsuarios();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao atualizar')); }
  };

  const deletar = async (u: UsuarioApp) => {
    if (!confirm(`Deletar permanentemente "${u.usuario}"?`)) return;
    try {
      await configuracoesService.deletar(u.id);
      toast.success('Usuário removido');
      carregarUsuarios();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao deletar')); }
  };

  if (papel !== 'admin') {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-12 text-center">
        <p className="text-gray-500 dark:text-gray-400 text-lg">Acesso restrito a administradores.</p>
      </div>
    );
  }

  const INPUT = 'w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm';

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100">Configurações <span className="text-gray-500 dark:text-gray-400 font-normal text-base">— Gerenciamento de usuários e permissões</span></h1>
        </div>
        <button onClick={abrirCriar} className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition">
          + Novo Usuário
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">Visibilidade de páginas</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Controla quais páginas aparecem no menu de todos os usuários.</p>
          </div>
          <button
            onClick={salvarVisibilidade}
            disabled={salvandoVisibilidade || carregandoVisibilidade}
            className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium transition shrink-0"
          >
            {salvandoVisibilidade ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
        {carregandoVisibilidade ? (
          <div className="py-6 text-center text-gray-500 dark:text-gray-400">Carregando...</div>
        ) : (
          <div className="border border-gray-200 dark:border-gray-600 rounded-lg overflow-hidden">
            {PAGINAS_VISIBILIDADE_UI.map((p, i) => {
              const visivel = visibilidade[p.key] !== false;
              const desabilitado = !p.ocultavel;
              return (
                <div
                  key={p.key}
                  className={`flex items-center justify-between px-4 py-2.5 ${i > 0 ? 'border-t border-gray-100 dark:border-gray-700' : ''}`}
                >
                  <div>
                    <span className="text-sm text-gray-700 dark:text-gray-300">{p.label}</span>
                    {desabilitado && (
                      <span className="ml-2 text-xs text-gray-400 dark:text-gray-500">(sempre visível)</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={desabilitado}
                    onClick={() => toggleVisibilidade(p.key)}
                    className={`w-10 h-5 rounded-full transition-colors relative ${desabilitado ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${visivel ? 'bg-blue-500' : 'bg-gray-300 dark:bg-gray-600'}`}
                    title={desabilitado ? 'Sempre visível' : visivel ? 'Visível' : 'Oculta'}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${visivel ? 'translate-x-5' : 'translate-x-0.5'}`} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ImpostoPropostaSecao input={INPUT} />

      <div className={`bg-white dark:bg-gray-800 rounded-lg shadow-md ${TABLE_SCROLL_CONTAINER_CLASS}`}>
        {loading ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">Carregando...</div>
        ) : usuarios.length === 0 ? (
          <div className="p-8 text-center text-gray-400 dark:text-gray-500">Nenhum usuário cadastrado</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-gray-200 dark:border-gray-600">
              <tr>
                {[
                  ['usuario', 'Usuário'], ['papel', 'Papel'], ['ferramentas', 'Ferramentas'],
                  ['menus', 'Permissões de Menu'], ['ativo', 'Status'],
                ].map(([campo, h]) => (
                  <ThOrdenavel key={campo} campo={campo} ordem={ordem} className={`${TH_STICKY_CLASS} text-left px-4 py-3 text-gray-600 dark:text-gray-300 font-medium`}>{h}</ThOrdenavel>
                ))}
                <th className={`${TH_STICKY_CLASS} px-4 py-3`} />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {ordem.ordenar(usuarios, (u, campo) => {
                if (campo === 'ferramentas') return FERRAMENTAS.filter((f) => u[f.key]).length;
                if (campo === 'menus') {
                  if (u.papel === 'admin') return MENUS.length + 1;
                  const p = parsePerms(u.permissoes);
                  return MENUS.filter((m) => p[m.key] && paginaVisivelGlobal(paginasVisibilidadeStore, m.key)).length;
                }
                if (campo === 'ativo') return Number(u.ativo);
                return campoDe(u, campo);
              }).map((u) => {
                const perms = parsePerms(u.permissoes);
                const menusAtivos = u.papel === 'admin'
                  ? MENUS.map((m) => m.label)
                  : MENUS.filter((m) => perms[m.key] && paginaVisivelGlobal(paginasVisibilidadeStore, m.key)).map((m) => m.label);
                return (
                  <tr key={u.id} className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 ${!u.ativo ? 'opacity-50' : ''}`}>
                    <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-200">{u.usuario}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.papel === 'admin' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'}`}>
                        {u.papel === 'admin' ? 'Admin' : 'Visualizador'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {FERRAMENTAS.filter((f) => u[f.key]).length === 0
                          ? <span className="text-xs text-gray-400">Nenhuma</span>
                          : FERRAMENTAS.filter((f) => u[f.key]).map((f) => (
                            <span key={f.key} className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 rounded text-xs">{f.badge}</span>
                          ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {u.papel === 'admin' ? (
                        <span className="text-xs text-blue-600 dark:text-blue-400">Acesso total</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {menusAtivos.length === 0
                            ? <span className="text-xs text-gray-400">Sem acesso</span>
                            : menusAtivos.map((m) => (
                              <span key={m} className="px-1.5 py-0.5 bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 rounded text-xs">{m}</span>
                            ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${u.ativo ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'}`}>
                        {u.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                      {u.senha_pendente && (
                        <span
                          className="ml-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400"
                          title="O usuário ainda não definiu a senha pelo convite do Consultant Panel"
                        >
                          Convite pendente
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 justify-end">
                        <button onClick={() => abrirEditar(u)} className="text-xs px-2 py-1 bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 rounded hover:bg-blue-200">Editar</button>
                        <button onClick={() => desativar(u)} className={`text-xs px-2 py-1 rounded ${u.ativo ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400 hover:bg-yellow-200' : 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400 hover:bg-green-200'}`}>
                          {u.ativo ? 'Desativar' : 'Reativar'}
                        </button>
                        <button onClick={() => deletar(u)} className="text-xs px-2 py-1 bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400 rounded hover:bg-red-200">Deletar</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {modalAberto && (
        <Modal
          maxWidth="max-w-lg"
          titulo={editando ? 'Editar Usuário' : 'Novo Usuário'}
          bodyClassName="p-6 space-y-4"
          footerClassName="p-6 border-t dark:border-gray-700 flex justify-end gap-3"
          footer={(
            <>
              <button onClick={() => setModalAberto(false)} className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">Cancelar</button>
              <button onClick={salvar} disabled={salvando} className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {salvando ? 'Salvando...' : 'Salvar'}
              </button>
            </>
          )}
        >
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Login / Usuário *</label>
            <input className={INPUT} value={form.usuario} onChange={(e) => setForm({ ...form, usuario: e.target.value })} disabled={!!editando} />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Senha {editando ? '(deixe em branco para não alterar)' : '*'}</label>
            <CampoSenha className={INPUT} value={form.senha} onChange={(e) => setForm({ ...form, senha: e.target.value })} autoComplete="new-password" />
            {editando?.senha_pendente && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                Convite do Consultant Panel pendente: para liberar o ERP, defina uma senha (o convite antigo deixa de valer).
              </p>
            )}
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Papel *</label>
            <select className={INPUT} value={form.papel} onChange={(e) => setForm({ ...form, papel: e.target.value })}>
              <option value="visualizador">Visualizador</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-2">Ferramentas</label>
            <div className="border border-gray-200 dark:border-gray-600 rounded-lg overflow-hidden">
              {FERRAMENTAS.map((f, i) => (
                <div
                  key={f.key}
                  className={`flex items-center justify-between px-4 py-2.5 ${i > 0 ? 'border-t border-gray-100 dark:border-gray-700' : ''}`}
                >
                  <span className="text-sm text-gray-700 dark:text-gray-300">{f.label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form[f.key]}
                    onClick={() => setForm((prev) => ({ ...prev, [f.key]: !prev[f.key] }))}
                    className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer ${form[f.key] ? 'bg-blue-500' : 'bg-gray-300 dark:bg-gray-600'}`}
                  >
                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${form[f.key] ? 'translate-x-5' : 'translate-x-0.5'}`} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {form.papel !== 'admin' && (
            <div>
              <label className="text-xs text-gray-500 dark:text-gray-400 block mb-2">Acesso aos menus</label>
              <div className="border border-gray-200 dark:border-gray-600 rounded-lg overflow-hidden">
                {MENUS.map((m, i) => {
                  const ocultaGlobal = !paginaVisivelGlobal(paginasVisibilidadeStore, m.key);
                  return (
                    <div
                      key={m.key}
                      className={`flex items-center justify-between px-4 py-2.5 ${i > 0 ? 'border-t border-gray-100 dark:border-gray-700' : ''} ${ocultaGlobal ? 'opacity-60' : ''}`}
                    >
                      <div>
                        <span className="text-sm text-gray-700 dark:text-gray-300">{m.label}</span>
                        {ocultaGlobal && (
                          <span className="ml-2 text-xs text-amber-600 dark:text-amber-400">Oculta no sistema</span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={ocultaGlobal}
                        onClick={() => togglePermissao(m.key)}
                        className={`w-10 h-5 rounded-full transition-colors relative ${ocultaGlobal ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${form.permissoes[m.key] ? 'bg-blue-500' : 'bg-gray-300 dark:bg-gray-600'}`}
                      >
                        <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${form.permissoes[m.key] ? 'translate-x-5' : 'translate-x-0.5'}`} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {form.papel === 'admin' && (
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3 text-sm text-blue-700 dark:text-blue-400">
              Administradores têm acesso total a todos os menus.
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function mesAtualSP(): { ano: number; mes: number } {
  const [ano, mes] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()).split('-').map(Number);
  return { ano, mes };
}

const fmtPercentual = (valor: number) => valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

function parsePercentual(texto: string): number | null {
  const t = texto.trim().replace('%', '').replace(',', '.');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null;
  const valor = Number(t);
  return valor > 0 && valor < 100 ? valor : null;
}

function ImpostoPropostaSecao({ input }: { input: string }) {
  const [itens, setItens] = useState<ImpostoProposta[]>([]);
  const ordem = useOrdenacao();
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(() => ({ ...mesAtualSP(), percentual: '' }));

  const carregar = async () => {
    try {
      setCarregando(true);
      const res = await configuracoesService.listarImpostosProposta();
      setItens(res.data);
    } catch { toast.error('Erro ao carregar o imposto das propostas'); }
    finally { setCarregando(false); }
  };

  useEffect(() => { carregar(); }, []);

  const salvar = async () => {
    const percentual = parsePercentual(form.percentual);
    if (percentual === null) {
      toast.error('Percentual deve ser maior que 0 e menor que 100, com até 2 casas decimais');
      return;
    }
    if (!Number.isInteger(form.ano) || form.ano < 2000 || form.ano > 2100) {
      toast.error('Ano inválido');
      return;
    }
    try {
      setSalvando(true);
      await configuracoesService.salvarImpostoProposta({ ano: form.ano, mes: form.mes, percentual });
      toast.success(`Imposto de ${MESES[form.mes - 1]}/${form.ano} salvo!`);
      setForm((f) => ({ ...f, percentual: '' }));
      carregar();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao salvar o imposto')); }
    finally { setSalvando(false); }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
      <div className="mb-4">
        <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">Imposto das propostas</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Percentual exibido nas propostas geradas ou editadas no mês. Sem cadastro no mês, vale o último mês informado.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end mb-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mês</label>
          <select className={input} value={form.mes} onChange={(e) => setForm({ ...form, mes: Number(e.target.value) })}>
            {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ano</label>
          <input
            className={input}
            inputMode="numeric"
            value={form.ano || ''}
            onChange={(e) => setForm({ ...form, ano: Number(e.target.value.replace(/\D/g, '').slice(0, 4)) })}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Imposto (%)</label>
          <input
            className={input}
            inputMode="decimal"
            placeholder="18,75"
            value={form.percentual}
            onChange={(e) => setForm({ ...form, percentual: e.target.value.replace(/[^\d.,]/g, '') })}
          />
        </div>
        <button
          onClick={salvar}
          disabled={salvando}
          className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium transition"
        >
          {salvando ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
      {carregando ? (
        <div className="py-6 text-center text-gray-500 dark:text-gray-400">Carregando...</div>
      ) : itens.length === 0 ? (
        <div className="py-6 text-center text-gray-400 dark:text-gray-500">Nenhum mês cadastrado</div>
      ) : (
        <div className="border border-gray-200 dark:border-gray-600 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-gray-700/50">
              <tr>
                {[['mes_ano', 'Mês'], ['percentual', 'Imposto'], ['atualizado_em', 'Atualizado']].map(([campo, h]) => (
                  <ThOrdenavel key={campo} campo={campo} ordem={ordem} className="text-left px-4 py-2 text-gray-600 dark:text-gray-300 font-medium">{h}</ThOrdenavel>
                ))}
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {ordem.ordenar(itens, (it, campo) => {
                if (campo === 'mes_ano') return it.ano * 100 + it.mes;
                return campoDe(it, campo);
              }).map((it) => (
                <tr key={`${it.ano}-${it.mes}`} className="border-t border-gray-100 dark:border-gray-700">
                  <td className="px-4 py-2 text-gray-700 dark:text-gray-300">{MESES[it.mes - 1]}/{it.ano}</td>
                  <td className="px-4 py-2 text-gray-900 dark:text-gray-100 font-medium">{fmtPercentual(it.percentual)}%</td>
                  <td className="px-4 py-2 text-gray-500 dark:text-gray-400">
                    {it.atualizado_em
                      ? `${new Date(`${it.atualizado_em}Z`).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}${it.atualizado_por ? ` · ${it.atualizado_por}` : ''}`
                      : '—'}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      onClick={() => setForm({ ano: it.ano, mes: it.mes, percentual: fmtPercentual(it.percentual) })}
                      className="text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
