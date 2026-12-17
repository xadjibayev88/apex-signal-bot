# Graph Report - apex-signal-bot  (2026-12-17)

## Corpus Check
- 324 files · ~527,057 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 249 file(s) not represented in the graph (top: .woff2 180, .jsonl 22, .woff 22)
- WARNING: 249 of 983 files seen (25%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 3576 nodes · 7892 edges · 292 communities (193 shown, 99 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 408 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c71a32f3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- service.py
- Termux kanal nusxalovchi
- Billing va to'lovlar
- test_platform.py
- main.py
- auth.py
- Xavfsizlik va shifrlash
- Profile.tsx
- applock.ts
- Chek yuklash
- scripts
- ludo.py
- Liquid glass mikro UI
- wallet.py
- Signals.tsx
- Signal matn parseri
- Binance futures mijozi
- App.tsx
- Install.tsx
- Ijtimoiy kirish
- Docker image CI
- market.py
- Termux dry-run va exchange
- ExchangeError
- db.py
- Termux bot runner
- react
- AppLockGate.tsx
- engine.py
- security.py
- Termux executor
- Termux Binance mijozi
- Test fake Binance
- TS sozlamalari
- Market probe CI
- test_manual.py
- Mavzu almashtirgich
- Test CI
- _admin_signal_photo
- Termux State
- CardsSheet.tsx
- deploy
- text.ts
- time.ts
- autopilot/vendor/gsap.min.js
- nav.js
- ImagePop.tsx
- glass.js
- bir-foiz/vendor/gsap.min.js
- auth.js
- run.sh
- intro/vendor/gsap.min.js
- jurnal/vendor/gsap.min.js
- likvid/vendor/gsap.min.js
- rr-nisbat/vendor/gsap.min.js
- stop-surma/vendor/gsap.min.js
- tiklanish/vendor/gsap.min.js
- tp-uch/vendor/gsap.min.js
- tun/vendor/gsap.min.js
- yurak-akmal/vendor/gsap.min.js
- yurak/vendor/gsap.min.js
- dashboard.py
- panel.py
- index.ts
- probe_market.py
- Ludo.tsx
- ludo.ts
- VelaPin.tsx
- biometric.ts
- is_premium
- test_spa_api.py
- package.json
- json
- r
- r
- r
- r
- r
- r
- r
- r
- r
- r
- r
- r
- test_dashboard.py
- i18n-extract.mjs
- van_westendorp.py
- test_auth.py
- Tween
- Tween
- Tween
- Tween
- Tween
- Tween
- Tween
- Tween
- Tween
- Tween
- Tween
- Tween
- test_ludo.py
- main.tsx
- de
- de
- de
- de
- de
- de
- de
- de
- de
- de
- de
- de
- compile.py
- founder-board
- founder-consumer
- founder-ops
- _tg
- devDependencies
- argparse
- founder-marketing
- founder-offer
- Apex Trade — signal va bot platformasi (Railway)
- Game
- Apex signal bot
- la
- la
- la
- la
- la
- la
- la
- la
- la
- la
- la
- la
- founder-brand
- founder-competitors
- founder-plan
- founder-pricing
- store.tsx
- Ludo
- founder-cfo
- founder-launch
- Board brief: ApexTrader
- coin
- presence.ts
- vite.config.ts
- Fx.tsx
- Board: ApexTrader (2026-11-30)
- Monopoly lens
- Offers lens
- Product lens
- TgApp
- Board
- ib
- ib
- ib
- ib
- ib
- ib
- ib
- ib
- ib
- ib
- ib
- ib
- The three lenses
- installSheetDrag
- test_balance_api
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- ga
- Sd
- dashboard_keyboard
- app_keyboard
- VelaPin
- CLAUDE.md
- idea.md
- engines
- autopilot/assets/fonts/LICENSES.md
- Xb
- Yb
- bir-foiz/assets/fonts/LICENSES.md
- Xb
- Yb
- intro/assets/fonts/LICENSES.md
- materials.md
- Xb
- Yb
- jurnal/assets/fonts/LICENSES.md
- Xb
- Yb
- likvid/assets/fonts/LICENSES.md
- Xb
- Yb
- rr-nisbat/assets/fonts/LICENSES.md
- Xb
- Yb
- stop-surma/assets/fonts/LICENSES.md
- Xb
- Yb
- tiklanish/assets/fonts/LICENSES.md
- Xb
- Yb
- tp-uch/assets/fonts/LICENSES.md
- Xb
- Yb
- tun/assets/fonts/LICENSES.md
- Xb
- Yb
- yurak-akmal/assets/fonts/LICENSES.md
- Xb
- Yb
- yurak/assets/fonts/LICENSES.md
- Xb
- Yb
- verify_google

## God Nodes (most connected - your core abstractions)
1. `User` - 76 edges
2. `Ic()` - 48 edges
3. `react` - 48 edges
4. `ExchangeError` - 46 edges
5. `Signal` - 42 edges
6. `Trade` - 37 edges
7. `Binance` - 32 edges
8. `Order` - 29 edges
9. `parse_signal()` - 29 edges
10. `useAccount()` - 29 edges

## Surprising Connections (you probably didn't know these)
- `run()` --indirect_call--> `msg()`  [INFERRED]
  platform/app/spa_api.py → tests/test_forwarder.py
- `on_signal()` --indirect_call--> `cfg()`  [INFERRED]
  apexbot/bot.py → tests/test_bot.py
- `test_signal_search_and_monthly_stats()` --uses--> `Signal`  [INFERRED]
  platform/tests/test_spa_api.py → platform/app/db.py
- `test_signals_lock_and_stats()` --uses--> `Signal`  [INFERRED]
  platform/tests/test_spa_api.py → platform/app/db.py
- `test_inconsistent_signal_raises()` --uses--> `SignalError`  [INFERRED]
  tests/test_bot.py → apexbot/parser.py

## Import Cycles
- 2-file cycle: `platform/app/main.py -> platform/app/spa_api.py -> platform/app/main.py`
- 2-file cycle: `platform/app/ludo.py -> platform/app/main.py -> platform/app/ludo.py`

## Communities (292 total, 99 thin omitted)

### Community 0 - "service.py"
Cohesion: 0.09
Nodes (34): send_many(), SignalPost, all_stats(), _aware(), bar_closed(), close_text(), config(), due_report() (+26 more)

### Community 1 - "Termux kanal nusxalovchi"
Cohesion: 0.07
Nodes (33): ad_reason(), attach(), attach_comments(), on_comment(), on_new(), clean_signal_text(), comment_allowed(), copy_message() (+25 more)

### Community 2 - "Billing va to'lovlar"
Cohesion: 0.09
Nodes (45): BillingError, _by_tx(), click(), create_card_order(), create_order(), decide_order(), env(), grant() (+37 more)

### Community 3 - "test_platform.py"
Cohesion: 0.08
Nodes (17): purge_signals_window(), auto(), bars(), test_old_or_manual_signals(), test_signals_page_shows_period_stats(), test_strategy_long_short_and_quiet_market(), uptrend_with_pullback(), env() (+9 more)

### Community 4 - "main.py"
Cohesion: 0.05
Nodes (72): Bot, paper_enabled(), admin_dashboard_page(), admin_page(), api_chart(), api_markets(), api_price(), _auth_fail() (+64 more)

### Community 5 - "auth.py"
Cohesion: 0.14
Nodes (21): admin_chats(), confirm_login(), _gc(), handle_update(), is_admin_tg(), login_status(), on_admin_signal(), on_admin_signal_confirm() (+13 more)

### Community 6 - "Xavfsizlik va shifrlash"
Cohesion: 0.13
Nodes (42): PriceAlert, Review, User, _alert(), alerts_add(), alerts_del(), alerts_list(), _auto_bot() (+34 more)

### Community 7 - "Profile.tsx"
Cohesion: 0.09
Nodes (38): AccountCard(), Avatar(), AvatarPicker(), isImageAvatar(), PRESETS, toAvatar(), Folder(), GlassThemeToggle() (+30 more)

### Community 8 - "applock.ts"
Cohesion: 0.30
Nodes (13): clearPin(), cooldownFor(), hashPin(), hex(), isValidPin(), LockRecord, setPin(), store (+5 more)

### Community 9 - "Chek yuklash"
Cohesion: 0.06
Nodes (46): DaysRing(), useSeq(), MAX_RECEIPT_BYTES, postWithProgress(), ReceiptDrop(), receiptProblem(), ReceiptStage, sizeText() (+38 more)

### Community 10 - "scripts"
Cohesion: 0.18
Nodes (11): scripts, ai:off, ai:on, ai:status, build, dev, preview, server (+3 more)

### Community 11 - "ludo.py"
Cohesion: 0.09
Nodes (62): _act(), add_bot(), _apply(), _auth(), _av(), _begin(), _body(), _bot() (+54 more)

### Community 12 - "Liquid glass mikro UI"
Cohesion: 0.08
Nodes (38): morphPaneIn(), CountUp(), HoldButton(), start(), RangeValue(), Roll(), SaveMark(), Folds() (+30 more)

### Community 13 - "wallet.py"
Cohesion: 0.09
Nodes (27): _tg_file(), WalletReceipt, WalletTx, _admin_summary(), _admin_tg_ids(), _receipt_to_admins(), run(), _resend_receipts() (+19 more)

### Community 14 - "Signals.tsx"
Cohesion: 0.06
Nodes (50): BorderBeam(), PriceMeter(), ResultDots(), RollNum(), SwipeConfirm(), SignalChart(), Spark, del() (+42 more)

### Community 15 - "Signal matn parseri"
Cohesion: 0.15
Nodes (21): _num(), parse_signal(), SignalError, cfg(), make(), test_daily_loss_limit_pauses(), test_dry_run_sends_nothing(), test_emergency_stop_cancels_closes_and_pauses() (+13 more)

### Community 17 - "App.tsx"
Cohesion: 0.07
Nodes (39): App(), loaders, Loading(), PageFx(), Pane, PaneBody, Premium, PremiumCelebrate() (+31 more)

### Community 18 - "Install.tsx"
Cohesion: 0.33
Nodes (8): fire(), InstallPill(), installPromptCapture(), inTelegram(), isIos(), PromptEvent, standalone(), useInstall()

### Community 19 - "Ijtimoiy kirish"
Cohesion: 0.09
Nodes (26): AppleAuth, FB, loadScript(), scripts, SocialLogin(), apple(), facebook(), finish() (+18 more)

### Community 20 - "Docker image CI"
Cohesion: 0.09
Nodes (22): runs-on, steps, jobs, image, name, on, push, workflow_dispatch (+14 more)

### Community 21 - "market.py"
Cohesion: 0.10
Nodes (5): BinanceData, Bybit, http_json(), OKX, top_by_market_cap()

### Community 22 - "Termux dry-run va exchange"
Cohesion: 0.19
Nodes (9): main(), d(), floor_step(), position_qty(), round_tick(), SizeError, split_targets(), SymbolRules (+1 more)

### Community 23 - "ExchangeError"
Cohesion: 0.12
Nodes (16): ExchangeError, build_universe(), PublicMarket, Universe, Dead, fail(), fake_http(), http() (+8 more)

### Community 24 - "db.py"
Cohesion: 0.09
Nodes (14): AutoState, signals_stats(), ApiKey, Base, init_db(), Receipt, Visit, _left() (+6 more)

### Community 25 - "Termux bot runner"
Cohesion: 0.16
Nodes (12): main(), run(), emergency(), notify(), on_command(), on_signal(), watch_stop_file(), single_instance() (+4 more)

### Community 26 - "react"
Cohesion: 0.08
Nodes (28): AuroraSky(), lerp(), PALETTE, RGB, SkyPhase, FingerIcon(), Keypad(), KEYS (+20 more)

### Community 27 - "AppLockGate.tsx"
Cohesion: 0.27
Nodes (13): AppLockGate(), waitText(), hasPin(), lockedForMs(), read(), RELOCK_AFTER_MS, bioEnabled(), bioLabel() (+5 more)

### Community 28 - "engine.py"
Cohesion: 0.10
Nodes (28): _publish(), Trade, apply_price(), bot_block_reason(), broadcast_signal(), _client_for(), _close_part(), close_signal() (+20 more)

### Community 29 - "security.py"
Cohesion: 0.28
Nodes (6): api_balance(), check_password(), decrypt(), encrypt(), _fernet(), hash_password()

### Community 30 - "Termux executor"
Cohesion: 0.22
Nodes (6): fmt_result(), is_live(), Executor, Result, risk_reward(), Signal

### Community 33 - "TS sozlamalari"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+8 more)

### Community 34 - "Market probe CI"
Cohesion: 0.14
Nodes (13): jobs, probe, name, on, push, workflow_dispatch, runs-on, steps (+5 more)

### Community 35 - "test_manual.py"
Cohesion: 0.10
Nodes (32): _manual_plan(), _close(), _f(), _lev(), looks_like_open(), looks_like_signal(), ManualError, _ocr_price() (+24 more)

### Community 36 - "Mavzu almashtirgich"
Cohesion: 0.30
Nodes (8): holeState(), stickPose(), ThemeToggle(), draw(), toggle(), step(), wakeHole(), wakePose()

### Community 37 - "Test CI"
Cohesion: 0.18
Nodes (10): jobs, test, name, on, run, uses, with, runs-on (+2 more)

### Community 38 - "_admin_signal_photo"
Cohesion: 0.23
Nodes (6): _admin_signal(), _admin_signal_photo(), _is_admin_tg(), _preview(), image_text(), OcrError

### Community 40 - "CardsSheet.tsx"
Cohesion: 0.10
Nodes (39): AddForm(), save(), BankBadge(), BrandMark(), CardArt(), CardsSheet(), CardTile(), MiniCard() (+31 more)

### Community 41 - "deploy"
Cohesion: 0.25
Nodes (7): build, builder, deploy, healthcheckPath, restartPolicyType, startCommand, $schema

### Community 42 - "text.ts"
Cohesion: 0.36
Nodes (6): checkAnswer(), CheckResult, CheckVerdict, levenshtein(), normalize(), stripAccents()

### Community 43 - "time.ts"
Cohesion: 0.43
Nodes (7): addDays(), dayKey(), daysBetween(), parseDay(), WEEKDAYS_SHORT, weekId(), weekStart()

### Community 44 - "autopilot/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 45 - "nav.js"
Cohesion: 0.48
Nodes (5): get(), go(), runScripts(), setDir(), swap()

### Community 46 - "ImagePop.tsx"
Cohesion: 0.43
Nodes (6): cache, findImage(), Found, ImagePop(), InlineImage(), search()

### Community 48 - "glass.js"
Cohesion: 0.53
Nodes (5): glass(), glassAll(), mapUrl(), pill(), pillFirst()

### Community 49 - "bir-foiz/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 50 - "auth.js"
Cohesion: 0.83
Nodes (3): fail(), hello(), initGoogle()

### Community 60 - "intro/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 61 - "jurnal/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 62 - "likvid/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 63 - "rr-nisbat/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 64 - "stop-surma/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 65 - "tiklanish/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 66 - "tp-uch/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 67 - "tun/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 68 - "yurak-akmal/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 69 - "yurak/vendor/gsap.min.js"
Cohesion: 0.06
Nodes (15): ia(), ie(), ja(), Mc(), Nd(), oa(), Oc(), Od() (+7 more)

### Community 70 - "dashboard.py"
Cohesion: 0.17
Nodes (14): verify_telegram_webapp(), collect_own(), dashboard(), _day(), _day_start(), fetch_peer(), _provider(), public_key_b64() (+6 more)

### Community 71 - "panel.py"
Cohesion: 0.17
Nodes (19): _answer_ok(), check(), deal(), init(), load_state(), main(), _num(), PanelError (+11 more)

### Community 72 - "index.ts"
Cohesion: 0.13
Nodes (26): chooseLanguage(), applyAttrs(), applyText(), ATTRS, cache, cachedTranslate(), compile(), esc() (+18 more)

### Community 73 - "probe_market.py"
Cohesion: 0.16
Nodes (12): analyze(), get(), _levels(), atr(), ema(), rsi(), htf_agrees(), klines() (+4 more)

### Community 74 - "Ludo.tsx"
Cohesion: 0.10
Nodes (22): Anim, AVATARS, Die(), Fx, GOAL, HeroDie(), HOME, LudoProps (+14 more)

### Community 75 - "ludo.ts"
Cohesion: 0.15
Nodes (22): BASE, botPick(), canMove(), Captured, cellOf(), FINISH, inGame(), isSafe() (+14 more)

### Community 76 - "VelaPin.tsx"
Cohesion: 0.27
Nodes (7): PIN_LENGTH, ac(), noise(), sfx, tone(), KEYS, Stage

### Community 77 - "biometric.ts"
Cohesion: 0.38
Nodes (9): b64u(), bioAvailable(), BioRecord, challenge(), enableBio(), errText(), read(), unb64u() (+1 more)

### Community 78 - "is_premium"
Cohesion: 0.18
Nodes (14): active_plan(), is_premium(), env(), signup(), test_card_receipt_approve_grants_premium(), test_click_flow_and_bad_sign(), test_paper_disabled_by_default(), test_payme_flow() (+6 more)

### Community 79 - "test_spa_api.py"
Cohesion: 0.08
Nodes (13): check(), fmt(), _loop(), message(), start(), c(), test_admin_can_close_signal_others_cannot(), test_autotrade_premium_only() (+5 more)

### Community 80 - "package.json"
Cohesion: 0.13
Nodes (18): dependencies, @fontsource/inter-tight@^5.3.1, @fontsource/nunito@^5.3.1, @fontsource/onest@^5.3.2, @fontsource/plus-jakarta-sans@^5.3.1, @fontsource/unbounded@^5.3.1, react@18.3.1, react-dom@18.3.1 (+10 more)

### Community 81 - "json"
Cohesion: 0.22
Nodes (10): main(), analyse(), load(), main(), _money(), NumbersError, report(), sensitivity() (+2 more)

### Community 82 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 83 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 84 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 85 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 86 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 87 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 88 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 89 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 90 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 91 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 92 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 93 - "r"
Cohesion: 0.18
Nodes (16): cb(), dc(), Fo(), gb(), hb(), jb(), kb(), ob() (+8 more)

### Community 94 - "test_dashboard.py"
Cohesion: 0.14
Nodes (6): c(), _init_data(), test_bot_dashboard_command_only_for_admin(), test_fetch_peer_signs_request(), test_start_shows_dashboard_button_only_to_admin(), test_telegram_mini_app_admin_access()

### Community 95 - "i18n-extract.mjs"
Cohesion: 0.16
Nodes (12): add(), ATTRS, DIRS, files, hasWords(), list, looksCode(), NAMES (+4 more)

### Community 96 - "van_westendorp.py"
Cohesion: 0.24
Nodes (8): analyse(), cross(), curves(), _f(), main(), PricingError, read(), report()

### Community 97 - "test_auth.py"
Cohesion: 0.17
Nodes (7): verify_telegram_widget(), env(), test_bot_login_flow(), test_bot_settings_and_admin(), test_receipt_decision_from_bot(), test_widget_and_webapp_verify(), _widget()

### Community 98 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 99 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 100 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 101 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 102 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 103 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 104 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 105 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 106 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 107 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 108 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 109 - "Tween"
Cohesion: 0.21
Nodes (13): _assertThisInitialized(), Hc(), Ic(), jc(), t(), ta(), Timeline(), Tween() (+5 more)

### Community 110 - "test_ludo.py"
Cohesion: 0.25
Nodes (5): test_bots_finish_full_game(), test_capture_but_not_on_safe(), test_exact_finish_and_end(), test_three_sixes_burn_turn(), with_tokens()

### Community 111 - "main.tsx"
Cohesion: 0.17
Nodes (9): toggle(), IconDefs(), installLiveTick(), applyTheme(), initTheme(), resolve(), setThemePref(), ThemePref (+1 more)

### Community 112 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 113 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 114 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 115 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 116 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 117 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 118 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 119 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 120 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 121 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 122 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 123 - "de"
Cohesion: 0.23
Nodes (12): _a(), Be(), $d(), de(), fe(), ka(), ma(), me() (+4 more)

### Community 124 - "compile.py"
Cohesion: 0.35
Nodes (6): compile_plan(), _load_unit_economics(), main(), _read(), _strip_h1(), verdict()

### Community 125 - "founder-board"
Cohesion: 0.20
Nodes (9): founder-board, Output, Rules, Step 0: the idea file, Step 1: brief the board, Step 2: convene, Step 3: the chair's summary, The rule about the three names (+1 more)

### Community 126 - "founder-consumer"
Cohesion: 0.20
Nodes (9): founder-consumer, Honest limits, say them once, Output, Step 1: the target customer, Step 2: the pitch, Step 3: deal and run, Step 4: read it to the user, The brief every buyer gets (+1 more)

### Community 127 - "founder-ops"
Cohesion: 0.20
Nodes (9): founder-ops, Output, Step 1: what the business has to do every day, Step 2: suppliers, Step 3: people, Step 4: routines (SOPs), Step 5: tools, Step 6: licences, permits and insurance (+1 more)

### Community 128 - "_tg"
Cohesion: 0.24
Nodes (7): download_file(), _http_json(), _poll(), setup_bot(), start_bot(), _tg(), run()

### Community 129 - "devDependencies"
Cohesion: 0.20
Nodes (10): devDependencies, @types/node@^22.19.1, @types/react@18.3.12, @types/react-dom@18.3.1, typescript@5.6.3, vitest@2.1.8, @types/node, @types/react (+2 more)

### Community 130 - "argparse"
Cohesion: 0.39
Nodes (4): claude_rows(), codex_rows(), main(), row()

### Community 131 - "founder-marketing"
Cohesion: 0.22
Nodes (8): founder-marketing, Output, Rules, Step 1: read the evidence, Step 2: positioning, Step 3: channels, Step 4: the 30-day campaign, Step 5: budget and numbers

### Community 132 - "founder-offer"
Cohesion: 0.22
Nodes (8): founder-offer, Output, Rules, Step 1: read what is already known, Step 2: the problem list, Step 3: solutions, trimmed and stacked, Step 4: score it, Step 5: re-test it

### Community 133 - "Apex Trade — signal va bot platformasi (Railway)"
Cohesion: 0.22
Nodes (8): Apex Trade — signal va bot platformasi (Railway), Avto-signal (`app/autosig/`), Brend (`brand/`), Imkoniyatlar, Lokal, Muhit o'zgaruvchilari, Premium obuna va to'lovlar (`app/billing.py`), Real savdo

### Community 134 - "Game"
Cohesion: 0.31
Nodes (7): buzz(), Confetti(), Finish(), Game(), corner(), panel(), seatAt()

### Community 135 - "Apex signal bot"
Cohesion: 0.22
Nodes (8): Apex signal bot, Boshqa kanallardan nusxalash (ixtiyoriy), Boshqarish (Telegram → Saved Messages ga yozing), Cheklovlar (halol ro'yxat), Nima qiladi, Real rejimga o'tish, Sozlamalar (`settings.json`), Termux'da o'rnatish

### Community 136 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 137 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 138 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 139 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 140 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 141 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 142 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 143 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 144 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 145 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 146 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 147 - "la"
Cohesion: 0.28
Nodes (9): Aa(), Animation(), Ca(), Da(), la(), na(), Ua(), Va() (+1 more)

### Community 148 - "founder-brand"
Cohesion: 0.25
Nodes (7): founder-brand, Output, Rules, Step 1: read the brief, Step 2: name candidates, Step 3: voice and promise, Step 4: the look, as a brief

### Community 149 - "founder-competitors"
Cohesion: 0.25
Nodes (7): founder-competitors, Output, Step 1: who is there, Step 2: the facts, Step 3: what their customers say, Step 4: the map and the gap, The rules

### Community 150 - "founder-plan"
Cohesion: 0.25
Nodes (7): founder-plan, Output, Rules, Step 1: see what is there, Step 2: the summary, Step 3: compile, Step 4: the one-pager

### Community 151 - "founder-pricing"
Cohesion: 0.25
Nodes (7): founder-pricing, Output, Rules, Step 1: what buyers said, Step 2: what competitors charge, Step 3: what the business needs, Step 4: decide

### Community 152 - "store.tsx"
Cohesion: 0.43
Nodes (6): AppState, Ctx, initial(), load(), Store, StoreProvider()

### Community 153 - "Ludo"
Cohesion: 0.39
Nodes (7): Lobby(), Ludo(), enter(), exit(), leave(), readSession(), saveSession()

### Community 154 - "founder-cfo"
Cohesion: 0.29
Nodes (6): founder-cfo, Output, Rules, Step 1: gather the inputs, Step 2: run it, Step 3: the CFO's note

### Community 155 - "founder-launch"
Cohesion: 0.29
Nodes (6): founder-launch, Output, Step 1: test before you spend, Step 2: the countdown, Step 3: launch day, Step 4: the first 30 days

### Community 156 - "Board brief: ApexTrader"
Cohesion: 0.29
Nodes (6): Board brief: ApexTrader, Distribution and operations, Price, Regulatory context (fact, no conclusion), The idea, Who it is for

### Community 157 - "coin"
Cohesion: 0.40
Nodes (3): coin(), coin_base(), icon()

### Community 158 - "presence.ts"
Cohesion: 0.60
Nodes (4): deviceId(), installPresence(), ping(), source()

### Community 159 - "vite.config.ts"
Cohesion: 0.29
Nodes (5): vite@5.4.11, @vitejs/plugin-react@4.3.4, BUILD, vite, @vitejs/plugin-react

### Community 160 - "Fx.tsx"
Cohesion: 0.31
Nodes (6): Aurora(), FxLayer(), fxOn(), NumberTicker(), PALETTE, Spark

### Community 173 - "Board: ApexTrader (2026-11-30)"
Cohesion: 0.33
Nodes (5): Board: ApexTrader (2026-11-30), Conditions (checklist for the rest of the pack), Risks more than one member raised, The strongest version the board can see, Where they disagree

### Community 174 - "Monopoly lens"
Cohesion: 0.33
Nodes (5): If FUND IF: the conditions, Monopoly lens, The questions I would ask the founder, What is strong, What would kill it (the top 3, most dangerous first)

### Community 175 - "Offers lens"
Cohesion: 0.33
Nodes (5): If FUND IF: the conditions, Offers lens, The questions I would ask the founder, What is strong, What would kill it (the top 3, most dangerous first)

### Community 176 - "Product lens"
Cohesion: 0.33
Nodes (5): If FUND IF: the conditions, Product lens, The questions I would ask the founder, What is strong, What would kill it (the top 3, most dangerous first)

### Community 178 - "Board"
Cohesion: 0.40
Nodes (5): basePos(), Board(), shade(), starPath(), tokenPos()

### Community 179 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 180 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 181 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 182 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 183 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 184 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 185 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 186 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 187 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 188 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 189 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 190 - "ib"
Cohesion: 0.33
Nodes (6): Context(), Db(), Eb(), fb(), ib(), Jw()

### Community 191 - "The three lenses"
Cohesion: 0.40
Nodes (4): The Monopoly lens, The Offers lens, The Product lens, The three lenses

### Community 192 - "installSheetDrag"
Cohesion: 0.60
Nodes (4): installSheetDrag(), end(), reset(), scrolledParent()

### Community 194 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 195 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 196 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 197 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 198 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 199 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 200 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 201 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 202 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 203 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 204 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 205 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 206 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 207 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 208 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 209 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 210 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 211 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 212 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 213 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 214 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 215 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 216 - "ga"
Cohesion: 0.40
Nodes (5): ae(), ga(), ha(), oe(), pe()

### Community 217 - "Sd"
Cohesion: 0.40
Nodes (5): Sd(), Wd(), Xd(), zd(), ze()

### Community 218 - "dashboard_keyboard"
Cohesion: 0.50
Nodes (3): admin_summary(), dashboard_keyboard(), _send_admin()

### Community 219 - "app_keyboard"
Cohesion: 0.67
Nodes (3): app_keyboard(), page_button(), run()

### Community 220 - "VelaPin"
Cohesion: 1.00
Nodes (4): VelaPin(), at(), press(), submit()

## Knowledge Gaps
- **99 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Profile.tsx` to `Fx.tsx`, `Mavzu almashtirgich`, `CardsSheet.tsx`, `Chek yuklash`, `Ludo.tsx`, `Liquid glass mikro UI`, `VelaPin.tsx`, `Signals.tsx`, `ImagePop.tsx`, `package.json`, `App.tsx`, `Install.tsx`, `Ijtimoiy kirish`, `main.tsx`, `store.tsx`, `react`, `AppLockGate.tsx`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Are the 62 inferred relationships involving `User` (e.g. with `check()` and `notify_users()`) actually correct?**
  _`User` has 62 INFERRED edges - model-reasoned connections that need verification._
- **Should `service.py` be split into smaller, more focused modules?**
  _Cohesion score 0.09183673469387756 - nodes in this community are weakly interconnected._
- **Why does `Binance` connect `Binance futures mijozi` to `main.py`, `Xavfsizlik va shifrlash`, `wallet.py`, `market.py`, `engine.py`, `security.py`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._
- **Are the 25 inferred relationships involving `ExchangeError` (e.g. with `expire()` and `_publish()`) actually correct?**
  _`ExchangeError` has 25 INFERRED edges - model-reasoned connections that need verification._
- **Should `Termux kanal nusxalovchi` be split into smaller, more focused modules?**
  _Cohesion score 0.07213114754098361 - nodes in this community are weakly interconnected._
- **Why does `FakeX` connect `Test fake Binance` to `Signal matn parseri`?**
  _High betweenness centrality (0.004) - this node is a cross-community bridge._