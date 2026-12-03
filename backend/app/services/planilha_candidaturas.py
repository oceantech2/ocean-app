"""Envio das candidaturas à planilha Base de Relacionamento (Web App do Apps Script).

A planilha grava/atualiza a pessoa em Pessoas e, se couber, uma linha Job post na planilha da
vaga. `idCandidatura` na resposta vem vazio; o status "enviada" depende só de `ok: true`.

O currículo vai junto em base64 (`cv`): o Apps Script salva no Google Drive da Ocean e devolve
`linkCv`. Só então o arquivo sai do banco; até lá ele fica em `curriculo_pendente` para o reenvio.
"""
from __future__ import annotations

import base64
import logging
from datetime import datetime

import httpx
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.services import anexo_nf
from app.database import SessionLocal
from app.models import Candidatura
from app.services.vagas import DISPONIBILIDADE, INGLES, MOBILIDADE

logger = logging.getLogger("ocean.planilha")

_TIMEOUT = httpx.Timeout(30.0)
MSG_NAO_CONFIGURADA = "Integração com a planilha não configurada"


def link_curriculo(c: Candidatura) -> str | None:
    """Link do Drive quando já existe; candidaturas antigas usam a rota do painel (arquivo em disco/Storage)."""
    if c.curriculo_drive_url:
        return c.curriculo_drive_url
    if c.curriculo_path:
        return f"{settings.consultant_panel_url()}/candidaturas/{c.id}/curriculo"
    return None


def arquivo_curriculo(c: Candidatura) -> dict | None:
    if not c.curriculo_pendente:
        return None
    nome = c.curriculo_nome or f"curriculo_{c.id}.pdf"
    return {
        "nome": nome,
        "mime": anexo_nf.media_type(nome, c.curriculo_nome),
        "base64": base64.b64encode(c.curriculo_pendente).decode("ascii"),
    }


def montar_payload(c: Candidatura) -> dict:
    vaga = c.vaga
    payload = {
        "externalId": str(c.id),
        "nome": c.nome,
        "email": c.email,
        "consentimento": True,
        "telefone": c.telefone,
        "linkedin": c.linkedin,
        "localizacao": c.localidade,
        "cargoAtual": c.cargo_atual,
        "empresaAtual": c.empresa_atual,
        "cargo2": c.cargo_2,
        "empresa2": c.empresa_2,
        "cargo3": c.cargo_3,
        "empresa3": c.empresa_3,
        "idade": c.idade,
        "nacionalidade": c.nacionalidade,
        "formacao": c.formacao,
        "experiencia": c.experiencia,
        "ingles": INGLES.get(c.ingles or ""),
        "outrosIdiomas": c.outros_idiomas,
        "pretensaoMin": float(c.pretensao_min),
        "pretensaoMax": float(c.pretensao_max),
        "disponibilidade": DISPONIBILIDADE.get(c.disponibilidade or ""),
        "mobilidade": MOBILIDADE.get(c.mobilidade or ""),
        "linkCv": link_curriculo(c),
        "cv": arquivo_curriculo(c),
        "vagaId": vaga.codigo_planilha,
        "vaga": vaga.titulo,
        "cliente": vaga.cliente,
    }
    return {chave: valor for chave, valor in payload.items() if valor not in (None, "")}


class ErroPlanilha(Exception):
    pass


def postar(corpo: dict) -> dict:
    """Envia ao Web App com o secret; devolve a resposta `ok` ou levanta ErroPlanilha com o motivo."""
    if not settings.SHEETS_WEBHOOK_URL:
        raise ErroPlanilha(MSG_NAO_CONFIGURADA)
    corpo = {**corpo, "secret": settings.SHEETS_WEBHOOK_SECRET}
    try:
        r = httpx.post(settings.SHEETS_WEBHOOK_URL, json=corpo, timeout=_TIMEOUT, follow_redirects=True)
    except httpx.HTTPError as exc:
        raise ErroPlanilha(f"Planilha indisponível: {exc.__class__.__name__}") from exc
    if r.status_code >= 400:
        raise ErroPlanilha(f"Planilha respondeu HTTP {r.status_code}")
    try:
        dados = r.json()
    except ValueError as exc:
        raise ErroPlanilha("Planilha respondeu em formato inesperado") from exc
    if not isinstance(dados, dict) or not dados.get("ok"):
        erro = dados.get("error") if isinstance(dados, dict) else None
        raise ErroPlanilha(f"Planilha recusou: {erro or 'sem detalhe'}")
    return dados


def _falhar(c: Candidatura, erro: str) -> bool:
    c.planilha_tentativas = (c.planilha_tentativas or 0) + 1
    c.planilha_erro = erro[:500]
    logger.warning("Candidatura %s não enviada à planilha: %s", c.id, erro)
    return False


def enviar(c: Candidatura) -> bool:
    """Tenta enviar e atualiza o status na candidatura (sem commit). Devolve True se a planilha aceitou."""
    if c.planilha_enviada_em:
        return True
    try:
        dados = postar({**montar_payload(c), "tipo": "candidatura"})
    except ErroPlanilha as exc:
        return _falhar(c, str(exc))

    c.planilha_tentativas = (c.planilha_tentativas or 0) + 1
    c.planilha_enviada_em = datetime.utcnow().replace(microsecond=0)
    c.planilha_id_candidatura = str(dados.get("idCandidatura") or "")[:40] or None
    c.planilha_id_pessoa = str(dados.get("idPessoa") or "")[:40] or None
    c.planilha_erro = None
    link = str(dados.get("linkCv") or "").strip()
    if link.startswith("https://"):
        c.curriculo_drive_url = link
        c.curriculo_pendente = None
    elif c.curriculo_pendente:
        # Planilha aceitou mas não salvou o arquivo (Apps Script sem a pasta do Drive): mantém no banco
        logger.warning("Candidatura %s enviada sem link do Drive; currículo segue no banco", c.id)
    return True


def carregar(db: Session, candidatura_id: int) -> Candidatura | None:
    return (
        db.query(Candidatura)
        .options(joinedload(Candidatura.vaga))
        .filter(Candidatura.id == candidatura_id)
        .first()
    )


def enviar_em_segundo_plano(candidatura_id: int) -> None:
    """Tarefa após gravar a candidatura; falhas ficam na própria candidatura como pendência."""
    try:
        with SessionLocal() as db:
            c = carregar(db, candidatura_id)
            if c:
                enviar(c)
                db.commit()
    except Exception:
        logger.exception("Falha ao enviar a candidatura %s à planilha", candidatura_id)
