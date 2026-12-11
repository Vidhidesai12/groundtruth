from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app import config

# pool_pre_ping: transparently replace connections Postgres has dropped.
engine = create_engine(config.DATABASE_URL, pool_pre_ping=True)

# expire_on_commit=False: objects stay readable after commit, so we can
# return them from endpoints without an extra SELECT to reload them.
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    """FastAPI dependency: one session per request, always closed afterwards."""
    with SessionLocal() as db:
        yield db
