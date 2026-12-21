from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File, Response
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import and_, extract
from sqlalchemy.exc import IntegrityError
from typing import List, Set, Optional, Literal, Tuple
from datetime import date, datetime
import io
from app.database import get_db
from app.models import NF, Bonus, StatusNF, TipoFechamento
from app.schemas import NFCreate, NFResponse, NFUpdate
from app.api.routes.auth import get_current_user, require_admin
from app.services.audit import registrar_auditoria
from app.services import base_dados, excel_io
from app.services.maggo_stub import listar_contas_receber, MaggoStubError
from app.services import nf_duplicidade as dup
from app.services.caixas import codigo_padrao, codigo_slot1, exigir_conta_corrente, mapa_rotulos
from app.services.nf_valores import calcular_imposto_liquido
from app.services import anexo_nf
from app.services.comissoes_sync import sincronizar
from app.services.bonus_sync import sincronizar_bonus

router = APIRouter()

_MSG_EXCLUSAO_DESABILITADA = "Exclusão desabilitada — Contas a Receber são geridas pela fonte Maggo"
_MSG_NF_EXIGE_EMISSAO = "Data de emissão é obrigatória quando o número da NF é informado"
_MSG_DATA_PAGAMENTO = "Informe a data de pagamento para marcar como recebido."

_ROTULO_STATUS = {
    StatusNF.PENDENTE: "Pendente",
    StatusNF.VENCIDA: "Vencida",
    StatusNF.PAGA: "Recebida",
    StatusNF.CANCELADA: "Cancelada",
}
_ROTULO_CANCELAMENTO_IGNORADO = {
    "recebida_no_ocean": "Recebida no Ocean, cancelada na planilha",
    "reativada_no_ocean": "Reativada no Ocean, cancelada na planilha",
}


def _parse_tipo_maggo(tipo: str | None, tipo_ab: str | None) -> TipoFechamento | None:
    """Converte payload Maggo (semântica antiga) para o enum oficial. None = tipo desconhecido."""
    t = (tipo or "").strip().lower()
    ab = (tipo_ab or "").strip().lower() or None
    if t == "retainer":
        if ab == "fechamento":
            return TipoFechamento.SUCESSO
        return TipoFechamento.RETAINER
    if t == "sucesso":
        return TipoFechamento.PARCELAMENTO
    if t == "parcelamento":
        return TipoFechamento.PARCELAMENTO
    return None


def _parse_tipo_create(tipo: str, tipo_ab: str | None = None) -> TipoFechamento:
    """Create/update manual: só valores oficiais (retainer | sucesso | parcelamento)."""
    t = (tipo or "").strip().lower()
    if t == "parcela":
        t = "parcelamento"
    mapping = {
        "retainer": TipoFechamento.RETAINER,
        "sucesso": TipoFechamento.SUCESSO,
        "parcelamento": TipoFechamento.PARCELAMENTO,
    }
    if t not in mapping:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="tipo deve ser retainer, sucesso ou parcelamento",
        )
    return mapping[t]


def _calcular_status_nf(data_vencimento: date | None, data_pagamento) -> StatusNF:
    """Paga se tem data_pagamento; vencida só com vencimento passado; senão pendente (incl. sem vencimento)."""
    if data_pagamento:
        return StatusNF.PAGA
    if data_vencimento and data_vencimento < date.today():
        return StatusNF.VENCIDA
    return StatusNF.PENDENTE


def _filtrar_periodo(query, mes: int | None, ano: int | None):
    """Filtro mês/ano pela data de fechamento (data_ent_pgto) — alinhado à competência do Dashboard."""
    ref = NF.data_ent_pgto
    if mes and ano:
        inicio = date(ano, mes, 1)
        fim = date(ano + 1, 1, 1) if mes == 12 else date(ano, mes + 1, 1)
        return query.filter(and_(ref.isnot(None), ref >= inicio, ref < fim))
    if ano:
        return query.filter(and_(ref.isnot(None), extract("year", ref) == ano))
    return query


def _nfs_visiveis(query):
    return query.filter(NF.excluida_em.is_(None))


def _exigir_nf_visivel(db_nf: NF | None) -> NF:
    if not db_nf or db_nf.excluida_em is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="NF não encontrada")
    return db_nf


def _exigir_emissao_se_numero(numero, data_emissao) -> None:
    if numero and not data_emissao:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=_MSG_NF_EXIGE_EMISSAO,
        )


def _conferir_id_vaga(id_vaga: str) -> str:
    """O ID precisa existir na aba Vagas da Base de Dados, a mesma do Painel do Consultor."""
    try:
        return base_dados.id_vaga_da_base(id_vaga)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"O ID {id_vaga} não existe na aba Vagas da Base de Dados.",
        )
    except base_dados.ErroBase:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Não foi possível conferir o ID na Base de Dados agora. Tente de novo ou salve sem o ID.",
        )


def _resolver_caixa(db: Session, caixa_pedido: str | None) -> str:
    if caixa_pedido:
        return exigir_conta_corrente(db, caixa_pedido)
    return codigo_slot1(db)


def _valores_fiscais_create(nf: NFCreate) -> tuple[float, float, float | None]:
    return calcular_imposto_liquido(nf.valor_bruto, nf.aliquota_imposto)


def _aplicar_recalculo_fiscal(db_nf: NF, aliquota: float | None | object = ...) -> None:
    """Recalcula imposto/líquido a partir de bruto e alíquota do registro."""
    aliq = db_nf.aliquota_imposto if aliquota is ... else aliquota
    imposto, liquido, aliq_gravada = calcular_imposto_liquido(db_nf.valor_bruto, aliq)
    db_nf.valor_imposto = imposto
    db_nf.valor_liquido = liquido
    db_nf.aliquota_imposto = aliq_gravada


def _sync_maggo_stub(db: Session) -> Tuple[Set[str], List[str]]:
    """Merge stub Maggo → nfs por maggo_id.

    - maggo_id inédito → cria registro (origem Maggo), salvo conflito de número com Manual
    - maggo_id já existente Maggo → no-op nos campos Maggo; não ressuscita
    - colisão com origem manual (mesmo maggo_id ou mesmo número) → registra e ignora

    Preserva grupo Ocean. Retorna (ids no stub, maggo_ids ignorados por colisão de origem).
    """
    from app.services.maggo_stub import stub_vazio_ativo

    if stub_vazio_ativo(db):
        return set(), []

    itens = listar_contas_receber(forcar_vazio=False)
    ids: Set[str] = set()
    colisoes: List[str] = []
    for item in itens:
        maggo_id = (item.get("maggo_id") or "").strip()
        if not maggo_id:
            continue
        ids.add(maggo_id)
        tipo_enum = _parse_tipo_maggo(item.get("tipo"), item.get("tipo_abertura_fechamento"))
        if tipo_enum is None:
            continue
        # Visível ou excluída: não atualiza campos Maggo nem limpa excluida_em
        db_nf = db.query(NF).filter(NF.maggo_id == maggo_id).first()
        if db_nf:
            if dup.origem_de(db_nf) == "manual":
                colisoes.append(maggo_id)
            continue
        numero_item = dup.normalizar_numero(item.get("numero")) or None
        if numero_item:
            outra = dup.buscar_por_numero(db, numero_item)
            if outra:
                # Mesmo número já cadastrado (Manual ou outro Maggo) — não criar segundo registro
                colisoes.append(maggo_id)
                continue
        db_nf = NF(
            maggo_id=maggo_id,
            numero=numero_item,
            razao_social=item["razao_social"],
            posicao=item.get("posicao"),
            candidato=item.get("candidato"),
            valor_bruto=item["valor_bruto"],
            valor_imposto=item.get("valor_imposto"),
            valor_liquido=item["valor_liquido"],
            data_ent_pgto=item.get("data_ent_pgto"),
            data_emissao=None,
            data_vencimento=None,
            tipo=tipo_enum,
            tipo_abertura_fechamento=None,
            status=StatusNF.PENDENTE,
            arquivada=False,
            origem="maggo",
        )
        db.add(db_nf)
    db.commit()
    return ids, colisoes


def _aplicar_campos_arquivo(db_nf: NF, r: dict) -> str | None:
    """Atualiza campos de negócio do arquivo; preserva enriquecimento Ocean.

    Retorna o motivo quando o cancelamento vindo da planilha é ignorado
    (recebida_no_ocean | reativada_no_ocean); nesse caso a conta não é alterada.
    """
    if r.get("cancelada"):
        if db_nf.status == StatusNF.CANCELADA:
            return None
        if db_nf.status == StatusNF.PAGA:
            return "recebida_no_ocean"
        if db_nf.situacao_definida_ocean:
            return "reativada_no_ocean"
        db_nf.status = StatusNF.CANCELADA
        return None
    db_nf.razao_social = r["razao_social"]
    db_nf.posicao = r.get("posicao")
    db_nf.valor_bruto = r["valor_bruto"]
    db_nf.valor_liquido = r["valor_liquido"]
    if r.get("data_emissao"):
        db_nf.data_emissao = r["data_emissao"]
    if r.get("data_vencimento"):
        db_nf.data_vencimento = r["data_vencimento"]
    # Não sobrescreve data_pagamento / caixa / colaboradores / arquivada (Ocean)
    if db_nf.situacao_definida_ocean and db_nf.status == StatusNF.CANCELADA:
        return None
    db_nf.status = _calcular_status_nf(db_nf.data_vencimento, db_nf.data_pagamento)
    return None


@router.get("/", response_model=List[NFResponse])
def listar_nfs(
    response: Response,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=1000),
    mes: int = Query(None, ge=1, le=12),
    ano: int = Query(None),
    status_filtro: str = Query(None),
    incluir_arquivadas: bool = Query(False),
    fornecedor_id: int = Query(None),
    db: Session = Depends(get_db),
    current_user: str = Depends(get_current_user)
):
    """Listar Contas a Receber (sync Maggo + registros locais).

    `fornecedor_id` mantém só NFs com comissão ou bônus desse fornecedor.
    """
    colisoes: List[str] = []
    try:
        _, colisoes = _sync_maggo_stub(db)
    except MaggoStubError:
        response.headers["X-Ocean-Maggo-Status"] = "unavailable"
    except Exception:
        response.headers["X-Ocean-Maggo-Status"] = "unavailable"

    if colisoes:
        response.headers["X-Ocean-Maggo-Ignorados"] = ",".join(colisoes)

    query = _nfs_visiveis(db.query(NF))

    if not incluir_arquivadas:
        query = query.filter(NF.arquivada == False)

    query = _filtrar_periodo(query, mes, ano)

    if status_filtro:
        query = query.filter(NF.status == status_filtro)

    if fornecedor_id:
        nfs_do_fornecedor = db.query(Bonus.nf_id).filter(
            Bonus.colaborador_id == fornecedor_id,
            Bonus.nf_id.isnot(None),
        )
        query = query.filter(NF.id.in_(nfs_do_fornecedor))

    nfs = query.offset(skip).limit(limit).all()

    return nfs


@router.delete("/todas", status_code=status.HTTP_403_FORBIDDEN)
def deletar_todas_nfs(
    mes: int = Query(None, ge=1, le=12),
    ano: int = Query(None),
    db: Session = Depends(get_db),
    current_user: str = Depends(require_admin),
):
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=_MSG_EXCLUSAO_DESABILITADA)


@router.post("/importar-xlsx")
def importar_nfs_xlsx(
    file: UploadFile = File(...),
    on_conflict: Optional[Literal["reject", "update"]] = Query(None),
    db: Session = Depends(get_db),
    current_user: str = Depends(require_admin),
):
    """Importa NFs do XLSX (origem=manual). Duplicatas no arquivo: primeira vale.

    Conflitos com NF Manual: exige on_conflict=reject|update.
    Conflitos com NF Maggo: sempre rejeitados (conflito_origem), sem on_conflict.
    """
    conteudo = file.file.read()
    try:
        registros = excel_io.parse_nfs_xlsx(conteudo)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Separar duplicatas internas (manter primeira ocorrência)
    elegiveis = []
    erros: list[dict] = []
    for r in registros:
        numero = dup.normalizar_numero(r.get("numero"))
        r["numero"] = numero
        if r.get("duplicado_arquivo"):
            erros.append({
                "linha": r.get("_linha"),
                "numero": numero,
                "motivo": "duplicado_arquivo",
            })
            continue
        elegiveis.append(r)

    # 422 somente para conflitos na mesma origem (Manual)
    conflitos_manual = []
    for r in elegiveis:
        if not r["numero"]:
            continue
        existente = dup.buscar_por_numero(db, r["numero"])
        if existente and dup.origem_de(existente) == "manual":
            conflitos_manual.append({
                "linha": r.get("_linha"),
                "numero": r["numero"],
                "nf_id": existente.id,
                "origem_existente": "manual",
            })

    if conflitos_manual and on_conflict is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": dup.CODE_IMPORT_ON_CONFLICT,
                "message": (
                    "Há números já cadastrados na origem Manual. "
                    "Informe on_conflict=reject ou on_conflict=update."
                ),
                "conflitos": conflitos_manual,
            },
        )

    ok = 0
    atualizados = 0
    cancelamentos_ignorados: list[dict] = []

    for r in elegiveis:
        numero = r["numero"]
        existente = dup.buscar_por_numero(db, numero) if numero else None

        if existente:
            orig = dup.origem_de(existente)
            if orig == "maggo":
                erros.append({
                    "linha": r.get("_linha"),
                    "numero": numero,
                    "motivo": "conflito_origem",
                    "origem_existente": "maggo",
                    "nf_id": existente.id,
                })
                continue
            # mesma origem Manual
            if on_conflict == "reject":
                erros.append({
                    "linha": r.get("_linha"),
                    "numero": numero,
                    "motivo": "duplicado_cadastro",
                })
                continue
            if on_conflict == "update":
                try:
                    db.begin_nested()
                    motivo_ignorado = _aplicar_campos_arquivo(existente, r)
                    if motivo_ignorado:
                        cancelamentos_ignorados.append({
                            "linha": r.get("_linha"),
                            "numero": numero,
                            "nf_id": existente.id,
                            "motivo": motivo_ignorado,
                        })
                        registrar_auditoria(
                            db, current_user, "editar", "NF", existente.id,
                            f"Import ignorou cancelamento da NF {numero}: {_ROTULO_CANCELAMENTO_IGNORADO[motivo_ignorado]}",
                        )
                        db.flush()
                        continue
                    registrar_auditoria(
                        db, current_user, "editar", "NF", existente.id,
                        f"Import atualizou NF {numero}",
                    )
                    db.flush()
                    atualizados += 1
                except Exception as e:
                    db.rollback()
                    erros.append({
                        "linha": r.get("_linha"),
                        "numero": numero,
                        "motivo": str(e),
                    })
                continue

        # Novo registro Manual
        try:
            db.begin_nested()
            tipo_enum = TipoFechamento.PARCELAMENTO
            if r.get("cancelada"):
                status_nf = StatusNF.CANCELADA
            else:
                status_nf = _calcular_status_nf(r.get("data_vencimento") or date.today(), r.get("data_pagamento"))
            nova = NF(
                numero=numero or None,
                razao_social=r["razao_social"],
                posicao=r.get("posicao"),
                valor_bruto=r["valor_bruto"],
                valor_liquido=r["valor_liquido"],
                data_emissao=r.get("data_emissao") or date.today(),
                data_vencimento=r.get("data_vencimento") or date.today(),
                data_pagamento=None if r.get("cancelada") else r.get("data_pagamento"),
                tipo=tipo_enum,
                tipo_abertura_fechamento=None,
                status=status_nf,
                arquivada=False,
                origem="manual",
            )
            db.add(nova)
            db.flush()
            registrar_auditoria(db, current_user, "criar", "NF", nova.id, f"Importado: NF {numero}")
            ok += 1
        except IntegrityError:
            db.rollback()
            existente = dup.buscar_por_numero(db, numero) if numero else None
            if existente and dup.origem_de(existente) == "maggo":
                motivo = "conflito_origem"
            elif existente:
                motivo = "duplicado_cadastro"
            else:
                motivo = "erro_unicidade"
            err: dict = {
                "linha": r.get("_linha"),
                "numero": numero,
                "motivo": motivo,
            }
            if existente:
                err["nf_id"] = existente.id
                err["origem_existente"] = dup.origem_de(existente)
            erros.append(err)
        except Exception as e:
            db.rollback()
            erros.append({
                "linha": r.get("_linha"),
                "numero": numero,
                "motivo": str(e),
            })

    db.commit()
    return {
        "ok": ok,
        "atualizados": atualizados,
        "erros": erros,
        "cancelamentos_ignorados": cancelamentos_ignorados,
    }


@router.get("/exportar-xlsx")
def exportar_nfs_xlsx(
    mes: int = Query(None, ge=1, le=12),
    ano: int = Query(None),
    db: Session = Depends(get_db),
    current_user: str = Depends(get_current_user),
):
    """Exporta as NFs do banco preenchendo o template oficial (aba 'Entradas')."""
    query = _nfs_visiveis(db.query(NF))
    query = _filtrar_periodo(query, mes, ano)

    nfs = query.order_by(NF.data_emissao.nulls_last()).all()

    rotulos = mapa_rotulos(db)
    dados = []
    for nf in nfs:
        dados.append({
            "numero": nf.numero,
            "razao_social": nf.razao_social,
            "posicao": nf.posicao,
            "valor_bruto": nf.valor_bruto,
            "valor_imposto": nf.valor_imposto,
            "valor_liquido": nf.valor_liquido,
            "data_ent_pgto": nf.data_ent_pgto,
            "id_vaga": nf.id_vaga,
            "observacoes": nf.observacoes,
            "data_emissao": nf.data_emissao,
            "data_vencimento": nf.data_vencimento,
            "data_pagamento": nf.data_pagamento,
            "lead_nome": nf.colaborador_lead.nome if nf.colaborador_lead else None,
            "conducao_nome": nf.colaborador_conducao.nome if nf.colaborador_conducao else None,
            "placement_nome": nf.colaborador_placement.nome if nf.colaborador_placement else None,
            "caixa": nf.caixa,
            "caixa_rotulo": rotulos.get(nf.caixa) if nf.caixa else "",
            "origem": nf.origem or "maggo",
        })

    conteudo = excel_io.preencher_template_nfs(dados)

    return StreamingResponse(
        io.BytesIO(conteudo),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=nfs_ocean.xlsx"},
    )

@router.get("/resumo/total")
def resumo_nfs(
    mes: int = Query(None, ge=1, le=12),
    ano: int = Query(None),
    db: Session = Depends(get_db),
    current_user: str = Depends(get_current_user)
):
    """
    Retorna resumo de Contas a Receber (Maggo sync + locais).
    Opcional: filtrar por mês e ano.
    """
    try:
        _sync_maggo_stub(db)
    except MaggoStubError as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(e) or "Fonte Maggo indisponível",
        ) from e
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Falha ao consultar fonte Maggo: {e}",
        ) from e
    query = _nfs_visiveis(db.query(NF))
    query = _filtrar_periodo(query, mes, ano)

    nfs_pagas = query.filter(NF.status == StatusNF.PAGA).all()
    nfs_pendentes = query.filter(NF.status == StatusNF.PENDENTE).all()
    nfs_vencidas = query.filter(NF.status == StatusNF.VENCIDA).all()
    
    return {
        "total_bruto_pago": sum(nf.valor_bruto for nf in nfs_pagas),
        "total_liquido_pago": sum(nf.valor_liquido for nf in nfs_pagas),
        "qtd_pagas": len(nfs_pagas),
        "total_bruto_pendente": sum(nf.valor_bruto for nf in nfs_pendentes),
        "total_liquido_pendente": sum(nf.valor_liquido for nf in nfs_pendentes),
        "qtd_pendentes": len(nfs_pendentes),
        "total_bruto_vencido": sum(nf.valor_bruto for nf in nfs_vencidas),
        "total_liquido_vencido": sum(nf.valor_liquido for nf in nfs_vencidas),
        "qtd_vencidas": len(nfs_vencidas),
    }

@router.get("/{nf_id}", response_model=NFResponse)
def obter_nf(
    nf_id: int,
    db: Session = Depends(get_db),
    current_user: str = Depends(get_current_user)
):
    """Obter uma NF específica"""
    nf = _exigir_nf_visivel(db.query(NF).filter(NF.id == nf_id).first())
    return nf


def _limpar_anexo_disco(db_nf: NF) -> None:
    anexo_nf.remover_arquivo(db_nf.anexo_path)
    db_nf.anexo_path = None
    db_nf.anexo_nome = None


@router.post("/{nf_id}/anexo", status_code=status.HTTP_201_CREATED)
async def upload_anexo_nf(
    nf_id: int,
    arquivo: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: str = Depends(require_admin),
):
    db_nf = _exigir_nf_visivel(db.query(NF).filter(NF.id == nf_id).first())
    conteudo = await arquivo.read()
    caminho = anexo_nf.gravar("anexo_nf", nf_id, arquivo.filename, conteudo, db_nf.anexo_path)
    db_nf.anexo_path = caminho
    db_nf.anexo_nome = arquivo.filename
    registrar_auditoria(db, current_user, "editar", "NF", nf_id, f"NF anexada: {arquivo.filename}")
    db.commit()
    return {"anexo_nome": arquivo.filename}


@router.get("/{nf_id}/anexo")
def download_anexo_nf(
    nf_id: int,
    db: Session = Depends(get_db),
    current_user: str = Depends(get_current_user),
):
    db_nf = _exigir_nf_visivel(db.query(NF).filter(NF.id == nf_id).first())
    if not db_nf.anexo_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Anexo não encontrado")
    if anexo_nf.arquivo_perdido(db_nf.anexo_path):
        _limpar_anexo_disco(db_nf)
        db.commit()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=anexo_nf.MSG_ARQUIVO_PERDIDO)
    return anexo_nf.resposta_inline(db_nf.anexo_path, db_nf.anexo_nome, "nota-fiscal")


@router.delete("/{nf_id}/anexo", status_code=status.HTTP_204_NO_CONTENT)
def remover_anexo_nf(
    nf_id: int,
    db: Session = Depends(get_db),
    current_user: str = Depends(require_admin),
):
    db_nf = _exigir_nf_visivel(db.query(NF).filter(NF.id == nf_id).first())
    _limpar_anexo_disco(db_nf)
    db.commit()
    return None


@router.post("/", response_model=NFResponse, status_code=status.HTTP_201_CREATED)
def criar_nf(
    nf: NFCreate,
    db: Session = Depends(get_db),
    current_user: str = Depends(require_admin),
):
    """Criar conta a receber manualmente (origem=manual; NF e datas Ocean opcionais)."""
    numero = dup.garantir_numero_livre(db, nf.numero, origem_operacao="manual")
    _exigir_emissao_se_numero(numero, nf.data_emissao)
    tipo_enum = _parse_tipo_create(nf.tipo)
    id_vaga = _conferir_id_vaga(nf.id_vaga) if nf.id_vaga else None

    criar_cancelada = nf.situacao == "cancelada"
    # Conta cancelada não carrega recebimento
    data_pag = None if criar_cancelada else nf.data_pagamento
    caixa = _resolver_caixa(db, nf.caixa)

    valor_imposto, valor_liquido, aliquota_gravada = _valores_fiscais_create(nf)

    status_nf = StatusNF.CANCELADA if criar_cancelada else _calcular_status_nf(nf.data_vencimento, data_pag)

    db_nf = NF(
        maggo_id=None,
        numero=numero,
        razao_social=nf.razao_social,
        posicao=nf.posicao,
        candidato=nf.candidato,
        valor_bruto=nf.valor_bruto,
        valor_imposto=valor_imposto,
        aliquota_imposto=aliquota_gravada,
        valor_liquido=valor_liquido,
        data_ent_pgto=nf.data_ent_pgto,
        id_vaga=id_vaga,
        observacoes=nf.observacoes,
        data_emissao=nf.data_emissao,
        data_vencimento=nf.data_vencimento,
        data_pagamento=data_pag,
        tipo=tipo_enum,
        tipo_abertura_fechamento=None,
        status=status_nf,
        caixa=caixa,
        colaborador_lead_id=None,
        colaborador_conducao_id=None,
        colaborador_placement_id=None,
        arquivada=False,
        origem="manual",
        situacao_definida_ocean=criar_cancelada,
    )
    try:
        db.add(db_nf)
        db.flush()
        sincronizar(db, db_nf, nf.comissoes, current_user)
        sincronizar_bonus(db, db_nf, nf.bonus, current_user)
        registrar_auditoria(db, current_user, "criar", "NF", db_nf.id, f"NF {numero or '(sem número)'} criada (manual)")
        db.commit()
        db.refresh(db_nf)
    except IntegrityError as e:
        dup.raise_se_integrity_numero(db, e, numero, origem_operacao="manual")
    return db_nf

@router.put("/{nf_id}", response_model=NFResponse)
def atualizar_nf(
    nf_id: int,
    nf_update: NFUpdate,
    db: Session = Depends(get_db),
    current_user: str = Depends(require_admin),
):
    """Atualizar conta a receber (grupos Maggo e Ocean).

    Imposto/líquido são derivados no servidor (não autoritativos no body).
    Não cria nem altera movimentos de Fluxo de Caixa por mudança de valor.
    origem e maggo_id são imutáveis.
    """
    db_nf = _exigir_nf_visivel(db.query(NF).filter(NF.id == nf_id).first())

    pagamento_antes = db_nf.data_pagamento
    status_antes = db_nf.status
    # model_dump transforma ComissaoLinhaInput em dict; sincronizar espera o modelo
    comissoes_payload = (
        nf_update.comissoes if "comissoes" in nf_update.model_fields_set else None
    )
    bonus_payload = (
        nf_update.bonus if "bonus" in nf_update.model_fields_set else None
    )
    dados_atualizacao = nf_update.model_dump(
        exclude_unset=True, exclude={"comissoes", "bonus", "situacao"}
    )
    caixa_pedido = dados_atualizacao.pop("caixa", None)

    situacao = nf_update.situacao
    estava_cancelada = status_antes == StatusNF.CANCELADA
    reativando = estava_cancelada and situacao in ("pendente", "recebida")
    cancelando = situacao == "cancelada" and not estava_cancelada

    if cancelando and status_antes == StatusNF.PAGA:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "NF_CANCELAR_RECEBIDA",
                "message": "Volte a conta para Pendente e salve antes de cancelar.",
            },
        )
    if cancelando:
        # Conta cancelada não carrega recebimento
        dados_atualizacao.pop("data_pagamento", None)
        caixa_pedido = None
    if (
        estava_cancelada
        and not reativando
        and dados_atualizacao.get("data_pagamento") is not None
        and dados_atualizacao["data_pagamento"] != pagamento_antes
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "NF_CANCELADA_PAGAMENTO",
                "message": "Conta cancelada: reative-a (Pendente ou Recebida) antes de registrar pagamento.",
            },
        )
    if estava_cancelada and not reativando:
        dados_atualizacao.pop("data_pagamento", None)
    if reativando and situacao == "pendente":
        dados_atualizacao["data_pagamento"] = None
    if reativando and situacao == "recebida":
        pagamento_final = dados_atualizacao.get("data_pagamento", pagamento_antes)
        if pagamento_final is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=_MSG_DATA_PAGAMENTO,
            )
    # Cliente pode enviar imposto/líquido; fonte de verdade é bruto + alíquota
    dados_atualizacao.pop("valor_imposto", None)
    dados_atualizacao.pop("valor_liquido", None)

    if "numero" in dados_atualizacao:
        dados_atualizacao["numero"] = dup.garantir_numero_livre(
            db,
            dados_atualizacao.get("numero"),
            origem_operacao=dup.origem_de(db_nf),
            excluir_id=db_nf.id,
        )

    # Só confere quando o ID muda: a Base fora do ar não pode travar o resto da edição
    novo_id = dados_atualizacao.get("id_vaga")
    if novo_id and novo_id.upper() != (db_nf.id_vaga or "").upper():
        dados_atualizacao["id_vaga"] = _conferir_id_vaga(novo_id)
    elif novo_id:
        dados_atualizacao["id_vaga"] = db_nf.id_vaga

    if "tipo" in dados_atualizacao:
        dados_atualizacao["tipo"] = _parse_tipo_create(dados_atualizacao["tipo"])
        dados_atualizacao["tipo_abertura_fechamento"] = None

    recalcular_fiscal = "valor_bruto" in dados_atualizacao or "aliquota_imposto" in dados_atualizacao

    for campo, valor in dados_atualizacao.items():
        if campo in ("origem", "maggo_id"):
            continue
        setattr(db_nf, campo, valor)

    if recalcular_fiscal:
        _aplicar_recalculo_fiscal(db_nf)

    try:
        _exigir_emissao_se_numero(db_nf.numero, db_nf.data_emissao)
    except HTTPException:
        db.rollback()
        raise

    if cancelando:
        db_nf.status = StatusNF.CANCELADA
    elif estava_cancelada and not reativando:
        pass  # cancelamento só é desfeito por situacao=pendente|recebida
    elif reativando or "data_pagamento" in dados_atualizacao or "data_vencimento" in dados_atualizacao:
        db_nf.status = _calcular_status_nf(db_nf.data_vencimento, db_nf.data_pagamento)

    mudanca_situacao = ""
    if (cancelando or reativando) and db_nf.status != status_antes:
        db_nf.situacao_definida_ocean = True
        mudanca_situacao = (
            f" — Situação: {_ROTULO_STATUS[status_antes]} → {_ROTULO_STATUS[db_nf.status]}"
        )

    if pagamento_antes is None and db_nf.data_pagamento is not None:
        db_nf.caixa = (
            exigir_conta_corrente(db, caixa_pedido)
            if caixa_pedido
            else (db_nf.caixa or codigo_padrao(db))
        )
    elif db_nf.data_pagamento is None:
        if caixa_pedido is not None:
            db_nf.caixa = exigir_conta_corrente(db, caixa_pedido)
    elif caixa_pedido is not None:
        db_nf.caixa = exigir_conta_corrente(db, caixa_pedido)

    try:
        sincronizar(db, db_nf, comissoes_payload, current_user)
        sincronizar_bonus(db, db_nf, bonus_payload, current_user)
        registrar_auditoria(db, current_user, "editar", "NF", db_nf.id, f"NF {db_nf.numero or '(sem número)'} — campos: {', '.join(dados_atualizacao.keys())}{mudanca_situacao}")
        db.commit()
        db.refresh(db_nf)
    except IntegrityError as e:
        dup.raise_se_integrity_numero(db, e, db_nf.numero, origem_operacao=dup.origem_de(db_nf))

    return db_nf

@router.delete("/{nf_id}", status_code=status.HTTP_204_NO_CONTENT)
def deletar_nf(
    nf_id: int,
    db: Session = Depends(get_db),
    current_user: str = Depends(require_admin),
):
    """Exclusão operacional (soft delete). Maggo não recria o mesmo maggo_id."""
    db_nf = _exigir_nf_visivel(db.query(NF).filter(NF.id == nf_id).first())
    db_nf.excluida_em = datetime.utcnow()
    registrar_auditoria(
        db, current_user, "deletar", "NF", db_nf.id,
        f"NF {db_nf.numero or '(sem número)'} excluída",
    )
    db.commit()
    return None
