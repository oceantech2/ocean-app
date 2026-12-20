from pydantic_settings import BaseSettings
from typing import List
import os


_DEFAULT_CORS = [
    "http://localhost:3000",
    "http://localhost:5193",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5193",
    "http://proposal.localhost:5193",
    "http://consultantpanel.localhost:5193",
    "http://landing.localhost:5193",
    "http://site.localhost:5193",
]
_DEFAULT_HOSTS = ["localhost", "127.0.0.1"]


def parse_csv_list(value: str, defaults: List[str]) -> List[str]:
    """CSV no env (Render/Vercel): https://a.com,https://b.com"""
    raw = (value or "").strip()
    if not raw:
        return list(defaults)
    return [item.strip() for item in raw.split(",") if item.strip()]


class Settings(BaseSettings):
    # App
    DEBUG: bool = os.getenv("DEBUG", "True").lower() == "true"
    API_HOST: str = os.getenv("API_HOST", "0.0.0.0")
    API_PORT: int = int(os.getenv("API_PORT", "8000"))

    # Database
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql://user:password@localhost:5432/ocean_db",
    )

    # JWT
    SECRET_KEY: str = os.getenv(
        "SECRET_KEY",
        "sua-chave-secreta-muito-segura-alterar-em-producao",
    )
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480  # 8 horas

    # CORS / hosts — string CSV (List quebrava o pydantic-settings no Render)
    CORS_ORIGINS: str = ""
    ALLOWED_HOSTS: str = ""

    # Email / Alertas
    SMTP_SERVER: str = os.getenv("SMTP_SERVER", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER: str = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD: str = os.getenv("SMTP_PASSWORD", "")
    SENDER_EMAIL: str = os.getenv("SENDER_EMAIL", "noreply@oceanapp.com")
    ALERT_EMAILS: str = os.getenv("ALERT_EMAILS", "")
    ALERT_DIAS_ANTECEDENCIA: int = int(os.getenv("ALERT_DIAS_ANTECEDENCIA", "5"))
    ALERT_FERIAS_LIMITE_DIAS: int = int(os.getenv("ALERT_FERIAS_LIMITE_DIAS", "20"))

    # Endereço público do Proposal, usado nos links dos e-mails de aceite (sem barra final)
    PROPOSAL_PUBLIC_URL: str = os.getenv("PROPOSAL_PUBLIC_URL", "http://proposal.localhost:5193")
    # Painel do consultor (feature 099); vazio usa PROPOSAL_PUBLIC_URL, que redireciona para o painel
    CONSULTANT_PANEL_URL: str = os.getenv("CONSULTANT_PANEL_URL", "")

    def consultant_panel_url(self) -> str:
        return (self.CONSULTANT_PANEL_URL or self.PROPOSAL_PUBLIC_URL).rstrip("/")

    # Painel do consultor: quem vê Modelos e Equipe (logins separados por vírgula)
    PROPOSAL_USUARIOS_EQUIPE: str = os.getenv("PROPOSAL_USUARIOS_EQUIPE", "leandro@oceantalentsolutions.com")

    # Conector do Claude (feature 103): URL pública desta API (issuer do OAuth; o MCP fica em /api/mcp)
    # e endereços de retorno OAuth extras em CSV, além dos do Claude e de loopback
    MCP_PUBLIC_URL: str = os.getenv("MCP_PUBLIC_URL", "http://localhost:8001")
    MCP_REDIRECT_URIS: str = os.getenv("MCP_REDIRECT_URIS", "")

    def mcp_base_url(self) -> str:
        return self.MCP_PUBLIC_URL.rstrip("/")

    def mcp_resource_url(self) -> str:
        return f"{self.mcp_base_url()}/api/mcp"

    def mcp_redirect_uris_extra(self) -> List[str]:
        return parse_csv_list(self.MCP_REDIRECT_URIS, [])

    # Frontend do ERP (consentimento do conector MCP financeiro — feature 106)
    ERP_APP_URL: str = os.getenv("ERP_APP_URL", "http://localhost:5193")

    def erp_app_url(self) -> str:
        return self.ERP_APP_URL.rstrip("/")

    def mcp_erp_resource_url(self) -> str:
        return f"{self.mcp_base_url()}/api/mcp-erp"

    def mcp_erp_issuer_url(self) -> str:
        return self.mcp_erp_resource_url()

    # Web App (Apps Script) da planilha "Formulário de candidatura em vaga" (feature 102);
    # sem URL as candidaturas ficam gravadas como pendentes de envio
    SHEETS_WEBHOOK_URL: str = os.getenv("SHEETS_WEBHOOK_URL", "")
    SHEETS_WEBHOOK_SECRET: str = os.getenv("SHEETS_WEBHOOK_SECRET", "")
    # Leitura da Base de Dados pelo painel (mesmo Web App do webhook, "tipo": "ler"). Vazio = usa SHEETS_WEBHOOK_URL.
    BASE_DADOS_URL: str = os.getenv("BASE_DADOS_URL", "")

    # Upload de documentos
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "/app/uploads")
    UPLOAD_MAX_MB: int = int(os.getenv("UPLOAD_MAX_MB", "10"))

    # Supabase Storage para anexos de NF e comprovantes; sem URL/chave, grava em UPLOAD_DIR.
    # O disco do Render (plano free) é apagado a cada deploy/reinício.
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_SERVICE_ROLE_KEY: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    SUPABASE_STORAGE_BUCKET: str = os.getenv("SUPABASE_STORAGE_BUCKET", "anexos")

    # Redis (para cache)
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379")

    # LinkedIn (publicação via MCP do ERP — feature 106)
    LINKEDIN_ACCESS_TOKEN: str = os.getenv("LINKEDIN_ACCESS_TOKEN", "")
    LINKEDIN_ORGANIZATION_ID: str = os.getenv("LINKEDIN_ORGANIZATION_ID", "")

    def cors_origins_list(self) -> List[str]:
        return parse_csv_list(self.CORS_ORIGINS, _DEFAULT_CORS)

    def allowed_hosts_list(self) -> List[str]:
        return parse_csv_list(self.ALLOWED_HOSTS, _DEFAULT_HOSTS)

    class Config:
        env_file = ".env"


settings = Settings()
