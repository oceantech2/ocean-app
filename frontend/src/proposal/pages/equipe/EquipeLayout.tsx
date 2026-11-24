import { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import ProposalLayout from '../../components/ProposalLayout';

const ABAS = [
  { to: '/equipe/portfolio', label: 'Portfolio' },
  { to: '/equipe/faturamento', label: 'Faturamento' },
  { to: '/equipe/spec-send', label: 'Spec-send' },
  { to: '/equipe/desempenho', label: 'Desempenho' },
] as const;

export default function EquipeLayout({ children }: { children: ReactNode }) {
  return (
    <ProposalLayout>
      <div className="mb-6">
        <h1 className="proposal-display text-2xl font-semibold text-[#374c68]">Ocean · Equipe</h1>
        <p className="mt-1 text-sm text-[#374c68]/70">
          Condução do portfólio de vagas de clientes — prioridade, previsão e acompanhamento da equipe.
        </p>
        <nav className="mt-4 flex flex-wrap gap-1 border-b border-[#cccccc]/70" aria-label="Abas Equipe">
          {ABAS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                  isActive
                    ? 'border-[#359cef] text-[#374c68]'
                    : 'border-transparent text-[#374c68]/55 hover:text-[#374c68]'
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
      {children}
    </ProposalLayout>
  );
}
