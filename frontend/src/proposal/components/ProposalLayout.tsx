import { Fragment, ReactNode, useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useProposalAuthStore } from '../store';

type IconProps = { className?: string };

function IconPropostas({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6M7 4h7l3 3v13a1 1 0 01-1 1H7a1 1 0 01-1-1V5a1 1 0 011-1z" />
    </svg>
  );
}

function IconModelos({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h4l2 2h6a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V6z" />
    </svg>
  );
}

function IconVagas({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2m-9 0h12a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9a2 2 0 012-2z" />
    </svg>
  );
}

function IconEquipe({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2m18 0v-2a4 4 0 00-3-3.87M14 7a4 4 0 11-8 0 4 4 0 018 0zm6 3a3 3 0 11-6 0 3 3 0 016 0z"
      />
    </svg>
  );
}

function IconPerfil({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM4 21a8 8 0 1116 0" />
    </svg>
  );
}

function IconMenu({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function IconFechar({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function IconRecolher({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
    </svg>
  );
}

function IconExpandir({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  );
}

const LS_SIDEBAR = 'proposal_sidebar_colapsado';

const EQUIPE_SUB = [
  { to: '/equipe/portfolio', label: 'Portfolio' },
  { to: '/equipe/faturamento', label: 'Faturamento' },
  { to: '/equipe/spec-send', label: 'Spec-send' },
  { to: '/equipe/desempenho', label: 'Desempenho' },
] as const;

const NAV = [
  {
    to: '/',
    label: 'Propostas',
    Icon: IconPropostas,
    match: (p: string) =>
      !p.startsWith('/modelos') &&
      !p.startsWith('/vagas') &&
      !p.startsWith('/candidaturas') &&
      !p.startsWith('/equipe') &&
      p !== '/perfil' &&
      !p.startsWith('/conectar-claude'),
  },
  { to: '/modelos', label: 'Modelos', Icon: IconModelos, match: (p: string) => p.startsWith('/modelos') },
  {
    to: '/vagas',
    label: 'Job post',
    Icon: IconVagas,
    match: (p: string) => p.startsWith('/vagas') || p.startsWith('/candidaturas'),
  },
  {
    to: '/equipe',
    label: 'Equipe',
    Icon: IconEquipe,
    match: (p: string) => p.startsWith('/equipe'),
  },
] as const;

export default function ProposalLayout({ children, larguraTotal }: { children: ReactNode; larguraTotal?: boolean }) {
  const { usuario, logout, acessoEquipe } = useProposalAuthStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuAberto, setMenuAberto] = useState(false);
  const [colapsado, setColapsado] = useState(() => {
    try {
      return localStorage.getItem(LS_SIDEBAR) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    setMenuAberto(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuAberto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuAberto(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuAberto]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SIDEBAR, colapsado ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [colapsado]);

  const sair = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const navItem = (
    to: string,
    label: string,
    Icon: (p: IconProps) => JSX.Element,
    ativo: boolean,
    estreito: boolean,
  ) => (
    <NavLink
      key={to}
      to={to}
      end={to === '/'}
      title={estreito ? label : undefined}
      className={`group flex items-center rounded-md text-sm font-medium transition-colors ${
        estreito ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5'
      } ${
        ativo
          ? 'bg-[#359cef] text-white shadow-sm'
          : 'text-white/75 hover:bg-white/10 hover:text-white'
      }`}
    >
      <Icon className={`w-5 h-5 shrink-0 ${ativo ? 'text-white' : 'text-white/60 group-hover:text-white'}`} />
      {!estreito && <span>{label}</span>}
      {estreito && <span className="sr-only">{label}</span>}
    </NavLink>
  );

  const sidebar = (estreito: boolean) => (
    <aside
      className={`flex h-full flex-col bg-[#374c68] text-white transition-[width] duration-200 ease-out ${
        estreito ? 'w-[72px]' : 'w-[260px]'
      }`}
    >
      <div
        className={`flex h-[72px] items-center border-b border-white/10 ${
          estreito ? 'justify-center px-2' : 'gap-2 px-3'
        }`}
      >
        <Link
          to="/"
          className={`flex min-w-0 items-center ${estreito ? 'justify-center' : 'flex-1 gap-3'}`}
          onClick={() => setMenuAberto(false)}
          title={estreito ? 'Ocean · Consultant Panel' : undefined}
        >
          {estreito ? (
            <img src="/favicon.png" alt="Ocean" className="h-8 w-8 shrink-0 object-contain brightness-0 invert" />
          ) : (
            <div className="min-w-0 leading-tight">
              <img
                src="/site/img/ocean-logo-wordmark.png"
                alt="Ocean Talent Solutions"
                className="h-7 w-auto brightness-0 invert select-none"
                draggable={false}
              />
              <p className="mt-1.5 truncate text-[11px] font-medium uppercase tracking-[0.14em] text-[#b8ddf8]">
                Consultant Panel
              </p>
            </div>
          )}
        </Link>
        {!estreito && (
          <button
            type="button"
            onClick={() => setColapsado(true)}
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
            aria-label="Recolher menu"
            title="Recolher menu"
          >
            <IconRecolher className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className={`erp-nav-scroll flex flex-1 flex-col gap-1 overflow-y-auto py-5 ${estreito ? 'px-2' : 'px-3'}`}>
        {!estreito && (
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#b8ddf8]">Menu</p>
        )}
        {estreito && (
          <button
            type="button"
            onClick={() => setColapsado(false)}
            className="mb-2 hidden h-10 w-full items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
            aria-label="Expandir menu"
            title="Expandir menu"
          >
            <IconExpandir className="h-4 w-4" />
          </button>
        )}
        {NAV.filter(({ to }) => {
          if (to === '/modelos' || to === '/equipe') return acessoEquipe === true;
          return true;
        }).map(({ to, label, Icon, match }) => (
          <Fragment key={to}>
            {navItem(to, label, Icon, match(pathname), estreito)}
            {!estreito && to === '/equipe' && match(pathname) &&
              EQUIPE_SUB.map((sub) => (
                <NavLink
                  key={sub.to}
                  to={sub.to}
                  className={({ isActive }) =>
                    `flex items-center rounded-md py-2 pl-11 pr-3 text-sm transition-colors ${
                      isActive
                        ? 'bg-white/15 font-medium text-white'
                        : 'text-white/60 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  {sub.label}
                </NavLink>
              ))}
          </Fragment>
        ))}
      </nav>

      <div className={`border-t border-white/10 py-4 ${estreito ? 'px-2' : 'px-3'}`}>
        {!estreito && (
          <div className="mb-3 rounded-md bg-white/5 px-3 py-2.5">
            <p className="truncate text-sm font-medium text-white">{usuario}</p>
            <p className="text-xs text-white/50">Consultor</p>
          </div>
        )}
        {navItem('/perfil', 'Meu perfil', IconPerfil, pathname === '/perfil', estreito)}
        <button
          type="button"
          onClick={sair}
          title={estreito ? 'Sair' : undefined}
          className={`mt-1 flex w-full items-center rounded-md text-sm font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white ${
            estreito ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2.5'
          }`}
        >
          <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M17 16l4-4m0 0l-4-4m4 4H9m4 4v1a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h5a2 2 0 012 2v1"
            />
          </svg>
          {!estreito && 'Sair'}
          {estreito && <span className="sr-only">Sair</span>}
        </button>
      </div>
    </aside>
  );

  return (
    <div className="proposal-shell flex h-screen overflow-hidden bg-[#f1f3f5] text-[#374c68]">
      <div className="hidden shrink-0 lg:block">{sidebar(colapsado)}</div>

      {menuAberto && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-[#131b24]/50"
            aria-label="Fechar menu"
            onClick={() => setMenuAberto(false)}
          />
          <div className="absolute inset-y-0 left-0 shadow-2xl">{sidebar(false)}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[#cccccc]/60 bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMenuAberto(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#374c68] hover:bg-[#eef2f6]"
            aria-label="Abrir menu"
          >
            {menuAberto ? <IconFechar /> : <IconMenu />}
          </button>
          <p className="proposal-display truncate text-sm font-semibold">Consultant Panel</p>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className={`w-full px-4 py-6 sm:px-6 lg:py-8 ${larguraTotal ? 'lg:px-4' : 'mx-auto max-w-[1600px] lg:px-8'}`}>{children}</div>
        </main>
      </div>
    </div>
  );
}
