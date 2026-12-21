from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
import asyncio
import logging
import uvicorn
from app.config import settings
from app.database import engine, Base, SessionLocal
from app.api.routes import (
    auth, colaboradores, nfs, contas, bonus, ferias, dh, relatorios,
    auditoria, metas, documentos, alertas, configuracoes
)
from app.api.routes import saldos, impostos, historico, fluxo_movimentos, patrimonio
from app.api.routes import arquivos_nfs, contas_correntes
from app.api.routes.auth import require_erp
from app.api.routes import proposal_auth, proposal_perfil, proposal_propostas, public_propostas
from app.api.routes import (
    proposal_acessos,
    proposal_equipe,
    proposal_equipe_base,
    proposal_modelos,
    proposal_vagas,
    public_contato,
    public_vagas,
)
from app.api.routes import mcp_erp_oauth, mcp_erp_servidor, mcp_oauth, mcp_servidor
from app.models import (
    CK_PROPOSTAS_CAMPOS_MODELO, CK_PROPOSTAS_DATA_VALIDADE, CK_PROPOSTAS_ESCOPO, CK_PROPOSTAS_IDIOMA,
    CK_PROPOSTAS_MOEDA,
)

# Criar tabelas
Base.metadata.create_all(bind=engine)

# Migrações inline — adiciona colunas/valores sem recriar tabelas
_VAGAS_INICIAIS_102 = [
    {
        "titulo": "CFO",
        "area": "financas",
        "nivel": "c-level",
        "localidade": "São Paulo / SP",
        "resumo": "Indústria de bens de consumo, controle de planejamento e M&A.",
        "requisitos": "Experiência como CFO ou diretor financeiro\nVivência em planejamento financeiro e M&A",
    },
    {
        "titulo": "VP de Engenharia",
        "area": "tecnologia",
        "nivel": "vp",
        "localidade": "Remoto · Brasil",
        "resumo": "Scale-up SaaS B2B, liderança de 4 squads e cultura técnica.",
        "requisitos": "Liderança de múltiplos squads de engenharia\nExperiência em SaaS B2B",
    },
    {
        "titulo": "Diretor Comercial",
        "area": "comercial",
        "nivel": "diretoria",
        "localidade": "São Paulo / SP",
        "resumo": "Varejo premium, expansão multicanal e gestão de KAMs.",
        "requisitos": "Experiência em varejo premium\nGestão de equipes de key accounts",
    },
    {
        "titulo": "Head de RH",
        "area": "rh",
        "nivel": "diretoria",
        "localidade": "Híbrido · SP",
        "resumo": "Reestruturação organizacional e desenho de cultura.",
        "requisitos": "Condução de reestruturações organizacionais\nExperiência em desenho de cultura",
    },
    {
        "titulo": "Gerente de Operações",
        "area": "operacoes",
        "nivel": "gerencia",
        "localidade": "São Paulo / SP",
        "resumo": "Logística e melhoria contínua em operação industrial.",
        "requisitos": "Experiência em logística industrial\nVivência em melhoria contínua",
    },
]


def _migrar():
    from sqlalchemy import text

    # ALTER TABLE roda normalmente dentro de transação
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS observacao TEXT"))
            conn.execute(text("ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS beneficio TEXT"))
            conn.execute(text("ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS cep VARCHAR(10)"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS arquivada BOOLEAN NOT NULL DEFAULT FALSE"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS caixa VARCHAR(20)"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS origem VARCHAR(20)"))
            conn.execute(text("UPDATE nfs SET origem = 'maggo' WHERE origem IS NULL"))
            conn.execute(text("ALTER TABLE nfs ALTER COLUMN numero DROP NOT NULL"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS maggo_id VARCHAR(80)"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS valor_imposto FLOAT"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS data_ent_pgto DATE"))
            conn.execute(text("ALTER TABLE nfs ALTER COLUMN data_emissao DROP NOT NULL"))
            conn.execute(text("ALTER TABLE nfs ALTER COLUMN data_vencimento DROP NOT NULL"))
            conn.execute(text(
                "UPDATE nfs SET maggo_id = numero "
                "WHERE origem = 'maggo' AND maggo_id IS NULL AND numero IS NOT NULL"
            ))
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ix_nfs_maggo_id "
                "ON nfs (maggo_id) WHERE maggo_id IS NOT NULL"
            ))
            conn.execute(text("ALTER TABLE contas_pagar ADD COLUMN IF NOT EXISTS comprovante_path TEXT"))
            conn.execute(text("ALTER TABLE contas_pagar ADD COLUMN IF NOT EXISTS comprovante_nome VARCHAR(255)"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS anexo_path TEXT"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS anexo_nome VARCHAR(255)"))
            conn.execute(text("ALTER TABLE contas_pagar ADD COLUMN IF NOT EXISTS categoria VARCHAR(64)"))
            conn.execute(text("ALTER TABLE contas_pagar ADD COLUMN IF NOT EXISTS subcategoria VARCHAR(64)"))
            conn.execute(text(
                "ALTER TABLE contas_pagar ADD COLUMN IF NOT EXISTS categoria_pendente BOOLEAN NOT NULL DEFAULT FALSE"
            ))
            conn.execute(text(
                "ALTER TABLE fluxo_movimentos ADD COLUMN IF NOT EXISTS conta VARCHAR(20) NOT NULL DEFAULT 'corrente'"
            ))
            conn.execute(text(
                "ALTER TABLE fluxo_movimentos ADD COLUMN IF NOT EXISTS par_id VARCHAR(36)"
            ))
            conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_fluxo_movimentos_par_id ON fluxo_movimentos (par_id)"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) NOT NULL DEFAULT 'colaborador'"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS tipo_documento VARCHAR(4) NOT NULL DEFAULT 'cpf'"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS documento VARCHAR(14)"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS razao_social VARCHAR(255)"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS telefone VARCHAR(20)"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS email VARCHAR(255)"
            ))
            conn.execute(text("ALTER TABLE colaboradores ALTER COLUMN cpf TYPE VARCHAR(22)"))
            conn.execute(text("ALTER TABLE colaboradores ALTER COLUMN cpf DROP NOT NULL"))
            conn.execute(text("ALTER TABLE colaboradores ALTER COLUMN cargo DROP NOT NULL"))
            conn.execute(text("ALTER TABLE colaboradores ALTER COLUMN salario DROP NOT NULL"))
            conn.execute(text("ALTER TABLE colaboradores ALTER COLUMN data_nascimento DROP NOT NULL"))
            conn.execute(text(
                "UPDATE colaboradores SET documento = regexp_replace(COALESCE(cpf, ''), '[^0-9]', '', 'g') "
                "WHERE documento IS NULL OR documento = ''"
            ))
            conn.execute(text(
                "UPDATE colaboradores SET documento = '00000000000' "
                "WHERE documento IS NULL OR documento = ''"
            ))
            conn.execute(text("ALTER TABLE colaboradores ALTER COLUMN documento SET NOT NULL"))
            conn.execute(text("ALTER TABLE colaboradores DROP CONSTRAINT IF EXISTS colaboradores_cpf_key"))
            conn.execute(text("DROP INDEX IF EXISTS ix_colaboradores_cpf"))
            conn.execute(text("DROP INDEX IF EXISTS colaboradores_cpf_key"))
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ux_colaboradores_tipo_documento_ativo "
                "ON colaboradores (tipo, documento) WHERE ativo IS TRUE"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS elegivel_equipe BOOLEAN NOT NULL DEFAULT false"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS tipo_fornecedor VARCHAR(10)"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS pf_nome VARCHAR(255)"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS pf_cpf VARCHAR(11)"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS pf_endereco TEXT"
            ))
            conn.execute(text(
                "ALTER TABLE colaboradores ADD COLUMN IF NOT EXISTS pf_data_nascimento DATE"
            ))
            conn.execute(text(
                "UPDATE colaboradores SET elegivel_equipe = true WHERE tipo = 'colaborador'"
            ))
            conn.execute(text(
                "UPDATE colaboradores SET tipo = 'fornecedor' WHERE tipo = 'colaborador'"
            ))
            conn.execute(text(
                "UPDATE colaboradores SET tipo_fornecedor = 'fixo' WHERE tipo_fornecedor IS NULL"
            ))
            conn.execute(text("DROP INDEX IF EXISTS ux_colaboradores_tipo_documento_ativo"))
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ux_colaboradores_documento_ativo "
                "ON colaboradores (documento) WHERE ativo IS TRUE"
            ))
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ux_colaboradores_pf_cpf_ativo "
                "ON colaboradores (pf_cpf) WHERE ativo IS TRUE AND pf_cpf IS NOT NULL"
            ))
            conn.execute(text(
                "ALTER TABLE contas_pagar ADD COLUMN IF NOT EXISTS fornecedor_id INTEGER"
            ))
            conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_contas_pagar_fornecedor_id ON contas_pagar (fornecedor_id)"
            ))
            conn.execute(text(
                "DO $$ BEGIN "
                "ALTER TABLE contas_pagar ADD CONSTRAINT contas_pagar_fornecedor_id_fkey "
                "FOREIGN KEY (fornecedor_id) REFERENCES colaboradores(id); "
                "EXCEPTION WHEN duplicate_object THEN NULL; END $$;"
            ))
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS categorias_pagar_cadastradas ("
                "id SERIAL PRIMARY KEY, "
                "codigo VARCHAR(64) UNIQUE, "
                "nome VARCHAR(20) NOT NULL, "
                "criado_em TIMESTAMP NOT NULL DEFAULT NOW(), "
                "criado_por VARCHAR(255)"
                ")"
            ))
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ux_categorias_pagar_cadastradas_nome_lower "
                "ON categorias_pagar_cadastradas (LOWER(nome))"
            ))
            conn.execute(text(
                "CREATE TABLE IF NOT EXISTS subcategorias_rh_cadastradas ("
                "id SERIAL PRIMARY KEY, "
                "codigo VARCHAR(64) UNIQUE, "
                "nome VARCHAR(20) NOT NULL, "
                "sistema BOOLEAN NOT NULL DEFAULT FALSE, "
                "criado_em TIMESTAMP NOT NULL DEFAULT NOW(), "
                "criado_por VARCHAR(255)"
                ")"
            ))
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ux_subcategorias_rh_cadastradas_nome_lower "
                "ON subcategorias_rh_cadastradas (LOWER(nome))"
            ))
            conn.commit()
        except Exception:
            conn.rollback()

    # Rótulo de fábrica bonus → Bônus (idempotente). Demais seeds estruturais
    # (conta corrente, visibilidade) só em scripts/seed_estrutura.py (feature 055).
    db_seed = SessionLocal()
    try:
        from app.services.categorias_contas import seed_subcategorias_rh
        seed_subcategorias_rh(db_seed)
        db_seed.commit()
    except Exception:
        db_seed.rollback()
    finally:
        db_seed.close()

    # Migração centro_custo → categoria / subcategoria / categoria_pendente (one-shot)
    with engine.connect() as conn:
        try:
            cols = conn.execute(text(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_name = 'contas_pagar'"
            )).fetchall()
            col_names = {r[0] for r in cols}
            if "centro_custo" in col_names and "categoria" in col_names:
                # Só migra linhas ainda sem categoria
                rows = conn.execute(text(
                    "SELECT id, centro_custo::text FROM contas_pagar "
                    "WHERE categoria IS NULL OR categoria = ''"
                )).fetchall()
                from app.services.categorias_contas import mapear_legado
                for row_id, centro in rows:
                    cat, sub, pendente = mapear_legado(centro)
                    conn.execute(
                        text(
                            "UPDATE contas_pagar SET categoria = :cat, subcategoria = :sub, "
                            "categoria_pendente = :pend WHERE id = :id"
                        ),
                        {"cat": cat, "sub": sub, "pend": pendente, "id": row_id},
                    )
                # Preenche default se ainda houver NULL (tabela nova parcial)
                conn.execute(text(
                    "UPDATE contas_pagar SET categoria = 'adm_financeiro', categoria_pendente = FALSE "
                    "WHERE categoria IS NULL OR categoria = ''"
                ))
                conn.commit()
                # Remove coluna legada se existir
                try:
                    conn.execute(text("ALTER TABLE contas_pagar DROP COLUMN IF EXISTS centro_custo"))
                    conn.commit()
                except Exception:
                    conn.rollback()
            elif "categoria" in col_names:
                conn.execute(text(
                    "UPDATE contas_pagar SET categoria = 'adm_financeiro', categoria_pendente = FALSE "
                    "WHERE categoria IS NULL OR categoria = ''"
                ))
                conn.commit()
        except Exception:
            conn.rollback()

    # ALTER TYPE ADD VALUE não pode rodar dentro de transação no PostgreSQL
    # é necessário usar AUTOCOMMIT
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
        try:
            conn.execute(text("ALTER TYPE statusnf ADD VALUE IF NOT EXISTS 'CANCELADA'"))
        except Exception:
            pass
        try:
            labels = [r[0] for r in conn.execute(text(
                "SELECT e.enumlabel FROM pg_enum e "
                "JOIN pg_type t ON e.enumtypid = t.oid "
                "WHERE t.typname = 'tipofechamento'"
            )).fetchall()]
            use_names = any(lb == "RETAINER" for lb in labels)
            novo = "PARCELAMENTO" if use_names else "parcelamento"
            if not labels:
                try:
                    conn.execute(text("ALTER TYPE tipofechamento ADD VALUE IF NOT EXISTS 'parcelamento'"))
                except Exception:
                    conn.execute(text("ALTER TYPE tipofechamento ADD VALUE IF NOT EXISTS 'PARCELAMENTO'"))
            elif novo not in labels:
                conn.execute(text(f"ALTER TYPE tipofechamento ADD VALUE IF NOT EXISTS '{novo}'"))
        except Exception:
            pass

    # Conversão one-shot: tipos oficiais retainer / sucesso / parcelamento
    with engine.connect() as conn:
        try:
            labels = [r[0] for r in conn.execute(text(
                "SELECT e.enumlabel FROM pg_enum e "
                "JOIN pg_type t ON e.enumtypid = t.oid "
                "WHERE t.typname = 'tipofechamento'"
            )).fetchall()]
            if labels:
                use_names = any(lb == "RETAINER" for lb in labels)
                lab_ret = "RETAINER" if use_names else "retainer"
                lab_suc = "SUCESSO" if use_names else "sucesso"
                lab_par = "PARCELAMENTO" if use_names else "parcelamento"
                has_ab = conn.execute(text(
                    "SELECT 1 FROM nfs WHERE tipo_abertura_fechamento IN ('abertura','fechamento') "
                    "UNION ALL SELECT 1 FROM dh WHERE tipo_abertura_fechamento IN ('abertura','fechamento') "
                    "LIMIT 1"
                )).first()
                has_par = conn.execute(text(
                    "SELECT 1 FROM nfs WHERE tipo::text = :p "
                    "UNION ALL SELECT 1 FROM dh WHERE tipo_fechamento::text = :p "
                    "LIMIT 1"
                ), {"p": lab_par}).first()
                if has_ab:
                    conn.execute(text(
                        "UPDATE nfs SET tipo = CAST(:p AS tipofechamento) WHERE tipo::text = :s"
                    ), {"p": lab_par, "s": lab_suc})
                    conn.execute(text(
                        "UPDATE dh SET tipo_fechamento = CAST(:p AS tipofechamento) "
                        "WHERE tipo_fechamento::text = :s"
                    ), {"p": lab_par, "s": lab_suc})
                    conn.execute(text(
                        "UPDATE nfs SET tipo = CAST(:s AS tipofechamento) "
                        "WHERE tipo::text = :r AND tipo_abertura_fechamento = 'fechamento'"
                    ), {"s": lab_suc, "r": lab_ret})
                    conn.execute(text(
                        "UPDATE dh SET tipo_fechamento = CAST(:s AS tipofechamento) "
                        "WHERE tipo_fechamento::text = :r AND tipo_abertura_fechamento = 'fechamento'"
                    ), {"s": lab_suc, "r": lab_ret})
                    conn.execute(text(
                        "UPDATE nfs SET tipo_abertura_fechamento = NULL "
                        "WHERE tipo_abertura_fechamento IS NOT NULL"
                    ))
                    conn.execute(text(
                        "UPDATE dh SET tipo_abertura_fechamento = NULL "
                        "WHERE tipo_abertura_fechamento IS NOT NULL"
                    ))
                elif not has_par:
                    conn.execute(text(
                        "UPDATE nfs SET tipo = CAST(:p AS tipofechamento) WHERE tipo::text = :s"
                    ), {"p": lab_par, "s": lab_suc})
                    conn.execute(text(
                        "UPDATE dh SET tipo_fechamento = CAST(:p AS tipofechamento) "
                        "WHERE tipo_fechamento::text = :s"
                    ), {"p": lab_par, "s": lab_suc})
                    conn.execute(text(
                        "UPDATE nfs SET tipo_abertura_fechamento = NULL "
                        "WHERE tipo_abertura_fechamento IS NOT NULL"
                    ))
                    conn.execute(text(
                        "UPDATE dh SET tipo_abertura_fechamento = NULL "
                        "WHERE tipo_abertura_fechamento IS NOT NULL"
                    ))
            conn.commit()
        except Exception:
            conn.rollback()

    with engine.connect() as conn:
        try:
            conn.execute(text(
                """
                CREATE TABLE IF NOT EXISTS contas_correntes (
                    id SERIAL PRIMARY KEY,
                    codigo VARCHAR(64) UNIQUE NOT NULL,
                    nome VARCHAR(80) NOT NULL,
                    banco VARCHAR(80) NOT NULL,
                    agencia VARCHAR(20),
                    numero VARCHAR(32),
                    padrao BOOLEAN NOT NULL DEFAULT FALSE,
                    ativo BOOLEAN NOT NULL DEFAULT TRUE,
                    criado_em TIMESTAMP WITHOUT TIME ZONE DEFAULT NOW()
                )
                """
            ))
            # Conta corrente padrão: seed apenas via scripts/seed_estrutura.py
            conn.execute(text(
                """
                CREATE UNIQUE INDEX IF NOT EXISTS ux_contas_correntes_nome_ativo
                ON contas_correntes (LOWER(nome)) WHERE ativo IS TRUE
                """
            ))
            conn.execute(text("ALTER TABLE nfs ALTER COLUMN caixa TYPE VARCHAR(64)"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS excluida_em TIMESTAMP NULL"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS aliquota_imposto FLOAT NULL"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS id_vaga VARCHAR(20) NULL"))
            conn.execute(text("ALTER TABLE nfs ADD COLUMN IF NOT EXISTS observacoes TEXT NULL"))
            conn.execute(text(
                "ALTER TABLE nfs ADD COLUMN IF NOT EXISTS situacao_definida_ocean BOOLEAN NOT NULL DEFAULT FALSE"
            ))
            conn.execute(text(
                "ALTER TABLE metas_financeiras ADD COLUMN IF NOT EXISTS aliquota_periodo DOUBLE PRECISION"
            ))
            conn.execute(text("ALTER TABLE bonus ADD COLUMN IF NOT EXISTS nf_id INTEGER REFERENCES nfs(id)"))
            conn.execute(text("ALTER TABLE bonus ADD COLUMN IF NOT EXISTS atividades TEXT"))
            conn.execute(text("ALTER TABLE bonus ADD COLUMN IF NOT EXISTS liberado BOOLEAN NOT NULL DEFAULT FALSE"))
            conn.execute(text("ALTER TABLE bonus ADD COLUMN IF NOT EXISTS pago BOOLEAN NOT NULL DEFAULT FALSE"))
            conn.execute(text("ALTER TABLE bonus ADD COLUMN IF NOT EXISTS data_liberacao DATE"))
            conn.execute(text("ALTER TABLE bonus ADD COLUMN IF NOT EXISTS data_pagamento DATE"))
            conn.execute(text("ALTER TABLE bonus ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) NOT NULL DEFAULT 'comissao'"))
            conn.execute(text("ALTER TABLE bonus ALTER COLUMN percentual DROP NOT NULL"))
            conn.execute(text("ALTER TABLE bonus ALTER COLUMN etapa DROP NOT NULL"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_bonus_nf_id ON bonus (nf_id)"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_bonus_tipo ON bonus (tipo)"))
            conn.execute(text(
                """
                UPDATE bonus SET atividades = to_json(ARRAY[etapa])::text
                WHERE atividades IS NULL AND etapa IS NOT NULL AND etapa <> ''
                """
            ))
            conn.execute(text("ALTER TABLE fluxo_movimentos ALTER COLUMN conta TYPE VARCHAR(64)"))
            conn.execute(text("ALTER TABLE contas_pagar ADD COLUMN IF NOT EXISTS caixa VARCHAR(64)"))
            conn.execute(text(
                "ALTER TABLE contas_pagar ADD COLUMN IF NOT EXISTS tipo_despesa VARCHAR(10) NOT NULL DEFAULT 'variavel'"
            ))
            conn.execute(text(
                "ALTER TABLE contas_pagar ALTER COLUMN tipo_despesa TYPE VARCHAR(20)"
            ))
            conn.execute(text(
                "ALTER TABLE contas_pagar ALTER COLUMN categoria DROP NOT NULL"
            ))
            conn.execute(text(
                """
                UPDATE contas_pagar
                SET tipo_despesa = 'imposto_das',
                    categoria = NULL,
                    subcategoria = NULL,
                    categoria_pendente = FALSE
                WHERE lower(coalesce(categoria, '')) IN ('impostos', 'imposto')
                """
            ))
            conn.execute(text(
                """
                UPDATE contas_pagar SET caixa = COALESCE(
                    (SELECT codigo FROM contas_correntes WHERE padrao IS TRUE AND ativo IS TRUE LIMIT 1),
                    'corrente'
                )
                WHERE caixa IS NULL
                """
            ))
            conn.execute(text(
                """
                CREATE TABLE IF NOT EXISTS configuracao_app (
                    id SERIAL PRIMARY KEY,
                    chave VARCHAR(64) UNIQUE NOT NULL,
                    valor TEXT NOT NULL
                )
                """
            ))
            # paginas_visibilidade: seed apenas via scripts/seed_estrutura.py
            conn.commit()
        except Exception:
            conn.rollback()

    # Proposal (feature 077): acessos por ferramenta + propostas
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "ALTER TABLE usuarios_app ADD COLUMN IF NOT EXISTS acesso_erp BOOLEAN NOT NULL DEFAULT TRUE"
            ))
            conn.execute(text(
                "ALTER TABLE usuarios_app ADD COLUMN IF NOT EXISTS acesso_proposal BOOLEAN NOT NULL DEFAULT FALSE"
            ))
            conn.execute(text(
                """
                CREATE TABLE IF NOT EXISTS propostas (
                    id SERIAL PRIMARY KEY,
                    codigo VARCHAR(64) NOT NULL UNIQUE,
                    cliente_nome VARCHAR(255) NOT NULL,
                    cnpj VARCHAR(14) NOT NULL,
                    valor NUMERIC(14,2) NOT NULL,
                    imposto_ativo BOOLEAN NOT NULL DEFAULT FALSE,
                    aliquota NUMERIC(5,2),
                    valor_imposto NUMERIC(14,2) NOT NULL DEFAULT 0,
                    total NUMERIC(14,2) NOT NULL,
                    emitida_em TIMESTAMP NOT NULL DEFAULT NOW(),
                    validade DATE NOT NULL,
                    status VARCHAR(20) NOT NULL DEFAULT 'aguardando',
                    visualizada_em TIMESTAMP,
                    assinada_em TIMESTAMP,
                    cancelada_em TIMESTAMP,
                    conteudo_hash VARCHAR(64) NOT NULL,
                    criado_por_id INTEGER REFERENCES usuarios_app(id) ON DELETE SET NULL,
                    criado_por_usuario VARCHAR(255) NOT NULL,
                    CONSTRAINT ck_propostas_valor_positivo CHECK (valor > 0),
                    CONSTRAINT ck_propostas_status CHECK (
                        status IN ('aguardando','visualizada','assinada','cancelada')
                    ),
                    CONSTRAINT ck_propostas_aliquota CHECK (
                        (imposto_ativo AND aliquota > 0 AND aliquota < 100)
                        OR (NOT imposto_ativo AND aliquota IS NULL)
                    )
                )
                """
            ))
            conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_propostas_criador_emitida "
                "ON propostas (criado_por_id, emitida_em)"
            ))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_propostas_status ON propostas (status)"))
            conn.execute(text(
                """
                CREATE TABLE IF NOT EXISTS propostas_assinaturas (
                    id SERIAL PRIMARY KEY,
                    proposta_id INTEGER NOT NULL UNIQUE REFERENCES propostas(id) ON DELETE CASCADE,
                    nome VARCHAR(255) NOT NULL,
                    email VARCHAR(255) NOT NULL,
                    aceite BOOLEAN NOT NULL,
                    assinada_em TIMESTAMP NOT NULL DEFAULT NOW(),
                    ip VARCHAR(64) NOT NULL,
                    user_agent VARCHAR(500),
                    conteudo_hash VARCHAR(64) NOT NULL
                )
                """
            ))
            conn.commit()
        except Exception:
            conn.rollback()

    # Proposal (feature 079): edição antes da assinatura (versão + histórico)
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "ALTER TABLE propostas ADD COLUMN IF NOT EXISTS versao INTEGER NOT NULL DEFAULT 1"
            ))
            conn.execute(text("ALTER TABLE propostas ADD COLUMN IF NOT EXISTS atualizada_em TIMESTAMP"))
            conn.execute(text("ALTER TABLE propostas ADD COLUMN IF NOT EXISTS versao_visualizada_em TIMESTAMP"))
            # Só propostas nunca editadas: não pode desfazer o reset feito por uma edição a cada boot
            conn.execute(text(
                """
                UPDATE propostas SET versao_visualizada_em = visualizada_em
                WHERE versao_visualizada_em IS NULL AND visualizada_em IS NOT NULL
                  AND versao = 1 AND atualizada_em IS NULL
                """
            ))
            conn.execute(text(
                """
                CREATE TABLE IF NOT EXISTS propostas_edicoes (
                    id SERIAL PRIMARY KEY,
                    proposta_id INTEGER NOT NULL REFERENCES propostas(id) ON DELETE CASCADE,
                    versao INTEGER NOT NULL,
                    editada_em TIMESTAMP NOT NULL DEFAULT NOW(),
                    editado_por_id INTEGER REFERENCES usuarios_app(id) ON DELETE SET NULL,
                    editado_por_usuario VARCHAR(255) NOT NULL,
                    alteracoes JSONB NOT NULL,
                    CONSTRAINT uq_propostas_edicoes_versao UNIQUE (proposta_id, versao),
                    CONSTRAINT ck_propostas_edicoes_alteracoes CHECK (
                        jsonb_typeof(alteracoes) = 'array' AND jsonb_array_length(alteracoes) > 0
                    )
                )
                """
            ))
            conn.commit()
        except Exception:
            conn.rollback()

    # Proposal (feature 080): propostas por modelo (Executive Search) + perfil do consultor
    with engine.connect() as conn:
        try:
            for coluna in (
                "modelo VARCHAR(40) NOT NULL DEFAULT 'simples'",
                "modelo_versao INTEGER",
                "data_proposta DATE",
                "setor VARCHAR(40)",
                "consultor_nome VARCHAR(255)",
                "consultor_cargo VARCHAR(255)",
                "consultor_telefone VARCHAR(30)",
                "consultor_email VARCHAR(255)",
                "projeto_nome VARCHAR(255)",
                "garantia_meses SMALLINT",
                "investimentos JSONB",
            ):
                conn.execute(text(f"ALTER TABLE propostas ADD COLUMN IF NOT EXISTS {coluna}"))
            for coluna in ("cnpj", "valor", "total"):
                conn.execute(text(f"ALTER TABLE propostas ALTER COLUMN {coluna} DROP NOT NULL"))
            # A constraint de campos do modelo é criada no bloco da feature 083 (ck_propostas_campos_modelo_v2)
            for nome, expressao in (
                ("ck_propostas_data_validade", CK_PROPOSTAS_DATA_VALIDADE),
            ):
                conn.execute(text(
                    f"""
                    DO $$
                    BEGIN
                        IF NOT EXISTS (
                            SELECT 1 FROM pg_constraint
                            WHERE conname = '{nome}' AND conrelid = 'propostas'::regclass
                        ) THEN
                            ALTER TABLE propostas ADD CONSTRAINT {nome} CHECK ({expressao});
                        END IF;
                    END $$
                    """
                ))
            conn.execute(text(
                """
                CREATE TABLE IF NOT EXISTS proposal_perfis_consultor (
                    usuario_id INTEGER PRIMARY KEY REFERENCES usuarios_app(id) ON DELETE CASCADE,
                    nome VARCHAR(255),
                    cargo VARCHAR(255),
                    telefone VARCHAR(30),
                    email VARCHAR(255),
                    atualizado_em TIMESTAMP NOT NULL DEFAULT NOW()
                )
                """
            ))
            conn.commit()
        except Exception:
            conn.rollback()

    # Proposal (feature 081): moeda da proposta por modelo (define o idioma da página do cliente)
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE propostas ADD COLUMN IF NOT EXISTS moeda VARCHAR(3)"))
            conn.execute(text(
                "UPDATE propostas SET moeda = 'BRL' WHERE modelo <> 'simples' AND moeda IS NULL"
            ))
            conn.execute(text(
                f"""
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint
                        WHERE conname = 'ck_propostas_moeda' AND conrelid = 'propostas'::regclass
                    ) THEN
                        ALTER TABLE propostas ADD CONSTRAINT ck_propostas_moeda CHECK ({CK_PROPOSTAS_MOEDA});
                    END IF;
                END $$
                """
            ))
            conn.commit()
        except Exception:
            conn.rollback()

    # Proposal (feature 082): Escopo do Projeto e versão 2 do modelo Executive Search
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE propostas ADD COLUMN IF NOT EXISTS projeto_escopo TEXT"))
            conn.execute(text(
                f"""
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint
                        WHERE conname = 'ck_propostas_escopo' AND conrelid = 'propostas'::regclass
                    ) THEN
                        ALTER TABLE propostas ADD CONSTRAINT ck_propostas_escopo CHECK ({CK_PROPOSTAS_ESCOPO});
                    END IF;
                END $$
                """
            ))
            conn.commit()
        except Exception:
            conn.rollback()

    # Proposal (feature 083): idioma independente da moeda, vários projetos, Garantias e condições e validade em dias
    with engine.connect() as conn:
        try:
            for coluna in (
                "idioma VARCHAR(5)",
                "projetos JSONB",
                "shortlist VARCHAR(255)",
                "sla VARCHAR(255)",
                "garantia_texto VARCHAR(255)",
                "validade_dias SMALLINT",
            ):
                conn.execute(text(f"ALTER TABLE propostas ADD COLUMN IF NOT EXISTS {coluna}"))
            conn.execute(text(
                "UPDATE propostas SET idioma = CASE WHEN moeda = 'USD' THEN 'en-US' ELSE 'pt-BR' END "
                "WHERE modelo <> 'simples' AND idioma IS NULL"
            ))
            for nome, expressao in (
                ("ck_propostas_campos_modelo_v2", CK_PROPOSTAS_CAMPOS_MODELO),
                ("ck_propostas_idioma", CK_PROPOSTAS_IDIOMA),
            ):
                conn.execute(text(
                    f"""
                    DO $$
                    BEGIN
                        IF NOT EXISTS (
                            SELECT 1 FROM pg_constraint
                            WHERE conname = '{nome}' AND conrelid = 'propostas'::regclass
                        ) THEN
                            ALTER TABLE propostas ADD CONSTRAINT {nome} CHECK ({expressao});
                        END IF;
                    END $$
                    """
                ))
            conn.execute(text("ALTER TABLE propostas DROP CONSTRAINT IF EXISTS ck_propostas_campos_modelo"))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração do Proposal (feature 083)")

    # Proposal (feature 088): vínculo usuário × fornecedor, convite com senha pendente e tokens de uso único
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "ALTER TABLE usuarios_app ADD COLUMN IF NOT EXISTS fornecedor_id INTEGER "
                "REFERENCES colaboradores(id) ON DELETE SET NULL"
            ))
            conn.execute(text(
                "ALTER TABLE usuarios_app ADD COLUMN IF NOT EXISTS senha_pendente BOOLEAN NOT NULL DEFAULT FALSE"
            ))
            conn.execute(text(
                "CREATE UNIQUE INDEX IF NOT EXISTS ux_usuarios_app_fornecedor_id "
                "ON usuarios_app (fornecedor_id) WHERE fornecedor_id IS NOT NULL"
            ))
            conn.execute(text(
                """
                CREATE TABLE IF NOT EXISTS tokens_acesso (
                    id SERIAL PRIMARY KEY,
                    usuario_id INTEGER NOT NULL REFERENCES usuarios_app(id) ON DELETE CASCADE,
                    tipo VARCHAR(10) NOT NULL,
                    token_hash VARCHAR(64) NOT NULL UNIQUE,
                    criado_em TIMESTAMP NOT NULL DEFAULT NOW(),
                    expira_em TIMESTAMP NOT NULL,
                    usado_em TIMESTAMP,
                    invalidado_em TIMESTAMP,
                    CONSTRAINT ck_tokens_acesso_tipo CHECK (tipo IN ('convite','sso'))
                )
                """
            ))
            conn.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_tokens_acesso_usuario_tipo ON tokens_acesso (usuario_id, tipo)"
            ))
            # Fecha a tabela para a API pública do Supabase; o backend é o dono e ignora RLS
            conn.execute(text("ALTER TABLE tokens_acesso ENABLE ROW LEVEL SECURITY"))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração do Proposal (feature 088)")

    # Proposal (feature 092): imposto do mês cadastrado no ERP e gravado em cada proposta salva
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE propostas ADD COLUMN IF NOT EXISTS imposto_percentual NUMERIC(5,2)"))
            conn.execute(text("ALTER TABLE impostos_proposta ENABLE ROW LEVEL SECURITY"))
            # DO NOTHING: não sobrescreve o valor que o admin ajustar depois
            conn.execute(text(
                "INSERT INTO impostos_proposta (ano, mes, percentual, criado_em) "
                "VALUES (2026, 10, 18.75, NOW()) ON CONFLICT (ano, mes) DO NOTHING"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração do Proposal (feature 092)")

    # Proposal (feature 098): modelos de proposta; tabela criada pelo create_all, fechada para a API pública
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE propostas_modelos ENABLE ROW LEVEL SECURITY"))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração do Proposal (feature 098)")

    # Proposal (feature 105): serviços e observações editáveis nas propostas e nos modelos de proposta
    with engine.connect() as conn:
        try:
            for tabela in ("propostas", "propostas_modelos"):
                for coluna in ("servicos", "observacoes_investimento", "observacoes_garantias"):
                    conn.execute(text(f"ALTER TABLE {tabela} ADD COLUMN IF NOT EXISTS {coluna} JSONB"))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração do Proposal (feature 105)")

    # Vagas e candidaturas (feature 102): tabelas do create_all fechadas para a API pública do Supabase
    # e as 5 vagas que eram fixas no site criadas uma única vez (não voltam se excluídas)
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE vagas ENABLE ROW LEVEL SECURITY"))
            conn.execute(text("ALTER TABLE candidaturas ENABLE ROW LEVEL SECURITY"))
            for coluna in (
                "cargo_2 VARCHAR(120)",
                "empresa_2 VARCHAR(120)",
                "cargo_3 VARCHAR(120)",
                "empresa_3 VARCHAR(120)",
                "idade INTEGER",
                "nacionalidade VARCHAR(60)",
                "curriculo_pendente BYTEA",
                "curriculo_drive_url TEXT",
            ):
                conn.execute(text(f"ALTER TABLE candidaturas ADD COLUMN IF NOT EXISTS {coluna}"))
            semeada = conn.execute(
                text("SELECT 1 FROM configuracao_app WHERE chave = 'seed_vagas_102'")
            ).first()
            if not semeada:
                for vaga in _VAGAS_INICIAIS_102:
                    conn.execute(
                        text(
                            "INSERT INTO vagas (titulo, area, nivel, localidade, resumo, requisitos, cliente, "
                            "status, criado_por_usuario, criado_em) VALUES (:titulo, :area, :nivel, :localidade, "
                            ":resumo, :requisitos, 'Confidencial', 'aberta', 'sistema', NOW())"
                        ),
                        vaga,
                    )
                conn.execute(text("INSERT INTO configuracao_app (chave, valor) VALUES ('seed_vagas_102', '1')"))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração das vagas (feature 102)")

    # Conector do Claude (feature 103): tabelas do create_all fechadas para a API pública do Supabase
    with engine.connect() as conn:
        try:
            for tabela in ("mcp_clientes", "mcp_conexoes", "mcp_tokens"):
                conn.execute(text(f"ALTER TABLE {tabela} ENABLE ROW LEVEL SECURITY"))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração do conector do Claude (feature 103)")

    # MCP ERP (feature 106): segrega conexões painel vs erp
    with engine.connect() as conn:
        try:
            conn.execute(text(
                "ALTER TABLE mcp_conexoes ADD COLUMN IF NOT EXISTS recurso VARCHAR(20) NOT NULL DEFAULT 'painel'"
            ))
            conn.execute(text(
                "DO $$ BEGIN "
                "IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_mcp_conexoes_recurso') THEN "
                "ALTER TABLE mcp_conexoes ADD CONSTRAINT ck_mcp_conexoes_recurso "
                "CHECK (recurso IN ('painel','erp')); "
                "END IF; END $$"
            ))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração do MCP ERP (feature 106)")

    # Equipe (feature 107): condução operacional + spec-sends
    with engine.connect() as conn:
        try:
            conn.execute(text("ALTER TABLE vaga_equipe ENABLE ROW LEVEL SECURITY"))
            conn.execute(text("ALTER TABLE equipe_spec_sends ENABLE ROW LEVEL SECURITY"))
            conn.execute(text("ALTER TABLE equipe_painel_docs ENABLE ROW LEVEL SECURITY"))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração do Equipe (feature 107)")

    # Observações internas nas listas de Propostas e Job posts (feature 108); antes de qualquer
    # consulta a essas tabelas, porque os modelos já esperam a coluna
    with engine.connect() as conn:
        try:
            for tabela in ("propostas", "vagas"):
                conn.execute(text(f"ALTER TABLE {tabela} ADD COLUMN IF NOT EXISTS observacoes_internas TEXT"))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração das observações (feature 108)")

    # Pendentes passam para a versão vigente do modelo (formato novo); o hash precisa ser regravado,
    # senão o aceite é recusado. Assinadas e canceladas ficam na versão com que foram emitidas.
    from app.models import Proposta
    from app.services.proposta_modelos import MODELOS, converter_para_formato_novo
    from app.services.propostas import STATUS_PENDENTES, calcular_hash

    db = SessionLocal()
    try:
        pendentes = (
            db.query(Proposta)
            .filter(
                Proposta.modelo == "executive-search",
                Proposta.projetos.is_(None),
                Proposta.status.in_(STATUS_PENDENTES),
            )
            .with_for_update()
            .all()
        )
        for p in pendentes:
            converter_para_formato_novo(p, MODELOS["executive-search"]["versao_atual"])
            p.conteudo_hash = calcular_hash(p)
        db.commit()
    except Exception:
        db.rollback()
        logging.getLogger("ocean.migracao").exception("Falha ao migrar propostas pendentes para o formato novo")
    finally:
        db.close()

_migrar()


def _migrar_niveis_vaga():
    """Vagas: aceita os níveis especialista e coordenação (a regra antiga os recusava)."""
    from sqlalchemy import text

    with engine.connect() as conn:
        try:
            definicao = conn.execute(text(
                "SELECT pg_get_constraintdef(oid) FROM pg_constraint "
                "WHERE conname = 'ck_vagas_nivel' AND conrelid = 'vagas'::regclass"
            )).scalar()
            if not definicao or "especialista" not in definicao:
                conn.execute(text("ALTER TABLE vagas DROP CONSTRAINT IF EXISTS ck_vagas_nivel"))
                conn.execute(text(
                    "ALTER TABLE vagas ADD CONSTRAINT ck_vagas_nivel CHECK "
                    "(nivel IN ('especialista','coordenacao','gerencia','diretoria','vp','c-level'))"
                ))
            conn.commit()
        except Exception:
            conn.rollback()
            logging.getLogger("ocean.migracao").exception("Falha na migração dos níveis de vaga")


_migrar_niveis_vaga()

# Inicializar aplicação
app = FastAPI(
    title="Ocean App",
    description="Sistema de Gestão Financeira e Operacional",
    version="1.0.0"
)

# Middleware CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Ocean-Maggo-Status", "X-Ocean-Maggo-Ignorados"],
)

# Middleware para hosts seguros
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=settings.allowed_hosts_list(),
)

# Incluir rotas — todo router do ERP (exceto auth) recusa tokens do Proposal
ERP_DEPS = [Depends(require_erp)]

app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(colaboradores.router, prefix="/api/colaboradores", tags=["Colaboradores"], dependencies=ERP_DEPS)
app.include_router(colaboradores.router, prefix="/api/fornecedores", tags=["Fornecedores"], dependencies=ERP_DEPS)
app.include_router(nfs.router, prefix="/api/nfs", tags=["NFs"], dependencies=ERP_DEPS)
app.include_router(contas.router, prefix="/api/contas", tags=["Contas"], dependencies=ERP_DEPS)
app.include_router(bonus.router, prefix="/api/bonus", tags=["Comissões"], dependencies=ERP_DEPS)
app.include_router(ferias.router, prefix="/api/ferias", tags=["Férias"], dependencies=ERP_DEPS)
app.include_router(dh.router, prefix="/api/dh", tags=["DH"], dependencies=ERP_DEPS)
app.include_router(relatorios.router, prefix="/api/relatorios", tags=["Relatórios"], dependencies=ERP_DEPS)
app.include_router(auditoria.router, prefix="/api/auditoria", tags=["Auditoria"], dependencies=ERP_DEPS)
app.include_router(metas.router, prefix="/api/metas", tags=["Metas"], dependencies=ERP_DEPS)
app.include_router(documentos.router, prefix="/api/documentos", tags=["Documentos"], dependencies=ERP_DEPS)
app.include_router(alertas.router, prefix="/api/alertas", tags=["Alertas"], dependencies=ERP_DEPS)
app.include_router(configuracoes.router, prefix="/api/configuracoes", tags=["Configurações"], dependencies=ERP_DEPS)
app.include_router(saldos.router, prefix="/api/saldos", tags=["Saldos"], dependencies=ERP_DEPS)
app.include_router(impostos.router, prefix="/api/impostos", tags=["Impostos"], dependencies=ERP_DEPS)
app.include_router(historico.router, prefix="/api/historico", tags=["Histórico"], dependencies=ERP_DEPS)
app.include_router(fluxo_movimentos.router, prefix="/api/fluxo-movimentos", tags=["Fluxo Movimentos"], dependencies=ERP_DEPS)
app.include_router(fluxo_movimentos.transferencias_router, prefix="/api/fluxo-transferencias", tags=["Fluxo Transferências"], dependencies=ERP_DEPS)
app.include_router(contas_correntes.router, prefix="/api/contas-correntes", tags=["Contas correntes"], dependencies=ERP_DEPS)
app.include_router(patrimonio.router, prefix="/api/patrimonio", tags=["Patrimônio"], dependencies=ERP_DEPS)
app.include_router(arquivos_nfs.router, prefix="/api/arquivos-nfs", tags=["Arquivos NFs"], dependencies=ERP_DEPS)
app.include_router(proposal_acessos.router, prefix="/api/proposal-acessos", tags=["Acessos ao Proposal"], dependencies=ERP_DEPS)

# Proposal: autenticação própria (token app=proposal) e página pública sem login
app.include_router(proposal_auth.router, prefix="/api/proposal/auth", tags=["Proposal · Auth"])
app.include_router(proposal_propostas.router, prefix="/api/proposal/propostas", tags=["Proposal · Propostas"])
app.include_router(proposal_perfil.router, prefix="/api/proposal/perfil", tags=["Proposal · Perfil"])
app.include_router(proposal_modelos.router, prefix="/api/proposal/modelos", tags=["Proposal · Modelos"])
app.include_router(public_propostas.router, prefix="/api/public/propostas", tags=["Proposal · Público"])
app.include_router(proposal_vagas.router, prefix="/api/proposal/vagas", tags=["Proposal · Vagas"])
EQUIPE_DEPS = [Depends(proposal_auth.get_proposal_equipe_user)]
app.include_router(proposal_equipe.router, prefix="/api/proposal/equipe", tags=["Proposal · Equipe"], dependencies=EQUIPE_DEPS)
app.include_router(
    proposal_equipe_base.router,
    prefix="/api/proposal/equipe/base",
    tags=["Proposal · Equipe (Base de Dados)"],
    dependencies=EQUIPE_DEPS,
)
app.include_router(public_vagas.router, prefix="/api/public/vagas", tags=["Site · Vagas"])
app.include_router(public_contato.router, prefix="/api/public/contato", tags=["Site · Contato"])

# Conector do Claude (MCP): OAuth próprio (token app=mcp) com consentimento pelo painel
app.include_router(mcp_oauth.router_descoberta, tags=["Claude · OAuth"])
app.include_router(mcp_oauth.router, prefix="/api/mcp/oauth", tags=["Claude · OAuth"])
app.include_router(mcp_oauth.router_conexoes, prefix="/api/mcp/conexoes", tags=["Claude · Conexões"])
app.include_router(mcp_servidor.router, prefix="/api/mcp", tags=["Claude · MCP"])
app.include_router(mcp_erp_oauth.router_descoberta, tags=["Claude · OAuth ERP"])
app.include_router(mcp_erp_oauth.router, prefix="/api/mcp-erp/oauth", tags=["Claude · OAuth ERP"])
app.include_router(mcp_erp_oauth.router_conexoes, prefix="/api/mcp-erp/conexoes", tags=["Claude · Conexões ERP"])
app.include_router(mcp_erp_servidor.router, prefix="/api/mcp-erp", tags=["Claude · MCP ERP"])

# Wipe destrutivo: só monta rotas em DEBUG (dev local)
if settings.DEBUG:
    from app.api.routes import dev_wipe

    app.include_router(dev_wipe.router, prefix="/api/dev", tags=["Dev"], dependencies=ERP_DEPS)

@app.get("/")
def root():
    return {
        "message": "Ocean App API",
        "version": "1.0.0",
        "docs": "/docs"
    }

@app.get("/health")
def health():
    return {"status": "ok"}


# ==================== AGENDADOR DE ALERTAS DIÁRIOS ====================
logger = logging.getLogger("ocean.scheduler")


async def _loop_alertas_diarios():
    """Dispara os alertas por e-mail uma vez por dia (a cada 24h)."""
    from app.services.email import enviar_alertas
    while True:
        await asyncio.sleep(24 * 60 * 60)  # 24h
        try:
            db = SessionLocal()
            try:
                resultado = enviar_alertas(db)
                logger.info("[alertas] %s alerta(s), e-mail=%s",
                            resultado.get("total"), resultado.get("email_enviado"))
            finally:
                db.close()
        except Exception as e:
            logger.error("[alertas] Falha no loop diário: %s", e)


@app.on_event("startup")
async def _iniciar_agendador():
    # Só agenda envio automático se houver destinatários configurados
    if settings.ALERT_EMAILS.strip():
        asyncio.create_task(_loop_alertas_diarios())
        logger.info("[alertas] Agendador diário de alertas ativado.")

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=settings.API_HOST,
        port=settings.API_PORT,
        reload=settings.DEBUG
    )
