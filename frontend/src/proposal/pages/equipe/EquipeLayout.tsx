import { ReactNode } from 'react';
import ProposalLayout from '../../components/ProposalLayout';

export default function EquipeLayout({ children }: { children: ReactNode }) {
  return (
    <ProposalLayout>
      <div className="mb-6">
        <h1 className="proposal-display text-2xl font-semibold text-[#374c68]">Ocean · Equipe</h1>
        <p className="mt-1 text-sm text-[#374c68]/70">
          Condução do portfólio de vagas de clientes — prioridade, previsão e acompanhamento da equipe.
        </p>
      </div>
      {children}
    </ProposalLayout>
  );
}
