"""Serviço do módulo Equipe (feature 107): condução operacional das vagas do Proposal."""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from fastapi import HTTPException, status
from sqlalchemy import extract, func, or_
from sqlalchemy.orm import Session

from app.models import EquipeSpecSend, UsuarioApp, Vaga, VagaEquipe

STATUS_OP = {"aberta", "kickoff", "on_hold"}
FATURAMENTO = {"pendente", "faturado", "nao_aplica"}
SITUACOES_SPEC = {"enviado", "aguardando", "descartado"}

MSG_VAGA = "Vaga não encontrada"
MSG_SPEC = "Envio não encontrado"
MSG_PRIORIDADE = "Prioridade inválida"
MSG_STATUS = "Status operacional inválido"
MSG_FATURAMENTO = "Status de faturamento inválido"
MSG_SITUACAO = "Situação inválida"
MSG_TITULO = "Informe o título do envio"
MSG_INTERNA = "Vaga interna da Ocean não entra no Equipe"


def _agora() -> datetime:
    return datetime.utcnow().replace(microsecond=0)


def _dec(v: Any) -> Optional[str]:
    if v is None:
        return None
    return f"{Decimal(v):.2f}"


def _nome_consultor(db: Session, ve: Optional[VagaEquipe], v: Vaga) -> str:
    if ve and ve.consultor_usuario_id:
        u = db.query(UsuarioApp).filter(UsuarioApp.id == ve.consultor_usuario_id).first()
        if u:
            return u.usuario
    return v.criado_por_usuario or "—"


def _consultor_id(ve: Optional[VagaEquipe], v: Vaga) -> Optional[int]:
    if ve and ve.consultor_usuario_id is not None:
        return ve.consultor_usuario_id
    return v.criado_por_id


def garantir_conducao(db: Session, v: Vaga) -> VagaEquipe:
    ve = db.query(VagaEquipe).filter(VagaEquipe.vaga_id == v.id).first()
    if ve:
        return ve
    ve = VagaEquipe(
        vaga_id=v.id,
        status_operacional="aberta",
        faturamento_status="pendente",
        consultor_usuario_id=v.criado_por_id,
        interna_ocean=False,
    )
    db.add(ve)
    db.flush()
    return ve


def obter_vaga(db: Session, vaga_id: int) -> Vaga:
    v = db.query(Vaga).filter(Vaga.id == vaga_id).first()
    if not v:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=MSG_VAGA)
    return v


def serializar_item(db: Session, v: Vaga, ve: Optional[VagaEquipe]) -> dict:
    prioridade = ve.prioridade if ve else None
    return {
        "vaga_id": v.id,
        "titulo": v.titulo,
        "empresa": v.cliente or "",
        "status_publicacao": v.status,
        "status_operacional": (ve.status_operacional if ve else "aberta"),
        "prioridade": prioridade,
        "previsao_fechamento": ve.previsao_fechamento.isoformat() if ve and ve.previsao_fechamento else None,
        "valor_liquido": _dec(ve.valor_liquido) if ve else None,
        "faturamento_status": ve.faturamento_status if ve else "pendente",
        "consultor_usuario_id": _consultor_id(ve, v),
        "consultor_nome": _nome_consultor(db, ve, v),
        "observacoes": ve.observacoes if ve else None,
        "interna_ocean": bool(ve.interna_ocean) if ve else False,
    }


def _query_ativas(db: Session):
    """Vagas publicadas abertas e não internas (LEFT JOIN condução)."""
    return (
        db.query(Vaga, VagaEquipe)
        .outerjoin(VagaEquipe, VagaEquipe.vaga_id == Vaga.id)
        .filter(Vaga.status == "aberta")
        .filter(or_(VagaEquipe.interna_ocean.is_(None), VagaEquipe.interna_ocean.is_(False)))
    )


def portfolio(
    db: Session,
    *,
    mes: int,
    ano: int,
    status_operacional: Optional[str] = None,
    empresa: Optional[str] = None,
    previsao_mes: Optional[int] = None,
    previsao_ano: Optional[int] = None,
    consultor_usuario_id: Optional[int] = None,
    prioridade: Optional[str] = None,
) -> dict:
    base = _query_ativas(db).all()

    # KPIs e gráfico sobre o conjunto ativo completo (antes dos filtros da lista)
    por_prio = {"alta": 0, "media": 0, "baixa": 0, "sem": 0}
    valor_total = Decimal("0")
    previsao_count = 0
    for v, ve in base:
        p = ve.prioridade if ve and ve.prioridade else None
        por_prio["sem" if not p else p] += 1
        if ve and ve.valor_liquido is not None:
            valor_total += Decimal(ve.valor_liquido)
        if ve and ve.previsao_fechamento:
            if ve.previsao_fechamento.month == mes and ve.previsao_fechamento.year == ano:
                previsao_count += 1

    itens = []
    empresas: set[str] = set()
    consultores: dict[int, str] = {}
    for v, ve in base:
        if v.cliente:
            empresas.add(v.cliente)
        cid = _consultor_id(ve, v)
        if cid:
            consultores[cid] = _nome_consultor(db, ve, v)

        so = ve.status_operacional if ve else "aberta"
        if status_operacional and so != status_operacional:
            continue
        if empresa and (v.cliente or "") != empresa:
            continue
        if prioridade == "sem":
            if ve and ve.prioridade:
                continue
        elif prioridade:
            if not ve or ve.prioridade != prioridade:
                continue
        if previsao_mes or previsao_ano:
            if not ve or not ve.previsao_fechamento:
                continue
            if previsao_mes and ve.previsao_fechamento.month != previsao_mes:
                continue
            if previsao_ano and ve.previsao_fechamento.year != previsao_ano:
                continue
        if consultor_usuario_id is not None:
            if _consultor_id(ve, v) != consultor_usuario_id:
                continue
        itens.append(serializar_item(db, v, ve))

    def _chave(item: dict):
        prev = item.get("previsao_fechamento")
        return (prev is None, prev or "9999-99-99", (item.get("titulo") or "").lower())

    itens.sort(key=_chave)

    return {
        "kpis": {
            "vagas_ativas": len(base),
            "valor_total_liquido": f"{valor_total:.2f}",
            "previsao_fechamento_count": previsao_count,
            "previsao_mes": mes,
            "previsao_ano": ano,
        },
        "por_prioridade": [
            {"prioridade": "alta", "quantidade": por_prio["alta"]},
            {"prioridade": "media", "quantidade": por_prio["media"]},
            {"prioridade": "baixa", "quantidade": por_prio["baixa"]},
            {"prioridade": "sem", "quantidade": por_prio["sem"]},
        ],
        "vagas": itens,
        "filtros": {
            "empresas": sorted(empresas),
            "consultores": [{"id": i, "nome": n} for i, n in sorted(consultores.items(), key=lambda x: x[1].lower())],
        },
    }


def atualizar_conducao(db: Session, vaga_id: int, dados: dict, usuario: str) -> dict:
    v = obter_vaga(db, vaga_id)
    ve = garantir_conducao(db, v)

    if "prioridade" in dados and dados["prioridade"] is not None:
        p = dados["prioridade"].strip().lower() if isinstance(dados["prioridade"], str) else dados["prioridade"]
        if p == "" or p is None:
            ve.prioridade = None
        elif p not in ("alta", "media", "baixa"):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=MSG_PRIORIDADE)
        else:
            ve.prioridade = p

    if "observacoes" in dados and dados["observacoes"] is not None:
        ve.observacoes = dados["observacoes"]

    if dados.get("limpar_previsao"):
        ve.previsao_fechamento = None
    elif "previsao_fechamento" in dados and dados["previsao_fechamento"] is not None:
        ve.previsao_fechamento = dados["previsao_fechamento"]

    if "status_operacional" in dados and dados["status_operacional"] is not None:
        so = dados["status_operacional"]
        if so not in STATUS_OP:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=MSG_STATUS)
        ve.status_operacional = so

    if dados.get("limpar_valor"):
        ve.valor_liquido = None
    elif "valor_liquido" in dados and dados["valor_liquido"] is not None:
        if dados["valor_liquido"] < 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Valor líquido inválido")
        ve.valor_liquido = dados["valor_liquido"]

    if "faturamento_status" in dados and dados["faturamento_status"] is not None:
        fs = dados["faturamento_status"]
        if fs not in FATURAMENTO:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=MSG_FATURAMENTO)
        ve.faturamento_status = fs

    if "consultor_usuario_id" in dados:
        ve.consultor_usuario_id = dados["consultor_usuario_id"]

    if "interna_ocean" in dados and dados["interna_ocean"] is not None:
        ve.interna_ocean = bool(dados["interna_ocean"])

    ve.atualizado_em = _agora()
    ve.atualizado_por_usuario = usuario
    db.commit()
    db.refresh(ve)
    return serializar_item(db, v, ve)


def faturamento(db: Session, *, mes: Optional[int] = None, ano: Optional[int] = None) -> dict:
    q = (
        db.query(Vaga, VagaEquipe)
        .outerjoin(VagaEquipe, VagaEquipe.vaga_id == Vaga.id)
        .filter(or_(VagaEquipe.interna_ocean.is_(None), VagaEquipe.interna_ocean.is_(False)))
    )
    # Preferir ativas; incluir encerradas do mês se mes/ano
    rows = q.all()
    itens = []
    totais = {"pendente": Decimal("0"), "faturado": Decimal("0"), "nao_aplica": Decimal("0")}
    for v, ve in rows:
        if v.status != "aberta":
            if not (mes and ano and v.encerrada_em):
                continue
            if v.encerrada_em.month != mes or v.encerrada_em.year != ano:
                continue
        item = serializar_item(db, v, ve)
        itens.append(item)
        fs = item["faturamento_status"]
        val = Decimal(item["valor_liquido"] or "0")
        if fs in totais:
            totais[fs] += val
    itens.sort(key=lambda x: (x.get("empresa") or "", x.get("titulo") or ""))
    return {
        "totais": {k: f"{v:.2f}" for k, v in totais.items()},
        "valor_total": f"{sum(totais.values()):.2f}",
        "vagas": itens,
    }


def listar_spec_sends(db: Session, vaga_id: Optional[int] = None) -> list[dict]:
    q = (
        db.query(EquipeSpecSend, Vaga, VagaEquipe)
        .join(Vaga, Vaga.id == EquipeSpecSend.vaga_id)
        .outerjoin(VagaEquipe, VagaEquipe.vaga_id == Vaga.id)
        .filter(or_(VagaEquipe.interna_ocean.is_(None), VagaEquipe.interna_ocean.is_(False)))
    )
    if vaga_id:
        q = q.filter(EquipeSpecSend.vaga_id == vaga_id)
    rows = q.order_by(EquipeSpecSend.enviado_em.desc(), EquipeSpecSend.id.desc()).all()
    return [
        {
            "id": s.id,
            "vaga_id": s.vaga_id,
            "vaga_titulo": v.titulo,
            "empresa": s.empresa or v.cliente or "",
            "titulo": s.titulo,
            "situacao": s.situacao,
            "enviado_em": s.enviado_em.isoformat(),
            "notas": s.notas,
            "criado_por_usuario": s.criado_por_usuario,
            "criado_em": s.criado_em.isoformat() if s.criado_em else None,
        }
        for s, v, _ve in rows
    ]


def criar_spec_send(db: Session, dados: dict, usuario: str) -> dict:
    titulo = (dados.get("titulo") or "").strip()
    if not titulo:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=MSG_TITULO)
    situacao = dados.get("situacao") or "enviado"
    if situacao not in SITUACOES_SPEC:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=MSG_SITUACAO)
    v = obter_vaga(db, dados["vaga_id"])
    ve = db.query(VagaEquipe).filter(VagaEquipe.vaga_id == v.id).first()
    if ve and ve.interna_ocean:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=MSG_INTERNA)
    s = EquipeSpecSend(
        vaga_id=v.id,
        titulo=titulo[:200],
        enviado_em=dados["enviado_em"],
        empresa=(dados.get("empresa") or v.cliente or None),
        situacao=situacao,
        notas=dados.get("notas"),
        criado_por_usuario=usuario,
        criado_em=_agora(),
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    return listar_spec_sends(db, vaga_id=v.id)[0]


def atualizar_spec_send(db: Session, sid: int, dados: dict) -> dict:
    s = db.query(EquipeSpecSend).filter(EquipeSpecSend.id == sid).first()
    if not s:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=MSG_SPEC)
    if "titulo" in dados and dados["titulo"] is not None:
        t = dados["titulo"].strip()
        if not t:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=MSG_TITULO)
        s.titulo = t[:200]
    if "enviado_em" in dados and dados["enviado_em"] is not None:
        s.enviado_em = dados["enviado_em"]
    if "empresa" in dados:
        s.empresa = dados["empresa"]
    if "situacao" in dados and dados["situacao"] is not None:
        if dados["situacao"] not in SITUACOES_SPEC:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=MSG_SITUACAO)
        s.situacao = dados["situacao"]
    if "notas" in dados:
        s.notas = dados["notas"]
    db.commit()
    return [x for x in listar_spec_sends(db) if x["id"] == sid][0]


def excluir_spec_send(db: Session, sid: int) -> None:
    s = db.query(EquipeSpecSend).filter(EquipeSpecSend.id == sid).first()
    if not s:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=MSG_SPEC)
    db.delete(s)
    db.commit()


def desempenho(db: Session, *, mes: int, ano: int) -> dict:
    base = _query_ativas(db).all()
    por_consultor: dict[str, dict] = {}
    for v, ve in base:
        nome = _nome_consultor(db, ve, v)
        slot = por_consultor.setdefault(nome, {"consultor": nome, "vagas_ativas": 0, "valor_liquido": Decimal("0")})
        slot["vagas_ativas"] += 1
        if ve and ve.valor_liquido is not None:
            slot["valor_liquido"] += Decimal(ve.valor_liquido)

    specs = (
        db.query(EquipeSpecSend)
        .filter(
            extract("month", EquipeSpecSend.enviado_em) == mes,
            extract("year", EquipeSpecSend.enviado_em) == ano,
        )
        .count()
    )
    encerradas = (
        db.query(func.count(Vaga.id))
        .outerjoin(VagaEquipe, VagaEquipe.vaga_id == Vaga.id)
        .filter(Vaga.status == "encerrada")
        .filter(or_(VagaEquipe.interna_ocean.is_(None), VagaEquipe.interna_ocean.is_(False)))
        .filter(extract("month", Vaga.encerrada_em) == mes)
        .filter(extract("year", Vaga.encerrada_em) == ano)
        .scalar()
        or 0
    )

    consultores = [
        {
            "consultor": c["consultor"],
            "vagas_ativas": c["vagas_ativas"],
            "valor_liquido": f"{c['valor_liquido']:.2f}",
        }
        for c in sorted(por_consultor.values(), key=lambda x: (-x["vagas_ativas"], x["consultor"].lower()))
    ]
    return {
        "mes": mes,
        "ano": ano,
        "vagas_ativas": len(base),
        "valor_total_liquido": f"{sum((c['valor_liquido'] for c in por_consultor.values()), Decimal('0')):.2f}",
        "spec_sends_periodo": specs,
        "vagas_encerradas_periodo": int(encerradas),
        "por_consultor": consultores,
    }
