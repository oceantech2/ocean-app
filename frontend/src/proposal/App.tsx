import { ReactNode, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useProposalAuthStore } from './store';
import Login from './pages/Login';
import Lista from './pages/Lista';
import Nova from './pages/Nova';
import Detalhe from './pages/Detalhe';
import Editar from './pages/Editar';
import Perfil from './pages/Perfil';
import PropostaPublica from './pages/PropostaPublica';
import Entrar from './pages/Entrar';
import Convite from './pages/Convite';
import Modelos from './pages/Modelos';
import ModeloEditor from './pages/ModeloEditor';
import ModeloVer from './pages/ModeloVer';
import Vagas from './pages/Vagas';
import VagaEditor from './pages/VagaEditor';
import VagaDetalhe from './pages/VagaDetalhe';
import CurriculoAbrir from './pages/CurriculoAbrir';
import ConectarClaude from './pages/ConectarClaude';
import PortfolioEquipe from './pages/equipe/Portfolio';
import FaturamentoEquipe from './pages/equipe/Faturamento';
import SpecSendEquipe from './pages/equipe/SpecSend';
import DesempenhoEquipe from './pages/equipe/Desempenho';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const isAuthenticated = useProposalAuthStore((s) => s.isAuthenticated);
  const { pathname, search } = useLocation();
  if (isAuthenticated) return <>{children}</>;
  // Depois do login volta ao endereço pedido (ex.: link do currículo enviado à planilha)
  const voltar = pathname === '/' ? undefined : `${pathname}${search}`;
  return <Navigate to="/login" replace state={voltar ? { voltar } : undefined} />;
}

/** Modelos e Equipe: só quem o servidor libera (`acesso_equipe`). */
function EquipeRoute({ children }: { children: ReactNode }) {
  const isAuthenticated = useProposalAuthStore((s) => s.isAuthenticated);
  const acessoEquipe = useProposalAuthStore((s) => s.acessoEquipe);
  const { pathname, search } = useLocation();
  if (!isAuthenticated) {
    const voltar = pathname === '/' ? undefined : `${pathname}${search}`;
    return <Navigate to="/login" replace state={voltar ? { voltar } : undefined} />;
  }
  if (acessoEquipe === null) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#374c68]/20 border-t-[#359cef]" />
      </div>
    );
  }
  if (!acessoEquipe) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function CarregaAcesso() {
  const isAuthenticated = useProposalAuthStore((s) => s.isAuthenticated);
  const acessoEquipe = useProposalAuthStore((s) => s.acessoEquipe);
  const carregarAcesso = useProposalAuthStore((s) => s.carregarAcesso);
  useEffect(() => {
    if (isAuthenticated && acessoEquipe === null) carregarAcesso();
  }, [isAuthenticated, acessoEquipe, carregarAcesso]);
  return null;
}

function LoginRoute() {
  const isAuthenticated = useProposalAuthStore((s) => s.isAuthenticated);
  return isAuthenticated ? <Navigate to="/" replace /> : <Login />;
}

const TITULO_PAINEL = 'Consultant Panel · Ocean';

// A página do cliente (/p/) define o próprio título; o resto é o painel do consultor
function TituloDaAba() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!pathname.startsWith('/p/')) document.title = TITULO_PAINEL;
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <TituloDaAba />
      <CarregaAcesso />
      <Toaster position="top-right" />
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/p/:codigo" element={<PropostaPublica />} />
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/convite" element={<Convite />} />
        <Route path="/" element={<ProtectedRoute><Lista /></ProtectedRoute>} />
        <Route path="/nova" element={<ProtectedRoute><Nova /></ProtectedRoute>} />
        <Route path="/propostas/:id" element={<ProtectedRoute><Detalhe /></ProtectedRoute>} />
        <Route path="/propostas/:id/editar" element={<ProtectedRoute><Editar /></ProtectedRoute>} />
        <Route path="/modelos" element={<EquipeRoute><Modelos /></EquipeRoute>} />
        <Route path="/modelos/novo" element={<EquipeRoute><ModeloEditor /></EquipeRoute>} />
        <Route path="/modelos/:id" element={<EquipeRoute><ModeloVer /></EquipeRoute>} />
        <Route path="/modelos/:id/editar" element={<EquipeRoute><ModeloEditor /></EquipeRoute>} />
        <Route path="/vagas" element={<ProtectedRoute><Vagas /></ProtectedRoute>} />
        <Route path="/vagas/nova" element={<ProtectedRoute><VagaEditor /></ProtectedRoute>} />
        <Route path="/vagas/:id" element={<ProtectedRoute><VagaDetalhe /></ProtectedRoute>} />
        <Route path="/vagas/:id/editar" element={<ProtectedRoute><VagaEditor /></ProtectedRoute>} />
        <Route path="/equipe" element={<EquipeRoute><Navigate to="/equipe/portfolio" replace /></EquipeRoute>} />
        <Route path="/equipe/portfolio" element={<EquipeRoute><PortfolioEquipe /></EquipeRoute>} />
        <Route path="/equipe/faturamento" element={<EquipeRoute><FaturamentoEquipe /></EquipeRoute>} />
        <Route path="/equipe/spec-send" element={<EquipeRoute><SpecSendEquipe /></EquipeRoute>} />
        <Route path="/equipe/desempenho" element={<EquipeRoute><DesempenhoEquipe /></EquipeRoute>} />
        <Route path="/candidaturas/:id/curriculo" element={<ProtectedRoute><CurriculoAbrir /></ProtectedRoute>} />
        <Route path="/perfil" element={<ProtectedRoute><Perfil /></ProtectedRoute>} />
        <Route path="/conectar-claude" element={<ProtectedRoute><ConectarClaude /></ProtectedRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
