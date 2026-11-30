# Graph Report - apex-signal-bot  (2026-11-30)

## Corpus Check
- 152 files · ~117,022 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: (none) 7, .webmanifest 2, .example 1)

## Summary
- 1271 nodes · 3078 edges · 60 communities (43 shown, 17 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 222 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Tanga tahlili (chart)
- Termux kanal nusxalovchi
- Billing va to'lovlar
- Termux bot holati
- FastAPI main sahifalar
- Telegram login bot
- Xavfsizlik va shifrlash
- SPA avatar va paketlar
- PIN qulf
- Chek yuklash
- SPA package.json
- Klassik auth va paper
- Liquid glass mikro UI
- Telegram xabar yuborish
- Profil Binance UI
- Signal matn parseri
- Binance futures mijozi
- SPA App qobig'i
- SPA effektlar
- Ijtimoiy kirish
- Docker image CI
- Bozor ma'lumot manbalari
- Termux dry-run va exchange
- Top-200 universe
- Avto-signal modellari
- Termux bot runner
- Hisob va Auth ekrani
- Forwarder sozlash
- Signal e'lon va sizing
- Savdo dvigateli
- Termux executor
- Termux Binance mijozi
- Test fake Binance
- TS sozlamalari
- Market probe CI
- Social login oqimi
- Mavzu almashtirgich
- Test CI
- PublicMarket fallback
- Termux State
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 48
- Community 49
- Community 50
- Community 56

## God Nodes (most connected - your core abstractions)
1. `User` - 50 edges
2. `ExchangeError` - 42 edges
3. `Signal` - 33 edges
4. `Trade` - 32 edges
5. `react` - 31 edges
6. `Binance` - 30 edges
7. `parse_signal()` - 29 edges
8. `Order` - 27 edges
9. `Ic()` - 25 edges
10. `copy_message()` - 24 edges

## Surprising Connections (you probably didn't know these)
- `on_signal()` --indirect_call--> `cfg()`  [INFERRED]
  apexbot/bot.py → tests/test_bot.py
- `test_split_sums_to_total_and_merges_dust()` --calls--> `split_targets()`  [EXTRACTED]
  tests/test_bot.py → apexbot/sizing.py
- `cfg()` --calls--> `validate()`  [EXTRACTED]
  tests/test_bot.py → apexbot/config.py
- `FakeX` --uses--> `ExchangeError`  [INFERRED]
  tests/test_bot.py → apexbot/exchange.py
- `make()` --calls--> `Executor`  [EXTRACTED]
  tests/test_bot.py → apexbot/executor.py

## Import Cycles
- 2-file cycle: `platform/app/main.py -> platform/app/spa_api.py -> platform/app/main.py`

## Communities (60 total, 17 thin omitted)

### Community 0 - "Tanga tahlili (chart)"
Cohesion: 0.06
Nodes (44): analyze(), get(), _levels(), atr(), ema(), rsi(), AutoState, SignalPost (+36 more)

### Community 1 - "Termux kanal nusxalovchi"
Cohesion: 0.07
Nodes (33): ad_reason(), attach(), attach_comments(), on_comment(), on_new(), clean_signal_text(), comment_allowed(), copy_message() (+25 more)

### Community 2 - "Billing va to'lovlar"
Cohesion: 0.07
Nodes (44): active_plan(), BillingError, _by_tx(), click(), create_card_order(), create_order(), env(), grant() (+36 more)

### Community 3 - "Termux bot holati"
Cohesion: 0.05
Nodes (20): auto(), bars(), test_old_or_manual_signals(), test_signals_page_shows_period_stats(), test_strategy_long_short_and_quiet_market(), uptrend_with_pullback(), env(), signup() (+12 more)

### Community 4 - "FastAPI main sahifalar"
Cohesion: 0.07
Nodes (30): api_chart(), api_markets(), api_price(), auth_tg_start(), bots_page(), chart_page(), dashboard(), email_check() (+22 more)

### Community 5 - "Telegram login bot"
Cohesion: 0.06
Nodes (33): admin_summary(), app_keyboard(), confirm_login(), _gc(), handle_update(), _http_json(), is_admin_tg(), login_status() (+25 more)

### Community 6 - "Xavfsizlik va shifrlash"
Cohesion: 0.12
Nodes (34): ApiKey, api_balance(), check_password(), decrypt(), encrypt(), _fernet(), hash_password(), _auto_bot() (+26 more)

### Community 7 - "SPA avatar va paketlar"
Cohesion: 0.08
Nodes (34): dependencies, react@18.3.1, react-dom@18.3.1, Avatar(), AvatarPicker(), isImageAvatar(), PRESETS, toAvatar() (+26 more)

### Community 8 - "PIN qulf"
Cohesion: 0.10
Nodes (36): AppLockGate(), waitText(), Keypad(), KEYS, LockScreen(), PinPad(), at(), submit() (+28 more)

### Community 9 - "Chek yuklash"
Cohesion: 0.09
Nodes (26): MAX_RECEIPT_BYTES, postWithProgress(), ReceiptDrop(), receiptProblem(), ReceiptStage, sizeText(), BILLS, BURST (+18 more)

### Community 10 - "SPA package.json"
Cohesion: 0.07
Nodes (33): description, devDependencies, @types/node@^22.19.1, @types/react@18.3.12, @types/react-dom@18.3.1, typescript@5.6.3, vite@5.4.11, @vitejs/plugin-react@4.3.4 (+25 more)

### Community 11 - "Klassik auth va paper"
Cohesion: 0.14
Nodes (30): paper_enabled(), _auth_fail(), auth_google(), _auth_ok(), auth_tg_webapp(), auth_tg_widget(), back(), bot_delete() (+22 more)

### Community 12 - "Liquid glass mikro UI"
Cohesion: 0.11
Nodes (28): GlassRefraction(), start(), RangeValue(), Roll(), SaveMark(), PullToRefresh(), resist(), ViviFill() (+20 more)

### Community 13 - "Telegram xabar yuborish"
Cohesion: 0.10
Nodes (26): send_many(), notify_users(), decide_order(), is_premium(), paynet_link(), Order, User, admin_page() (+18 more)

### Community 14 - "Profil Binance UI"
Cohesion: 0.12
Nodes (28): Ic(), BinanceCard(), KeySheet(), save(), Coin(), Filter, SignalCard(), Signals() (+20 more)

### Community 15 - "Signal matn parseri"
Cohesion: 0.14
Nodes (21): _num(), parse_signal(), SignalError, cfg(), make(), test_daily_loss_limit_pauses(), test_dry_run_sends_nothing(), test_emergency_stop_cancels_closes_and_pauses() (+13 more)

### Community 17 - "SPA App qobig'i"
Cohesion: 0.11
Nodes (22): App(), loaders, Loading(), morphPaneIn(), Pane, PaneBody, Premium, Profile (+14 more)

### Community 18 - "SPA effektlar"
Cohesion: 0.11
Nodes (15): COLORS, CountUp(), IconDefs(), IconName, P, S, UNDO_MS, UndoStrip() (+7 more)

### Community 19 - "Ijtimoiy kirish"
Cohesion: 0.11
Nodes (18): AppleAuth, FB, scripts, Window, inTelegram(), tgInitData(), TgWebApp, tgWebApp() (+10 more)

### Community 20 - "Docker image CI"
Cohesion: 0.09
Nodes (22): runs-on, steps, jobs, image, name, on, push, workflow_dispatch (+14 more)

### Community 21 - "Bozor ma'lumot manbalari"
Cohesion: 0.13
Nodes (5): BinanceData, Bybit, http_json(), OKX, top_by_market_cap()

### Community 22 - "Termux dry-run va exchange"
Cohesion: 0.23
Nodes (8): main(), d(), floor_step(), position_qty(), round_tick(), SizeError, split_targets(), SymbolRules

### Community 23 - "Top-200 universe"
Cohesion: 0.16
Nodes (14): ExchangeError, build_universe(), Universe, Dead, fail(), fake_http(), http(), test_all_sources_down_raises() (+6 more)

### Community 24 - "Avto-signal modellari"
Cohesion: 0.12
Nodes (7): Base, Bot, init_db(), Receipt, lifespan(), purge_signals_window(), test_purge_window()

### Community 25 - "Termux bot runner"
Cohesion: 0.19
Nodes (12): main(), run(), emergency(), notify(), on_command(), on_signal(), watch_stop_file(), single_instance() (+4 more)

### Community 26 - "Hisob va Auth ekrani"
Cohesion: 0.14
Nodes (13): AccountCard(), HoldButton(), AndroidAuth, androidGoogle(), AuthScreen(), nativeGoogle(), Field, GoogleId (+5 more)

### Community 28 - "Signal e'lon va sizing"
Cohesion: 0.22
Nodes (9): _publish(), _open_live(), d(), floor_step(), position_qty(), round_tick(), SizeError, split_targets() (+1 more)

### Community 29 - "Savdo dvigateli"
Cohesion: 0.18
Nodes (11): bot_block_reason(), broadcast_signal(), _client_for(), close_trade(), default_split(), live_enabled(), _loop(), open_trade() (+3 more)

### Community 30 - "Termux executor"
Cohesion: 0.20
Nodes (7): fmt_result(), is_live(), Executor, Result, risk_reward(), Signal, test_parses_apex_format_and_ignores_author_capital()

### Community 33 - "TS sozlamalari"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+8 more)

### Community 34 - "Market probe CI"
Cohesion: 0.14
Nodes (13): jobs, probe, name, on, push, workflow_dispatch, runs-on, steps (+5 more)

### Community 35 - "Social login oqimi"
Cohesion: 0.21
Nodes (12): loadScript(), SocialLogin(), apple(), facebook(), finish(), newCode(), openTelegram(), telegram() (+4 more)

### Community 36 - "Mavzu almashtirgich"
Cohesion: 0.30
Nodes (8): holeState(), stickPose(), ThemeToggle(), draw(), toggle(), step(), wakeHole(), wakePose()

### Community 37 - "Test CI"
Cohesion: 0.18
Nodes (10): jobs, test, name, on, run, uses, with, runs-on (+2 more)

### Community 40 - "Community 40"
Cohesion: 0.40
Nodes (6): Trade, apply_price(), _close_part(), _sync_signal(), tick(), signal_close()

### Community 41 - "Community 41"
Cohesion: 0.25
Nodes (7): build, builder, deploy, healthcheckPath, restartPolicyType, startCommand, $schema

### Community 42 - "Community 42"
Cohesion: 0.36
Nodes (6): checkAnswer(), CheckResult, CheckVerdict, levenshtein(), normalize(), stripAccents()

### Community 43 - "Community 43"
Cohesion: 0.43
Nodes (7): addDays(), dayKey(), daysBetween(), parseDay(), WEEKDAYS_SHORT, weekId(), weekStart()

### Community 44 - "Community 44"
Cohesion: 0.24
Nodes (4): coin(), coin_base(), forbidden(), icon()

### Community 45 - "Community 45"
Cohesion: 0.48
Nodes (5): get(), go(), runScripts(), setDir(), swap()

### Community 46 - "Community 46"
Cohesion: 0.43
Nodes (6): cache, findImage(), Found, ImagePop(), InlineImage(), search()

### Community 48 - "Community 48"
Cohesion: 0.53
Nodes (5): glass(), glassAll(), mapUrl(), pill(), pillFirst()

### Community 50 - "Community 50"
Cohesion: 0.83
Nodes (3): fail(), hello(), initGoogle()

## Knowledge Gaps
- **17 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `http_json()` connect `Bozor ma'lumot manbalari` to `Forwarder sozlash`, `Top-200 universe`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Are the 41 inferred relationships involving `User` (e.g. with `notify_users()` and `active_plan()`) actually correct?**
  _`User` has 41 INFERRED edges - model-reasoned connections that need verification._
- **Should `Tanga tahlili (chart)` be split into smaller, more focused modules?**
  _Cohesion score 0.061569416498993966 - nodes in this community are weakly interconnected._
- **Why does `ExchangeError` connect `Top-200 universe` to `Tanga tahlili (chart)`, `FastAPI main sahifalar`, `Xavfsizlik va shifrlash`, `PublicMarket fallback`, `Community 40`, `Klassik auth va paper`, `Binance futures mijozi`, `Bozor ma'lumot manbalari`, `Forwarder sozlash`, `Signal e'lon va sizing`, `Savdo dvigateli`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Are the 22 inferred relationships involving `ExchangeError` (e.g. with `expire()` and `_publish()`) actually correct?**
  _`ExchangeError` has 22 INFERRED edges - model-reasoned connections that need verification._
- **Should `Termux kanal nusxalovchi` be split into smaller, more focused modules?**
  _Cohesion score 0.07191961924907457 - nodes in this community are weakly interconnected._
- **Why does `react` connect `SPA effektlar` to `Mavzu almashtirgich`, `SPA avatar va paketlar`, `PIN qulf`, `Chek yuklash`, `SPA package.json`, `Liquid glass mikro UI`, `Community 46`, `Profil Binance UI`, `SPA App qobig'i`, `Ijtimoiy kirish`, `Hisob va Auth ekrani`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._