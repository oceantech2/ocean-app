"""Leitura da planilha "Base de Dados" para o Painel do Consultor (Portfolio, Faturamento, Spec-send, Desempenho).

A Base é lida pelo Web App do Apps Script ("tipo": "ler"), com o segredo guardado só no servidor.
O Apps Script devolve só as colunas que o painel usa: salário, comissão e participação de consultor nunca saem dele.
As regras abaixo repetem as do artefato Ocean · Equipe (referência de comportamento do briefing de 08/12/2026).

Cache no servidor, compartilhado por todos os usuários: válido por 60 s; se a Base falhar, o painel
continua mostrando a última leitura boa, com o horário dela.
"""
from __future__ import annotations

import logging
import re
import threading
import time
import unicodedata
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from sqlalchemy.orm import Session

from app.config import settings
from app.models import EquipePainelDoc

logger = logging.getLogger("ocean.base_dados")

ABAS = ["Vagas", "Cobranças", "Desempenho", "Notas_Semana", "Spec-send", "Outplacement"]
CACHE_TTL = 60  # segundos
ATUALIZAR_MIN = 10  # intervalo mínimo entre duas atualizações à mão
_TIMEOUT = httpx.Timeout(60.0, connect=10.0)

MSG_NAO_CONFIGURADA = "A leitura da Base de Dados não está configurada no servidor."


class ErroBase(Exception):
    pass


_lock = threading.Lock()
_cache: dict[str, Any] = {"abas": None, "lido_em": None, "buscado": 0.0, "erro": None}


def _url() -> str:
    return settings.BASE_DADOS_URL or settings.SHEETS_WEBHOOK_URL


def _buscar() -> dict:
    url = _url()
    if not url or not settings.SHEETS_WEBHOOK_SECRET:
        raise ErroBase(MSG_NAO_CONFIGURADA)
    corpo = {"tipo": "ler", "secret": settings.SHEETS_WEBHOOK_SECRET, "abas": ABAS}
    try:
        r = httpx.post(url, json=corpo, timeout=_TIMEOUT, follow_redirects=True)
    except httpx.HTTPError as exc:
        raise ErroBase(f"Base indisponível: {exc.__class__.__name__}") from exc
    if r.status_code >= 400:
        raise ErroBase(f"Base respondeu HTTP {r.status_code}")
    try:
        dados = r.json()
    except ValueError as exc:
        raise ErroBase("Base respondeu em formato inesperado (o Apps Script tem a leitura do painel?)") from exc
    if not isinstance(dados, dict) or not dados.get("ok"):
        erro = dados.get("error") if isinstance(dados, dict) else None
        raise ErroBase(f"Base recusou: {erro or 'sem detalhe'}")
    abas = {}
    for nome in ABAS:
        a = (dados.get("abas") or {}).get(nome) or {}
        cols = [str(c).strip() for c in a.get("colunas") or []]
        abas[nome] = [dict(zip(cols, [str(x) for x in linha])) for linha in a.get("linhas") or []]
    return {"abas": abas, "lido_em": dados.get("lidoEm") or datetime.now(timezone.utc).isoformat()}


def ler_base(forcar: bool = False) -> dict:
    """Abas da Base como listas de dicionários (coluna -> texto), com lido_em e erro (última falha, se houver)."""
    with _lock:
        agora = time.monotonic()
        idade = agora - _cache["buscado"]
        fresco = _cache["abas"] is not None and idade < CACHE_TTL
        if fresco and not (forcar and idade >= ATUALIZAR_MIN):
            return dict(_cache)
        try:
            novo = _buscar()
            _cache.update(abas=novo["abas"], lido_em=novo["lido_em"], buscado=agora, erro=None)
        except ErroBase as exc:
            logger.warning("Leitura da Base falhou: %s", exc)
            if _cache["abas"] is None:
                raise
            # mantém a última leitura boa e tenta de novo na próxima chamada depois de 60 s
            _cache.update(buscado=agora, erro=str(exc))
        return dict(_cache)


def id_vaga_da_base(informado: str) -> str:
    """Devolve o ID como está escrito na aba Vagas.

    ValueError se a vaga não existe; ErroBase se não dá para conferir agora.
    """
    procurado = informado.strip().upper()

    def achar(c: dict) -> Optional[str]:
        ids = (str(r.get("ID Vaga", "")).strip() for r in c["abas"].get("Vagas", []))
        return next((i for i in ids if i.upper() == procurado), None)

    c = ler_base()
    achado = achar(c)
    if not achado:
        # vaga recém-criada na planilha: relê antes de recusar
        c = ler_base(forcar=True)
        achado = achar(c)
    if achado:
        return achado
    if c.get("erro"):
        raise ErroBase(c["erro"])
    raise ValueError(informado)


# ---------------------------------------------------------------- utilitários (iguais aos do artefato)

def norm_txt(s: Any) -> str:
    t = unicodedata.normalize("NFD", str(s or "").lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn").strip()


def nome_cons(s: Any) -> str:
    t = str(s or "").strip().replace("Fábio", "Fabio")
    return "Leandro" if t == "Leandro Reis" else t


def num(x: Any) -> Optional[float]:
    s = str(x or "").strip()
    if not s:
        return None
    if re.fullmatch(r"-?\d+(\.\d+)?", s):
        return float(s)
    t = re.sub(r"[^0-9,\-]", "", s).replace(",", ".")
    try:
        return float(t)
    except ValueError:
        return None


def numv(x: Any) -> float:
    try:
        return float(str(x or "").replace(".", "").replace(",", "."))
    except ValueError:
        return 0.0


def iso(s: Any) -> str:
    t = str(s or "").strip()
    m = re.fullmatch(r"(\d{2})/(\d{2})/(\d{4})", t)
    return f"{m.group(3)}-{m.group(2)}-{m.group(1)}" if m else t


def norm_sit(s: str) -> str:
    return "Em andamento" if s in ("Aberto", "Ativa") else s


NOMES_OCEAN = {"ocean", "ocean talent solutions"}


def eh_interna(vaga: str, empresa: str) -> bool:
    i = vaga.find(" - ")
    seg = norm_txt(vaga[:i]) if i > 0 else ""
    return seg in NOMES_OCEAN or norm_txt(empresa) in NOMES_OCEAN


def _vaga_exib(vaga: str, empresa: str) -> str:
    i = vaga.find(" - ")
    seg = vaga[:i].strip().lower() if i > 0 else ""
    emp = empresa.lower()
    tira = seg and len(vaga) > i + 3 and (seg == emp or emp.startswith(seg))
    return vaga[i + 3:].strip() if tira else vaga


# ---------------------------------------------------------------- abas

def vagas(abas: dict) -> list[dict]:
    out = []
    for r in abas.get("Vagas", []):
        g = lambda k: str(r.get(k, "")).strip()  # noqa: E731
        vid, vaga, empresa = g("ID Vaga"), g("Vaga"), g("Empresa")
        if not vid or not vaga or eh_interna(vaga, empresa):
            continue
        total = num(g("Valor líquido"))
        emitido = num(g("Já emitido (líquido)")) or 0.0
        receber = num(g("A receber (líquido)"))
        receber_base = receber is not None and g("A receber (líquido)") != ""
        if receber_base:
            liquido = receber
        else:
            liquido = None if total is None else total - emitido
        consultores = [nome_cons(r.get(c)) for c in ("Consultor 1", "Consultor 2", "Consultor 3", "Consultor 4")]
        out.append({
            "id": vid,
            "vaga": vaga,
            "vaga_exib": _vaga_exib(vaga, empresa),
            "empresa": empresa,
            "tipo": g("Tipo") or "Recrutamento",
            "prioridade": g("Prioridade"),
            "situacao": norm_sit(g("Situação")),
            "consultores": ", ".join(n for n in consultores if n and n != "(Nome)"),
            "valor_total": total,
            "valor_emitido": emitido,
            "receber_base": receber_base,
            "valor_liquido": liquido,
            "status": g("Status dos candidatos"),
            "observacoes_base": g("Observações"),
            "atualizado": g("Atualizado em"),
            "link": g("Link da planilha da vaga"),
            "conclusao": iso(g("Data de conclusão")),
            "abertura": iso(g("Data de abertura")),
        })
    return out


def cobrancas(abas: dict) -> list[dict]:
    out = []
    for i, r in enumerate(abas.get("Cobranças", [])):
        vid = str(r.get("ID Vaga", "")).strip()
        if not vid:
            continue
        out.append({
            "id": vid,
            "tipo": str(r.get("Tipo", "")).strip(),
            "valor": num(r.get("Valor líquido")) or 0.0,
            "aprovacao": iso(r.get("Data aprovação")),
            "situacao": str(r.get("Situação da cobrança", "")).strip(),
            "ord": i,
        })
    return out


def desconta_aprovadas(vs: list[dict], cs: list[dict]) -> list[dict]:
    """Só quando a Base não traz o "A receber" da vaga o painel refaz a conta com as cobranças aprovadas."""
    apr: dict[str, float] = {}
    for c in cs:
        if c["aprovacao"] or re.match(r"aprovad", c["situacao"] or "", re.I):
            apr[c["id"]] = apr.get(c["id"], 0.0) + (c["valor"] or 0.0)
    out = []
    for v in vs:
        if v["receber_base"] or v["id"] not in apr or v["valor_total"] is None:
            out.append(v)
            continue
        out.append({**v, "valor_emitido": round(apr[v["id"]], 2),
                    "valor_liquido": max(0.0, round(v["valor_total"] - apr[v["id"]], 2))})
    return out


def outplacement(abas: dict) -> list[dict]:
    out = []
    for r in abas.get("Outplacement", []):
        nome = str(r.get("Assessorado", "")).strip()
        if not nome:
            continue
        out.append({
            "nome": nome,
            "ultima": str(r.get("Última sessão", "")).strip(),
            "proxima": str(r.get("Próxima sessão", "")).strip(),
            "resumo": str(r.get("Resumo do andamento", "")).strip(),
            "atualizado": str(r.get("Atualizado em", "")).strip(),
        })
    return out


# ---------------------------------------------------------------- páginas

ATIVAS = ("Em andamento", "Kick-off", "On-hold")
RANK_PRIO = {"Alta": 0, "Média": 1, "Baixa": 2}


def portfolio(abas: dict) -> dict:
    vs = desconta_aprovadas(vagas(abas), cobrancas(abas))
    ativas = [v for v in vs if v["situacao"] in ATIVAS]
    ativas.sort(key=lambda v: (RANK_PRIO.get(v["prioridade"], 9), v["vaga"].lower()))
    em_curso = [v for v in vs if v["situacao"] in ("Em andamento", "Kick-off")]
    # Outplacement (fase 1): linhas da aba Outplacement, sem valor, previsão, prioridade, observações nem planilha
    outs = [{
        "id": "OUT:" + o["nome"],
        "chave_outplacement": o["nome"],
        "vaga": "Outplacement - " + o["nome"],
        "vaga_exib": "Outplacement - " + o["nome"],
        "empresa": "",
        "tipo": "Outplacement",
        "prioridade": "",
        "situacao": "Em andamento",
        "consultores": "",
        "valor_total": None,
        "valor_emitido": 0.0,
        "valor_liquido": None,
        "status": o["resumo"],
        "link": "",
        "abertura": "",
        "outplacement": o,
    } for o in outplacement(abas)]
    return {
        "resumo": {"ativas": len(em_curso), "valor": sum(v["valor_liquido"] or 0 for v in em_curso)},
        "vagas": ativas + outs,
    }


def faturamento(abas: dict) -> dict:
    vs = vagas(abas)
    cs = cobrancas(abas)
    rows = []
    for v in vs:
        if v["situacao"] == "Cancelado":
            continue
        conc = v["situacao"] == "Concluído"
        ps = sorted((c for c in cs if c["id"] == v["id"]), key=lambda c: c["ord"])
        base = {"id": v["id"], "vaga": v["vaga"], "vaga_exib": v["vaga_exib"], "empresa": v["empresa"],
                "consultores": v["consultores"], "conclusao": v["conclusao"], "link": v["link"],
                "aberta": not conc, "situacao": v["situacao"]}
        if conc and not ps:
            rows.append({**base, "chave": v["id"] + "|0", "ord": 0, "obs_id": v["id"], "tipo": "",
                         "valor": v["valor_total"], "aprovacao": "", "mes": (v["conclusao"] or "")[:7]})
            continue
        for i, p in enumerate(ps):
            if not conc and not re.search(r"retainer", p["tipo"], re.I):
                continue
            rows.append({**base, "chave": f"{v['id']}|{i + 1}", "ord": i + 1,
                         "obs_id": v["id"] if i == 0 else f"{v['id']}-p{i + 1}",
                         "tipo": p["tipo"], "valor": p["valor"], "aprovacao": p["aprovacao"],
                         "mes": (v["conclusao"] or p["aprovacao"] or "")[:7]})
    # mais recente primeiro; sem mês no fim
    rows.sort(key=lambda r: (r["vaga"].lower(), r["ord"]))
    rows.sort(key=lambda r: r["conclusao"] or "", reverse=True)
    rows.sort(key=lambda r: (not r["conclusao"]))
    rows.sort(key=lambda r: r["mes"] or "", reverse=True)
    rows.sort(key=lambda r: (not r["mes"]))
    conc_ids = {r["id"] for r in rows if not r["aberta"]}
    return {
        "resumo": {
            "n": len(conc_ids),
            "total": sum(r["valor"] or 0 for r in rows),
            "retainer": sum(r["valor"] or 0 for r in rows if r["aberta"]),
        },
        "linhas": rows,
    }


def _lista(s: str) -> list[str]:
    return [x.strip() for x in re.split(r"[;\n]", s or "") if x.strip()]


def spec_send(abas: dict) -> dict:
    rows = []
    for r in abas.get("Spec-send", []):
        g = lambda k: str(r.get(k, "")).strip()  # noqa: E731
        pid, nome = g("ID Pessoa"), g("Nome")
        if not re.match(r"^P\d+", pid) or not nome:
            continue
        ult = _lista(g("Últimas empresas"))[:3]
        emp = g("Empresa")
        rows.append({
            "id": pid, "nome": nome, "cargo": g("Cargo"), "empresa": emp,
            "ultimas": ult or ([emp] if emp else []), "resumo": g("Resumo"),
            "ingles": g("Inglês"), "outros": g("Outros idiomas"),
            "mobilidade": g("Mobilidade"), "mobdet": g("Detalhes da mobilidade"),
            "min": num(g("Pret. salarial (mín)")), "max": num(g("Pret. salarial (máx)")),
            "local": g("Localização"), "target": _lista(g("Empresas target")),
        })
    rows.sort(key=lambda r: norm_txt(r["nome"]))
    return {"total": len(rows), "linhas": rows}


TEAMS = {"Comercial": ["Beto", "Mariana", "Fabio", "Leandro"], "Entrega": ["Raquel", "Eliza", "Valentina", "Anna Luiza"]}
INDS = {
    "Comercial": [("Job Order", 1), ("Propostas Comerciais", 5), ("Reuniões Comerciais", 15)],
    "Entrega": [("Entrevistas", 15), ("Follow-ups", 50), ("Leads", 5)],
}
PESSOA_INDS = {"Leandro": [("Job Order", 1), ("Propostas Comerciais", 2)]}


def desempenho(abas: dict, semana: Optional[str] = None) -> dict:
    lanc = []
    for r in abas.get("Desempenho", []):
        item = {
            "semana": iso(r.get("Semana")),
            "consultor": nome_cons(r.get("Consultor")),
            "area": str(r.get("Área", "")).strip(),
            "indicador": str(r.get("Indicador", "")).strip(),
            "meta": numv(r.get("Meta")),
            "realizado": None if str(r.get("Realizado", "")).strip() == "" else numv(r.get("Realizado")),
            "conferencia": str(r.get("Conferência", "")).strip(),
            "obs": str(r.get("Observação", "")).strip(),
        }
        if item["semana"] and item["consultor"] and item["indicador"]:
            lanc.append(item)
    notas = []
    for r in abas.get("Notas_Semana", []):
        item = {
            "semana": iso(r.get("Semana")),
            "consultor": nome_cons(r.get("Consultor")),
            "prioridades": str(r.get("Prioridades da semana", "")).strip(),
            "resultados": str(r.get("Resultados da semana", "")).strip(),
            "desenvolvimento": str(r.get("Pontos de desenvolvimento", "")).strip(),
        }
        if item["semana"] and item["consultor"]:
            notas.append(item)
    semanas = sorted({x["semana"] for x in lanc} | {x["semana"] for x in notas}, reverse=True)
    if not semana or semana not in semanas:
        semana = semanas[0] if semanas else ""
    week = [x for x in lanc if x["semana"] == semana]
    notas_sem = [x for x in notas if x["semana"] == semana]

    people: dict[str, str] = {}
    for area, nomes in TEAMS.items():
        for n in nomes:
            people[n] = area
    for x in week:
        people.setdefault(x["consultor"], x["area"] or "Comercial")
    for x in notas_sem:
        people.setdefault(x["consultor"], "Comercial")

    cards = []
    for nome in sorted(people, key=norm_txt):
        area = people[nome]
        mine = [x for x in week if x["consultor"] == nome]
        cfg = PESSOA_INDS.get(nome) or INDS.get(area) or INDS["Comercial"]
        inds = []
        for ind, meta in cfg:
            f = next((x for x in mine if x["indicador"] == ind), None)
            inds.append({"indicador": ind, "meta": meta if nome in PESSOA_INDS else (f["meta"] if f else meta),
                         "realizado": f["realizado"] if f else None,
                         "conferencia": f["conferencia"] if f else "", "obs": f["obs"] if f else ""})
        if nome not in PESSOA_INDS:
            for x in mine:
                if not any(i["indicador"] == x["indicador"] for i in inds):
                    inds.append({k: x[k] for k in ("indicador", "meta", "realizado", "conferencia", "obs")})
        nt = next((x for x in notas_sem if x["consultor"] == nome), {})
        cards.append({"consultor": nome, "area": area, "indicadores": inds,
                      "prioridades": nt.get("prioridades", ""), "resultados": nt.get("resultados", ""),
                      "desenvolvimento": nt.get("desenvolvimento", "")})
    return {"semana": semana, "semanas": semanas, "cards": cards, "tem_lancamentos": bool(week or notas_sem)}


# ---------------------------------------------------------------- dados só do painel (obs, pri, prev, fat, ord)

COLECOES = {"obs", "pri", "prev", "fat", "ord"}
RE_CHAVE = re.compile(r"^(V\d+(-p\d+)?|portfolio)$")


def docs_painel(db: Session) -> dict:
    out: dict[str, dict] = {c: {} for c in COLECOES}
    for d in db.query(EquipePainelDoc).all():
        out.setdefault(d.colecao, {})[d.chave] = d.dados
    return out


def validar_doc(colecao: str, chave: str, dados: dict) -> dict:
    if colecao not in COLECOES:
        raise ValueError("Coleção inválida")
    if colecao == "ord":
        if chave != "portfolio":
            raise ValueError("A ordem só existe para o documento portfolio")
        ids = dados.get("ids")
        if not isinstance(ids, list) or not all(isinstance(x, str) and len(x) <= 40 for x in ids):
            raise ValueError("Lista de IDs inválida")
        return {"ids": ids[:2000]}
    if not RE_CHAVE.match(chave) or chave == "portfolio":
        raise ValueError("Use o ID da vaga da Base (ex.: V0020)")
    if colecao == "obs":
        t = dados.get("text")
        if not isinstance(t, str) or len(t) > 5000:
            raise ValueError("Observação inválida")
        return {"text": t}
    if colecao == "pri":
        p = dados.get("p") or ""
        p = "Alta" if p == "Crítica" else p
        if p not in ("", "Alta", "Média", "Baixa"):
            raise ValueError("Prioridade inválida")
        return {"p": p}
    if colecao == "prev":
        m = dados.get("mes") or ""
        if m and not re.fullmatch(r"20\d{2}-(0[1-9]|1[0-2])", m):
            raise ValueError("Mês inválido (AAAA-MM)")
        return {"mes": m}
    # fat
    em, pg = dados.get("em") or "", dados.get("pg") or ""
    for d in (em, pg):
        if d and not re.fullmatch(r"20\d{2}-\d{2}-\d{2}", d):
            raise ValueError("Data inválida (AAAA-MM-DD)")
    return {"em": em, "pg": pg}


def gravar_doc(db: Session, colecao: str, chave: str, dados: dict, por: str) -> dict:
    limpo = validar_doc(colecao, chave, dados)
    agora = datetime.utcnow().replace(microsecond=0)
    doc = db.query(EquipePainelDoc).filter_by(colecao=colecao, chave=chave).first()
    if doc:
        doc.dados = limpo
        doc.atualizado_em = agora
        doc.atualizado_por = por
    else:
        db.add(EquipePainelDoc(colecao=colecao, chave=chave, dados=limpo, atualizado_em=agora, atualizado_por=por))
    db.commit()
    return {"colecao": colecao, "chave": chave, "dados": limpo, "at": agora.isoformat(), "by": por}
