import { FormEvent, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import EquipeLayout from './EquipeLayout';
import {
  criarSpecSend,
  excluirSpecSend,
  listarSpecSends,
  listarVagas,
  mensagemErro,
  SpecSendItem,
  Vaga,
} from '../../services/proposalApi';

const campo =
  'px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#359cef] w-full';

export default function SpecSend() {
  const [items, setItems] = useState<SpecSendItem[]>([]);
  const [vagas, setVagas] = useState<Vaga[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    setLoading(true);
    Promise.all([listarSpecSends(), listarVagas({ status: 'aberta' })])
      .then(([s, v]) => {
        setItems(s);
        setVagas(v);
      })
      .catch((e) => toast.error(mensagemErro(e, 'Não foi possível carregar Spec-send')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    carregar();
  }, []);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const fd = new FormData(e.target as HTMLFormElement);
    setSalvando(true);
    try {
      await criarSpecSend({
        vaga_id: Number(fd.get('vaga_id')),
        titulo: String(fd.get('titulo') || ''),
        enviado_em: String(fd.get('enviado_em') || ''),
        situacao: String(fd.get('situacao') || 'enviado'),
        notas: String(fd.get('notas') || '') || undefined,
      });
      toast.success('Envio registrado');
      setModal(false);
      carregar();
    } catch (err) {
      toast.error(mensagemErro(err, 'Não foi possível registrar'));
    } finally {
      setSalvando(false);
    }
  };

  const remover = async (id: number) => {
    if (!window.confirm('Excluir este envio?')) return;
    try {
      await excluirSpecSend(id);
      toast.success('Envio excluído');
      carregar();
    } catch (err) {
      toast.error(mensagemErro(err, 'Não foi possível excluir'));
    }
  };

  return (
    <EquipeLayout>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl font-semibold text-[#374c68]">Spec-send</h2>
          <p className="text-sm text-gray-500">Registro de envios de specs a clientes.</p>
        </div>
        <button
          type="button"
          onClick={() => setModal(true)}
          className="px-4 py-2 rounded-lg bg-[#374c68] text-white text-sm font-medium hover:bg-[#2c3d54]"
        >
          Registrar envio
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#359cef]" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border bg-white py-12 text-center text-gray-500">Nenhum envio registrado</div>
      ) : (
        <div className="rounded-xl border bg-white shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-3 font-medium">Data</th>
                <th className="px-3 py-3 font-medium">Título</th>
                <th className="px-3 py-3 font-medium">Vaga</th>
                <th className="px-3 py-3 font-medium">Empresa</th>
                <th className="px-3 py-3 font-medium">Situação</th>
                <th className="px-3 py-3 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((s) => (
                <tr key={s.id}>
                  <td className="px-3 py-3">
                    {new Date(s.enviado_em + 'T12:00:00').toLocaleDateString('pt-BR')}
                  </td>
                  <td className="px-3 py-3 font-medium">{s.titulo}</td>
                  <td className="px-3 py-3">{s.vaga_titulo}</td>
                  <td className="px-3 py-3">{s.empresa || '—'}</td>
                  <td className="px-3 py-3">{s.situacao}</td>
                  <td className="px-3 py-3 text-right">
                    <button type="button" className="text-red-600 hover:underline" onClick={() => remover(s.id)}>
                      Excluir
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Fechar" onClick={() => setModal(false)} />
          <form onSubmit={onSubmit} className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-xl space-y-3">
            <h3 className="text-lg font-semibold">Registrar Spec-send</h3>
            <label className="text-sm block space-y-1">
              <span>Vaga</span>
              <select name="vaga_id" required className={campo} defaultValue="">
                <option value="" disabled>
                  Selecione
                </option>
                {vagas.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.titulo}
                    {v.cliente ? ` — ${v.cliente}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm block space-y-1">
              <span>Título</span>
              <input name="titulo" required className={campo} maxLength={200} />
            </label>
            <label className="text-sm block space-y-1">
              <span>Data do envio</span>
              <input
                type="date"
                name="enviado_em"
                required
                className={campo}
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </label>
            <label className="text-sm block space-y-1">
              <span>Situação</span>
              <select name="situacao" className={campo} defaultValue="enviado">
                <option value="enviado">Enviado</option>
                <option value="aguardando">Aguardando</option>
                <option value="descartado">Descartado</option>
              </select>
            </label>
            <label className="text-sm block space-y-1">
              <span>Notas</span>
              <textarea name="notas" rows={2} className={campo} />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm border rounded-lg">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="px-4 py-2 text-sm rounded-lg bg-[#374c68] text-white disabled:opacity-60"
              >
                {salvando ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </EquipeLayout>
  );
}
