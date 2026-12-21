"""Nome de cada consultor do Consultant Panel, para as telas não mostrarem o e-mail."""
from sqlalchemy.orm import Session

from app.models import Colaborador, PerfilConsultor, UsuarioApp


def nomes_consultores(db: Session) -> dict[str, str]:
    """login → nome do perfil do painel; sem ele, o nome do fornecedor vinculado.

    Logins sem nenhum dos dois ficam de fora, e a tela mostra o próprio login.
    """
    linhas = (
        db.query(UsuarioApp.usuario, PerfilConsultor.nome, Colaborador.nome)
        .outerjoin(PerfilConsultor, PerfilConsultor.usuario_id == UsuarioApp.id)
        .outerjoin(Colaborador, Colaborador.id == UsuarioApp.fornecedor_id)
        .all()
    )
    nomes = {}
    for login, do_perfil, do_fornecedor in linhas:
        nome = (do_perfil or "").strip() or (do_fornecedor or "").strip()
        if nome:
            nomes[login] = nome
    return nomes
