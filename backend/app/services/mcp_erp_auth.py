"""Conector MCP do ERP financeiro (feature 106): OAuth path-based e JWT app=mcp_erp.

Reutiliza registro de cliente, PKCE e hashing de `mcp_auth`. Conexões usam recurso='erp'
e validam acesso_erp (não acesso_proposal).
"""
import secrets
from datetime import datetime
from typing import Optional

from jose import JWTError, jwt
from sqlalchemy import exists
from sqlalchemy.orm import Session

from app.config import settings
from app.models import McpCliente, McpConexao, McpToken, UsuarioApp
from app.services import mcp_auth
from app.services.mcp_auth import (
    ErroOAuth,
    INTERVALO_ULTIMO_USO,
    TIPO_CODIGO,
    TIPO_REFRESH,
    VALIDADE_ACESSO,
    VALIDADE_CODIGO,
    VALIDADE_PEDIDO,
    VALIDADE_REFRESH,
    hash_token,
    obter_cliente,
    pkce_valido,
    registrar_cliente as _registrar_cliente_base,
    revogar_conexao,
    url_retorno,
)

APP_MCP_ERP = "mcp_erp"
APP_PEDIDO_ERP = "mcp_erp_pedido"
ESCOPO = "erp"
RECURSO = "erp"
MSG_PEDIDO_INVALIDO = "Pedido de conexão expirado ou inválido. Conecte novamente pelo Claude."
MSG_SEM_ACESSO = "Usuário sem acesso ao ERP"


def _agora() -> datetime:
    return datetime.utcnow().replace(microsecond=0)


def resource_url() -> str:
    return settings.mcp_erp_resource_url()


def issuer_url() -> str:
    return settings.mcp_erp_issuer_url()


def metadados_url() -> str:
    return f"{settings.mcp_base_url()}/.well-known/oauth-protected-resource/api/mcp-erp"


def metadados_recurso() -> dict:
    return {
        "resource": resource_url(),
        "authorization_servers": [issuer_url()],
        "scopes_supported": [ESCOPO],
        "bearer_methods_supported": ["header"],
        "resource_name": "Ocean · ERP Financeiro",
    }


def metadados_autorizacao() -> dict:
    base = settings.mcp_base_url()
    return {
        "issuer": issuer_url(),
        "authorization_endpoint": f"{base}/api/mcp-erp/oauth/authorize",
        "token_endpoint": f"{base}/api/mcp-erp/oauth/token",
        "registration_endpoint": f"{base}/api/mcp-erp/oauth/register",
        "revocation_endpoint": f"{base}/api/mcp-erp/oauth/revoke",
        "response_types_supported": ["code"],
        "grant_types_supported": ["authorization_code", "refresh_token"],
        "code_challenge_methods_supported": ["S256"],
        "token_endpoint_auth_methods_supported": list(mcp_auth.METODOS_AUTH),
        "revocation_endpoint_auth_methods_supported": list(mcp_auth.METODOS_AUTH),
        "scopes_supported": [ESCOPO],
    }


def registrar_cliente(db: Session, dados: dict) -> dict:
    resposta = _registrar_cliente_base(db, dados)
    resposta["scope"] = ESCOPO
    return resposta


def resource_valido(resource: Optional[str]) -> bool:
    return not resource or resource.rstrip("/") == resource_url()


def emitir_pedido(cliente: McpCliente, redirect_uri: str, code_challenge: str, state: Optional[str]) -> str:
    return jwt.encode(
        {
            "app": APP_PEDIDO_ERP,
            "cid": cliente.client_id,
            "ru": redirect_uri,
            "cc": code_challenge,
            "st": state,
            "exp": datetime.utcnow() + VALIDADE_PEDIDO,
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )


def ler_pedido(db: Session, pedido: Optional[str]) -> tuple[dict, McpCliente]:
    try:
        dados = jwt.decode(pedido or "", settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        raise ErroOAuth("invalid_request", MSG_PEDIDO_INVALIDO)
    cliente = obter_cliente(db, dados.get("cid"))
    if dados.get("app") != APP_PEDIDO_ERP or not cliente or dados.get("ru") not in (cliente.redirect_uris or []):
        raise ErroOAuth("invalid_request", MSG_PEDIDO_INVALIDO)
    return dados, cliente


def autorizar(db: Session, pedido: dict, cliente: McpCliente, usuario_id: int) -> tuple[McpConexao, str]:
    agora = _agora()
    conexao = McpConexao(
        usuario_id=usuario_id, cliente_id=cliente.id, recurso=RECURSO, criado_em=agora,
    )
    db.add(conexao)
    db.flush()
    codigo = secrets.token_urlsafe(32)
    db.add(McpToken(
        conexao_id=conexao.id,
        tipo=TIPO_CODIGO,
        token_hash=hash_token(codigo),
        redirect_uri=pedido["ru"],
        code_challenge=pedido["cc"],
        criado_em=agora,
        expira_em=agora + VALIDADE_CODIGO,
    ))
    return conexao, url_retorno(pedido["ru"], {"code": codigo, "state": pedido.get("st")})


def _usuario_valido(usuario: Optional[UsuarioApp]) -> bool:
    return bool(usuario and usuario.ativo and usuario.acesso_erp and not usuario.senha_pendente)


def _conexao_valida(db: Session, conexao_id) -> Optional[tuple[McpConexao, UsuarioApp]]:
    if not isinstance(conexao_id, int):
        return None
    conexao = db.get(McpConexao, conexao_id)
    if not conexao or conexao.revogada_em is not None or conexao.recurso != RECURSO:
        return None
    usuario = db.get(UsuarioApp, conexao.usuario_id)
    if not _usuario_valido(usuario):
        return None
    return conexao, usuario


def _emitir_tokens(db: Session, conexao: McpConexao, usuario: UsuarioApp, cliente: McpCliente) -> dict:
    agora = datetime.utcnow()
    acesso = jwt.encode(
        {
            "sub": usuario.usuario,
            "uid": usuario.id,
            "cx": conexao.id,
            "cid": cliente.client_id,
            "app": APP_MCP_ERP,
            "aud": resource_url(),
            "iss": issuer_url(),
            "iat": agora,
            "exp": agora + VALIDADE_ACESSO,
        },
        settings.SECRET_KEY,
        algorithm=settings.ALGORITHM,
    )
    refresh = secrets.token_urlsafe(32)
    db.add(McpToken(
        conexao_id=conexao.id,
        tipo=TIPO_REFRESH,
        token_hash=hash_token(refresh),
        criado_em=agora,
        expira_em=agora + VALIDADE_REFRESH,
    ))
    return {
        "access_token": acesso,
        "token_type": "Bearer",
        "expires_in": int(VALIDADE_ACESSO.total_seconds()),
        "refresh_token": refresh,
        "scope": ESCOPO,
    }


def trocar_codigo(
    db: Session, cliente: McpCliente, codigo: Optional[str], redirect_uri: Optional[str], verifier: Optional[str],
) -> dict:
    linha = mcp_auth._consumir(db, codigo, TIPO_CODIGO)
    if not linha:
        raise ErroOAuth("invalid_grant", "Código de autorização inválido, usado ou expirado")
    conexao = db.get(McpConexao, linha.conexao_id)
    if not conexao or conexao.cliente_id != cliente.id or conexao.recurso != RECURSO:
        raise ErroOAuth("invalid_grant", "Código de autorização emitido para outro cliente")
    if redirect_uri and redirect_uri != linha.redirect_uri:
        raise ErroOAuth("invalid_grant", "redirect_uri diferente do usado na autorização")
    if not pkce_valido(verifier, linha.code_challenge):
        raise ErroOAuth("invalid_grant", "code_verifier inválido")
    valida = _conexao_valida(db, conexao.id)
    if not valida:
        raise ErroOAuth("invalid_grant", MSG_SEM_ACESSO)
    agora = _agora()
    conexao.ativada_em = conexao.ativada_em or agora
    conexao.ultimo_uso_em = agora
    return _emitir_tokens(db, conexao, valida[1], cliente)


def renovar(db: Session, cliente: McpCliente, refresh: Optional[str]) -> dict:
    linha = mcp_auth._consumir(db, refresh, TIPO_REFRESH)
    if not linha:
        usado = (
            db.query(McpToken)
            .filter(McpToken.token_hash == hash_token(refresh or ""), McpToken.tipo == TIPO_REFRESH)
            .first()
        )
        if usado is not None and usado.usado_em is not None:
            conexao = db.get(McpConexao, usado.conexao_id)
            if conexao and conexao.recurso == RECURSO:
                revogar_conexao(conexao)
        raise ErroOAuth("invalid_grant", "Refresh token inválido, usado ou expirado")
    conexao = db.get(McpConexao, linha.conexao_id)
    if not conexao or conexao.cliente_id != cliente.id or conexao.recurso != RECURSO:
        raise ErroOAuth("invalid_grant", "Refresh token emitido para outro cliente")
    valida = _conexao_valida(db, conexao.id)
    if not valida:
        raise ErroOAuth("invalid_grant", "Conexão revogada ou usuário sem acesso ao ERP")
    conexao.ultimo_uso_em = _agora()
    return _emitir_tokens(db, conexao, valida[1], cliente)


def revogar_por_token(db: Session, cliente: McpCliente, token: Optional[str]) -> None:
    if not token:
        return
    conexao_id = None
    linha = db.query(McpToken).filter(McpToken.token_hash == hash_token(token), McpToken.tipo == TIPO_REFRESH).first()
    if linha:
        conexao_id = linha.conexao_id
    else:
        try:
            dados = jwt.decode(
                token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM], audience=resource_url(),
            )
            if dados.get("app") == APP_MCP_ERP and dados.get("cid") == cliente.client_id:
                conexao_id = dados.get("cx")
        except JWTError:
            return
    conexao = db.get(McpConexao, conexao_id) if isinstance(conexao_id, int) else None
    if conexao and conexao.cliente_id == cliente.id and conexao.recurso == RECURSO:
        revogar_conexao(conexao)


def validar_acesso(db: Session, token: str) -> Optional[dict]:
    try:
        dados = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM], audience=resource_url(),
        )
    except JWTError:
        return None
    if dados.get("app") != APP_MCP_ERP or dados.get("aud") != resource_url():
        return None
    valida = _conexao_valida(db, dados.get("cx"))
    if not valida:
        return None
    conexao, usuario = valida
    if usuario.id != dados.get("uid"):
        return None
    agora = _agora()
    if conexao.ultimo_uso_em is None or agora - conexao.ultimo_uso_em > INTERVALO_ULTIMO_USO:
        conexao.ultimo_uso_em = agora
    return {"id": usuario.id, "usuario": usuario.usuario, "papel": usuario.papel or "visualizador"}


def conexoes_ativas(db: Session, usuario_id: int) -> list[McpConexao]:
    refresh_valido = exists().where(
        McpToken.conexao_id == McpConexao.id,
        McpToken.tipo == TIPO_REFRESH,
        McpToken.usado_em.is_(None),
        McpToken.expira_em > datetime.utcnow(),
    )
    return (
        db.query(McpConexao)
        .filter(
            McpConexao.usuario_id == usuario_id,
            McpConexao.recurso == RECURSO,
            McpConexao.ativada_em.isnot(None),
            McpConexao.revogada_em.is_(None),
            refresh_valido,
        )
        .order_by(McpConexao.criado_em.desc(), McpConexao.id.desc())
        .all()
    )
