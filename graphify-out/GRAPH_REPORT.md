# Graph Report - Zooprofi  (2026-12-25)

## Corpus Check
- 426 files · ~202,937 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2273 nodes · 4915 edges · 189 communities (133 shown, 56 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 127 edges (avg confidence: 0.94)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7b9bdae1`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- handler.ts
- excel.py
- validate.py
- import-workbench.tsx
- admin_service.py
- main.py
- Zooprofi — Supabase Integration: Connection & Changes
- normalize.ts
- cart/utils.ts
- services/__init__.py
- promotion-actions.ts
- promotion-drawer.tsx
- order-actions.tsx
- orders/route.ts
- button.tsx
- createClient
- Zooprofi Typography & Design Plan (2026)
- compilerOptions
- Profile
- promos.py
- account/actions.ts
- products/page.tsx
- pet-types.ts
- conftest.py
- Zooprofi — Excel / OneDrive ↔ Supabase Sync Architecture
- parse/route.ts
- cn
- Product
- products.ts
- pet-categories.ts
- types.ts
- components.json
- Zooprofi — SEO Strategy, Templates & Suggestions
- ImportWorkbench
- caveman-compress/README.md
- admin/actions.ts
- sanitizeRedirectPath
- cart-client.tsx
- map-section.tsx
- api/wishlist.py
- dependencies
- devDependencies
- app/orders/[id]/page.tsx
- brand-actions.ts
- database.py
- 📋 Remaining Steps (Priority Order)
- wayforpay.ts
- Supabase
- addresses.py
- Changelog
- parse-promotions.ts
- cart/route.ts
- Changelog
- Writing Guidelines for Postgres References
- InMemoryRateLimiter
- queries/viewed.ts
- app/layout.tsx
- cavecrew/SKILL.md
- Caveman Help
- server.ts
- formatPrice
- reviews.py
- Zooprofi — Pet Products E-Commerce Platform: Project Spec & Roadmap
- contacts.tsx
- wishlist.tsx
- profile.ts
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
- createAdminClient
- Evaluate an optimization observation
- caveman-stats
- test_wishlist.py
- package.json
- telegram.test.ts
- normalizePhoneE164
- excel-sync.ts
- caveman-discover/SKILL.md
- Supabase Postgres Best Practices
- test_users.py
- categories/[slug]/page.tsx
- sms-auth-form.tsx
- skills/caveman-learn — the Caveman Learn editing skill (MIT, public)
- caveman-learn skill
- react-dom
- test_products.py
- test_search.py
- checkout/page.tsx
- mobile-menu.tsx
- caveman-explore/tests/skill-file.test.mjs
- README.md
- WishlistView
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
- issuePersonalPromoCode
- react
- import/page.tsx
- tailwind-merge
- postcss.config.mjs
- AdminUsersPage
- MobileCategoryMenu
- reviews/page.tsx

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
- `update_admin_order_status_endpoint()` --uses--> `AdminOrderStatusUpdate`  [INFERRED]
  backend/app/api/admin/orders.py → backend/app/schemas/admin.py
- `list_admin_products()` --uses--> `Profile`  [INFERRED]
  backend/app/api/admin/products.py → backend/app/models/user.py
- `create_admin_product_endpoint()` --uses--> `Profile`  [INFERRED]
  backend/app/api/admin/products.py → backend/app/models/user.py
- `update_admin_product_endpoint()` --uses--> `Profile`  [INFERRED]
  backend/app/api/admin/products.py → backend/app/models/user.py

## Import Cycles
- None detected.

## Communities (189 total, 56 thin omitted)

### Community 0 - "handler.ts"
Cohesion: 0.08
Nodes (63): loadEnvLocal(), main(), loadEnvLocal(), main(), GET(), POST(), POST(), dispatchPendingNotifications() (+55 more)

### Community 1 - "excel.py"
Cohesion: 0.07
Nodes (59): create_subscription(), delete_subscription(), get_sync_logs(), get_sync_status(), graph_webhook(), list_subscriptions(), AsyncSession, delete (+51 more)

### Community 2 - "validate.py"
Cohesion: 0.06
Nodes (56): benchmark_pair(), count_tokens(), main(), print_table(), Path, main(), print_usage(), backup_dir_for() (+48 more)

### Community 3 - "import-workbench.tsx"
Cohesion: 0.13
Nodes (32): statusLabels, SyncLogRow, WebhookRow, AdminUserRow, Props, roleLabels, roleVariants, SimpleBrand (+24 more)

### Community 4 - "admin_service.py"
Cohesion: 0.12
Nodes (32): create_admin_product_endpoint(), list_admin_products(), AsyncSession, get, post, Profile, put, update_admin_product_endpoint() (+24 more)

### Community 5 - "main.py"
Cohesion: 0.11
Nodes (21): health(), health_db(), AsyncSession, get, cache_delete(), cache_delete_pattern(), cache_get(), cache_set() (+13 more)

### Community 6 - "Zooprofi — Supabase Integration: Connection & Changes"
Cohesion: 0.05
Nodes (38): 10. Migration Summary, 1.1 Credentials, 1.2 Supabase Client Setup, 1. Supabase Project Connection, 2.1 Custom Enums, 2.2 Table Summary, 2.3 Row-Level Security (RLS), 2.4 Triggers (+30 more)

### Community 7 - "normalize.ts"
Cohesion: 0.17
Nodes (22): DetectedWorkbookKind, detectWorkbookKind(), BRAND_ALIAS_MAP, countLeadingSpaces(), detectMixedScriptTokens(), detectTypos(), extractCellText(), extractTextWarnings() (+14 more)

### Community 8 - "cart/utils.ts"
Cohesion: 0.25
Nodes (11): POST(), calculateCartTotals(), calculatePromoDiscount(), CartPricingItem, FREE_SHIPPING_THRESHOLD, isPromoEligibleForUser(), PromoDiscountInput, roundMoney() (+3 more)

### Community 9 - "services/__init__.py"
Cohesion: 0.11
Nodes (31): create_payment(), _extract_email(), payment_webhook(), AsyncSession, post, Request, Settings, validate_image() (+23 more)

### Community 10 - "promotion-actions.ts"
Cohesion: 0.10
Nodes (27): AdminPromotionsPage(), dynamic, POST(), GET(), PromotionDrawer(), handleClose(), handleSubmit(), resetForm() (+19 more)

### Community 11 - "promotion-drawer.tsx"
Cohesion: 0.40
Nodes (4): PRESET_PERCENTS, Props, SimpleOption, SimpleProduct

### Community 12 - "order-actions.tsx"
Cohesion: 0.14
Nodes (9): errorLabels, OrderActions(), handleSave(), OrderActionsProps, PersonalData(), handleSave(), PetSummary, Profile (+1 more)

### Community 13 - "orders/route.ts"
Cohesion: 0.16
Nodes (19): ALLOWED_PAYMENT_PROVIDERS, POST(), GET(), POST(), POST(), GET(), enqueueAdminNewOrderNotifications(), getPaymentProvider() (+11 more)

### Community 14 - "button.tsx"
Cohesion: 0.12
Nodes (12): ProductEdit, Props, DeleteLocationButton(), DeleteProductButton(), FilterKey, TextPasteModal(), ApplyPromoButtonProps, LogoutButton() (+4 more)

### Community 15 - "createClient"
Cohesion: 0.18
Nodes (13): AccountPetsPage(), AdminSyncPage(), DELETE(), GET(), POST(), ERROR_CODES, POST(), GET() (+5 more)

### Community 16 - "Zooprofi Typography & Design Plan (2026)"
Cohesion: 0.07
Nodes (28): 10. Research Sources, 1. Font Strategy, 2. Fluid Type Scale (CSS Custom Properties), 3. Logo Sizing, 4. Text Size Improvements (by page), 5. Line Height & Spacing, 6. Responsive / Mobile Considerations, 7. Weight/Font Variation Strategy (+20 more)

### Community 17 - "compilerOptions"
Cohesion: 0.07
Nodes (28): dom, dom.iterable, esnext, **/*.mts, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules (+20 more)

### Community 18 - "Profile"
Cohesion: 0.08
Nodes (51): _extract_email(), get_admin_order(), list_admin_orders(), AsyncSession, get, Profile, put, update_admin_order_status_endpoint() (+43 more)

### Community 19 - "promos.py"
Cohesion: 0.18
Nodes (23): create_promo(), delete_promo(), list_promos(), AsyncSession, delete, get, patch, post (+15 more)

### Community 20 - "account/actions.ts"
Cohesion: 0.12
Nodes (18): NotificationPreferences(), togglePref(), NotificationPreferencesProps, PersonalPromoToggle(), handleToggle(), PetsManager(), handleDelete(), handleSubmit() (+10 more)

### Community 21 - "products/page.tsx"
Cohesion: 0.14
Nodes (14): AdminOrderRow, AdminOrdersPage(), Props, statusLabels, statusVariants, AdminDashboard(), AdminProduct, AdminProductsPage() (+6 more)

### Community 22 - "pet-types.ts"
Cohesion: 0.12
Nodes (20): categorizeCreatedDrafts(), POST(), DELETE(), fetchAllPaged(), GET(), PATCH(), RowPatch, updateIdsChunked() (+12 more)

### Community 23 - "conftest.py"
Cohesion: 0.14
Nodes (24): AsyncClient, auth_client(), client(), db_session(), event_loop(), make_token(), override_get_db(), AsyncSession (+16 more)

### Community 24 - "Zooprofi — Excel / OneDrive ↔ Supabase Sync Architecture"
Cohesion: 0.08
Nodes (25): 10. Production Checklist, 1. Decision Tree, 2. Architecture Overview (Business OneDrive Path), 3.1 Create App Registration, 3.2 Generate Client Secret, 3.3 API Permissions, 3. Azure AD App Registration, 4.1 Required Format (+17 more)

### Community 25 - "parse/route.ts"
Cohesion: 0.17
Nodes (25): buildPromoResolution(), isZipXlsx(), parseOptions(), POST(), ActivePromoSnapshot, fetchPaged(), loadActivePromotionsMap(), loadCatalogIndex() (+17 more)

### Community 26 - "cn"
Cohesion: 0.09
Nodes (31): PasswordInput(), emptyForm, FormState, genderLabels, Pet, ProductGallery(), ProductGalleryProps, ProductReviewsProps (+23 more)

### Community 27 - "Product"
Cohesion: 0.11
Nodes (32): list_brands(), AsyncSession, get, list_categories(), AsyncSession, get, _build_search_filter(), get_product() (+24 more)

### Community 28 - "products.ts"
Cohesion: 0.15
Nodes (18): AccountPromotionsPage(), CartPage(), dynamic, metadata, HomePage(), revalidate, SearchPage(), ProductCarousel() (+10 more)

### Community 29 - "pet-categories.ts"
Cohesion: 0.20
Nodes (12): handleSubmit(), Category, PetCategoryFields(), choosePet(), PET_ICONS, PetIcon(), Props, SearchFilters() (+4 more)

### Community 30 - "types.ts"
Cohesion: 0.15
Nodes (16): BatchData, BatchRow, PetInference, ApplicablePromo, calculateEffectivePrice(), roundPromoPrice(), SPECIFICITY, CandidateMatch (+8 more)

### Community 31 - "components.json"
Cohesion: 0.09
Nodes (22): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+14 more)

### Community 32 - "Zooprofi — SEO Strategy, Templates & Suggestions"
Cohesion: 0.09
Nodes (22): 10. Monitoring & Tools, 11. Checklist Before Launch, 1. Core Principles, 2.1 Root Layout (`app/layout.tsx`), 2.2 Dynamic Pages (`generateMetadata`), 2.3 Canonical URLs, 2. Metadata Strategy, 3.1 Product (most important) (+14 more)

### Community 33 - "ImportWorkbench"
Cohesion: 0.22
Nodes (13): ImportWorkbench(), handlePublish(), handleQuickCreateBrand(), handleRollback(), loadBatch(), patchRows(), submitText(), uploadFile() (+5 more)

### Community 34 - "caveman-compress/README.md"
Cohesion: 0.09
Nodes (20): Before / After, Benchmarks, How It Work, <img src="../../docs/assets/dancing-rock.svg" width="20" height="20" alt="rock"/> Caveman (285 tokens), Install, 📄 Original (706 tokens), Part of Caveman, Security (+12 more)

### Community 35 - "admin/actions.ts"
Cohesion: 0.13
Nodes (31): toggle(), ReviewsModerator(), adjustStock(), adjustUserBonus(), AdminLocationRow, AdminProductRow, AdminReviewRow, ALLOWED_CARRIERS (+23 more)

### Community 36 - "sanitizeRedirectPath"
Cohesion: 0.14
Nodes (12): GET(), LoginContent(), SignInAliasPage(), SignUpAliasPage(), SignupContent(), AdminLoginPage(), Logo(), ActiveSession (+4 more)

### Community 37 - "cart-client.tsx"
Cohesion: 0.08
Nodes (28): AccountOrdersPage(), AddToCartButton(), AddToCartButtonProps, ApplyPromoButton(), BuyNowButton(), BuyNowButtonProps, CartButton(), CartClient() (+20 more)

### Community 38 - "map-section.tsx"
Cohesion: 0.11
Nodes (21): AdminLocationsPage(), handleCreate(), IconClock(), IconGoogle(), IconMapPin(), IconPhone(), IconProps, IconStar() (+13 more)

### Community 39 - "api/wishlist.py"
Cohesion: 0.18
Nodes (18): add_to_wishlist(), get_wishlist(), AsyncSession, delete, get, post, remove_from_wishlist(), _to_response() (+10 more)

### Community 40 - "dependencies"
Cohesion: 0.10
Nodes (21): @base-ui/react, class-variance-authority, @clerk/nextjs, clsx, lucide-react, next, next-themes, dependencies (+13 more)

### Community 41 - "devDependencies"
Cohesion: 0.10
Nodes (21): eslint, eslint-config-next, devDependencies, eslint, eslint-config-next, shadcn, tailwindcss, @tailwindcss/postcss (+13 more)

### Community 42 - "app/orders/[id]/page.tsx"
Cohesion: 0.14
Nodes (19): AccountCommunicationsPage(), AdminOrderDetailPage(), Props, AdminProductEditPage(), Props, CARRIER_OPTIONS, OrderShipmentForm(), SHIPMENT_STATUS_OPTIONS (+11 more)

### Community 43 - "brand-actions.ts"
Cohesion: 0.17
Nodes (18): AdminBrandsPage(), dynamic, BrandsManager(), handleAddAlias(), handleCreate(), handleDelete(), handleRemoveAlias(), handleToggle() (+10 more)

### Community 44 - "database.py"
Cohesion: 0.14
Nodes (26): do_run_migrations(), run_async_migrations(), run_migrations_online(), add_cart_item(), delete_cart_item(), get_cart(), _get_or_create_cart(), AsyncSession (+18 more)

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

### Community 50 - "parse-promotions.ts"
Cohesion: 0.22
Nodes (15): cleanSpaces(), extractBarcodeSuffix(), parseExclusionClause(), getKyivNowParts(), guessBrandHint(), isIgnoredTitleLine(), isValidCalendarDate(), kyivEndOfDayIso() (+7 more)

### Community 51 - "cart/route.ts"
Cohesion: 0.48
Nodes (6): GET(), getOrCreateCartId(), hydrateCartItems(), normalizeItems(), POST(), SyncCartItemInput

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
Cohesion: 0.15
Nodes (8): inter, metadata, poppins, Providers(), SmoothAnchorLink(), SmoothAnchorLinkProps, CartProvider(), cartReducer()

### Community 57 - "cavecrew/SKILL.md"
Cohesion: 0.14
Nodes (12): cavecrew, Example chaining, How to invoke, Model overrides, See also, What it does, Auto-clarity (inherited), Chaining patterns (+4 more)

### Community 58 - "Caveman Help"
Cohesion: 0.14
Nodes (12): caveman-help, Example output, How to invoke, See also, What it does, Caveman Help, Configure Default Mode, Deactivate (+4 more)

### Community 59 - "server.ts"
Cohesion: 0.14
Nodes (15): POST(), ValidateItemInput, GET(), generateStaticParams(), revalidate, sitemap(), getActiveProductSlugs(), MyReview (+7 more)

### Community 60 - "formatPrice"
Cohesion: 0.14
Nodes (20): AccountViewedPage(), OrderPage(), formatAttributeValue(), generateMetadata(), ProductPage(), Props, revalidate, metadata (+12 more)

### Community 61 - "reviews.py"
Cohesion: 0.35
Nodes (9): create_review(), get_product_reviews(), AsyncSession, get, post, CreateReviewRequest, BaseModel, ReviewListResult (+1 more)

### Community 62 - "Zooprofi — Pet Products E-Commerce Platform: Project Spec & Roadmap"
Cohesion: 0.15
Nodes (12): 0. Cleaned-up idea, 1. Recommended Tech Stack, 2. The Excel/OneDrive ↔ Supabase integration: what's actually true in 2026, 3. Database schema (Supabase / Postgres), 4. Admin panel, 5. Step-by-Step Roadmap, 6. Things to double-check before you build, Bottom line (+4 more)

### Community 63 - "contacts.tsx"
Cohesion: 0.22
Nodes (9): AccountOverviewPage(), Contacts(), ContactsProps, getLastDelivery(), formatPhoneDisplay(), isSyntheticEmail(), isSyntheticSmsEmail(), isSyntheticTelegramEmail() (+1 more)

### Community 64 - "wishlist.tsx"
Cohesion: 0.20
Nodes (12): UserNav(), WishlistButton(), WishlistDetailButton(), WishlistLink(), parseWishlistIds(), useWishlist(), WishlistAction, WishlistContext (+4 more)

### Community 65 - "profile.ts"
Cohesion: 0.19
Nodes (11): AccountLayout(), AdminLayout(), nav, AccountNav(), navItems, ProgressBar(), AccountSidebarStats, getAccountSidebarStats() (+3 more)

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
Cohesion: 0.15
Nodes (12): DeliveryMethod, EMPTY_FORM, FieldDef, FIELDS, FormKey, FormState, Combobox(), handleKeyDown() (+4 more)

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

### Community 90 - "createAdminClient"
Cohesion: 0.29
Nodes (10): POST(), Props, DELETE(), deriveSafeAuthorName(), GET(), PATCH(), POST(), revalidateProductReviewPaths() (+2 more)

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

### Community 95 - "telegram.test.ts"
Cohesion: 0.25
Nodes (10): POST(), Purpose, sanitizePostgrestSearch(), BotOrderSummary, LinkedProfileRow, TelegramTokenRow, buildTelegramDeepLink(), generateAuthToken() (+2 more)

### Community 96 - "normalizePhoneE164"
Cohesion: 0.22
Nodes (12): CheckoutForm(), handleBlur(), handleCityChange(), handleSubmit(), hydrate(), updateField(), validateAll(), formatPhone() (+4 more)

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

### Community 101 - "categories/[slug]/page.tsx"
Cohesion: 0.36
Nodes (7): CategoryPage(), generateMetadata(), generateStaticParams(), Props, revalidate, getPetCategory(), getActiveCategorySlugs()

### Community 102 - "sms-auth-form.tsx"
Cohesion: 0.38
Nodes (6): clerkErrorMessage(), SmsAuthForm(), handleVerifySubmit(), sendCode(), SmsAuthFormProps, SmsCompletePayload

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

### Community 108 - "checkout/page.tsx"
Cohesion: 0.40
Nodes (5): CheckoutInitialData, CheckoutPage(), DeliveryMethodAlias, dynamic, isWayForPayConfigured()

### Community 111 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

### Community 113 - "src/proxy.ts"
Cohesion: 0.50
Nodes (3): config, PROTECTED_PREFIXES, proxy

### Community 164 - "issuePersonalPromoCode"
Cohesion: 0.33
Nodes (5): UserPromoControls(), handleIssuePromo(), handleSaveTags(), issuePersonalPromoCode(), updateUserPromoTags()

### Community 174 - "AdminUsersPage"
Cohesion: 0.50
Nodes (4): AdminUsersPage(), handleRoleUpdate(), getAdminUsers(), updateUserRole()

## Knowledge Gaps
- **659 isolated node(s):** `name`, `version`, `license`, `private`, `type` (+654 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **56 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createClient()` connect `createClient` to `import-workbench.tsx`, `cart/utils.ts`, `orders/route.ts`, `button.tsx`, `account/actions.ts`, `pet-types.ts`, `products.ts`, `pet-categories.ts`, `admin/actions.ts`, `cart-client.tsx`, `app/orders/[id]/page.tsx`, `cart/route.ts`, `queries/viewed.ts`, `server.ts`, `formatPrice`, `contacts.tsx`, `profile.ts`, `createAdminClient`, `telegram.test.ts`, `normalizePhoneE164`, `checkout/page.tsx`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Why does `formatPrice()` connect `formatPrice` to `normalizePhoneE164`, `ImportWorkbench`, `handler.ts`, `import-workbench.tsx`, `cart-client.tsx`, `cart/utils.ts`, `app/orders/[id]/page.tsx`, `promotion-drawer.tsx`, `promotion-actions.ts`, `button.tsx`, `checkout-form.tsx`, `products/page.tsx`, `products.ts`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Why does `requireStaff()` connect `admin/actions.ts` to `issuePersonalPromoCode`, `promotion-actions.ts`, `brand-actions.ts`, `AdminUsersPage`, `createClient`, `products/page.tsx`, `pet-types.ts`, `parse/route.ts`, `reviews/page.tsx`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Are the 32 inferred relationships involving `Profile` (e.g. with `get_admin_order()` and `list_admin_orders()`) actually correct?**
  _`Profile` has 32 INFERRED edges - model-reasoned connections that need verification._
- **What connects `name`, `version`, `license` to the rest of the system?**
  _659 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `handler.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07859649122807018 - nodes in this community are weakly interconnected._
- **Should `excel.py` be split into smaller, more focused modules?**
  _Cohesion score 0.06542443064182195 - nodes in this community are weakly interconnected._