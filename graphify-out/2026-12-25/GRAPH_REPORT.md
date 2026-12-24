# Graph Report - Zooprofi  (2026-12-25)

## Corpus Check
- 426 files · ~202,822 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2271 nodes · 4911 edges · 175 communities (122 shown, 53 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 127 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7b9bdae1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- formatPrice
- excel.py
- validate.py
- import-workbench.tsx
- Profile
- main.py
- Zooprofi — Supabase Integration: Connection & Changes
- normalize.ts
- orders-summary.tsx
- payments.py
- promotion-actions.ts
- format.ts
- OrderActions
- orders/route.ts
- api/orders.py
- createClient
- Zooprofi Typography & Design Plan (2026)
- compilerOptions
- dependencies.py
- promos.py
- database.py
- api.ts
- pet-types.ts
- test_addresses.py
- Zooprofi — Excel / OneDrive ↔ Supabase Sync Architecture
- parse/route.ts
- cn
- Product
- products.ts
- categories/[slug]/page.tsx
- types.ts
- components.json
- Zooprofi — SEO Strategy, Templates & Suggestions
- imports.test.ts
- caveman-compress/README.md
- admin/actions.ts
- account/actions.ts
- button.tsx
- map-section.tsx
- api/wishlist.py
- dependencies
- devDependencies
- admin/orders/[id]/page.tsx
- requireStaff
- api/cart.py
- 📋 Remaining Steps (Priority Order)
- wayforpay.ts
- Supabase
- addresses.py
- Changelog
- dispatchPendingNotifications
- checkout/page.tsx
- Changelog
- Writing Guidelines for Postgres References
- InMemoryRateLimiter
- queries/viewed.ts
- app/layout.tsx
- cavecrew/SKILL.md
- Caveman Help
- createPublicClient
- products/[slug]/page.tsx
- reviews.py
- Zooprofi — Pet Products E-Commerce Platform: Project Spec & Roadmap
- contacts.tsx
- Caveman Compress
- caveman/SKILL.md
- Розділи
- shadcn
- caveman-commit
- caveman-explore/package.json
- caveman-learn/package.json
- caveman-review
- test_promos.py
- Image Hosting — Decision Notes (Zooprofi)
- scripts
- @supabase/supabase-js
- database.types.ts
- Section Definitions
- seed-product-placeholders.mjs
- test_cart.py
- [Unreleased]
- Інструкція для команди: перевірка нових функцій
- checkout-form.tsx
- Review Caveman evidence
- Manage eval-gated experiments
- caveman-setup/SKILL.md
- test_orders.py
- test_reviews.py
- Evaluate an optimization observation
- caveman-stats
- test_wishlist.py
- package.json
- excel-sync.ts
- caveman-discover/SKILL.md
- Supabase Postgres Best Practices
- test_users.py
- skills/caveman-learn — the Caveman Learn editing skill (MIT, public)
- caveman-learn skill
- react-dom
- test_products.py
- test_search.py
- mobile-menu.tsx
- caveman-explore/tests/skill-file.test.mjs
- README.md
- src/proxy.ts
- test_health
- next.config.ts
- AGENTS.md
- scripts/__init__.py
- caveman-learn/tests/skill-file.test.mjs
- investigate-first/SKILL.md
- lean-build/SKILL.md
- migration/SKILL.md
- safe-refactor/SKILL.md
- advanced-full-text-search.md
- advanced-jsonb-indexing.md
- conn-idle-timeout.md
- conn-limits.md
- conn-pooling.md
- conn-prepared-statements.md
- data-batch-inserts.md
- data-n-plus-one.md
- data-pagination.md
- data-upsert.md
- lock-advisory.md
- lock-deadlock-prevention.md
- lock-short-transactions.md
- lock-skip-locked.md
- monitor-explain-analyze.md
- monitor-pg-stat-statements.md
- monitor-vacuum-analyze.md
- query-composite-indexes.md
- query-covering-indexes.md
- query-index-types.md
- query-missing-indexes.md
- query-partial-indexes.md
- schema-constraints.md
- schema-data-types.md
- schema-foreign-key-indexes.md
- schema-lowercase-identifiers.md
- schema-partitioning.md
- schema-primary-keys.md
- security-privileges.md
- security-rls-basics.md
- security-rls-performance.md
- _template.md
- surgical-patch/SKILL.md
- verify-and-stop/SKILL.md
- eslint.config.mjs
- exceljs
- react
- tailwind-merge
- postcss.config.mjs

## God Nodes (most connected - your core abstractions)
1. `createClient()` - 85 edges
2. `cn()` - 71 edges
3. `requireStaff()` - 51 edges
4. `formatPrice()` - 48 edges
5. `Profile` - 45 edges
6. `Button()` - 45 edges
7. `createAdminClient()` - 37 edges
8. `Base` - 30 edges
9. `Product` - 28 edges
10. `Order` - 24 edges

## Surprising Connections (you probably didn't know these)
- `main()` --calls--> `createAdminClient()`  [EXTRACTED]
  scripts/telegram-poll.ts → src/lib/supabase/admin.ts
- `main()` --calls--> `handleTelegramUpdate()`  [EXTRACTED]
  scripts/telegram-poll.ts → src/lib/telegram/handler.ts
- `add_cart_item()` --uses--> `Product`  [INFERRED]
  backend/app/api/cart.py → backend/app/models/product.py
- `create_order_endpoint()` --uses--> `Order`  [INFERRED]
  backend/app/api/orders.py → backend/app/models/order.py
- `get_order()` --uses--> `Order`  [INFERRED]
  backend/app/api/orders.py → backend/app/models/order.py

## Import Cycles
- None detected.

## Communities (175 total, 53 thin omitted)

### Community 0 - "formatPrice"
Cohesion: 0.16
Nodes (38): formatPrice(), DispatchSummary, NotificationRow, renderNotification(), resolveAdminChatIds(), buildAdminOrderKeyboard(), buildOrderCustomerKeyboard(), buildPersonalPromoKeyboard() (+30 more)

### Community 1 - "excel.py"
Cohesion: 0.06
Nodes (66): create_subscription(), delete_subscription(), get_sync_logs(), get_sync_status(), graph_webhook(), list_subscriptions(), AsyncSession, delete (+58 more)

### Community 2 - "validate.py"
Cohesion: 0.06
Nodes (56): benchmark_pair(), count_tokens(), main(), print_table(), Path, main(), print_usage(), backup_dir_for() (+48 more)

### Community 3 - "import-workbench.tsx"
Cohesion: 0.11
Nodes (37): AdminOrderRow, Props, statusLabels, statusVariants, statusLabels, AdminProduct, SyncLogRow, WebhookRow (+29 more)

### Community 4 - "Profile"
Cohesion: 0.11
Nodes (43): _extract_email(), get_admin_order(), list_admin_orders(), AsyncSession, get, Profile, put, update_admin_order_status_endpoint() (+35 more)

### Community 5 - "main.py"
Cohesion: 0.10
Nodes (26): health(), health_db(), AsyncSession, get, Settings, cache_delete(), cache_delete_pattern(), cache_get() (+18 more)

### Community 6 - "Zooprofi — Supabase Integration: Connection & Changes"
Cohesion: 0.05
Nodes (38): 10. Migration Summary, 1.1 Credentials, 1.2 Supabase Client Setup, 1. Supabase Project Connection, 2.1 Custom Enums, 2.2 Table Summary, 2.3 Row-Level Security (RLS), 2.4 Triggers (+30 more)

### Community 7 - "normalize.ts"
Cohesion: 0.15
Nodes (33): DetectedWorkbookKind, detectWorkbookKind(), cleanSpaces(), countLeadingSpaces(), detectMixedScriptTokens(), detectTypos(), extractBarcodeSuffix(), extractCellText() (+25 more)

### Community 8 - "orders-summary.tsx"
Cohesion: 0.13
Nodes (19): AccountOrdersPage(), deliveryLabels, OrdersSummary(), calculateCartTotals(), calculatePromoDiscount(), CartPricingItem, FREE_SHIPPING_THRESHOLD, isPromoEligibleForUser() (+11 more)

### Community 9 - "payments.py"
Cohesion: 0.17
Nodes (20): create_payment(), _extract_email(), payment_webhook(), AsyncSession, post, Request, CreatePaymentRequest, CreatePaymentResponse (+12 more)

### Community 10 - "promotion-actions.ts"
Cohesion: 0.09
Nodes (29): AdminProductsPage(), discountPercent(), AdminPromotionsPage(), dynamic, POST(), GET(), PromotionDrawer(), handleClose() (+21 more)

### Community 11 - "format.ts"
Cohesion: 0.18
Nodes (8): AccountViewedPage(), PRESET_PERCENTS, Props, SimpleOption, SimpleProduct, ReviewCard(), formatKyivDate(), kyivEndOfDayFromInput()

### Community 13 - "orders/route.ts"
Cohesion: 0.11
Nodes (30): ALLOWED_PAYMENT_PROVIDERS, POST(), POST(), GET(), POST(), POST(), POST(), Purpose (+22 more)

### Community 14 - "api/orders.py"
Cohesion: 0.20
Nodes (19): create_order_endpoint(), get_order(), AsyncSession, get, post, Profile, CreateOrderRequest, CreateOrderResponse (+11 more)

### Community 15 - "createClient"
Cohesion: 0.11
Nodes (29): AccountPetsPage(), AdminSyncPage(), DELETE(), GET(), POST(), ERROR_CODES, POST(), POST() (+21 more)

### Community 16 - "Zooprofi Typography & Design Plan (2026)"
Cohesion: 0.07
Nodes (28): 10. Research Sources, 1. Font Strategy, 2. Fluid Type Scale (CSS Custom Properties), 3. Logo Sizing, 4. Text Size Improvements (by page), 5. Line Height & Spacing, 6. Responsive / Mobile Considerations, 7. Weight/Font Variation Strategy (+20 more)

### Community 17 - "compilerOptions"
Cohesion: 0.07
Nodes (28): dom, dom.iterable, esnext, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+20 more)

### Community 18 - "dependencies.py"
Cohesion: 0.14
Nodes (21): get_my_orders(), get_my_profile(), AsyncSession, get, Profile, put, update_my_profile(), _get_jwks_client() (+13 more)

### Community 19 - "promos.py"
Cohesion: 0.17
Nodes (25): create_promo(), delete_promo(), list_promos(), AsyncSession, delete, get, patch, post (+17 more)

### Community 20 - "database.py"
Cohesion: 0.22
Nodes (10): do_run_migrations(), run_async_migrations(), run_migrations_online(), Base, OrderItem, PromoCodeUsage, Review, AdminAuditLog (+2 more)

### Community 21 - "api.ts"
Cohesion: 0.16
Nodes (19): loadEnvLocal(), main(), loadEnvLocal(), main(), POST(), callTelegramApi(), createTelegramApiClient(), TelegramCallbackQuery (+11 more)

### Community 22 - "pet-types.ts"
Cohesion: 0.13
Nodes (20): categorizeCreatedDrafts(), POST(), DELETE(), fetchAllPaged(), GET(), PATCH(), RowPatch, updateIdsChunked() (+12 more)

### Community 23 - "test_addresses.py"
Cohesion: 0.39
Nodes (8): make_token(), asyncio, test_address_isolation(), test_addresses_empty(), test_create_address(), test_create_default_address_unset_others(), test_delete_address(), test_update_address()

### Community 24 - "Zooprofi — Excel / OneDrive ↔ Supabase Sync Architecture"
Cohesion: 0.08
Nodes (25): 10. Production Checklist, 1. Decision Tree, 2. Architecture Overview (Business OneDrive Path), 3.1 Create App Registration, 3.2 Generate Client Secret, 3.3 API Permissions, 3. Azure AD App Registration, 4.1 Required Format (+17 more)

### Community 25 - "parse/route.ts"
Cohesion: 0.19
Nodes (23): buildPromoResolution(), isZipXlsx(), parseOptions(), POST(), ActivePromoSnapshot, fetchPaged(), loadActivePromotionsMap(), loadCatalogIndex() (+15 more)

### Community 26 - "cn"
Cohesion: 0.07
Nodes (44): AccountNav(), navItems, CARRIER_OPTIONS, SHIPMENT_STATUS_OPTIONS, ProductToggle(), TextPasteModal(), UserPromoControlsProps, errorLabels (+36 more)

### Community 27 - "Product"
Cohesion: 0.08
Nodes (44): AsyncClient, list_brands(), AsyncSession, get, list_categories(), AsyncSession, get, _build_search_filter() (+36 more)

### Community 28 - "products.ts"
Cohesion: 0.16
Nodes (16): AccountPromotionsPage(), CartPage(), dynamic, metadata, HomePage(), revalidate, SearchPage(), ProductCarousel() (+8 more)

### Community 29 - "categories/[slug]/page.tsx"
Cohesion: 0.14
Nodes (20): handleSubmit(), CategoryPage(), generateMetadata(), generateStaticParams(), Props, revalidate, Category, PetCategoryFields() (+12 more)

### Community 30 - "types.ts"
Cohesion: 0.11
Nodes (22): BatchData, BatchRow, ParsedBlockHeader, PetInference, ApplicablePromo, calculateEffectivePrice(), roundPromoPrice(), SPECIFICITY (+14 more)

### Community 31 - "components.json"
Cohesion: 0.09
Nodes (22): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+14 more)

### Community 32 - "Zooprofi — SEO Strategy, Templates & Suggestions"
Cohesion: 0.09
Nodes (22): 10. Monitoring & Tools, 11. Checklist Before Launch, 1. Core Principles, 2.1 Root Layout (`app/layout.tsx`), 2.2 Dynamic Pages (`generateMetadata`), 2.3 Canonical URLs, 2. Metadata Strategy, 3.1 Product (most important) (+14 more)

### Community 33 - "imports.test.ts"
Cohesion: 0.13
Nodes (16): dynamic, Props, ImportWorkbench(), handlePublish(), handleQuickCreateBrand(), handleRollback(), loadBatch(), patchRows() (+8 more)

### Community 34 - "caveman-compress/README.md"
Cohesion: 0.09
Nodes (20): Before / After, Benchmarks, How It Work, <img src="../../docs/assets/dancing-rock.svg" width="20" height="20" alt="rock"/> Caveman (285 tokens), Install, 📄 Original (706 tokens), Part of Caveman, Security (+12 more)

### Community 35 - "admin/actions.ts"
Cohesion: 0.07
Nodes (41): AdminOrdersPage(), AdminDashboard(), AdminReviewsPage(), AdminUsersPage(), handleRoleUpdate(), OrderShipmentForm(), ProductActions(), toggle() (+33 more)

### Community 36 - "account/actions.ts"
Cohesion: 0.06
Nodes (32): GET(), LoginContent(), SignInAliasPage(), SignUpAliasPage(), SignupContent(), AdminLoginPage(), Logo(), NotificationPreferences() (+24 more)

### Community 37 - "button.tsx"
Cohesion: 0.05
Nodes (36): ProductEdit, Props, metadata, Props, metadata, AddToCartButton(), AddToCartButtonProps, DeleteLocationButton() (+28 more)

### Community 38 - "map-section.tsx"
Cohesion: 0.10
Nodes (23): AdminLocationsPage(), handleCreate(), IconClock(), IconGoogle(), IconMapPin(), IconPhone(), IconProps, IconStar() (+15 more)

### Community 39 - "api/wishlist.py"
Cohesion: 0.18
Nodes (18): add_to_wishlist(), get_wishlist(), AsyncSession, delete, get, post, remove_from_wishlist(), _to_response() (+10 more)

### Community 40 - "dependencies"
Cohesion: 0.10
Nodes (21): @base-ui/react, class-variance-authority, @clerk/nextjs, clsx, lucide-react, next, next-themes, dependencies (+13 more)

### Community 41 - "devDependencies"
Cohesion: 0.10
Nodes (21): eslint, eslint-config-next, devDependencies, eslint, eslint-config-next, shadcn, tailwindcss, @tailwindcss/postcss (+13 more)

### Community 42 - "admin/orders/[id]/page.tsx"
Cohesion: 0.14
Nodes (18): AccountCommunicationsPage(), AdminOrderDetailPage(), Props, AdminProductEditPage(), OrderPage(), OrderStatusForm(), getProductPriceHistory(), OrderShipmentRow (+10 more)

### Community 43 - "requireStaff"
Cohesion: 0.19
Nodes (19): AdminBrandsPage(), dynamic, BrandsManager(), handleAddAlias(), handleCreate(), handleDelete(), handleRemoveAlias(), handleToggle() (+11 more)

### Community 44 - "api/cart.py"
Cohesion: 0.26
Nodes (17): add_cart_item(), delete_cart_item(), get_cart(), _get_or_create_cart(), AsyncSession, delete, get, post (+9 more)

### Community 45 - "📋 Remaining Steps (Priority Order)"
Cohesion: 0.11
Nodes (18): ✅ Done, How to add a new SVG icon, Phase 0: Foundation, Phase 1: Brand & Design, Phase 2: Map & Locations, Phase 3: Reviews Infrastructure, 📋 Remaining Steps (Priority Order), Replacing nav category emojis with SVG icons (+10 more)

### Community 46 - "wayforpay.ts"
Cohesion: 0.22
Nodes (12): POST(), WayForPayWebhookBody, CreatePaymentParams, CreatePaymentResult, PaymentProvider, VerifyPaymentParams, VerifyPaymentResult, buildWayForPayAck() (+4 more)

### Community 47 - "Supabase"
Cohesion: 0.11
Nodes (15): Fix suggestion, Source, What happened, Skill Feedback, Steps, Core Principles, Debugging, Making and Committing Schema Changes (+7 more)

### Community 48 - "addresses.py"
Cohesion: 0.24
Nodes (15): create_address(), delete_address(), get_address(), list_addresses(), AsyncSession, delete, get, patch (+7 more)

### Community 49 - "Changelog"
Cohesion: 0.12
Nodes (16): [1.2.0](https://github.com/supabase/agent-skills/compare/v1.1.1...v1.2.0) (2026-06-02), [1.3.0](https://github.com/supabase/agent-skills/compare/v1.2.0...v1.3.0) (2026-06-05), [1.4.0](https://github.com/supabase/agent-skills/compare/v1.3.0...v1.4.0) (2026-07-10), [1.5.0](https://github.com/supabase/agent-skills/compare/supabase-postgres-best-practices-v1.4.0...supabase-postgres-best-practices-v1.5.0) (2026-07-30), [1.6.0](https://github.com/supabase/agent-skills/compare/supabase-postgres-best-practices-v1.5.0...supabase-postgres-best-practices-v1.6.0) (2026-07-30), Bug Fixes, Bug Fixes, Bug Fixes (+8 more)

### Community 50 - "dispatchPendingNotifications"
Cohesion: 0.36
Nodes (6): GET(), POST(), dispatchPendingNotifications(), getSiteUrl(), isPermanentTelegramError(), timingSafeEqualString()

### Community 51 - "checkout/page.tsx"
Cohesion: 0.21
Nodes (11): GET(), getOrCreateCartId(), hydrateCartItems(), normalizeItems(), POST(), SyncCartItemInput, CheckoutInitialData, CheckoutPage() (+3 more)

### Community 52 - "Changelog"
Cohesion: 0.12
Nodes (15): [0.1.3](https://github.com/supabase/agent-skills/compare/v0.1.2...v0.1.3) (2026-06-02), [0.1.4](https://github.com/supabase/agent-skills/compare/v0.1.3...v0.1.4) (2026-06-05), [0.1.5](https://github.com/supabase/agent-skills/compare/v0.1.4...v0.1.5) (2026-07-10), [0.1.6](https://github.com/supabase/agent-skills/compare/v0.1.5...supabase-v0.1.6) (2026-07-30), [0.1.7](https://github.com/supabase/agent-skills/compare/v0.1.6...supabase-v0.1.7) (2026-08-12), Bug Fixes, Bug Fixes, Bug Fixes (+7 more)

### Community 53 - "Writing Guidelines for Postgres References"
Cohesion: 0.12
Nodes (15): 1. Concrete Transformation Patterns, 2. Error-First Structure, 3. Quantified Impact, 4. Self-Contained Examples, 5. Semantic Naming, Code Example Standards, Comments, Impact Level Guidelines (+7 more)

### Community 54 - "InMemoryRateLimiter"
Cohesion: 0.16
Nodes (9): check_rate_limit(), InMemoryRateLimiter, Request, Per-IP sliding window rate limiter (fallback when Redis is down)., test_inmemory_rate_limiter(), asyncio, test_check_rate_limit_memory_backend(), test_inmemory_rate_limiter_block_after_limit() (+1 more)

### Community 55 - "queries/viewed.ts"
Cohesion: 0.25
Nodes (12): ProductViewTracker(), fetchProductsByIds(), getCurrentViewedProducts(), normalizeProduct(), ViewedItem, ViewedProduct, ViewedRow, parseViewedIds() (+4 more)

### Community 56 - "app/layout.tsx"
Cohesion: 0.09
Nodes (19): inter, metadata, poppins, MobileCategoryMenu(), Providers(), SmoothAnchorLink(), SmoothAnchorLinkProps, UserNav() (+11 more)

### Community 57 - "cavecrew/SKILL.md"
Cohesion: 0.14
Nodes (12): cavecrew, Example chaining, How to invoke, Model overrides, See also, What it does, Auto-clarity (inherited), Chaining patterns (+4 more)

### Community 58 - "Caveman Help"
Cohesion: 0.14
Nodes (12): caveman-help, Example output, How to invoke, See also, What it does, Caveman Help, Configure Default Mode, Deactivate (+4 more)

### Community 59 - "createPublicClient"
Cohesion: 0.31
Nodes (6): POST(), ValidateItemInput, GET(), revalidate, sitemap(), createPublicClient()

### Community 60 - "products/[slug]/page.tsx"
Cohesion: 0.15
Nodes (15): formatAttributeValue(), generateMetadata(), generateStaticParams(), ProductPage(), Props, revalidate, metadata, PromotionsPage() (+7 more)

### Community 61 - "reviews.py"
Cohesion: 0.35
Nodes (9): create_review(), get_product_reviews(), AsyncSession, get, post, CreateReviewRequest, BaseModel, ReviewListResult (+1 more)

### Community 62 - "Zooprofi — Pet Products E-Commerce Platform: Project Spec & Roadmap"
Cohesion: 0.15
Nodes (12): 0. Cleaned-up idea, 1. Recommended Tech Stack, 2. The Excel/OneDrive ↔ Supabase integration: what's actually true in 2026, 3. Database schema (Supabase / Postgres), 4. Admin panel, 5. Step-by-Step Roadmap, 6. Things to double-check before you build, Bottom line (+4 more)

### Community 63 - "contacts.tsx"
Cohesion: 0.10
Nodes (28): AccountLayout(), AccountOverviewPage(), AdminLayout(), nav, Contacts(), handleSaveContacts(), ContactsProps, LogoutButton() (+20 more)

### Community 66 - "Caveman Compress"
Cohesion: 0.17
Nodes (11): Boundaries, Caveman Compress, Compress, Compression Rules, Pattern, Preserve EXACTLY (never modify), Preserve Structure, Process (+3 more)

### Community 67 - "caveman/SKILL.md"
Cohesion: 0.17
Nodes (10): caveman, Example output, How to invoke, See also, What it does, Auto-Clarity, Boundaries, Intensity (+2 more)

### Community 68 - "Розділи"
Cohesion: 0.17
Nodes (11): Admin Console — Zooprofi, `/admin` — Dashboard, `/admin/orders/{id}` — Деталі замовлення, `/admin/orders` — Замовлення, `/admin/products` — Товари, `/admin/sync` — Синхронізація Excel, `/admin/users` — Користувачі, Доступ (+3 more)

### Community 69 - "shadcn"
Cohesion: 0.17
Nodes (11): mcp, shadcn, plugin, $schema, command, enabled, type, @dietrichgebert/ponytail (+3 more)

### Community 70 - "caveman-commit"
Cohesion: 0.18
Nodes (9): caveman-commit, Example output, How to invoke, See also, What it does, Auto-Clarity, Boundaries, Examples (+1 more)

### Community 71 - "caveman-explore/package.json"
Cohesion: 0.18
Nodes (10): description, files, SKILL.md, license, name, private, scripts, test (+2 more)

### Community 72 - "caveman-learn/package.json"
Cohesion: 0.18
Nodes (10): description, files, SKILL.md, license, name, private, scripts, test (+2 more)

### Community 73 - "caveman-review"
Cohesion: 0.18
Nodes (9): caveman-review, Example output, How to invoke, See also, What it does, Auto-Clarity, Boundaries, Examples (+1 more)

### Community 74 - "test_promos.py"
Cohesion: 0.44
Nodes (10): _create_promo(), asyncio, test_create_order_invalid_promo(), test_create_order_with_promo(), test_validate_fixed_promo(), test_validate_fixed_promo_capped_at_subtotal(), test_validate_inactive_and_missing(), test_validate_max_uses() (+2 more)

### Community 75 - "Image Hosting — Decision Notes (Zooprofi)"
Cohesion: 0.18
Nodes (10): Current State, Decision Triggers (revisit when), Image Hosting — Decision Notes (Zooprofi), Migration Notes, Misc, Options Compared (2026 ballpark), Phase 1 (now) — Supabase Storage + next/image (approved), Phase 2 (traffic trigger) — move transforms to edge (+2 more)

### Community 76 - "scripts"
Cohesion: 0.18
Nodes (11): scripts, build, dev, lint, start, test:cart, test:imports, test:notifications (+3 more)

### Community 78 - "database.types.ts"
Cohesion: 0.18
Nodes (10): CompositeTypes, Constants, Database, DatabaseWithoutInternals, DefaultSchema, Enums, Json, Tables (+2 more)

### Community 79 - "Section Definitions"
Cohesion: 0.20
Nodes (9): 1. Query Performance (query), 2. Connection Management (conn), 3. Security & RLS (security), 4. Schema Design (schema), 5. Concurrency & Locking (lock), 6. Data Access Patterns (data), 7. Monitoring & Diagnostics (monitor), 8. Advanced Features (advanced) (+1 more)

### Community 80 - "seed-product-placeholders.mjs"
Cohesion: 0.22
Nodes (8): apply, db, esc(), existing, illustration(), palette, plan, targets

### Community 81 - "test_cart.py"
Cohesion: 0.39
Nodes (8): asyncio, test_add_cart_item(), test_add_cart_item_accumulates_qty(), test_add_inactive_product_fails(), test_cart_requires_auth(), test_delete_cart_item(), test_get_empty_cart(), test_update_cart_item_qty()

### Community 82 - "[Unreleased]"
Cohesion: 0.22
Nodes (8): [0.1.0] — 2026-12-24 (`ccb1712`), Added, Added, Changed, Changelog, Fixed, Fixed, [Unreleased]

### Community 83 - "Інструкція для команди: перевірка нових функцій"
Cohesion: 0.22
Nodes (8): 1. Швидкий старт, 2. Налаштування `.env.local`, 3. База даних (Supabase), 4. Запуск і попередження про Telegram polling, 5. Що перевірити вручну, 6. Автоперевірки, 7. Перед деплоєм у production, Інструкція для команди: перевірка нових функцій

### Community 84 - "checkout-form.tsx"
Cohesion: 0.10
Nodes (21): CheckoutForm(), handleBlur(), handleCityChange(), handleSubmit(), hydrate(), updateField(), validateAll(), DeliveryMethod (+13 more)

### Community 85 - "Review Caveman evidence"
Cohesion: 0.25
Nodes (7): Hard rules, Review Caveman evidence, Step 1 — Load context, Step 2 — Establish baseline, Step 3 — Test the leading explanation with traces, Step 4 — Inspect representative traces, Step 5 — Report

### Community 86 - "Manage eval-gated experiments"
Cohesion: 0.25
Nodes (7): Manage eval-gated experiments, Non-negotiable gates, Step 1 — Load project and experiment, Step 2 — Evaluate evidence, Step 3 — Propose one action, Step 4 — Block unsafe execution, Step 5 — Re-read after external operator action

### Community 87 - "caveman-setup/SKILL.md"
Cohesion: 0.25
Nodes (7): Failure templates (use verbatim, filled in — never soften), Rules (non-negotiable), Step 1 — Find every live LLM callsite, Step 2 — Pick the app slug, Step 3 — Wire each callsite, Step 4 — Verify with one real request, Step 5 — Report

### Community 88 - "test_orders.py"
Cohesion: 0.43
Nodes (7): asyncio, test_create_order_decrements_stock(), test_create_order_insufficient_stock(), test_create_order_product_not_found(), test_create_order_success(), test_get_my_orders(), test_get_order_requires_auth()

### Community 89 - "test_reviews.py"
Cohesion: 0.43
Nodes (7): asyncio, test_create_review(), test_create_review_invalid_rating(), test_create_review_product_not_found(), test_duplicate_review_conflict(), test_get_reviews_empty(), test_unapproved_review_not_listed()

### Community 91 - "Evaluate an optimization observation"
Cohesion: 0.29
Nodes (6): 1. Read the exact observations, 2. Ask the operator to choose, 3. Design a candidate and paired eval, 4. Apply only the approved candidate, 5. Report observations, not savings, Evaluate an optimization observation

### Community 92 - "caveman-stats"
Cohesion: 0.29
Nodes (5): caveman-stats, Example output, How to invoke, See also, What it does

### Community 93 - "test_wishlist.py"
Cohesion: 0.48
Nodes (6): asyncio, test_wishlist_add_and_list(), test_wishlist_add_missing_product(), test_wishlist_empty(), test_wishlist_remove(), test_wishlist_requires_auth()

### Community 94 - "package.json"
Cohesion: 0.29
Nodes (6): allowScripts, sharp@0.34.5, unrs-resolver@1.12.2, name, private, version

### Community 97 - "excel-sync.ts"
Cohesion: 0.38
Nodes (6): getEdgeFunctionHeaders(), syncExcelToDatabase(), SyncResult, SyncRow, syncStockToExcel(), WEBHOOK_CONFIG

### Community 98 - "caveman-discover/SKILL.md"
Cohesion: 0.33
Nodes (5): Step 1 — Inventory the workflows, Step 2 — Name them, Step 3 — Propose, then apply, Step 4 — Verify, Step 5 — Report

### Community 99 - "Supabase Postgres Best Practices"
Cohesion: 0.33
Nodes (5): How to Use, References, Rule Categories by Priority, Supabase Postgres Best Practices, When to Apply

### Community 100 - "test_users.py"
Cohesion: 0.53
Nodes (5): asyncio, test_get_my_profile(), test_get_my_profile_requires_auth(), test_update_my_profile(), test_update_my_profile_partial()

### Community 103 - "skills/caveman-learn — the Caveman Learn editing skill (MIT, public)"
Cohesion: 0.40
Nodes (4): Boundary (binding), Install path, Layout, skills/caveman-learn — the Caveman Learn editing skill (MIT, public)

### Community 104 - "caveman-learn skill"
Cohesion: 0.40
Nodes (4): caveman-learn skill, Honesty, Install, What it does

### Community 106 - "test_products.py"
Cohesion: 0.60
Nodes (4): asyncio, test_list_brands(), test_list_categories(), test_list_products_empty()

### Community 107 - "test_search.py"
Cohesion: 0.60
Nodes (4): asyncio, test_search_no_results(), test_search_pagination(), test_search_product_by_name()

### Community 111 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

### Community 113 - "src/proxy.ts"
Cohesion: 0.50
Nodes (3): config, PROTECTED_PREFIXES, proxy

## Knowledge Gaps
- **659 isolated node(s):** `name`, `version`, `license`, `private`, `type` (+654 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **53 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createClient()` connect `createClient` to `import-workbench.tsx`, `account/actions.ts`, `button.tsx`, `admin/actions.ts`, `orders-summary.tsx`, `admin/orders/[id]/page.tsx`, `requireStaff`, `orders/route.ts`, `checkout/page.tsx`, `pet-types.ts`, `queries/viewed.ts`, `products.ts`, `categories/[slug]/page.tsx`, `contacts.tsx`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Why does `formatPrice()` connect `formatPrice` to `imports.test.ts`, `import-workbench.tsx`, `admin/actions.ts`, `button.tsx`, `orders-summary.tsx`, `admin/orders/[id]/page.tsx`, `format.ts`, `promotion-actions.ts`, `orders/route.ts`, `products/[slug]/page.tsx`, `checkout-form.tsx`, `products.ts`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Why does `requireStaff()` connect `requireStaff` to `admin/actions.ts`, `button.tsx`, `map-section.tsx`, `promotion-actions.ts`, `admin/orders/[id]/page.tsx`, `createClient`, `pet-types.ts`, `parse/route.ts`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Are the 32 inferred relationships involving `Profile` (e.g. with `get_admin_order()` and `list_admin_orders()`) actually correct?**
  _`Profile` has 32 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `license` to the rest of the system?**
  _659 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `excel.py` be split into smaller, more focused modules?**
  _Cohesion score 0.059125085440874914 - nodes in this community are weakly interconnected._
- **Should `validate.py` be split into smaller, more focused modules?**
  _Cohesion score 0.058173076923076925 - nodes in this community are weakly interconnected._