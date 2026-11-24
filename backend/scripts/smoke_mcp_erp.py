"""Fumaça do conector MCP do ERP (feature 106).

Uso: docker exec -w /app ocean_backend python scripts/smoke_mcp_erp.py <login_admin> [<login_visualizador>]
"""
import base64
import hashlib
import json
import secrets
import sys
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import httpx

sys.path.insert(0, ".")

from app.api.routes.auth import APP_ERP, create_access_token  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models import UsuarioApp  # noqa: E402

API = "http://localhost:8000"
REDIRECT = "http://127.0.0.1:33419/callback"
RESOURCE = "http://localhost:8001/api/mcp-erp"
falhas: list[str] = []


def checar(condicao: bool, rotulo: str, detalhe: object = "") -> None:
    print(("OK   " if condicao else "FALHA") + f" {rotulo}" + (f" — {detalhe}" if detalhe and not condicao else ""))
    if not condicao:
        falhas.append(rotulo)


def token_erp(login: str) -> str:
    db = SessionLocal()
    try:
        u = db.query(UsuarioApp).filter(UsuarioApp.usuario == login).one()
        return create_access_token(
            {"sub": u.usuario, "papel": u.papel or "visualizador", "app": APP_ERP},
            timedelta(minutes=10),
        )
    finally:
        db.close()


def conectar(c: httpx.Client, login: str) -> tuple[dict, dict]:
    reg = c.post("/api/mcp-erp/oauth/register", json={"client_name": "Fumaça MCP ERP", "redirect_uris": [REDIRECT]})
    checar(reg.status_code == 201, "registro dinâmico", reg.text)
    cliente = reg.json()
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    auth = c.get("/api/mcp-erp/oauth/authorize", params={
        "response_type": "code", "client_id": cliente["client_id"], "redirect_uri": REDIRECT,
        "code_challenge": challenge, "code_challenge_method": "S256", "state": "erp",
        "resource": RESOURCE,
    })
    loc = auth.headers.get("location", "")
    checar(auth.status_code == 302 and "/conectar-claude?pedido=" in loc, "authorize redireciona ao ERP", loc)
    pedido = parse_qs(urlparse(loc).query)["pedido"][0]
    cab = {"Authorization": f"Bearer {token_erp(login)}"}
    info = c.get("/api/mcp-erp/oauth/pedido", params={"pedido": pedido}, headers=cab)
    checar(info.status_code == 200 and info.json()["cliente_nome"] == "Fumaça MCP ERP", "pedido no ERP", info.text)
    cons = c.post("/api/mcp-erp/oauth/consentir", json={"pedido": pedido, "aprovar": True}, headers=cab)
    retorno = urlparse(cons.json()["redirect_url"])
    q = parse_qs(retorno.query)
    checar(q.get("state") == ["erp"] and "code" in q, "consentimento devolve code + state", cons.text)
    tok = c.post("/api/mcp-erp/oauth/token", data={
        "grant_type": "authorization_code", "code": q["code"][0], "redirect_uri": REDIRECT,
        "client_id": cliente["client_id"], "code_verifier": verifier,
    })
    checar(tok.status_code == 200 and tok.json().get("token_type") == "Bearer", "troca do código", tok.text)
    return cliente, tok.json()


def rpc(c: httpx.Client, token: str, metodo: str, params: dict | None = None, id_: int = 1) -> httpx.Response:
    return c.post(
        "/api/mcp-erp",
        headers={"Authorization": f"Bearer {token}"},
        json={"jsonrpc": "2.0", "id": id_, "method": metodo, "params": params or {}},
    )


def ferramenta(c: httpx.Client, token: str, nome: str, args: dict) -> tuple[bool, object]:
    r = rpc(c, token, "tools/call", {"name": nome, "arguments": args}).json()["result"]
    texto = r["content"][0]["text"]
    try:
        return r["isError"], json.loads(texto)
    except ValueError:
        return r["isError"], texto


def main() -> None:
    admin = sys.argv[1]
    visualizador = sys.argv[2] if len(sys.argv) > 2 else None
    with httpx.Client(base_url=API, follow_redirects=False, timeout=30) as c:
        meta = c.get("/.well-known/oauth-protected-resource/api/mcp-erp")
        checar(meta.status_code == 200 and "erp" in meta.json().get("scopes_supported", []), "descoberta resource")

        cliente, tokens = conectar(c, admin)
        acesso = tokens["access_token"]

        ini = rpc(c, acesso, "initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                           "clientInfo": {"name": "smoke", "version": "0"}})
        checar(ini.status_code == 200 and ini.json()["result"]["serverInfo"]["name"] == "ocean-erp", "initialize")

        tools = rpc(c, acesso, "tools/list").json()["result"]["tools"]
        nomes = {t["name"] for t in tools}
        checar("listar_contas" in nomes and "resumo_financeiro" in nomes, "tools/list tem ferramentas ERP", len(nomes))

        erro, dados = ferramenta(c, acesso, "listar_contas", {"pagina": 1})
        checar(not erro and "items" in dados, "listar_contas", dados)

        # Token MCP-ERP não entra no ERP web
        me = c.get("/api/auth/me", headers={"Authorization": f"Bearer {acesso}"})
        checar(me.status_code in (401, 403), "token MCP-ERP recusado em /auth/me", me.status_code)

        # Token ERP não entra no MCP-ERP
        erp = token_erp(admin)
        ping = rpc(c, erp, "ping")
        checar(ping.status_code == 401, "token ERP recusado no MCP-ERP", ping.status_code)

        # Refresh
        renov = c.post("/api/mcp-erp/oauth/token", data={
            "grant_type": "refresh_token", "refresh_token": tokens["refresh_token"],
            "client_id": cliente["client_id"],
        })
        checar(renov.status_code == 200, "refresh", renov.text)
        reuso = c.post("/api/mcp-erp/oauth/token", data={
            "grant_type": "refresh_token", "refresh_token": tokens["refresh_token"],
            "client_id": cliente["client_id"],
        })
        checar(reuso.status_code == 400, "reuso de refresh revoga", reuso.text)

        if visualizador:
            _, tok_v = conectar(c, visualizador)
            erro_v, msg = ferramenta(c, tok_v["access_token"], "criar_conta", {
                "descricao": "teste smoke", "valor": 10.0, "tipo_despesa": "variavel",
            })
            checar(erro_v, "visualizador não cria conta", msg)

    if falhas:
        print(f"\n{len(falhas)} falha(s)")
        sys.exit(1)
    print("\nTudo OK")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Uso: python scripts/smoke_mcp_erp.py <login_admin> [<login_visualizador>]")
        sys.exit(2)
    main()
