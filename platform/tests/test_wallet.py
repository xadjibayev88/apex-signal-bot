from test_spa_api import c  # noqa: F401  (fixture)

PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="


def test_deposit_premium_withdraw_and_pool_pnl(c, monkeypatch):  # noqa: F811
    cl, main = c
    monkeypatch.setenv("PAY_USDT_TRC20", "TJMtbJieW1pAZTQuiJLKi4H4nB8pgPWG8E")
    monkeypatch.setenv("APEX_FREE_ALL", "0")  # pullik tartib kodi saqlangan — shu yerda sinaladi
    from app import wallet as wl
    cl.post("/api/auth/register", json={"email": "admin@b.uz", "password": "12345678"})   # admin
    cl.post("/api/auth/logout")
    cl.post("/api/auth/register", json={"email": "u@b.uz", "password": "12345678"})
    w = cl.get("/api/wallet").json()
    assert w["terms"] is False and w["balance"] == 0 and cl.get("/api/me").json()["plan"] == "free"
    assert cl.post("/api/wallet/deposit", json={"amount": 100, "method": "usdt_trc20", "receipt": PNG}).status_code == 400  # rozilik yo'q
    cl.post("/api/wallet/terms")
    tid = cl.post("/api/wallet/deposit", json={"amount": 100, "method": "usdt_trc20", "receipt": PNG}).json()["id"]
    assert cl.get("/api/wallet").json()["pendingDeposit"] == 100 and cl.get("/api/wallet").json()["balance"] == 0
    with main.Session() as s:
        assert wl.decide(s, tid, True)
        s.commit()
    w = cl.get("/api/wallet").json()
    assert w["balance"] == 100 and w["premium"] and cl.get("/api/me").json()["plan"] == "month"

    # umumiy hisob: admin'ning Avto-savdo boti savdosi yopildi (+50 USDT sof), kapital 400 -> foydalanuvchiga 100/400
    with main.Session() as s:
        admin = s.scalar(main.select(main.User).where(main.User.email == "admin@b.uz"))
        key = main.ApiKey(user_id=admin.id, label="B", key_enc="x", secret_enc="x", key_hint="x", testnet=False)
        s.add(key)
        s.flush()
        bot = main.Bot(user_id=admin.id, name="Avto-savdo", mode="live", api_key_id=key.id)
        s.add(bot)
        s.flush()
        t = main.Trade(user_id=admin.id, bot_id=bot.id, symbol="BTCUSDT", side="LONG", leverage=20, mode="live", margin=20,
                       entry_price=100, qty=1, qty_open=0, stop=96, targets=[[104, 100]], status="closed",
                       realized_pnl=52.0, fees=2.0)
        s.add(t)
        s.flush()
        assert wl.allocate(s, t, equity=400.0) == 1
        assert wl.allocate(s, t, equity=400.0) == 0     # takrorlanmaydi
        s.commit()
    assert cl.get("/api/wallet").json()["balance"] == 112.5

    assert cl.post("/api/wallet/withdraw", json={"amount": 500, "dest": "TJMtbJieW1pAZTQuiJLKi4H4nB8pgPWG8E"}).status_code == 400
    for bad in ("nan", "inf", "-inf"):                 # NaN balans tekshiruvini aylanib o'tmasin
        assert cl.post("/api/wallet/withdraw", json={"amount": bad, "dest": "TJMtbJieW1pAZTQuiJLKi4H4nB8pgPWG8E"}).status_code == 400
    wid = cl.post("/api/wallet/withdraw", json={"amount": 12.5, "dest": "TJMtbJieW1pAZTQuiJLKi4H4nB8pgPWG8E"}).json()["id"]
    with main.Session() as s:
        wl.decide(s, wid, True)
        s.commit()
    assert cl.get("/api/wallet").json()["balance"] == 100
