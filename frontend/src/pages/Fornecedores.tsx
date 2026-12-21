import { useState, useEffect, useRef, useMemo, Fragment } from 'react';
import { colaboradoresService, historicoService, proposalAcessosService } from '../services/api';
import { mensagemErro } from '../utils/erros';
import { AcessoProposalFornecedor, Colaborador, LiberacaoProposalResultado, StatusAcessoProposal } from '../types';
import { urlConviteProposal } from '../utils/proposalUrl';
import { useAuthStore } from '../store';
import Pagination from '../components/Pagination';
import ThOrdenavel from '../components/ThOrdenavel';
import { useOrdenacao, campoDe } from '../utils/ordenacao';
import ImportCSV from '../components/ImportCSV';
import DocumentosModal from '../components/DocumentosModal';
import Modal from '../components/Modal';
import { exportarCSV } from '../utils/export';
import { formatarCNPJ, normalizarCNPJ, validarCNPJ } from '../utils/documento';
import toast from 'react-hot-toast';
import ActionButton from '../components/ActionButton';
import { TABLE_SCROLL_CONTAINER_CLASS, TH_STICKY_CLASS } from '../utils/tableScroll';
import { PAGE_TITLE_STICKY_CLASS, PAGE_FILTERS_STICKY_CLASS } from '../utils/pageHeaderSticky';

const ITENS_POR_PAGINA = 100;

function formatBRL(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function labelTipo(tf?: string) {
  return tf === 'spot' ? 'Spot' : 'Fixo';
}

/** Grupo da listagem: Spot à parte; os demais (fixos) formam a Equipe. */
function grupoDe(c: Colaborador) {
  return c.tipo_fornecedor === 'spot' ? 'Spot' : 'Equipe';
}

function validarCPF(cpf: string): boolean {
  const c = cpf.replace(/\D/g, '');
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(c[i]) * (10 - i);
  let r = (soma * 10) % 11;
  if (r === 10 || r === 11) r = 0;
  if (r !== parseInt(c[9])) return false;
  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(c[i]) * (11 - i);
  r = (soma * 10) % 11;
  if (r === 10 || r === 11) r = 0;
  return r === parseInt(c[10]);
}

function formatarCPF(cpf: string): string {
  const c = cpf.replace(/\D/g, '').slice(0, 11);
  return c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

function formatarDoc(tipo: 'cpf' | 'cnpj', v: string): string {
  return tipo === 'cnpj' ? formatarCNPJ(v) : formatarCPF(v);
}

function emailOk(v: string): boolean {
  if (!v.trim()) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

const STATUS_PROPOSAL: Record<StatusAcessoProposal, { rotulo: string; classe: string }> = {
  sem_acesso: { rotulo: 'Sem acesso', classe: 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400' },
  convite_pendente: { rotulo: 'Convite pendente', classe: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400' },
  convite_expirado: { rotulo: 'Convite expirado', classe: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  ativo: { rotulo: 'Ativo', classe: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' },
};

const RESULTADO_PROPOSAL: Record<LiberacaoProposalResultado['resultado'], string> = {
  convite: 'Convite gerado',
  religado: 'Acesso religado — usa a senha que já tinha',
  vinculado: 'Usuário já existia — acesso liberado com a senha atual',
  ignorado: 'Não liberado',
};

function fmtValidade(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

const FORM_INICIAL = {
  nome: '', tipo_documento: 'cpf' as 'cpf' | 'cnpj', documento: '', razao_social: '',
  tipo_fornecedor: 'fixo' as 'fixo' | 'spot',
  telefone: '', email: '',
  pf_nome: '', pf_cpf: '', pf_endereco: '', pf_data_nascimento: '',
  cargo: '', salario: '', data_nascimento: '',
  endereco_completo: '', cep: '', data_admissao: '', data_desligamento: '', observacao: '', beneficio: '',
};

export default function Fornecedores() {
  const papel = useAuthStore((s) => s.papel);
  const [fornecedores, setFornecedores] = useState<Colaborador[]>([]);
  const [loading, setLoading] = useState(true);
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const [filtroCargo, setFiltroCargo] = useState('');
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);

  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<Colaborador | null>(null);
  const [form, setForm] = useState({ ...FORM_INICIAL });
  const [salvando, setSalvando] = useState(false);
  const ordem = useOrdenacao();
  const [importAberto, setImportAberto] = useState(false);
  const [docsColaborador, setDocsColaborador] = useState<Colaborador | null>(null);
  const [obsAberta, setObsAberta] = useState<Colaborador | null>(null);
  const [historicoColab, setHistoricoColab] = useState<Colaborador | null>(null);
  const [historicoRegistros, setHistoricoRegistros] = useState<any[]>([]);
  const [historicoForm, setHistoricoForm] = useState({ cargo: '', salario: '', data_inicio: '', data_fim: '', observacao: '' });
  const [salvandoHistorico, setSalvandoHistorico] = useState(false);
  const [importandoXlsx, setImportandoXlsx] = useState(false);
  const xlsxInputRef = useRef<HTMLInputElement>(null);
  const [acessosProposal, setAcessosProposal] = useState<Record<number, AcessoProposalFornecedor>>({});
  const [selecionados, setSelecionados] = useState<Set<number>>(new Set());
  const [resultadosProposal, setResultadosProposal] = useState<LiberacaoProposalResultado[] | null>(null);
  const [processandoProposal, setProcessandoProposal] = useState(false);

  useEffect(() => { carregarFornecedores(); }, [mostrarInativos]);
  useEffect(() => { if (papel === 'admin') carregarAcessosProposal(); }, [papel]);

  const carregarAcessosProposal = async () => {
    try {
      const res = await proposalAcessosService.listar();
      setAcessosProposal(Object.fromEntries(res.data.map((a) => [a.fornecedor_id, a])));
    } catch { toast.error('Erro ao carregar acessos ao Consultant Panel'); }
  };

  const statusProposal = (col: Colaborador): StatusAcessoProposal =>
    acessosProposal[col.id]?.status ?? 'sem_acesso';

  const emailLiberavel = (col: Colaborador) => !!col.email?.trim() && emailOk(col.email);

  const liberarProposal = async (ids: number[]) => {
    if (ids.length === 0) return;
    if (ids.length > 1 && !confirm(`Liberar o acesso ao Consultant Panel para ${ids.length} fornecedor(es) selecionado(s)?`)) return;
    try {
      setProcessandoProposal(true);
      const res = await proposalAcessosService.liberar(ids);
      setResultadosProposal(res.data.resultados);
      setSelecionados(new Set());
      carregarAcessosProposal();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao liberar acesso ao Consultant Panel')); }
    finally { setProcessandoProposal(false); }
  };

  const novoConviteProposal = async (col: Colaborador) => {
    const aviso = statusProposal(col) === 'ativo'
      ? `Gerar um novo convite para ${col.nome}? Ele poderá redefinir a senha pelo link.`
      : `Gerar um novo convite para ${col.nome}? O link anterior deixará de funcionar.`;
    if (!confirm(aviso)) return;
    try {
      setProcessandoProposal(true);
      const res = await proposalAcessosService.novoConvite(col.id);
      setResultadosProposal([{ fornecedor_id: col.id, nome: col.nome, resultado: 'convite', ...res.data }]);
      carregarAcessosProposal();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao gerar convite')); }
    finally { setProcessandoProposal(false); }
  };

  const revogarProposal = async (col: Colaborador) => {
    if (!confirm(`Revogar o acesso de ${col.nome} ao Consultant Panel? Convites pendentes deixarão de funcionar.`)) return;
    try {
      setProcessandoProposal(true);
      await proposalAcessosService.revogar(col.id);
      toast.success('Acesso ao Consultant Panel revogado');
      carregarAcessosProposal();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao revogar acesso')); }
    finally { setProcessandoProposal(false); }
  };

  const copiarLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copiado');
    } catch { toast.error('Não foi possível copiar; selecione o link e copie manualmente'); }
  };

  const alternarSelecao = (id: number) => {
    setSelecionados((s) => {
      const novo = new Set(s);
      if (novo.has(id)) novo.delete(id); else novo.add(id);
      return novo;
    });
  };

  const carregarFornecedores = async () => {
    try {
      setLoading(true);
      const res = await colaboradoresService.listar(0, 1000, mostrarInativos ? undefined : true);
      setFornecedores(res.data);
    } catch { toast.error('Erro ao carregar fornecedores'); }
    finally { setLoading(false); }
  };

  const totalFolha = useMemo(
    () =>
      fornecedores
        .filter((c) => c.ativo && (c.tipo_fornecedor || 'fixo') === 'fixo')
        .reduce((s, c) => s + (c.salario ?? 0), 0),
    [fornecedores],
  );

  const cargos = [...new Set(fornecedores.map((c) => c.cargo).filter(Boolean) as string[])].sort();
  const filtrados = fornecedores.filter((c) => {
    if (filtroCargo && c.cargo !== filtroCargo) return false;
    const doc = (c.cpf || c.documento || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    const buscaDoc = busca.toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (busca && !c.nome.toLowerCase().includes(busca.toLowerCase()) && !(buscaDoc && doc.includes(buscaDoc)) && !(c.razao_social || '').toLowerCase().includes(busca.toLowerCase())) return false;
    return true;
  });
  const filtradosOrdenados = ordem.ordenar(filtrados, (c, campo) => {
    if (campo === 'documento') return c.cpf || c.documento;
    if (campo === 'tipo_fornecedor') return labelTipo(c.tipo_fornecedor);
    if (campo === 'ativo') return Number(c.ativo);
    if (campo === 'consultant_panel') return STATUS_PROPOSAL[statusProposal(c)].rotulo;
    return campoDe(c, campo);
  });
  // Equipe primeiro; dentro do grupo vale a ordenação escolhida na coluna
  const agrupados = [...filtradosOrdenados].sort((a, b) => Number(grupoDe(a) === 'Spot') - Number(grupoDe(b) === 'Spot'));
  const paginados = agrupados.slice(pagina * ITENS_POR_PAGINA, (pagina + 1) * ITENS_POR_PAGINA);

  const abrirCriar = () => { setEditando(null); setForm({ ...FORM_INICIAL }); setModalAberto(true); };
  const abrirEditar = (col: Colaborador) => {
    setEditando(col);
    const tipoDoc = col.tipo_documento === 'cnpj' ? 'cnpj' : 'cpf';
    setForm({
      nome: col.nome,
      tipo_documento: tipoDoc,
      documento: formatarDoc(tipoDoc, col.documento || col.cpf || ''),
      razao_social: col.razao_social || '',
      tipo_fornecedor: col.tipo_fornecedor === 'spot' ? 'spot' : 'fixo',
      telefone: col.telefone || '',
      email: col.email || '',
      pf_nome: col.pf_nome || '',
      pf_cpf: col.pf_cpf ? formatarCPF(col.pf_cpf) : '',
      pf_endereco: col.pf_endereco || '',
      pf_data_nascimento: col.pf_data_nascimento || '',
      cargo: col.cargo || '', salario: col.salario != null ? String(col.salario) : '',
      data_nascimento: col.data_nascimento || '',
      endereco_completo: col.endereco_completo || '', cep: col.cep || '',
      data_admissao: col.data_admissao ? col.data_admissao.split('T')[0] : '',
      data_desligamento: col.data_desligamento ? col.data_desligamento.split('T')[0] : '',
      observacao: col.observacao || '',
      beneficio: col.beneficio || '',
    });
    setModalAberto(true);
  };

  const salvar = async () => {
    if (!form.nome || !form.documento || !form.tipo_fornecedor) { toast.error('Preencha os campos obrigatórios'); return; }
    const ehLegado = !!editando?.elegivel_equipe;
    if (ehLegado && form.tipo_documento === 'cpf' && (!form.cargo || !form.data_nascimento)) {
      toast.error('Preencha os campos obrigatórios de equipe'); return;
    }
    const chave = form.tipo_documento === 'cnpj' ? normalizarCNPJ(form.documento) : form.documento.replace(/\D/g, '');
    if (form.tipo_documento === 'cpf' && !validarCPF(chave)) { toast.error('CPF inválido'); return; }
    if (form.tipo_documento === 'cnpj' && !validarCNPJ(chave)) { toast.error('CNPJ inválido'); return; }
    if (form.tipo_documento === 'cnpj' && !form.razao_social.trim()) { toast.error('Razão Social é obrigatória para CNPJ'); return; }
    if (form.tipo_documento === 'cnpj') {
      if (!form.pf_nome.trim() || !form.pf_endereco.trim()) {
        toast.error('Preencha nome e endereço da pessoa física do CNPJ'); return;
      }
      const pfCpfDigits = form.pf_cpf.replace(/\D/g, '');
      if (pfCpfDigits && !validarCPF(pfCpfDigits)) { toast.error('CPF da pessoa física inválido'); return; }
      if (form.pf_data_nascimento) {
        const dn = form.pf_data_nascimento;
        if (dn > new Date().toISOString().slice(0, 10)) {
          toast.error('Data de nascimento da pessoa física inválida'); return;
        }
      }
    }
    if (form.salario.trim() !== '') {
      const sal = parseFloat(form.salario);
      if (Number.isNaN(sal) || sal < 0) { toast.error('Salário não pode ser negativo'); return; }
    }
    if (form.data_admissao && form.data_desligamento && form.data_desligamento < form.data_admissao) {
      toast.error('Data de término não pode ser anterior à data de início'); return;
    }
    if (!emailOk(form.email)) { toast.error('E-mail inválido'); return; }
    try {
      setSalvando(true);
      const dados: Record<string, unknown> = {
        tipo_documento: form.tipo_documento,
        documento: chave,
        nome: form.nome,
        tipo_fornecedor: form.tipo_fornecedor,
        razao_social: form.tipo_documento === 'cnpj' ? form.razao_social.trim() : null,
        telefone: form.telefone.trim() || null,
        email: form.email.trim() || null,
        observacao: form.observacao || null,
        salario: form.salario.trim() !== '' ? parseFloat(form.salario) : null,
        data_admissao: form.data_admissao || null,
        data_desligamento: form.data_desligamento || null,
      };
      if (form.tipo_documento === 'cnpj') {
        dados.pf_nome = form.pf_nome.trim();
        dados.pf_cpf = form.pf_cpf.replace(/\D/g, '') || null;
        dados.pf_endereco = form.pf_endereco.trim();
        dados.pf_data_nascimento = form.pf_data_nascimento || null;
      }
      if (ehLegado) {
        dados.cargo = form.cargo;
        if (form.tipo_documento === 'cpf') dados.data_nascimento = form.data_nascimento;
        dados.endereco_completo = form.endereco_completo || null;
        dados.cep = form.cep || null;
        dados.beneficio = form.beneficio || null;
      }
      if (editando) { await colaboradoresService.atualizar(editando.id, dados); toast.success('Fornecedor atualizado!'); }
      else { await colaboradoresService.criar(dados); toast.success('Fornecedor criado!'); }
      setModalAberto(false); carregarFornecedores();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao salvar')); }
    finally { setSalvando(false); }
  };

  const abrirHistorico = async (col: Colaborador) => {
    setHistoricoColab(col);
    setHistoricoForm({ cargo: col.cargo || '', salario: String(col.salario ?? ''), data_inicio: new Date().toISOString().split('T')[0], data_fim: '', observacao: '' });
    try {
      const res = await historicoService.listar(col.id);
      setHistoricoRegistros(res.data);
    } catch { setHistoricoRegistros([]); }
  };

  const salvarHistorico = async () => {
    if (!historicoColab || !historicoForm.data_inicio) { toast.error('Data de início obrigatória'); return; }
    try {
      setSalvandoHistorico(true);
      await historicoService.criar(historicoColab.id, {
        cargo: historicoForm.cargo || historicoColab.cargo || '',
        salario: parseFloat(historicoForm.salario) || historicoColab.salario || 0,
        data_inicio: historicoForm.data_inicio,
        data_fim: historicoForm.data_fim || undefined,
        observacao: historicoForm.observacao || undefined,
      });
      toast.success('Registro adicionado!');
      const res = await historicoService.listar(historicoColab.id);
      setHistoricoRegistros(res.data);
      setHistoricoForm({ cargo: historicoColab.cargo || '', salario: String(historicoColab.salario ?? ''), data_inicio: new Date().toISOString().split('T')[0], data_fim: '', observacao: '' });
    } catch { toast.error('Erro ao salvar'); }
    finally { setSalvandoHistorico(false); }
  };

  const deletarHistorico = async (id: number) => {
    if (!confirm('Remover este registro?')) return;
    try {
      await historicoService.deletar(id);
      if (historicoColab) {
        const res = await historicoService.listar(historicoColab.id);
        setHistoricoRegistros(res.data);
      }
    } catch { toast.error('Erro ao remover'); }
  };

  const desligar = async (col: Colaborador) => {
    if (!confirm(`Desativar ${col.nome}?`)) return;
    try {
      await colaboradoresService.deletar(col.id);
      toast.success('Fornecedor desativado');
      carregarFornecedores();
      if (papel === 'admin') carregarAcessosProposal();
    } catch { toast.error('Erro ao desativar'); }
  };

  const reativar = async (col: Colaborador) => {
    try { await colaboradoresService.atualizar(col.id, { ativo: true, data_desligamento: null }); toast.success('Reativado!'); carregarFornecedores(); }
    catch { toast.error('Erro ao reativar'); }
  };

  const excluirPermanente = async (col: Colaborador) => {
    const msg = `⚠ EXCLUSÃO PERMANENTE\n\n"${col.nome}" e todos os seus dados serão removidos do banco.\n\nEssa ação é IRREVERSÍVEL. Digite CONFIRMAR para prosseguir:`;
    if (prompt(msg) !== 'CONFIRMAR') { toast.error('Operação cancelada'); return; }
    try {
      await colaboradoresService.excluirPermanente(col.id);
      toast.success(`${col.nome} removido permanentemente`);
      carregarFornecedores();
      carregarAcessosProposal();
    } catch (e: unknown) { toast.error(mensagemErro(e, 'Erro ao excluir')); }
  };

  const exportar = () => exportarCSV(filtrados.map((c) => ({
    Nome: c.nome,
    Tipo: labelTipo(c.tipo_fornecedor),
    Documento: c.cpf || c.documento,
    Telefone: c.telefone || '',
    Email: c.email || '',
    Cargo: c.cargo || '',
    Salário: c.salario ?? '',
    Status: c.ativo ? 'Ativo' : 'Inativo',
  })), 'fornecedores');

  const importarXlsx = async (arquivo: File) => {
    try {
      setImportandoXlsx(true);
      const res = await colaboradoresService.importarXlsx(arquivo);
      const { ok, erros } = res.data;
      if (ok > 0) toast.success(`${ok} colaborador(es) importado(s) do Excel`);
      if (erros?.length > 0) toast.error(`${erros.length} aviso(s)/erro(s) na importação — veja o console`);
      if (erros?.length > 0) console.warn('Avisos/erros na importação de colaboradores:', erros);
      carregarFornecedores();
    } catch (e: unknown) {
      toast.error(mensagemErro(e, 'Erro ao importar arquivo Excel'));
    } finally {
      setImportandoXlsx(false);
    }
  };

  const exportarXlsx = () => { colaboradoresService.exportarXlsx(); };

  const INPUT = 'w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm';
  const ehLegadoForm = !!editando?.elegivel_equipe;

  return (
    <div className="space-y-6">
      <div className={`${PAGE_TITLE_STICKY_CLASS} rounded-lg shadow-md p-6`}>
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-4 flex-wrap">
              <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100">Fornecedores</h1>
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 px-4 py-2">
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Total da folha</p>
                <p className="text-lg font-semibold text-emerald-800 dark:text-emerald-300 tabular-nums">{formatBRL(totalFolha)}</p>
              </div>
            </div>
            <p className="text-gray-500 dark:text-gray-400 mt-1">{filtrados.length} encontrado(s)</p>
          </div>
          <div className="flex gap-2 flex-wrap justify-end">
            {papel === 'admin' && (
              <ActionButton variant="importar" context="header" label="Importar CSV" onClick={() => setImportAberto(true)} />
            )}
            {filtrados.length > 0 && (
              <ActionButton variant="exportar-csv" context="header" label="Exportar CSV" onClick={exportar} />
            )}
            {papel === 'admin' && (
              <>
                <input
                  ref={xlsxInputRef}
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) importarXlsx(f); e.target.value = ''; }}
                />
                <ActionButton
                  variant="importar"
                  context="header"
                  label={importandoXlsx ? 'Importando...' : 'Importar Excel (.xlsx)'}
                  onClick={() => xlsxInputRef.current?.click()}
                  disabled={importandoXlsx}
                />
              </>
            )}
            <ActionButton variant="exportar-xlsx" context="header" label="Exportar Excel (.xlsx)" onClick={exportarXlsx} />
            <ActionButton variant="exportar-pdf" context="header" label="Exportar PDF" onClick={() => window.print()} />
            {papel === 'admin' && selecionados.size > 0 && (
              <ActionButton
                variant="liberar"
                context="header"
                label={`Liberar Consultant Panel (${selecionados.size})`}
                onClick={() => liberarProposal([...selecionados])}
                disabled={processandoProposal}
              />
            )}
            {papel === 'admin' && (
              <ActionButton variant="criar" context="header" label="Novo Fornecedor" onClick={abrirCriar} />
            )}
          </div>
        </div>
      </div>

      {importAberto && (
        <ImportCSV
          titulo="Fornecedores"
          colunas={['nome', 'cpf', 'cargo', 'salario', 'data_nascimento']}
          exemplo={{ nome: 'João Silva', cpf: '123.456.789-09', cargo: 'Consultor', salario: '5000', data_nascimento: '1990-05-20' }}
          mapear={(l) => {
            if (!l.nome || !l.cpf || !l.cargo) throw new Error('nome, cpf e cargo são obrigatórios');
            const cpfLimpo = (l.cpf || '').replace(/\D/g, '');
            if (!validarCPF(cpfLimpo)) throw new Error('CPF inválido');
            return {
              tipo_fornecedor: 'fixo',
              tipo_documento: 'cpf',
              documento: cpfLimpo,
              nome: l.nome,
              cpf: formatarCPF(l.cpf),
              cargo: l.cargo,
              salario: parseFloat((l.salario || '0').replace(',', '.')) || 0,
              data_nascimento: l.data_nascimento || '2000-01-01',
            };
          }}
          criar={(payload) => colaboradoresService.criar(payload)}
          onConcluido={carregarFornecedores}
          onFechar={() => setImportAberto(false)}
        />
      )}

      <div className={`${PAGE_FILTERS_STICKY_CLASS} rounded-lg shadow-md p-4 flex flex-wrap gap-3 items-center`}>
        <div>
          <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Buscar</label>
          <input className="border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm w-48" placeholder="Nome ou documento..." value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(0); }} />
        </div>
        {cargos.length > 0 && (
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Cargo</label>
            <select className="border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm" value={filtroCargo} onChange={(e) => { setFiltroCargo(e.target.value); setPagina(0); }}>
              <option value="">Todos os cargos</option>
              {cargos.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 mt-4 cursor-pointer">
          <input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} className="rounded" />
          Mostrar inativos
        </label>
      </div>

      <div className={`bg-white dark:bg-gray-800 rounded-lg shadow-md ${TABLE_SCROLL_CONTAINER_CLASS}`}>
        {loading ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">Carregando...</div>
        ) : filtrados.length === 0 ? (
          <div className="p-8 text-center text-gray-400 dark:text-gray-500">Nenhum fornecedor encontrado</div>
        ) : (
          <>
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 dark:border-gray-600">
                <tr>
                  {papel === 'admin' && (
                    <th className={`${TH_STICKY_CLASS} px-4 py-3 w-8`}>
                      <input
                        type="checkbox"
                        className="rounded"
                        title="Selecionar fornecedores ativos desta página"
                        aria-label="Selecionar fornecedores ativos desta página"
                        checked={paginados.some((c) => c.ativo) && paginados.filter((c) => c.ativo).every((c) => selecionados.has(c.id))}
                        onChange={(e) => {
                          const ids = paginados.filter((c) => c.ativo).map((c) => c.id);
                          setSelecionados((s) => {
                            const novo = new Set(s);
                            ids.forEach((id) => (e.target.checked ? novo.add(id) : novo.delete(id)));
                            return novo;
                          });
                        }}
                      />
                    </th>
                  )}
                  {([
                    ['nome', 'Nome'], ['tipo_fornecedor', 'Tipo'], ['documento', 'Documento'], ['telefone', 'Telefone'],
                    ['email', 'Email'], ['salario', 'Salário'], ['ativo', 'Status'],
                    ...(papel === 'admin' ? [['consultant_panel', 'Consultant Panel']] : []),
                  ] as [string, string][]).map(([campo, h]) => (
                    <ThOrdenavel key={campo} campo={campo} ordem={ordem} className={`${TH_STICKY_CLASS} px-4 py-3 text-gray-600 dark:text-gray-300 font-medium ${campo === 'salario' ? 'text-right' : 'text-left'}`}>{h}</ThOrdenavel>
                  ))}
                  <th className={`${TH_STICKY_CLASS} px-4 py-3`} />
                  <th className={`${TH_STICKY_CLASS} px-4 py-3`} />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {paginados.map((col, i) => (
                  <Fragment key={col.id}>
                  {(i === 0 || grupoDe(paginados[i - 1]) !== grupoDe(col)) && (
                    <tr className="bg-gray-100 dark:bg-gray-700/70">
                      <td colSpan={papel === 'admin' ? 11 : 9} className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                        {grupoDe(col)} ({filtrados.filter((c) => grupoDe(c) === grupoDe(col)).length})
                      </td>
                    </tr>
                  )}
                  <tr className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 ${!col.ativo ? 'opacity-60' : ''}`}>
                    {papel === 'admin' && (
                      <td className="px-4 py-3 w-8">
                        {col.ativo && (
                          <input
                            type="checkbox"
                            className="rounded"
                            aria-label={`Selecionar ${col.nome}`}
                            checked={selecionados.has(col.id)}
                            onChange={() => alternarSelecao(col.id)}
                          />
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3 font-medium text-gray-800 dark:text-gray-200">{col.nome}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{labelTipo(col.tipo_fornecedor)}</td>
                    <td className="px-4 py-3 font-mono text-gray-600 dark:text-gray-400">{col.cpf || col.documento}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{col.telefone || '—'}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{col.email || '—'}</td>
                    <td className="px-4 py-3 text-right text-gray-700 dark:text-gray-300 tabular-nums whitespace-nowrap">
                      {col.salario != null ? formatBRL(col.salario) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${col.ativo ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'}`}>
                        {col.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    {papel === 'admin' && (() => {
                      const st = statusProposal(col);
                      const expira = acessosProposal[col.id]?.convite_expira_em;
                      return (
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1 flex-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATUS_PROPOSAL[st].classe}`}
                              title={st === 'convite_pendente' && expira ? `Convite válido até ${fmtValidade(expira)}` : acessosProposal[col.id]?.usuario}
                            >
                              {STATUS_PROPOSAL[st].rotulo}
                            </span>
                            {col.ativo && st === 'sem_acesso' && (
                              <ActionButton
                                variant="liberar"
                                context="row"
                                label="Liberar Consultant Panel"
                                title={emailLiberavel(col) || acessosProposal[col.id] ? 'Liberar Consultant Panel' : 'Cadastre um e-mail válido para liberar o Consultant Panel'}
                                disabled={processandoProposal || (!emailLiberavel(col) && !acessosProposal[col.id])}
                                onClick={() => liberarProposal([col.id])}
                              />
                            )}
                            {col.ativo && st !== 'sem_acesso' && (
                              <>
                                <ActionButton
                                  variant="auxiliar"
                                  context="row"
                                  label={st === 'ativo' ? 'Novo convite (redefinir senha)' : 'Novo convite'}
                                  disabled={processandoProposal}
                                  onClick={() => novoConviteProposal(col)}
                                />
                                <ActionButton
                                  variant="rejeitar"
                                  context="row"
                                  label="Revogar Consultant Panel"
                                  disabled={processandoProposal}
                                  onClick={() => revogarProposal(col)}
                                />
                              </>
                            )}
                          </div>
                        </td>
                      );
                    })()}
                    <td className="px-4 py-3 w-8">
                      {col.observacao && (
                        <button onClick={() => setObsAberta(col)} title="Ver observação" className="text-yellow-500 hover:text-yellow-400 dark:text-yellow-400 dark:hover:text-yellow-300 transition">
                          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z"/>
                            <path fillRule="evenodd" d="M4 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 4a1 1 0 000 2h.01a1 1 0 100-2H7zm3 0a1 1 0 000 2h3a1 1 0 100-2h-3zm-3 4a1 1 0 100 2h.01a1 1 0 100-2H7zm3 0a1 1 0 100 2h3a1 1 0 000-2h-3z" clipRule="evenodd"/>
                          </svg>
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 items-center justify-end flex-nowrap">
                        {col.elegivel_equipe && (
                          <>
                            <ActionButton variant="docs" context="row" label="Docs" onClick={() => setDocsColaborador(col)} />
                            <ActionButton variant="historico" context="row" label="Histórico" onClick={() => abrirHistorico(col)} />
                          </>
                        )}
                        {papel === 'admin' && (
                          <>
                            <ActionButton variant="editar" context="row" label="Editar" onClick={() => abrirEditar(col)} />
                            {col.ativo ? (
                              <ActionButton variant="desativar" context="row" label="Desativar" onClick={() => desligar(col)} />
                            ) : (
                              <ActionButton variant="reativar" context="row" label="Reativar" onClick={() => reativar(col)} />
                            )}
                            <ActionButton
                              variant="excluir"
                              context="row"
                              label="Excluir"
                              onClick={() => excluirPermanente(col)}
                              title="Excluir permanentemente do banco de dados"
                            />
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
            <Pagination total={filtrados.length} pagina={pagina} tamanho={ITENS_POR_PAGINA} onChange={setPagina} />
          </>
        )}
      </div>

      {resultadosProposal && (
        <Modal
          maxWidth="max-w-2xl"
          titulo="Acesso ao Consultant Panel"
          footerClassName="p-6 border-t dark:border-gray-700 flex justify-end text-sm"
          footer={(
            <button onClick={() => setResultadosProposal(null)} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
              Fechar
            </button>
          )}
        >
          {resultadosProposal.some((r) => r.resultado === 'convite') && (
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              Envie o link a cada fornecedor (WhatsApp, e-mail…). Ele criará a própria senha e entrará no Consultant Panel
              com o e-mail como usuário. Cada link funciona uma única vez.
            </p>
          )}
          <ul className="space-y-3">
            {resultadosProposal.map((r) => {
              const link = r.token ? urlConviteProposal(r.token) : null;
              return (
                <li key={r.fornecedor_id} className="border border-gray-200 dark:border-gray-700 rounded-lg p-3">
                  <div className="flex items-baseline justify-between gap-3 flex-wrap">
                    <span className="font-medium text-gray-800 dark:text-gray-200">{r.nome ?? `#${r.fornecedor_id}`}</span>
                    {r.usuario && <span className="text-xs text-gray-500 dark:text-gray-400">Usuário: {r.usuario}</span>}
                  </div>
                  <p className={`text-sm mt-1 ${r.resultado === 'ignorado' ? 'text-red-600 dark:text-red-400' : 'text-gray-600 dark:text-gray-400'}`}>
                    {RESULTADO_PROPOSAL[r.resultado]}{r.motivo ? `: ${r.motivo}` : ''}
                  </p>
                  {link && (
                    <div className="mt-2 space-y-1">
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={link}
                          onFocus={(e) => e.target.select()}
                          className="flex-1 min-w-0 border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-1.5 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => copiarLink(link)}
                          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 shrink-0"
                        >
                          Copiar
                        </button>
                      </div>
                      {r.expira_em && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">Válido até {fmtValidade(r.expira_em)}</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Modal>
      )}

      {modalAberto && (
        <Modal
          maxWidth="max-w-lg"
          titulo={editando ? 'Editar Fornecedor' : 'Novo Fornecedor'}
          bodyClassName="p-6 grid grid-cols-2 gap-4"
          footerClassName="p-6 border-t dark:border-gray-700 flex justify-end gap-3 text-sm"
          footer={(
            <>
              <button onClick={() => setModalAberto(false)} className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">Cancelar</button>
              <button onClick={salvar} disabled={salvando} className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {salvando ? 'Salvando...' : 'Salvar'}
              </button>
            </>
          )}
        >
          <div className="col-span-2">
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Nome *</label>
            <input className={INPUT} value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Documento *</label>
            <select
              className={INPUT}
              value={form.tipo_documento}
              onChange={(e) => setForm({ ...form, tipo_documento: e.target.value as 'cpf' | 'cnpj', documento: '', razao_social: '' })}
            >
              <option value="cpf">CPF</option>
              <option value="cnpj">CNPJ</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">{form.tipo_documento === 'cnpj' ? 'CNPJ *' : 'CPF *'}</label>
            <input
              className={INPUT}
              value={form.documento}
              onChange={(e) => setForm({ ...form, documento: formatarDoc(form.tipo_documento, e.target.value) })}
              placeholder={form.tipo_documento === 'cnpj' ? '12.ABC.345/01DE-35' : '000.000.000-00'}
              autoCapitalize={form.tipo_documento === 'cnpj' ? 'characters' : 'off'}
            />
          </div>
          {form.tipo_documento === 'cnpj' && (
            <div className="col-span-2">
              <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Razão Social *</label>
              <input className={INPUT} value={form.razao_social} onChange={(e) => setForm({ ...form, razao_social: e.target.value })} />
            </div>
          )}
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Tipo *</label>
            <select className={INPUT} value={form.tipo_fornecedor} onChange={(e) => setForm({ ...form, tipo_fornecedor: e.target.value as 'fixo' | 'spot' })}>
              <option value="fixo">Fixo</option>
              <option value="spot">Spot</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Telefone</label>
            <input className={INPUT} value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Email</label>
            <input className={INPUT} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          {form.tipo_documento === 'cnpj' && (
            <>
              <div className="col-span-2 border-t dark:border-gray-700 pt-4 mt-2">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Pessoa física do CNPJ</p>
              </div>
              <div className="col-span-2">
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Nome *</label>
                <input className={INPUT} value={form.pf_nome} onChange={(e) => setForm({ ...form, pf_nome: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">CPF</label>
                <input className={INPUT} value={form.pf_cpf} onChange={(e) => setForm({ ...form, pf_cpf: formatarCPF(e.target.value) })} />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data de Nascimento</label>
                <input type="date" className={INPUT} value={form.pf_data_nascimento} onChange={(e) => setForm({ ...form, pf_data_nascimento: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Endereço *</label>
                <input className={INPUT} value={form.pf_endereco} onChange={(e) => setForm({ ...form, pf_endereco: e.target.value })} />
              </div>
            </>
          )}
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Salário</label>
            <input type="number" step="0.01" min="0" className={INPUT} value={form.salario} onChange={(e) => setForm({ ...form, salario: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data de início</label>
            <input type="date" className={INPUT} value={form.data_admissao} onChange={(e) => setForm({ ...form, data_admissao: e.target.value })} />
          </div>
          <div>
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data de término</label>
            <input type="date" className={INPUT} value={form.data_desligamento} onChange={(e) => setForm({ ...form, data_desligamento: e.target.value })} />
          </div>
          {ehLegadoForm && form.tipo_documento === 'cpf' && (
            <div>
              <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data Nascimento *</label>
              <input type="date" className={INPUT} value={form.data_nascimento} onChange={(e) => setForm({ ...form, data_nascimento: e.target.value })} />
            </div>
          )}
          {ehLegadoForm && (
            <>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Cargo *</label>
                <input className={INPUT} value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Endereço</label>
                <input className={INPUT} value={form.endereco_completo} onChange={(e) => setForm({ ...form, endereco_completo: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">CEP</label>
                <input className={INPUT} value={form.cep} onChange={(e) => setForm({ ...form, cep: e.target.value })} placeholder="00000-000" />
              </div>
              <div className="col-span-2">
                <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Benefícios</label>
                <textarea rows={3} className={INPUT + ' resize-none'} value={form.beneficio} onChange={(e) => setForm({ ...form, beneficio: e.target.value })} placeholder="Ex: Plano de saúde Bradesco, Vale refeição R$ 600..." />
              </div>
            </>
          )}
          <div className="col-span-2">
            <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Observação</label>
            <textarea rows={3} className={INPUT + ' resize-none'} value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} placeholder="Anotações internas..." />
          </div>
        </Modal>
      )}

      {obsAberta && (
        <Modal
          maxWidth="max-w-sm"
          onBackdropClick={() => setObsAberta(null)}
          headerClassName="p-4 border-b dark:border-gray-700 flex items-center justify-between"
          bodyClassName="p-4"
          header={(
            <>
              <h3 className="font-semibold text-gray-800 dark:text-gray-100 text-sm">Observação — {obsAberta.nome}</h3>
              <button onClick={() => setObsAberta(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-lg leading-none">&times;</button>
            </>
          )}
        >
          <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed">{obsAberta.observacao}</p>
        </Modal>
      )}

      {docsColaborador && (
        <DocumentosModal
          colaboradorId={docsColaborador.id}
          colaboradorNome={docsColaborador.nome}
          onFechar={() => setDocsColaborador(null)}
        />
      )}

      {historicoColab && (
        <Modal
          maxWidth="max-w-2xl"
          headerClassName="p-0"
          bodyClassName="p-4"
          header={(
            <>
              <div className="p-6 border-b dark:border-gray-700 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100">Histórico de Cargo/Salário</h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{historicoColab.nome}</p>
                </div>
                <button onClick={() => setHistoricoColab(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xl leading-none">✕</button>
              </div>
              {papel === 'admin' && (
                <div className="p-4 border-b dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
                  <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-3">Novo registro</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Cargo</label>
                      <input className="w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded px-2 py-1.5 text-sm" value={historicoForm.cargo} onChange={(e) => setHistoricoForm({ ...historicoForm, cargo: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Salário</label>
                      <input type="number" step="0.01" className="w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded px-2 py-1.5 text-sm" value={historicoForm.salario} onChange={(e) => setHistoricoForm({ ...historicoForm, salario: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data Início *</label>
                      <input type="date" className="w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded px-2 py-1.5 text-sm" value={historicoForm.data_inicio} onChange={(e) => setHistoricoForm({ ...historicoForm, data_inicio: e.target.value })} />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Data Fim</label>
                      <input type="date" className="w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded px-2 py-1.5 text-sm" value={historicoForm.data_fim} onChange={(e) => setHistoricoForm({ ...historicoForm, data_fim: e.target.value })} />
                    </div>
                    <div className="col-span-2">
                      <label className="text-xs text-gray-500 dark:text-gray-400 block mb-1">Observação</label>
                      <input className="w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded px-2 py-1.5 text-sm" value={historicoForm.observacao} onChange={(e) => setHistoricoForm({ ...historicoForm, observacao: e.target.value })} placeholder="Ex: Promoção, reajuste anual..." />
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <button onClick={salvarHistorico} disabled={salvandoHistorico} className="px-4 py-1.5 bg-purple-600 text-white rounded hover:bg-purple-700 text-sm disabled:opacity-50">
                      {salvandoHistorico ? 'Salvando...' : '+ Adicionar'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        >
          {historicoRegistros.length === 0 ? (
            <p className="text-center text-gray-400 dark:text-gray-500 py-8">Nenhum registro de histórico</p>
          ) : (
            <div className="space-y-2">
              {historicoRegistros.map((r) => (
                <div key={r.id} className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-purple-400 mt-1.5 shrink-0"></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm text-gray-800 dark:text-gray-200">{r.cargo}</span>
                      <span className="text-xs text-green-700 dark:text-green-400 font-medium">{(r.salario as number).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      {r.data_inicio}{r.data_fim ? ` → ${r.data_fim}` : ' → atual'}
                    </p>
                    {r.observacao && <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5 italic">{r.observacao}</p>}
                  </div>
                  {papel === 'admin' && (
                    <button onClick={() => deletarHistorico(r.id)} className="text-xs text-red-400 hover:text-red-600 shrink-0">✕</button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
