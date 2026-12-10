"""Painel do Consultor lido da Base de Dados (briefing de 08/12/2026).

Todas as rotas exigem login do Proposal. A Base é só leitura aqui; o que o painel grava
(observações, prioridade, previsão, emissão/pagamento e ordem) fica no banco do painel, pela chave da vaga da Base.
"""
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.routes.proposal_auth import get_proposal_user
from app.database import get_db
from app.services import base_dados as bd

router = APIRouter()


def _base(forcar: bool) -> dict:
    try:
        return bd.ler_base(forcar=forcar)
    except bd.ErroBase as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc


def _envelope(c: dict, user: dict, db: Session, **conteudo: Any) -> dict:
    return {
        "lido_em": c.get("lido_em"),
        "erro": c.get("erro"),
        "pode_editar": user.get("papel") == "admin",
        "painel": bd.docs_painel(db),
        **conteudo,
    }


@router.get("/portfolio")
def get_portfolio(atualizar: bool = False, db: Session = Depends(get_db), user: dict = Depends(get_proposal_user)):
    c = _base(atualizar)
    return _envelope(c, user, db, **bd.portfolio(c["abas"]))


@router.get("/faturamento")
def get_faturamento(atualizar: bool = False, db: Session = Depends(get_db), user: dict = Depends(get_proposal_user)):
    c = _base(atualizar)
    return _envelope(c, user, db, **bd.faturamento(c["abas"]))


@router.get("/spec-send")
def get_spec_send(atualizar: bool = False, db: Session = Depends(get_db), user: dict = Depends(get_proposal_user)):
    c = _base(atualizar)
    return _envelope(c, user, db, **bd.spec_send(c["abas"]))


@router.get("/desempenho")
def get_desempenho(
    semana: Optional[str] = Query(None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    atualizar: bool = False,
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    c = _base(atualizar)
    return _envelope(c, user, db, **bd.desempenho(c["abas"], semana))


@router.put("/painel/{colecao}/{chave}")
def put_doc(
    colecao: str,
    chave: str,
    dados: dict = Body(...),
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    if user.get("papel") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sem permissão para editar.")
    try:
        return bd.gravar_doc(db, colecao, chave, dados, user.get("usuario") or "consultor")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
