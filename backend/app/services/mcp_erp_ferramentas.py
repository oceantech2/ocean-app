"""Ferramentas MCP do ERP financeiro (feature 106).

Chamam as rotas existentes; escrita exige papel admin (as Depends do FastAPI não rodam fora da injeção).
"""
import json
import logging
from dataclasses import dataclass
from datetime import date
from typing import Any, Callable, Optional

from fastapi import HTTPException, Response, status
from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session

from app.api.routes import bonus, colaboradores, contas, dh, ferias, fluxo_movimentos, nfs, relatorios
from app.config import settings
from app.schemas import (
    BonusUpdate,
    ColaboradorCreate,
    ColaboradorUpdate,
    ContaPagarCreate,
    ContaPagarResponse,
    ContaPagarUpdate,
    DHCreate,
    DHResponse,
    FeriasCreate,
    FeriasUpdate,
    NFCreate,
    NFResponse,
    NFUpdate,
)
from app.services.audit import origem_auditoria
from app.services.paginas_visibilidade import ler_paginas_visibilidade

logger = logging.getLogger("ocean.mcp_erp")

ORIGEM = "Claude"
MSG_INESPERADO = "Erro inesperado ao executar a ação. Tente novamente ou use o ERP."
MSG_ADMIN = "Ação permitida apenas para administradores"
MSG_PAGINA = "Este módulo está oculto para o seu usuário no ERP"


class ErroArgumento(Exception):
    pass


@dataclass(frozen=True)
class Ferramenta:
    nome: str
    titulo: str
    descricao: str
    schema: dict
    funcao: Callable[[Session, dict, dict], Any]
    somente_leitura: bool
    pagina: Optional[str] = None
    destrutiva: bool = False

    def descrever(self) -> dict:
        return {
            "name": self.nome,
            "title": self.titulo,
            "description": self.descricao,
            "inputSchema": self.schema,
            "annotations": {
                "title": self.titulo,
                "readOnlyHint": self.somente_leitura,
                "destructiveHint": self.destrutiva,
                "openWorldHint": False,
            },
        }


def _texto(args: dict, chave: str) -> Optional[str]:
    valor = args.get(chave)
    if valor is None or valor == "":
        return None
    if not isinstance(valor, str):
        raise ErroArgumento(f"'{chave}' deve ser texto")
    return valor


def _inteiro(args: dict, chave: str, obrigatorio: bool = False, minimo: Optional[int] = None) -> Optional[int]:
    valor = args.get(chave)
    if valor is None or valor == "":
        if obrigatorio:
            raise ErroArgumento(f"Informe '{chave}'")
        return None
    if isinstance(valor, str) and valor.strip().lstrip("-").isdigit():
        valor = int(valor.strip())
    if isinstance(valor, bool) or not isinstance(valor, int):
        raise ErroArgumento(f"'{chave}' deve ser um número inteiro")
    if minimo is not None and valor < minimo:
        raise ErroArgumento(f"'{chave}' deve ser no mínimo {minimo}")
    return valor


def _bool(args: dict, chave: str) -> Optional[bool]:
    valor = args.get(chave)
    if valor is None or valor == "":
        return None
    if isinstance(valor, bool):
        return valor
    raise ErroArgumento(f"'{chave}' deve ser verdadeiro ou falso")


def _float(args: dict, chave: str, obrigatorio: bool = False) -> Optional[float]:
    valor = args.get(chave)
    if valor is None or valor == "":
        if obrigatorio:
            raise ErroArgumento(f"Informe '{chave}'")
        return None
    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
        raise ErroArgumento(f"'{chave}' deve ser um número")
    return float(valor)


def _data(args: dict, chave: str) -> Optional[date]:
    valor = _texto(args, chave)
    if valor is None:
        return None
    try:
        return date.fromisoformat(valor)
    except ValueError:
        raise ErroArgumento(f"'{chave}' deve estar no formato AAAA-MM-DD")


def _exigir_admin(user: dict) -> None:
    if user.get("papel") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=MSG_ADMIN)


def _exigir_pagina(db: Session, pagina: Optional[str]) -> None:
    if not pagina:
        return
    if pagina == "dashboard":
        return
    vis = ler_paginas_visibilidade(db)
    if not vis.get(pagina, True):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=MSG_PAGINA)


def _dump(schema: type[BaseModel], obj: Any) -> dict:
    return schema.model_validate(obj).model_dump(mode="json")


def _link(caminho: str) -> str:
    return f"{settings.erp_app_url()}{caminho}"


def _com_link(dados: dict, caminho: str) -> dict:
    return {**dados, "link_erp": _link(caminho)}


def _mensagem_validacao(e: ValidationError) -> str:
    erro = e.errors()[0]
    campo = ".".join(str(parte) for parte in erro.get("loc", ())) or "dados"
    return f"Valor inválido em '{campo}'"


def _modelo(cls: type[BaseModel], dados: dict):
    try:
        return cls(**dados)
    except ValidationError as e:
        raise ErroArgumento(_mensagem_validacao(e))


def _objeto(propriedades: dict, obrigatorios: tuple = ()) -> dict:
    schema = {"type": "object", "properties": propriedades, "additionalProperties": False}
    if obrigatorios:
        schema["required"] = list(obrigatorios)
    return schema


def _enum(valores, descricao: str) -> dict:
    return {"type": "string", "enum": list(valores), "description": descricao}


_ID = {"type": "integer", "minimum": 1}


# ==================== NFs ====================
def _listar_nfs(db: Session, user: dict, args: dict) -> dict:
    pagina = _inteiro(args, "pagina", minimo=1) or 1
    por = 50
    skip = (pagina - 1) * por
    itens = nfs.listar_nfs(
        response=Response(),
        skip=skip,
        limit=por,
        mes=_inteiro(args, "mes"),
        ano=_inteiro(args, "ano"),
        status_filtro=_texto(args, "status"),
        incluir_arquivadas=bool(_bool(args, "incluir_arquivadas") or False),
        fornecedor_id=_inteiro(args, "fornecedor_id"),
        db=db,
        current_user=user["usuario"],
    )
    return {
        "items": [_com_link(_dump(NFResponse, n), "/nfs") for n in itens],
        "pagina": pagina,
        "por_pagina": por,
    }


def _ver_nf(db: Session, user: dict, args: dict) -> dict:
    nf_id = _inteiro(args, "id", obrigatorio=True)
    item = nfs.obter_nf(nf_id=nf_id, db=db, current_user=user["usuario"])
    return _com_link(_dump(NFResponse, item), "/nfs")


def _resumo_nfs(db: Session, user: dict, args: dict) -> dict:
    return nfs.resumo_nfs(
        mes=_inteiro(args, "mes"),
        ano=_inteiro(args, "ano"),
        db=db,
        current_user=user["usuario"],
    )


def _criar_nf(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    dados = {k: v for k, v in args.items() if k != "id"}
    if "valor_liquido" not in dados and dados.get("valor_bruto") is not None:
        bruto = float(dados["valor_bruto"])
        ali = float(dados["aliquota_imposto"]) if dados.get("aliquota_imposto") is not None else 0.0
        imposto = round(bruto * ali / 100.0, 2)
        dados.setdefault("valor_imposto", imposto)
        dados.setdefault("valor_liquido", round(bruto - imposto, 2))
    payload = _modelo(NFCreate, dados)
    item = nfs.criar_nf(nf=payload, db=db, current_user=user["usuario"])
    return _com_link(_dump(NFResponse, item), "/nfs")


def _editar_nf(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    nf_id = _inteiro(args, "id", obrigatorio=True)
    dados = {k: v for k, v in args.items() if k != "id"}
    payload = _modelo(NFUpdate, dados)
    item = nfs.atualizar_nf(nf_id=nf_id, nf_update=payload, db=db, current_user=user["usuario"])
    return _com_link(_dump(NFResponse, item), "/nfs")


# ==================== Contas ====================
def _listar_contas(db: Session, user: dict, args: dict) -> dict:
    pagina = _inteiro(args, "pagina", minimo=1) or 1
    por = 50
    itens = contas.listar_contas(
        skip=(pagina - 1) * por,
        limit=por,
        categoria=_texto(args, "categoria"),
        subcategoria=_texto(args, "subcategoria"),
        pago=_bool(args, "pago"),
        db=db,
        current_user=user["usuario"],
    )
    return {
        "items": [_com_link(_dump(ContaPagarResponse, c), "/contas") for c in itens],
        "pagina": pagina,
        "por_pagina": por,
    }


def _ver_conta(db: Session, user: dict, args: dict) -> dict:
    conta_id = _inteiro(args, "id", obrigatorio=True)
    item = contas.obter_conta(conta_id=conta_id, db=db, current_user=user["usuario"])
    return _com_link(_dump(ContaPagarResponse, item), "/contas")


def _criar_conta(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    payload = _modelo(ContaPagarCreate, {k: v for k, v in args.items() if k != "id"})
    item = contas.criar_conta(conta=payload, db=db, current_user=user["usuario"])
    return _com_link(_dump(ContaPagarResponse, item), "/contas")


def _editar_conta(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    conta_id = _inteiro(args, "id", obrigatorio=True)
    payload = _modelo(ContaPagarUpdate, {k: v for k, v in args.items() if k != "id"})
    item = contas.atualizar_conta(conta_id=conta_id, conta_update=payload, db=db, current_user=user["usuario"])
    return _com_link(_dump(ContaPagarResponse, item), "/contas")


# ==================== Fornecedores ====================
def _listar_fornecedores(db: Session, user: dict, args: dict) -> dict:
    pagina = _inteiro(args, "pagina", minimo=1) or 1
    por = 50
    itens = colaboradores.listar_colaboradores(
        skip=(pagina - 1) * por,
        limit=por,
        ativo=_bool(args, "ativo"),
        tipo=_texto(args, "tipo"),
        elegivel_equipe=_bool(args, "elegivel_equipe"),
        db=db,
        current_user=user["usuario"],
    )
    from app.schemas import ColaboradorResponse
    return {
        "items": [_com_link(_dump(ColaboradorResponse, c), "/fornecedores") for c in itens],
        "pagina": pagina,
        "por_pagina": por,
    }


def _ver_fornecedor(db: Session, user: dict, args: dict) -> dict:
    from app.schemas import ColaboradorResponse
    cid = _inteiro(args, "id", obrigatorio=True)
    item = colaboradores.obter_colaborador(colaborador_id=cid, db=db, current_user=user["usuario"])
    return _com_link(_dump(ColaboradorResponse, item), "/fornecedores")


def _criar_fornecedor(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    from app.schemas import ColaboradorResponse
    payload = _modelo(ColaboradorCreate, {k: v for k, v in args.items() if k != "id"})
    item = colaboradores.criar_colaborador(colaborador=payload, db=db, current_user=user["usuario"])
    return _com_link(_dump(ColaboradorResponse, item), "/fornecedores")


def _editar_fornecedor(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    from app.schemas import ColaboradorResponse
    cid = _inteiro(args, "id", obrigatorio=True)
    payload = _modelo(ColaboradorUpdate, {k: v for k, v in args.items() if k != "id"})
    item = colaboradores.atualizar_colaborador(
        colaborador_id=cid, colaborador_update=payload, db=db, current_user=user["usuario"],
    )
    return _com_link(_dump(ColaboradorResponse, item), "/fornecedores")


# ==================== Bônus ====================
def _listar_bonus(db: Session, user: dict, args: dict) -> dict:
    pagina = _inteiro(args, "pagina", minimo=1) or 1
    por = 50
    itens = bonus.listar_bonus(
        skip=(pagina - 1) * por,
        limit=por,
        colaborador_id=_inteiro(args, "colaborador_id"),
        mes=_inteiro(args, "mes"),
        ano=_inteiro(args, "ano"),
        nf_id=_inteiro(args, "nf_id"),
        tipo=_texto(args, "tipo") or "comissao",
        db=db,
        current_user=user["usuario"],
    )
    return {
        "items": [_com_link(i.model_dump(mode="json") if hasattr(i, "model_dump") else dict(i), "/bonus") for i in itens],
        "pagina": pagina,
        "por_pagina": por,
    }


def _ver_bonus(db: Session, user: dict, args: dict) -> dict:
    bid = _inteiro(args, "id", obrigatorio=True)
    item = bonus.obter_bonus(bonus_id=bid, db=db, current_user=user["usuario"])
    dados = item.model_dump(mode="json") if hasattr(item, "model_dump") else dict(item)
    return _com_link(dados, "/bonus")


def _excluir_comissao_sem_nf(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    bid = _inteiro(args, "id", obrigatorio=True)
    bonus.excluir_bonus_sem_nf(bonus_id=bid, db=db, current_user=user["usuario"])
    return {"excluido": True, "id": bid}


def _editar_bonus(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    bid = _inteiro(args, "id", obrigatorio=True)
    payload = _modelo(BonusUpdate, {k: v for k, v in args.items() if k != "id"})
    item = bonus.atualizar_bonus(bonus_id=bid, bonus_update=payload, db=db, current_user=user["usuario"])
    dados = item.model_dump(mode="json") if hasattr(item, "model_dump") else dict(item)
    return _com_link(dados, "/bonus")


# ==================== Férias ====================
def _listar_ferias(db: Session, user: dict, args: dict) -> dict:
    from app.schemas import FeriasResponse
    pagina = _inteiro(args, "pagina", minimo=1) or 1
    por = 50
    itens = ferias.listar_ferias(
        skip=(pagina - 1) * por,
        limit=por,
        colaborador_id=_inteiro(args, "colaborador_id"),
        ano=_inteiro(args, "ano"),
        aprovado=_bool(args, "aprovado"),
        db=db,
        current_user=user["usuario"],
    )
    return {
        "items": [_com_link(_dump(FeriasResponse, f), "/ferias") for f in itens],
        "pagina": pagina,
        "por_pagina": por,
    }


def _ver_ferias(db: Session, user: dict, args: dict) -> dict:
    from app.schemas import FeriasResponse
    fid = _inteiro(args, "id", obrigatorio=True)
    item = ferias.obter_ferias(ferias_id=fid, db=db, current_user=user["usuario"])
    return _com_link(_dump(FeriasResponse, item), "/ferias")


def _criar_ferias(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    from app.schemas import FeriasResponse
    payload = _modelo(FeriasCreate, {k: v for k, v in args.items() if k != "id"})
    item = ferias.criar_ferias(ferias=payload, db=db, current_user=user["usuario"])
    return _com_link(_dump(FeriasResponse, item), "/ferias")


def _editar_ferias(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    from app.schemas import FeriasResponse
    fid = _inteiro(args, "id", obrigatorio=True)
    payload = _modelo(FeriasUpdate, {k: v for k, v in args.items() if k != "id"})
    item = ferias.atualizar_ferias(ferias_id=fid, ferias_update=payload, db=db, current_user=user["usuario"])
    return _com_link(_dump(FeriasResponse, item), "/ferias")


# ==================== DH ====================
def _listar_dh(db: Session, user: dict, args: dict) -> dict:
    pagina = _inteiro(args, "pagina", minimo=1) or 1
    por = 50
    itens = dh.listar_dhs(
        skip=(pagina - 1) * por,
        limit=por,
        mes=_inteiro(args, "mes"),
        ano=_inteiro(args, "ano"),
        colaborador=_texto(args, "colaborador"),
        db=db,
        current_user=user["usuario"],
    )
    return {
        "items": [_com_link(_dump(DHResponse, d), "/dh") for d in itens],
        "pagina": pagina,
        "por_pagina": por,
    }


def _ver_dh(db: Session, user: dict, args: dict) -> dict:
    did = _inteiro(args, "id", obrigatorio=True)
    item = dh.obter_dh(dh_id=did, db=db, current_user=user["usuario"])
    return _com_link(_dump(DHResponse, item), "/dh")


def _criar_dh(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    payload = _modelo(DHCreate, {k: v for k, v in args.items() if k != "id"})
    item = dh.criar_dh(dh=payload, db=db, current_user=user["usuario"])
    return _com_link(_dump(DHResponse, item), "/dh")


def _marcar_dh_enviado(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    did = _inteiro(args, "id", obrigatorio=True)
    destino = _texto(args, "destino")
    if destino not in ("financeiro", "ceo"):
        raise ErroArgumento("'destino' deve ser financeiro ou ceo")
    item = dh.marcar_dh_enviado(dh_id=did, enviado_para=destino, db=db, current_user=user["usuario"])
    return _com_link(_dump(DHResponse, item), "/dh")


# ==================== Relatórios / fluxo ====================
def _resumo_financeiro(db: Session, user: dict, args: dict) -> dict:
    return relatorios.resumo_financeiro(
        ano=_inteiro(args, "ano"),
        mes=_inteiro(args, "mes"),
        mes_ate=_inteiro(args, "mes_ate"),
        db=db,
        current_user=user["usuario"],
    )


def _dre_mensal(db: Session, user: dict, args: dict) -> dict:
    ano = _inteiro(args, "ano", obrigatorio=True)
    return relatorios.dre_mensal(ano=ano, db=db, current_user=user["usuario"])


def _aging_recebiveis(db: Session, user: dict, args: dict) -> Any:
    return relatorios.aging_recebiveis(db=db, current_user=user["usuario"])


def _pipeline_receita(db: Session, user: dict, args: dict) -> Any:
    ano = _inteiro(args, "ano", obrigatorio=True)
    return relatorios.pipeline_receita(
        ano=ano,
        mes=_inteiro(args, "mes"),
        mes_de=_inteiro(args, "mes_de"),
        mes_ate=_inteiro(args, "mes_ate"),
        db=db,
        current_user=user["usuario"],
    )


def _listar_movimentos_fluxo(db: Session, user: dict, args: dict) -> dict:
    itens = fluxo_movimentos.listar_movimentos(
        mes=_inteiro(args, "mes"),
        ano=_inteiro(args, "ano"),
        conta=_texto(args, "conta"),
        db=db,
        current_user=user["usuario"],
    )
    return {"items": itens, "link_erp": _link("/fluxo-caixa")}


# ==================== Schemas de entrada (resumo) ====================
_CAMPOS_CONTA = {
    "descricao": {"type": "string"},
    "categoria": {"type": "string"},
    "subcategoria": {"type": "string"},
    "valor": {"type": "number", "exclusiveMinimum": 0},
    "data_vencimento": {"type": "string", "format": "date"},
    "data_pagamento": {"type": "string", "format": "date"},
    "fornecedor_id": _ID,
    "caixa": {"type": "string"},
    "tipo_despesa": _enum(("fixo", "variavel", "imposto_das"), "Tipo de despesa"),
    "repetir_meses": {"type": "integer", "minimum": 1, "maximum": 24},
    "pago": {"type": "boolean"},
}

_CAMPOS_NF = {
    "numero": {"type": "string"},
    "razao_social": {"type": "string"},
    "posicao": {"type": "string"},
    "candidato": {"type": "string"},
    "valor_bruto": {"type": "number"},
    "aliquota_imposto": {"type": "number"},
    "data_emissao": {"type": "string", "format": "date"},
    "data_vencimento": {"type": "string", "format": "date"},
    "data_pagamento": {"type": "string", "format": "date"},
    "tipo": {"type": "string", "description": "retainer | sucesso | parcelamento"},
    "caixa": {"type": "string"},
    "situacao": {
        "type": "string",
        "enum": ["pendente", "recebida", "cancelada"],
        "description": "Use `cancelada` para lançar uma conta já cancelada (ela não entra nos totais).",
    },
    "comissoes": {
        "type": "array",
        "description": (
            "Lista COMPLETA de comissões da conta (é assim que a comissão fica vinculada à NF). Linha sem `id` cria; "
            "com `id` altera (mês, fornecedor, atividades, percentual); linha não liberada omitida é removida; "
            "linhas liberadas permanecem. Omita o campo para não mexer nas comissões."
        ),
        "items": {
            "type": "object",
            "properties": {
                "id": {"type": "integer", "description": "id da comissão já ligada a esta NF"},
                "colaborador_id": {"type": "integer"},
                "mes": {"type": "integer", "minimum": 1, "maximum": 12},
                "ano": {"type": "integer"},
                "atividades": {
                    "type": "array",
                    "items": {"type": "string", "enum": ["lead", "venda", "conducao", "placement"]},
                    "minItems": 1,
                },
                "percentual": {"type": "number", "exclusiveMinimum": 0},
            },
            "required": ["colaborador_id", "mes", "ano", "atividades", "percentual"],
            "additionalProperties": False,
        },
    },
}

_CAMPOS_FORN = {
    "nome": {"type": "string"},
    "tipo_fornecedor": {"type": "string"},
    "tipo_documento": {"type": "string"},
    "documento": {"type": "string"},
    "cpf": {"type": "string"},
    "telefone": {"type": "string"},
    "email": {"type": "string"},
    "cargo": {"type": "string"},
    "elegivel_equipe": {"type": "boolean"},
}

_CAMPOS_BONUS = {
    "percentual": {"type": "number"},
    "valor_bonus": {"type": "number"},
    "cliente": {"type": "string"},
    "posicao": {"type": "string"},
    "numero_nf": {"type": "string"},
}

_CAMPOS_DH = {
    "empresa": {"type": "string"},
    "posicao": {"type": "string"},
    "tipo_fechamento": _enum(("retainer", "sucesso", "parcelamento"), "Tipo de fechamento"),
    "colaborador_preencheu": {"type": "string"},
}


def _publicar_noticia_linkedin(db: Session, user: dict, args: dict) -> dict:
    _exigir_admin(user)
    texto = _texto(args, "texto")
    if not texto:
        raise ErroArgumento("texto é obrigatório")

    token = settings.LINKEDIN_ACCESS_TOKEN
    org_id = settings.LINKEDIN_ORGANIZATION_ID
    if not token or not org_id:
        raise ErroArgumento(
            "LINKEDIN_ACCESS_TOKEN e LINKEDIN_ORGANIZATION_ID não estão configurados no servidor"
        )

    import base64 as _b64
    import httpx

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
        "LinkedIn-Version": "202504",
    }
    author = f"urn:li:organization:{org_id}"
    image_urn: Optional[str] = None

    imagem_url = _texto(args, "imagem_url")
    imagem_base64 = _texto(args, "imagem_base64")

    if imagem_url or imagem_base64:
        reg = httpx.post(
            "https://api.linkedin.com/rest/images?action=initializeUpload",
            headers=headers,
            json={"initializeUploadRequest": {"owner": author}},
            timeout=30,
        )
        reg.raise_for_status()
        upload_url: str = reg.json()["value"]["uploadUrl"]
        image_urn = reg.json()["value"]["image"]

        if imagem_base64:
            img_bytes = _b64.b64decode(imagem_base64)
        else:
            dl = httpx.get(imagem_url, timeout=30, follow_redirects=True)
            dl.raise_for_status()
            img_bytes = dl.content

        up = httpx.put(
            upload_url,
            content=img_bytes,
            headers={"Authorization": f"Bearer {token}"},
            timeout=60,
        )
        up.raise_for_status()

    post_body: dict = {
        "author": author,
        "commentary": texto,
        "visibility": "PUBLIC",
        "distribution": {
            "feedDistribution": "MAIN_FEED",
            "targetEntities": [],
            "thirdPartyDistributionChannels": [],
        },
        "lifecycleState": "PUBLISHED",
        "isReshareDisabledByAuthor": False,
    }
    if image_urn:
        post_body["content"] = {"media": {"altText": "Post Ocean", "id": image_urn}}

    resp = httpx.post(
        "https://api.linkedin.com/rest/posts",
        headers=headers,
        json=post_body,
        timeout=30,
    )
    resp.raise_for_status()

    return {
        "publicado": True,
        "post_id": resp.headers.get("x-restli-id", ""),
        "texto_chars": len(texto),
        "com_imagem": image_urn is not None,
    }


FERRAMENTAS = (
    Ferramenta("listar_nfs", "Listar NFs", "Lista contas a receber (NFs) com filtros de período/status.",
               _objeto({"mes": {"type": "integer"}, "ano": {"type": "integer"}, "status": {"type": "string"},
                        "fornecedor_id": _ID, "incluir_arquivadas": {"type": "boolean"},
                        "pagina": {"type": "integer", "minimum": 1}}),
               _listar_nfs, True, "nfs"),
    Ferramenta("ver_nf", "Ver NF", "Detalhe de uma conta a receber.",
               _objeto({"id": _ID}, ("id",)), _ver_nf, True, "nfs"),
    Ferramenta("resumo_nfs", "Resumo de NFs", "Totais de NFs no período.",
               _objeto({"mes": {"type": "integer"}, "ano": {"type": "integer"}}), _resumo_nfs, True, "nfs"),
    Ferramenta("criar_nf", "Criar NF", "Cria conta a receber manual (admin).",
               _objeto(_CAMPOS_NF, ("razao_social", "valor_bruto", "tipo")), _criar_nf, False, "nfs"),
    Ferramenta("editar_nf", "Editar NF", "Altera campos informados de uma NF (admin).",
               _objeto({"id": _ID, **_CAMPOS_NF}, ("id",)), _editar_nf, False, "nfs"),
    Ferramenta("listar_contas", "Listar contas a pagar", "Lista contas a pagar com filtros.",
               _objeto({"categoria": {"type": "string"}, "subcategoria": {"type": "string"},
                        "pago": {"type": "boolean"}, "pagina": {"type": "integer", "minimum": 1}}),
               _listar_contas, True, "contas"),
    Ferramenta("ver_conta", "Ver conta a pagar", "Detalhe de uma conta a pagar.",
               _objeto({"id": _ID}, ("id",)), _ver_conta, True, "contas"),
    Ferramenta("criar_conta", "Criar conta a pagar", "Cria conta a pagar (admin).",
               _objeto(_CAMPOS_CONTA, ("descricao", "valor")), _criar_conta, False, "contas"),
    Ferramenta("editar_conta", "Editar conta a pagar", "Altera campos informados (admin).",
               _objeto({"id": _ID, **_CAMPOS_CONTA}, ("id",)), _editar_conta, False, "contas"),
    Ferramenta("listar_fornecedores", "Listar fornecedores", "Lista fornecedores/colaboradores.",
               _objeto({"ativo": {"type": "boolean"}, "tipo": {"type": "string"},
                        "elegivel_equipe": {"type": "boolean"}, "pagina": {"type": "integer", "minimum": 1}}),
               _listar_fornecedores, True, "colaboradores"),
    Ferramenta("ver_fornecedor", "Ver fornecedor", "Detalhe de um fornecedor.",
               _objeto({"id": _ID}, ("id",)), _ver_fornecedor, True, "colaboradores"),
    Ferramenta("criar_fornecedor", "Criar fornecedor", "Cria fornecedor (admin).",
               _objeto(_CAMPOS_FORN, ("nome",)), _criar_fornecedor, False, "colaboradores"),
    Ferramenta("editar_fornecedor", "Editar fornecedor", "Altera campos informados (admin).",
               _objeto({"id": _ID, **_CAMPOS_FORN}, ("id",)), _editar_fornecedor, False, "colaboradores"),
    Ferramenta("listar_bonus", "Listar bônus/comissões", "Lista bônus ou comissões.",
               _objeto({"colaborador_id": _ID, "mes": {"type": "integer"}, "ano": {"type": "integer"},
                        "nf_id": _ID, "tipo": _enum(("comissao", "bonus"), "Tipo"),
                        "pagina": {"type": "integer", "minimum": 1}}),
               _listar_bonus, True, "bonus"),
    Ferramenta("ver_bonus", "Ver bônus", "Detalhe de um bônus/comissão.",
               _objeto({"id": _ID}, ("id",)), _ver_bonus, True, "bonus"),
    Ferramenta("editar_bonus", "Editar bônus",
               "Altera percentual, valor e textos de uma linha (admin). Não cria comissões nem muda mês/fornecedor/"
               "atividades: isso é feito na Conta a receber (editar_nf/criar_nf com `comissoes`).",
               _objeto({"id": _ID, **_CAMPOS_BONUS}, ("id",)), _editar_bonus, False, "bonus"),
    Ferramenta("excluir_comissao_sem_nf", "Excluir comissão sem conta a receber",
               "Exclui definitivamente uma linha de comissão SEM Conta a receber (nf_id vazio) e ainda não liberada "
               "nem paga (admin). Linhas vinculadas a uma NF não podem ser excluídas aqui: ajuste `comissoes` na NF.",
               _objeto({"id": _ID}, ("id",)), _excluir_comissao_sem_nf, False, "bonus", True),
    Ferramenta("listar_ferias", "Listar férias", "Lista registros de férias.",
               _objeto({"colaborador_id": _ID, "ano": {"type": "integer"}, "aprovado": {"type": "boolean"},
                        "pagina": {"type": "integer", "minimum": 1}}),
               _listar_ferias, True, "ferias"),
    Ferramenta("ver_ferias", "Ver férias", "Detalhe de férias.",
               _objeto({"id": _ID}, ("id",)), _ver_ferias, True, "ferias"),
    Ferramenta("criar_ferias", "Criar férias", "Cria registro de férias (admin).",
               _objeto({"colaborador_id": _ID, "ano": {"type": "integer"}, "dias_direito": {"type": "integer"},
                        "dias_tirados": {"type": "integer"}, "data_inicio": {"type": "string", "format": "date"},
                        "data_fim": {"type": "string", "format": "date"}},
                       ("colaborador_id", "ano", "dias_direito")),
               _criar_ferias, False, "ferias"),
    Ferramenta("editar_ferias", "Editar férias", "Altera campos informados (admin).",
               _objeto({"id": _ID, "dias_direito": {"type": "integer"}, "dias_tirados": {"type": "integer"},
                        "data_inicio": {"type": "string", "format": "date"},
                        "data_fim": {"type": "string", "format": "date"}, "aprovado": {"type": "boolean"}}, ("id",)),
               _editar_ferias, False, "ferias"),
    Ferramenta("listar_dh", "Listar DHs", "Lista DHs com filtros.",
               _objeto({"mes": {"type": "integer"}, "ano": {"type": "integer"}, "colaborador": {"type": "string"},
                        "pagina": {"type": "integer", "minimum": 1}}),
               _listar_dh, True, "dh"),
    Ferramenta("ver_dh", "Ver DH", "Detalhe de um DH.",
               _objeto({"id": _ID}, ("id",)), _ver_dh, True, "dh"),
    Ferramenta("criar_dh", "Criar DH", "Cria DH (admin).",
               _objeto(_CAMPOS_DH, ("empresa", "posicao", "tipo_fechamento", "colaborador_preencheu")),
               _criar_dh, False, "dh"),
    Ferramenta("marcar_dh_enviado", "Marcar DH enviado", "Marca DH como enviado ao financeiro ou CEO (admin).",
               _objeto({"id": _ID, "destino": _enum(("financeiro", "ceo"), "Destino")}, ("id", "destino")),
               _marcar_dh_enviado, False, "dh"),
    Ferramenta("resumo_financeiro", "Resumo financeiro", "Indicadores agregados do período.",
               _objeto({"ano": {"type": "integer"}, "mes": {"type": "integer"}, "mes_ate": {"type": "integer"}}),
               _resumo_financeiro, True, "dashboard"),
    Ferramenta("dre_mensal", "DRE mensal", "DRE dos 12 meses do ano.",
               _objeto({"ano": {"type": "integer"}}, ("ano",)), _dre_mensal, True, "dashboard"),
    Ferramenta("aging_recebiveis", "Aging de recebíveis", "Aging de contas a receber.",
               _objeto({}), _aging_recebiveis, True, "dashboard"),
    Ferramenta("pipeline_receita", "Pipeline de receita", "Pipeline de receita do ano.",
               _objeto({"ano": {"type": "integer"}, "mes": {"type": "integer"},
                        "mes_de": {"type": "integer"}, "mes_ate": {"type": "integer"}}, ("ano",)),
               _pipeline_receita, True, "dashboard"),
    Ferramenta("listar_movimentos_fluxo", "Movimentos de fluxo de caixa", "Lista movimentos do fluxo.",
               _objeto({"mes": {"type": "integer"}, "ano": {"type": "integer"}, "conta": {"type": "string"}}),
               _listar_movimentos_fluxo, True, "fluxo_caixa"),
    Ferramenta(
        "publicar_noticia_linkedin",
        "Publicar notícia no LinkedIn",
        (
            "Publica um post de notícia na página da organização no LinkedIn. "
            "Aceita o texto do post e, opcionalmente, uma imagem via URL pública (imagem_url) "
            "ou base64 PNG (imagem_base64). "
            "Exige LINKEDIN_ACCESS_TOKEN e LINKEDIN_ORGANIZATION_ID no servidor. Admin only."
        ),
        _objeto(
            {
                "texto": {"type": "string", "description": "Texto do post (máx. 3000 chars)"},
                "imagem_url": {"type": "string", "description": "URL pública da imagem PNG (1080x1080)"},
                "imagem_base64": {"type": "string", "description": "Imagem PNG em base64 (alternativa a imagem_url)"},
            },
            ("texto",),
        ),
        _publicar_noticia_linkedin,
        False,
        None,
    ),
)

_POR_NOME = {f.nome: f for f in FERRAMENTAS}


def descrever_todas() -> list[dict]:
    return [f.descrever() for f in FERRAMENTAS]


def existe(nome: Any) -> bool:
    return isinstance(nome, str) and nome in _POR_NOME


def _resultado(texto: str, erro: bool) -> dict:
    return {"content": [{"type": "text", "text": texto}], "isError": erro}


def _detalhe(detail: Any) -> str:
    return detail if isinstance(detail, str) else json.dumps(detail, ensure_ascii=False)


def executar(db: Session, user: dict, nome: str, args: Any) -> dict:
    if not isinstance(args, dict):
        return _resultado("Os argumentos devem ser um objeto JSON", True)
    ferramenta = _POR_NOME[nome]
    marcador = origem_auditoria.set(ORIGEM)
    try:
        _exigir_pagina(db, ferramenta.pagina)
        resultado = ferramenta.funcao(db, user, args)
        return _resultado(json.dumps(resultado, ensure_ascii=False, default=str), False)
    except HTTPException as e:
        db.rollback()
        return _resultado(_detalhe(e.detail), True)
    except ErroArgumento as e:
        db.rollback()
        return _resultado(str(e), True)
    except Exception:
        db.rollback()
        logger.exception("Falha na ferramenta %s do MCP ERP", nome)
        return _resultado(MSG_INESPERADO, True)
    finally:
        origem_auditoria.reset(marcador)
