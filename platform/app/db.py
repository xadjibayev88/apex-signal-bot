"""Ma'lumotlar bazasi: Railway'da Postgres (DATABASE_URL), lokalda SQLite."""
from __future__ import annotations

import os
from datetime import datetime, timezone

from sqlalchemy import (JSON, BigInteger, Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint,
                        create_engine)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker


def _url() -> str:
    url = os.environ.get("DATABASE_URL", "sqlite:///./apex.db")
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


URL = _url()
engine = create_engine(URL, pool_pre_ping=True,
                       connect_args={"check_same_thread": False} if URL.startswith("sqlite") else {})
Session = sessionmaker(engine, expire_on_commit=False)


def now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(80), default="")
    password_hash: Mapped[str] = mapped_column(String(255), default="")
    google_sub: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    telegram_id: Mapped[int | None] = mapped_column(BigInteger, unique=True, nullable=True)
    avatar: Mapped[str] = mapped_column(String(500), default="")
    tg_notify: Mapped[bool] = mapped_column(Boolean, default=True)   # Telegramga signal xabarnomasi
    notify_set: Mapped[dict | None] = mapped_column(JSON, nullable=True)   # hisob xabarlari (journal.prefs)
    wallet_terms_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)  # balans shartlariga rozilik
    lang: Mapped[str | None] = mapped_column(String(5), nullable=True)   # xabarlar tili; NULL — 2026-12-23 dan oldingi (o'zbekcha) foydalanuvchi
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    paper_balance: Mapped[float] = mapped_column(Float, default=10000.0)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    keys: Mapped[list["ApiKey"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    bots: Mapped[list["Bot"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class ApiKey(Base):
    """Binance API kaliti. Kalit va secret shifrlangan holda saqlanadi; pul yechish ruxsati bo'lgan kalit qabul qilinmaydi."""
    __tablename__ = "api_keys"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    label: Mapped[str] = mapped_column(String(60), default="Binance")
    key_enc: Mapped[str] = mapped_column(Text)
    secret_enc: Mapped[str] = mapped_column(Text)
    key_hint: Mapped[str] = mapped_column(String(12), default="")
    testnet: Mapped[bool] = mapped_column(Boolean, default=True)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    user: Mapped[User] = relationship(back_populates="keys")


class Bot(Base):
    """Signal-bot: admin e'lon qilgan signallarni foydalanuvchi sozlamalari bilan ochadi."""
    __tablename__ = "bots"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(60), default="Signal bot")
    mode: Mapped[str] = mapped_column(String(10), default="paper")   # paper | live
    api_key_id: Mapped[int | None] = mapped_column(ForeignKey("api_keys.id"), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    size_pct: Mapped[float] = mapped_column(Float, default=5.0)      # balansning % i marja sifatida
    leverage: Mapped[int] = mapped_column(Integer, default=5)
    max_positions: Mapped[int] = mapped_column(Integer, default=3)
    max_daily_loss_pct: Mapped[float] = mapped_column(Float, default=10.0)
    breakeven_after_tp1: Mapped[bool] = mapped_column(Boolean, default=True)
    copy_set: Mapped[dict | None] = mapped_column(JSON, nullable=True)   # nusxa sozlamalari (copyset.py); bo'sh = eski tartib
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    user: Mapped[User] = relationship(back_populates="bots")


class EquitySnap(Base):
    """Ulangan Binance hisobining soatlik haqiqiy equity o'lchovi (portfolio.py)."""
    __tablename__ = "equity_snaps"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    key_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    hour: Mapped[int] = mapped_column(BigInteger, primary_key=True)      # unix soniya, soat boshi
    wallet: Mapped[float] = mapped_column(Float, default=0.0)
    equity: Mapped[float] = mapped_column(Float, default=0.0)


class Signal(Base):
    __tablename__ = "signals"
    id: Mapped[int] = mapped_column(primary_key=True)
    symbol: Mapped[str] = mapped_column(String(30))
    side: Mapped[str] = mapped_column(String(5))            # LONG | SHORT
    entry: Mapped[float] = mapped_column(Float)
    targets: Mapped[list] = mapped_column(JSON)
    stop: Mapped[float] = mapped_column(Float)
    leverage: Mapped[int] = mapped_column(Integer, default=5)
    note: Mapped[str] = mapped_column(Text, default="")
    premium: Mapped[bool] = mapped_column(Boolean, default=False)    # True = faqat Premium obunachilarga
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | tp1..tpN | stopped | closed
    result_pct: Mapped[float] = mapped_column(Float, default=0.0)    # yelka bilan, marjaga nisbatan
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    closed: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Trade(Base):
    __tablename__ = "trades"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True, nullable=True)
    bot_id: Mapped[int | None] = mapped_column(ForeignKey("bots.id"), nullable=True)
    signal_id: Mapped[int | None] = mapped_column(ForeignKey("signals.id"), nullable=True)
    mode: Mapped[str] = mapped_column(String(10), default="paper")   # paper | live | reference
    symbol: Mapped[str] = mapped_column(String(30))
    side: Mapped[str] = mapped_column(String(5))
    leverage: Mapped[int] = mapped_column(Integer, default=1)
    entry_price: Mapped[float] = mapped_column(Float)
    qty: Mapped[float] = mapped_column(Float)          # boshlang'ich miqdor
    qty_open: Mapped[float] = mapped_column(Float)     # hali ochiq qismi
    margin: Mapped[float] = mapped_column(Float)
    stop: Mapped[float] = mapped_column(Float)
    targets: Mapped[list] = mapped_column(JSON)        # [[narx, ulush], ...]
    tp_hit: Mapped[int] = mapped_column(Integer, default=0)
    breakeven_after_tp1: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | closed | error
    realized_pnl: Mapped[float] = mapped_column(Float, default=0.0)
    fees: Mapped[float] = mapped_column(Float, default=0.0)
    last_price: Mapped[float] = mapped_column(Float, default=0.0)
    note: Mapped[str] = mapped_column(Text, default="")
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    closed: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    @property
    def unrealized(self) -> float:
        if self.status != "open" or not self.last_price:
            return 0.0
        sign = 1 if self.side == "LONG" else -1
        return (self.last_price - self.entry_price) * self.qty_open * sign

    @property
    def pnl(self) -> float:
        return self.realized_pnl - self.fees + self.unrealized

    @property
    def pnl_pct(self) -> float:
        return self.pnl / self.margin * 100 if self.margin else 0.0


class Subscription(Base):
    """Premium obuna: har foydalanuvchiga bitta yozuv, muddati uzaytirib boriladi."""
    __tablename__ = "subscriptions"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    plan: Mapped[str] = mapped_column(String(10))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Order(Base):
    """To'lov buyurtmasi. provider: payme | click | card | visa. status: pending | review | paid | rejected | cancelled."""
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    plan: Mapped[str] = mapped_column(String(10))
    provider: Mapped[str] = mapped_column(String(10))
    amount_usd: Mapped[float] = mapped_column(Float)
    amount_uzs: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(12), default="pending")
    tx_id: Mapped[str | None] = mapped_column(String(80), nullable=True, unique=True)
    tx_state: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    tx_time: Mapped[int | None] = mapped_column(BigInteger, nullable=True)      # ms, Payme/Click vaqti
    tx_create: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    tx_perform: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    tx_cancel: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    tx_reason: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    user: Mapped[User] = relationship()


class Receipt(Base):
    """Karta o'tkazmasi cheki (rasm yoki PDF, data: URI). Admin ko'rib tasdiqlaydi."""
    __tablename__ = "receipts"
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), primary_key=True)
    data: Mapped[str] = mapped_column(Text)


class WalletTx(Base):
    """Balans harakati: deposit (to'ldirish), withdraw (yechish), pnl (umumiy hisob savdosidan ulush).
    Balans = status 'done' bo'lgan yozuvlar yig'indisi. Faqat haqiqiy to'lov va haqiqiy savdo natijasi yoziladi."""
    __tablename__ = "wallet_tx"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(12))                 # deposit | withdraw | pnl
    method: Mapped[str] = mapped_column(String(20), default="")   # card | usdt_trc20 | ... | pool
    amount: Mapped[float] = mapped_column(Float)                  # USD; withdraw/zarar — manfiy
    status: Mapped[str] = mapped_column(String(10), default="review")   # review | done | rejected
    note: Mapped[str] = mapped_column(String(300), default="")
    trade_id: Mapped[int | None] = mapped_column(ForeignKey("trades.id"), nullable=True)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    decided: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    user: Mapped[User] = relationship()


class Visit(Base):
    """Ilovaga kirgan qurilma (kuniga bitta yozuv): admin dashboard'i uchun onlayn / kunlik tashrif hisobi.
    device — brauzerdagi tasodifiy ID (shaxsiy ma'lumot emas); src: web | app | tg."""
    __tablename__ = "visits"
    day: Mapped[str] = mapped_column(String(10), primary_key=True)
    device: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    src: Mapped[str] = mapped_column(String(8), default="web")
    first_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)


class PriceAlert(Base):
    """Narx ogohlantirishi: narx belgilangan darajaga yetganda foydalanuvchiga Telegram xabari (bir martalik)."""
    __tablename__ = "price_alerts"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    symbol: Mapped[str] = mapped_column(String(30))
    above: Mapped[bool] = mapped_column(Boolean)          # True: narx >= price bo'lsa; False: narx <= price bo'lsa
    price: Mapped[float] = mapped_column(Float)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    fired: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    fired_price: Mapped[float | None] = mapped_column(Float, nullable=True)


class BotEvent(Base):
    """Nusxa jurnali: signal olindi / o'tkazib yuborildi (sababi bilan), yopildi, xato, pauza va foydalanuvchi amallari."""
    __tablename__ = "bot_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(12))          # journal.KINDS
    symbol: Mapped[str] = mapped_column(String(30), default="")
    text: Mapped[str] = mapped_column(String(300), default="")
    at: Mapped[int] = mapped_column(BigInteger, index=True)   # unix soniya


class WalletReceipt(Base):
    __tablename__ = "wallet_receipts"
    tx_id: Mapped[int] = mapped_column(ForeignKey("wallet_tx.id"), primary_key=True)
    data: Mapped[str] = mapped_column(Text)


class Review(Base):
    """Foydalanuvchi fikri (ilovadagi «Fikringiz» formasi). Har foydalanuvchida bitta — yangisi eskisini almashtiradi."""
    __tablename__ = "reviews"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    rating: Mapped[int] = mapped_column(Integer, default=5)
    text: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(16), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class UserSecurity(Base):
    """Ilova PIN'i (faqat xesh), urinish limiti va tiklash kodi. Vaqtlar — unix soniya."""
    __tablename__ = "user_security"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    pin_hash: Mapped[str] = mapped_column(String(255), default="")
    pin_len: Mapped[int] = mapped_column(Integer, default=6)          # 6 — eski uzunlik; yangi PIN 4 raqam
    fails: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[int] = mapped_column(BigInteger, default=0)
    fail_at: Mapped[int] = mapped_column(BigInteger, default=0)       # oxirgi xato; bir sutka xatosiz o'tsa hisob nolga tushadi
    reset_hash: Mapped[str] = mapped_column(String(255), default="")
    reset_at: Mapped[int] = mapped_column(BigInteger, default=0)      # kod yuborilgan vaqt
    reset_tries: Mapped[int] = mapped_column(Integer, default=0)
    reset_rounds: Mapped[int] = mapped_column(Integer, default=0)     # 5 xato bilan tugagan bosqichlar
    reset_sid: Mapped[str] = mapped_column(String(64), default="")    # kodni so'ragan sessiya


class UserSession(Base):
    """Faol kirishlar: cookie'dagi sid shu qatorga bog'langan, qator bekor qilinsa cookie ishlamaydi."""
    __tablename__ = "user_sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    sid: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    device: Mapped[str] = mapped_column(String(80), default="")
    created: Mapped[int] = mapped_column(BigInteger, default=0)
    last_seen: Mapped[int] = mapped_column(BigInteger, default=0)
    unlocked_at: Mapped[int] = mapped_column(BigInteger, default=0)   # PIN oxirgi tasdiqlangan / faol bo'lgan vaqt
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)
    pin_fails: Mapped[int] = mapped_column(Integer, default=0)        # shu kirishdagi ketma-ket xato PIN'lar
    challenge: Mapped[str] = mapped_column(String(64), default="")    # WebAuthn: bir martalik
    challenge_at: Mapped[int] = mapped_column(BigInteger, default=0)


class UserPasskey(Base):
    """Barmoq izi / Face ID: qurilmada yaratilgan kalitning OCHIQ qismi. Imzo serverda tekshiriladi."""
    __tablename__ = "user_passkeys"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    cred_id: Mapped[str] = mapped_column(String(400), unique=True)
    public_key: Mapped[str] = mapped_column(Text)
    created: Mapped[int] = mapped_column(BigInteger, default=0)


class VirtualAccount(Base):
    """Virtual hisob (virtual.py): $100 virtual mablag'. Qoldiq saqlanmaydi — savdolardan hisoblanadi, shuning uchun adashmaydi."""
    __tablename__ = "virtual_accounts"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    round: Mapped[int] = mapped_column(Integer, default=1)            # qayta boshlansa +1; eski savdolar bazada qoladi
    started: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class VirtualTrade(Base):
    """Virtual savdo. Birjaga hech narsa yuborilmaydi; Trade'dan alohida jadval — haqiqiy natijalarga aralashmaydi."""
    __tablename__ = "virtual_trades"
    __table_args__ = (UniqueConstraint("user_id", "signal_id", "round"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    signal_id: Mapped[int] = mapped_column(Integer, index=True)       # FK emas: signal tozalansa ham savdo tarixi qoladi
    round: Mapped[int] = mapped_column(Integer, default=1)
    symbol: Mapped[str] = mapped_column(String(30))
    side: Mapped[str] = mapped_column(String(5))
    leverage: Mapped[int] = mapped_column(Integer, default=1)
    entry_price: Mapped[float] = mapped_column(Float)
    qty: Mapped[float] = mapped_column(Float)
    qty_open: Mapped[float] = mapped_column(Float)
    margin: Mapped[float] = mapped_column(Float)
    stop: Mapped[float] = mapped_column(Float)
    targets: Mapped[list] = mapped_column(JSON)        # [[narx, ulush], ...]
    tp_hit: Mapped[int] = mapped_column(Integer, default=0)
    breakeven_after_tp1: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[str] = mapped_column(String(20), default="open", index=True)  # open | closed
    realized_pnl: Mapped[float] = mapped_column(Float, default=0.0)
    fees: Mapped[float] = mapped_column(Float, default=0.0)
    last_price: Mapped[float] = mapped_column(Float, default=0.0)
    note: Mapped[str] = mapped_column(Text, default="")
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    closed: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    mode = "virtual"      # engine.apply_price shu maydonlarga qaraydi: live ham, paper ham emas
    bot_id = None         # wallet.allocate (umumiy hisob) bunday savdoni hech qachon taqsimlamaydi
    unrealized = Trade.unrealized
    pnl = Trade.pnl
    pnl_pct = Trade.pnl_pct


class ChatMember(Base):
    """Umumiy chat a'zosi: taxallus foydalanuvchi o'zi tanlagan (email yoki Telegram ismi avtomatik chiqmaydi)."""
    __tablename__ = "chat_members"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    nick: Mapped[str] = mapped_column(String(24))
    nick_key: Mapped[str] = mapped_column(String(40), unique=True)      # taqqoslash uchun: bir xil ko'rinadigan taxallus ikkita bo'lmasin
    joined: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)   # qoidalarga rozilik vaqti
    muted_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ChatMessage(Base):
    __tablename__ = "chat_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("chat_members.user_id"), index=True)
    text: Mapped[str] = mapped_column(String(600))
    reply_to: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    hidden_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    hidden_by: Mapped[str] = mapped_column(String(10), default="")      # self | admin | reports


class ChatReport(Base):
    __tablename__ = "chat_reports"
    message_id: Mapped[int] = mapped_column(ForeignKey("chat_messages.id"), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Consent(Base):
    """Real savdo uchun: foydalanuvchi ko'rsatgan mamlakat va qabul qilgan shartlar versiyasi (compliance.py)."""
    __tablename__ = "consents"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    country: Mapped[str] = mapped_column(String(2))
    version: Mapped[str] = mapped_column(String(40))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


_NEW_COLS = {"users": {"google_sub": "VARCHAR(64)", "telegram_id": "BIGINT", "avatar": "VARCHAR(500) DEFAULT ''",
                       "tg_notify": "BOOLEAN DEFAULT TRUE", "wallet_terms_at": "TIMESTAMP", "notify_set": "JSON", "lang": "VARCHAR(5)"},
             "bots": {"copy_set": "JSON"}, "user_security": {"pin_len": "INTEGER DEFAULT 6", "fail_at": "BIGINT DEFAULT 0"},
             "user_sessions": {"pin_fails": "INTEGER DEFAULT 0"}}


def init_db() -> None:
    Base.metadata.create_all(engine)
    from sqlalchemy import inspect, text
    insp = inspect(engine)
    with engine.begin() as c:  # eski bazaga yangi ustunlar (create_all ularni qo'shmaydi)
        for table, cols in _NEW_COLS.items():
            have = {x["name"] for x in insp.get_columns(table)}
            for name, ddl in cols.items():
                if name not in have:
                    c.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))
                    if name in ("google_sub", "telegram_id"):
                        c.execute(text(f"CREATE UNIQUE INDEX IF NOT EXISTS ix_{table}_{name} ON {table} ({name})"))
