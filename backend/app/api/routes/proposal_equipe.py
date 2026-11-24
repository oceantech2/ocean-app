"""Módulo Equipe do Consultant Panel (feature 107)."""
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.routes.proposal_auth import get_proposal_user
from app.database import get_db
from app.schemas import EquipeSpecSendIn, EquipeSpecSendPatch, VagaEquipePatch
from app.services import equipe as svc

router = APIRouter()


def _mes_ano(mes: Optional[int], ano: Optional[int]) -> tuple[int, int]:
    hoje = date.today()
    return (mes or hoje.month, ano or hoje.year)


@router.get("/portfolio")
def get_portfolio(
    mes: Optional[int] = Query(None, ge=1, le=12),
    ano: Optional[int] = Query(None, ge=2000, le=2100),
    status_operacional: Optional[str] = None,
    empresa: Optional[str] = None,
    previsao_mes: Optional[int] = Query(None, ge=1, le=12),
    previsao_ano: Optional[int] = Query(None, ge=2000, le=2100),
    consultor_usuario_id: Optional[int] = None,
    prioridade: Optional[str] = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    m, a = _mes_ano(mes, ano)
    return svc.portfolio(
        db,
        mes=m,
        ano=a,
        status_operacional=status_operacional or None,
        empresa=empresa or None,
        previsao_mes=previsao_mes,
        previsao_ano=previsao_ano,
        consultor_usuario_id=consultor_usuario_id,
        prioridade=prioridade or None,
    )


@router.patch("/vagas/{vaga_id}")
def patch_vaga(
    vaga_id: int,
    body: VagaEquipePatch,
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    dados = body.model_dump(exclude_unset=True)
    return svc.atualizar_conducao(db, vaga_id, dados, user.get("usuario") or user.get("sub") or "consultor")


@router.get("/faturamento")
def get_faturamento(
    mes: Optional[int] = Query(None, ge=1, le=12),
    ano: Optional[int] = Query(None, ge=2000, le=2100),
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    return svc.faturamento(db, mes=mes, ano=ano)


@router.get("/spec-sends")
def get_spec_sends(
    vaga_id: Optional[int] = None,
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    return {"items": svc.listar_spec_sends(db, vaga_id=vaga_id)}


@router.post("/spec-sends", status_code=201)
def post_spec_send(
    body: EquipeSpecSendIn,
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    dados = body.model_dump()
    return svc.criar_spec_send(db, dados, user.get("usuario") or user.get("sub") or "consultor")


@router.patch("/spec-sends/{sid}")
def patch_spec_send(
    sid: int,
    body: EquipeSpecSendPatch,
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    return svc.atualizar_spec_send(db, sid, body.model_dump(exclude_unset=True))


@router.delete("/spec-sends/{sid}", status_code=204)
def delete_spec_send(
    sid: int,
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    svc.excluir_spec_send(db, sid)
    return None


@router.get("/desempenho")
def get_desempenho(
    mes: Optional[int] = Query(None, ge=1, le=12),
    ano: Optional[int] = Query(None, ge=2000, le=2100),
    db: Session = Depends(get_db),
    user: dict = Depends(get_proposal_user),
):
    m, a = _mes_ano(mes, ano)
    return svc.desempenho(db, mes=m, ano=a)
