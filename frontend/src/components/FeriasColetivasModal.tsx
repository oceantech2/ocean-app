import { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from './Modal';
import { feriasService } from '../services/api';
import { mensagemErro } from '../utils/erros';
import { diasCorridos, ehTipoFixo, intervaloInvertido, temDireitoAdquirido } from '../utils/feriasCalculo';
import type { Colaborador } from '../types';

interface Props {
  fornecedores: Colaborador[];
  anoInicial: number;
  onFechar: () => void;
  onConcluido: () => void;
}

const INPUT = 'w-full border border-gray-200 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 rounded-lg px-3 py-2 text-sm';
const ROTULO = 'text-xs text-gray-500 dark:text-gray-400 block mb-1';

/** Lança o mesmo período para vários fornecedores. Os de salário fixo já vêm marcados. */
export default function FeriasColetivasModal({ fornecedores, anoInicial, onFechar, onConcluido }: Props) {
  const [ano, setAno] = useState(String(anoInicial));
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [aprovado, setAprovado] = useState(true);
  const [selecionados, setSelecionados] = useState<Set<number>>(
    () => new Set(fornecedores.filter((f) => ehTipoFixo(f.tipo_fornecedor)).map((f) => f.id)),
  );
  const [salvando, setSalvando] = useState(false);

  const invertido = intervaloInvertido(inicio, fim);
  const dias = diasCorridos(inicio, fim);
  const podeSalvar = !!ano && dias > 0 && selecionados.size > 0 && !salvando;
  const ordenados = [...fornecedores].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  const alternar = (id: number) =>
    setSelecionados((prev) => {
      const prox = new Set(prev);
      if (prox.has(id)) prox.delete(id);
      else prox.add(id);
      return prox;
    });

  const salvar = async () => {
    try {
      setSalvando(true);
      const { data } = await feriasService.criarColetivas({
        ano: parseInt(ano, 10),
        data_inicio: inicio,
        data_fim: fim,
        colaborador_ids: [...selecionados],
        aprovado,
      });
      toast.success(`Férias coletivas lançadas para ${data.criados} fornecedor(es)`);
      if (data.ignorados.length > 0) {
        const nomes = data.ignorados.map((id) => fornecedores.find((f) => f.id === id)?.nome ?? `ID ${id}`);
        toast(`Já tinham férias nessas datas e ficaram de fora: ${nomes.join(', ')}`, { duration: 8000 });
      }
      onConcluido();
    } catch (e) {
      toast.error(mensagemErro(e, 'Erro ao lançar férias coletivas'));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      maxWidth="max-w-md"
      titulo="Férias coletivas"
      bodyClassName="p-6 space-y-4"
      footer={
        <div className="flex justify-end gap-3 text-sm">
          <button onClick={onFechar} className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">
            Cancelar
          </button>
          <button onClick={salvar} disabled={!podeSalvar} className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
            {salvando ? 'Lançando...' : `Lançar para ${selecionados.size}`}
          </button>
        </div>
      }
    >
      <div>
        <label className={ROTULO}>Ano aquisitivo *</label>
        <input type="number" className={INPUT} value={ano} onChange={(e) => setAno(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={ROTULO}>Data Início *</label>
          <input type="date" className={INPUT} value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </div>
        <div>
          <label className={ROTULO}>Data Fim *</label>
          <input type="date" className={INPUT} value={fim} onChange={(e) => setFim(e.target.value)} />
        </div>
      </div>
      {invertido && (
        <div className="text-xs rounded-lg px-3 py-2 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400">
          A data fim não pode ser anterior à data início.
        </div>
      )}
      {dias > 0 && (
        <div className="text-xs rounded-lg px-3 py-2 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400">
          <strong>{dias} dias</strong> serão descontados do saldo de cada fornecedor marcado.
        </div>
      )}
      <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <input type="checkbox" checked={aprovado} onChange={(e) => setAprovado(e.target.checked)} />
        Lançar já como aprovadas
      </label>

      <div>
        <div className="flex items-center justify-between mb-1">
          <span className={ROTULO}>Fornecedores ({selecionados.size} de {fornecedores.length})</span>
          <div className="flex gap-3 text-xs">
            <button type="button" className="text-blue-600 dark:text-blue-400 hover:underline" onClick={() => setSelecionados(new Set(fornecedores.map((f) => f.id)))}>
              Marcar todos
            </button>
            <button type="button" className="text-blue-600 dark:text-blue-400 hover:underline" onClick={() => setSelecionados(new Set())}>
              Limpar
            </button>
          </div>
        </div>
        <div className="max-h-48 overflow-y-auto border border-gray-200 dark:border-gray-600 rounded-lg divide-y divide-gray-100 dark:divide-gray-700">
          {ordenados.map((f) => (
            <label key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300">
              <input type="checkbox" checked={selecionados.has(f.id)} onChange={() => alternar(f.id)} />
              <span className="flex-1">{f.nome || `ID ${f.id}`}</span>
              {!temDireitoAdquirido(f.data_admissao) && (
                <span className="text-[11px] text-amber-700 dark:text-amber-400">menos de 1 ano</span>
              )}
            </label>
          ))}
        </div>
      </div>
    </Modal>
  );
}
