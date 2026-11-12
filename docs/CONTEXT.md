# OPI Marketplace — Documentación Funcional

## 1. Estado actual del proyecto

**Última actualización:** 2026-11-12

**Features completadas:**
- Autenticación con Supabase (login, signup, logout, sesión por cookies)
- CRUD de listings (crear, editar, eliminar) con server actions
- Dashboard de usuario con listados agrupados (active, draft, sold)
- Subida de imágenes a Supabase Storage con previsualización
- Filtros por categoría y rango de precio (vía URL search params)
- i18n inglés/árabe con next-intl, `localeDetection: false` (default siempre `/en`), soporte RTL
- Design system base con colores brand, tipografías y spacing custom
- Container queries via `@tailwindcss/container-queries`
- **Navbar redesign** con layout `grid-cols-3`, DropdownMenu para categorías/profile/currency/locale, logged-in state con iconos (Heart, Bell, ShoppingCart), Search centrado con bg-white
- **Multi-step signup flow** (1. Email → 2. Check email → 3. Name + Password + Confirm), server action `signUpWithEmail()`, callback route en `auth/callback/route.ts`
- **Chat MVP (Fase 1 - sin pagos)** — Migraciones SQL (007_conversations, 008_messages, 009_chat_functions), tablas `conversations` (con unique index por listing_id + buyer_id) y `messages` con RLS policies. 3 RPC functions (`get_conversations`, `get_conversation_details`, `get_unread_count`). Server actions en `lib/actions/chat.ts`, queries en `lib/db/chat-queries.ts`. Componentes: `ContactSellerButton`, `ChatList` (con filtro All/Unread), `ChatView` (burbujas estilo chat, polling 5s). Páginas: `/profile/chats` y `/profile/chats/[id]`. Navbar: icono MessageCircle reemplaza ShoppingCart, con badge de no-leídos (polling 30s). Namespace `chat` en i18n.
- **Arreglo de auth para Supabase + Next.js 16** — `createDbClient()` en `lib/supabase/server.ts` extrae session token del server client y crea cliente Supabase con `Authorization: Bearer` explícito, solucionando bug de propagación de cookies entre `@supabase/ssr` 0.12.0 y Next.js 16. Refactorizadas todas las server actions para usar `createDbClient()`.
- **Frontend: "Listings" → "Products"** — Valores de i18n actualizados en `en.json` y `ar.json` ("Listing"/"إعلان" → "Product"/"منتج"). Hardcoded strings reemplazados por i18n keys en `listing-grid.tsx` y `dashboard-listing-card.tsx`. Botón default de shadcn/ui cambiado de `bg-primary` a `bg-text-primary`.
- **Stripe Connect Express** — Integración completa de pagos con Stripe Connect Express. Migración SQL `010_stripe_connect.sql` (campos `stripe_account_id`/`stripe_customer_id` en profiles + tabla `transactions`). Server actions: `createStripeAccount()`, `createOnboardingLink()`, `getStripeStatus()`, `createCheckoutSession()`. Webhook handler en `app/api/stripe/webhook/route.ts` (events: `checkout.session.completed`, `checkout.session.expired`, `payment_intent.payment_failed`, `charge.refunded`). UI: `ConnectButton`, `BuyNowButton`, `SellerStatus`, `TransactionList`. Dashboard de pagos en `/dashboard/stripe`. Platform fee: 5%. Las escrituras en `transactions` se hacen solo con service role (`createAdminClient()` en `createCheckoutSession` y el webhook); la migración `011_transactions_rls_fix.sql` eliminó las políticas INSERT/UPDATE abiertas. Ver `docs/PLAN_STRIPE_CONNECT.md`.

**Features en progreso:**
- Ninguna activa

**Deuda técnica conocida:**
- Varios componentes usan `<img>` en vez de `next/image` (ver `listing-card.tsx`, `image-upload.tsx`, `dashboard-listing-card.tsx`, `listings/[id]/page.tsx`)
- Ninguna página exporta `generateMetadata()` propia (solo el locale layout tiene metadata global)
- Los colores de `sidebar` en tailwind config están definidos pero no hay implementación de sidebar
- ESLint ignora `.next/` — no se lintcan los source maps de build
- `hasEnvVars` en `lib/utils.ts` es un check tutorial que podría eliminarse
- `LocaleSwitcher` y `CurrencySwitcher` existen como componentes standalone pero ya no se usan en el navbar — decidir si se eliminan o se colocan en otro lado (ej. footer)
- `localeDetection: false` está seteado en `i18n/routing.ts` — la ruta raíz `/` siempre redirige a `/en`. Si se quiere detección por navegador, hay que re-activarlo
- **El chat usa polling (setInterval) en vez de Supabase Realtime** — migrar a Realtime subscriptions para producción.
- **No hay límite de caracteres en mensajes** — agregar validación server-side.
- **`chat-queries.ts` depende de RPC functions de PostgreSQL** — si se cambia de DB hay que reimplementarlas.
- **Webhook de Stripe sin idempotencia explícita** — se apoya en que solo actualiza transacciones `pending`. No guarda `event.id`.
- **`payment_intent.payment_failed` solo encuentra transacciones ya vinculadas a un PaymentIntent**; un pago rechazado dentro de Checkout deja la transacción `pending` hasta que la sesión vence (`checkout.session.expired` la pasa a `failed`).

---

## 2. Stack técnico (versiones exactas)

### Dependencias de producción

| Paquete | Versión | Propósito |
|---------|---------|-----------|
| `next` | latest (16.2.9 instalada) | Framework React con App Router; middleware en `proxy.ts` |
| `react` | ^19.0.0 (19.2.7) | UI library |
| `react-dom` | ^19.0.0 | Renderizado React |
| `next-intl` | ^4.13.0 | Internacionalización (en/ar) |
| `@supabase/ssr` | latest (0.12.0) | Supabase Auth con soporte SSR |
| `@supabase/supabase-js` | latest (2.108.2) | Cliente Supabase (DB, Auth, Storage) |
| `tailwindcss` | ^3.4.1 | CSS utility framework |
| `tailwindcss-animate` | ^1.0.7 | Animaciones Tailwind |
| `@tailwindcss/container-queries` | ^0.1.1 | Container queries en Tailwind |
| `class-variance-authority` | ^0.7.1 | Variantes de componentes (`cva`) |
| `clsx` | ^2.1.1 | Merge condicional de clases |
| `tailwind-merge` | ^3.3.0 | Merge inteligente de clases Tailwind |
| `lucide-react` | ^0.511.0 | Iconos SVG |
| `@radix-ui/react-*` | varios (^1.x) | Primitivas UI accesibles (checkbox, dialog, dropdown, label, popover, select, slot, tabs, toast) |
| `react-hook-form` | ^7.79.0 | Manejo de formularios |
| `zod` | ^4.4.3 | Validación de schemas |
| `sonner` | ^2.0.7 | Toast notifications |
| `zustand` | ^5.0.14 | Estado global liviano |
| `date-fns` | ^4.4.0 | Manipulación de fechas |
| `@hookform/resolvers` | ^5.4.0 | Bridge Zod + react-hook-form |
| `stripe` | ^22.3.2 | SDK de Stripe (Connect Express, Checkout, webhooks) |

### Dependencias de desarrollo

| Paquete | Versión | Propósito |
|---------|---------|-----------|
| `typescript` | ^5 | Tipado estático |
| `eslint` | ^9 | Linter |
| `eslint-config-next` | 15.3.1 | Config ESLint para Next.js |
| `@eslint/eslintrc` | ^3 | Compatibilidad ESLint flat config |
| `@types/node` | ^20 | Tipos Node.js |
| `@types/react` | ^19 | Tipos React |
| `@types/react-dom` | ^19 | Tipos React DOM |
| `autoprefixer` | ^10.4.20 | PostCSS autoprefixer |
| `postcss` | ^8 | Procesador CSS |

### Decisiones técnicas (ADRs)

1. **shadcn/ui + Tailwind + CSS variables** — Se eligió CSS variables para los colores del design system (en vez de tokens fijos) para permitir dark mode sin duplicar clases. Los colores brand se agregaron como valores fijos en tailwind config.
2. **next-intl para i18n** — Se usó `localePrefix: "as-needed"`. `localeDetection: false` para que la ruta raíz `/` redirija siempre a `/en` (no detecta navegador). Árabe usa `dir: "rtl"`.
3. **Supabase para todo el backend** — Base de datos PostgreSQL, autenticación y storage de imágenes. No hay Sanity ni CMS externo.
4. **Server Components por defecto** — Solo se usa `"use client"` cuando es necesario (interactividad del usuario, hooks de estado/efecto, contextos).
5. **Spacing custom con prefijo `space-`** — Para no romper la escala default de Tailwind (usada por shadcn/ui), los valores de spacing del design system se definieron como `space-0` a `space-10`.
6. **Chat MVP con polling y RPC functions** — Se priorizó velocidad de desarrollo sobre arquitectura en tiempo real. Se implementó polling vía `setInterval` (5s en `ChatView` para mensajes nuevos, 30s en Navbar para badge de no-leídos) en vez de Supabase Realtime subscriptions para evitar latencia de setup de WebSocket y complejidad de canal. Las consultas de listado de conversaciones, detalles y conteo de no-leídos se implementaron como RPC functions de PostgreSQL (`get_conversations`, `get_conversation_details`, `get_unread_count`) con `SECURITY DEFINER` para acceder a tablas protegidas por RLS de forma eficiente. Las operaciones de escritura (crear conversación, enviar mensaje, marcar como leído) se implementaron como server actions en `lib/actions/chat.ts`. **Deuda aceptada:** migrar a Realtime subscriptions para reducir latencia y polling overhead antes de producción.

---

## 3. Arquitectura de componentes

Total: **39 componentes** (11 Server, 28 Client)

### UI primitives (shadcn/ui) — Server / Props only

| Componente | Archivo | Props clave |
|-----------|---------|-------------|
| `Button` | `components/ui/button.tsx` | `variant`, `size`, `asChild` |
| `Badge` | `components/ui/badge.tsx` | `variant` |
| `Card` (Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter) | `components/ui/card.tsx` | HTML div attrs + `className` |
| `Input` | `components/ui/input.tsx` | Input HTML attrs |
| `Textarea` | `components/ui/textarea.tsx` | Textarea HTML attrs |

### UI primitives — Client / Props only

| Componente | Archivo | Props clave |
|-----------|---------|-------------|
| `Label` | `components/ui/label.tsx` | Label attrs (Radix) |
| `Checkbox` | `components/ui/checkbox.tsx` | Checkbox attrs (Radix) |
| `Select` (Select, SelectTrigger, SelectContent, SelectItem, etc.) | `components/ui/select.tsx` | Radix select attrs |
| `DropdownMenu` (DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, etc.) | `components/ui/dropdown-menu.tsx` | Radix dropdown attrs |

### Feature components

| Componente | Archivo | Tipo | Props | Datos |
|-----------|---------|------|-------|-------|
| `ListingCard` | `components/listings/listing-card.tsx` | Server | `{ listing: ListingWithDetails }` | Props |
| `ListingGrid` | `components/listings/listing-grid.tsx` | Server | `{ listings: ListingWithDetails[] }` | Props |
| `DashboardListingCard` | `components/listings/dashboard-listing-card.tsx` | Client | `{ listing: ListingWithDetails }` | Props + server action `deleteListing` |
| `ListingForm` | `components/listings/listing-form.tsx` | Client | `{ categories, subcategories, initialData? }` | Server actions `createListing`/`updateListing` + i18n |
| `ImageUpload` | `components/listings/image-upload.tsx` | Client | `{ onChange, existingImages?, maxImages? }` | Props + local state |
| `CategoryFilter` | `components/filters/category-filter.tsx` | Client | `{ categories, current? }` | URL search params + i18n |
| `PriceRangeFilter` | `components/filters/price-range-filter.tsx` | Client | Ninguna | URL search params + i18n |
| `Navbar` | `components/layout/navbar.tsx` | Client | Ninguna | `supabase.auth.getUser()`, `onAuthStateChange` subscription |
| `LocaleSwitcher` | `components/layout/locale-switcher.tsx` | Client | Ninguna | next-intl locale + URL helpers — **standalone, no se usa en el navbar** |
| `CurrencySwitcher` | `components/currency/currency-switcher.tsx` | Client | Ninguna | Estado local `useState("AED")` — **standalone, no se usa en el navbar** |
| `InstagramIcon` | `components/ui/icons.tsx` | Server | `{ className? }` | Props |
| `LinkedInIcon` | `components/ui/icons.tsx` | Server | `{ className? }` | Props |
| `LoginForm` | `components/login-form.tsx` | Client | div attrs | Supabase auth — redirect a `/` |
| `SignUpEmailForm` | `components/sign-up-email-form.tsx` | Client | div attrs | Server action `signUpWithEmail()` — solo email + Google disabled |
| `CheckEmailCard` | `components/check-email-card.tsx` | Client | `{ email: string }` | Server action `signUpWithEmail()` (resend) |
| `CompleteSignUpForm` | `components/complete-signup-form.tsx` | Client | div attrs | `supabase.auth.updateUser()` (name + password) |
| `ProfileForm` | `components/profile-form.tsx` | Client | perfil | Server action `updateProfile()` (nombre, teléfono, dirección, avatar) |
| `Footer` | `components/layout/footer.tsx` | Server | Ninguna | Branding UAE Resell + redes |
| `ContactSellerButton` | `components/chat/contact-seller-button.tsx` | Client | listing | `getOrCreateConversation()` |
| `ChatList` | `components/chat/chat-list.tsx` | Client | conversaciones | Filtro All/Unread |
| `ChatView` | `components/chat/chat-view.tsx` | Client | conversación + mensajes | `sendMessage()`, `markAsRead()`, polling 5s |
| `BuyNowButton` | `components/stripe/buy-now-button.tsx` | Client | listing | `createCheckoutSession()` |
| `ConnectButton` | `components/stripe/connect-button.tsx` | Client | estado | `createStripeAccount()` + `createOnboardingLink()` |
| `SellerStatus` | `components/stripe/seller-status.tsx` | Client | estado Stripe | `getStripeStatus()` |
| `TransactionList` | `components/stripe/transaction-list.tsx` | Server | transacciones | Props |
| `Table` | `components/ui/table.tsx` | Server | HTML table attrs | shadcn/ui |

### Navbar — comportamiento interno

El navbar (`components/layout/navbar.tsx`) tiene tres estados visuales:

| Estado | Qué muestra |
|--------|-------------|
| **No autenticado** | Logo + "All Categories" dropdown + "Sell" link (left), Search centrado (center), Sign Up / Login links (right). Mobile: menú hamburguesa con X (lucide-react) |
| **Autenticado + complete-signup** | Logo + categorías + sell + search (sin iconos de usuario) |
| **Autenticado** | Logo + categorías + sell + search (center) + profile DropdownMenu (CircleUser + name + Dashboard/Logout), Heart, Bell, ShoppingCart (right). Mobile: los mismos iconos + dashboard/publish/logout links |

Layout: `grid-cols-3` con `max-w-[1440px]`. Search input: `bg-white`, íconos con `strokeWidth={1}`.

---

## 4. Base de datos (Supabase / PostgreSQL)

### Tablas

**`listings`** — Publicaciones del marketplace

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `user_id` | `uuid` | FK → `profiles.id`, NOT NULL |
| `category_id` | `uuid` | FK → `categories.id`, NOT NULL |
| `title` | `text` | NOT NULL |
| `description` | `text` | NOT NULL |
| `price` | `numeric` | NOT NULL |
| `currency` | `text` | `'AED'` |
| `condition` | `text` | `'new'` o `'used'` |
| `status` | `text` | `'draft'`, `'active'`, `'sold'` o `'expired'` |
| `location` | `text` | Nullable |
| `contact_email` | `text` | Nullable |
| `contact_phone` | `text` | Nullable |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Default `now()` |

**`categories`** — Categorías y subcategorías

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK |
| `name` | `text` | NOT NULL |
| `slug` | `text` | NOT NULL |
| `icon` | `text` | Nullable |
| `parent_id` | `uuid` | Nullable, FK → `categories.id` (para subcategorías) |
| `created_at` | `timestamptz` | Default `now()` |

**`profiles`** — Perfiles de usuario (sincronizados con auth.users)

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK, FK → `auth.users.id` |
| `full_name` | `text` | Nullable |
| `phone` | `text` | Nullable |
| `avatar_url` | `text` | Nullable |
| `address` | `text` | Nullable (006) |
| `stripe_account_id` | `text` | Nullable, cuenta Express del vendedor (010) |
| `stripe_customer_id` | `text` | Nullable (010) |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Default `now()` |

**`listing_images`** — Imágenes asociadas a un listing

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK |
| `listing_id` | `uuid` | FK → `listings.id`, NOT NULL |
| `url` | `text` | NOT NULL (URL pública en Supabase Storage) |
| `order` | `integer` | NOT NULL (0 = imagen principal) |
| `created_at` | `timestamptz` | Default `now()` |

**`conversations`** (007) — Chat entre comprador y vendedor por producto

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK |
| `listing_id` | `uuid` | FK → `listings.id` |
| `buyer_id` / `seller_id` | `uuid` | FK → `profiles.id` |
| `created_at` / `updated_at` | `timestamptz` | |

Índice único `(listing_id, buyer_id)`. RLS: SELECT para comprador o vendedor; INSERT solo si `auth.uid() = buyer_id`.

**`messages`** (008)

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK |
| `conversation_id` | `uuid` | FK → `conversations.id` |
| `sender_id` | `uuid` | FK → `profiles.id` |
| `content` | `text` | NOT NULL, sin límite de largo |
| `created_at` | `timestamptz` | |
| `read_at` | `timestamptz` | Nullable |

RLS: SELECT/UPDATE para participantes; INSERT con `sender_id = auth.uid()` y participante.

**RPC functions** (009, endurecidas en 012; `SECURITY DEFINER`, `search_path = public`, solo `authenticated`): `get_conversations(current_user_id)`, `get_conversation_details(conversation_id, current_user_id)`, `get_unread_count(current_user_id)`. Si `current_user_id` no es `auth.uid()` devuelven vacío (o 0), así que hay que llamarlas con `createDbClient()`.

**`transactions`** (010, 011, 013)

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK |
| `listing_id` | `uuid` | FK → `listings.id` |
| `buyer_id` / `seller_id` | `uuid` | FK → `profiles.id` |
| `amount` / `platform_fee` / `seller_amount` | `numeric` | Calculados en servidor (fee 5%) |
| `currency` | `text` | Default `'AED'` |
| `stripe_checkout_session_id` | `text` | Único (013). Vincula la transacción con la Checkout Session |
| `stripe_payment_intent_id` / `stripe_transfer_id` | `text` | Nullable. El PaymentIntent lo completa el webhook al pagar |
| `status` | `text` | `pending`, `succeeded`, `failed`, `refunded` |
| `created_at` / `updated_at` | `timestamptz` | Trigger de `updated_at` |

RLS: solo SELECT para comprador o vendedor. Sin políticas de escritura: inserta y actualiza el servidor con service role.

### Migraciones

`supabase/migrations/001`–`013`, se aplican a mano en el proyecto remoto, en orden.

### Tipos TypeScript

Definidos en `lib/db/types.ts`:
- `ListingStatus`: `"draft" | "active" | "sold" | "expired"`
- `ListingCondition`: `"new" | "used"`
- `Currency`: `"AED"`
- `Profile`, `Category`, `Listing`, `ListingImage`: interfaces que reflejan las tablas
- `ListingWithDetails`: `Listing & { category: Category | null; images: ListingImage[] }`

### Schema de validación Zod

Definido en `lib/db/schema.ts`:
- `listingFormSchema`: valida title (3-100), description (10-5000), price (positivo), currency (AED), condition, category_id (uuid), location (opcional), contact_email/phone (opcionales), status (draft/active, default active)

### Queries a Supabase

Definidas en `lib/db/queries.ts`:

| Función | Query | Uso |
|---------|-------|-----|
| `getListings(params)` | `listings` + `category` + `listing_images` con filtros opcionales (category, minPrice, maxPrice, status, userId) y paginación | Home, listings page |
| `getListingById(id)` | Single listing con joins | Detalle de listing |
| `getUserListings(userId)` | Listings del usuario ordenados por fecha | Dashboard |
| `getCategories()` | Categorías raíz (parent_id IS NULL) | Filtros, formularios |
| `getSubcategories(parentId)` | Subcategorías por parent | Formularios |

### Server actions

**Listings** (`lib/actions/listings.ts`):

| Acción | Propósito |
|--------|-----------|
| `createListing(formData)` | Crea listing + sube imágenes a Storage. Valida con Zod. Revalida `/listings` y `/dashboard` |
| `updateListing(id, formData)` | Actualiza listing + sube nuevas imágenes. Revalida rutas afectadas |
| `deleteListing(id)` | Elimina listing. Solo el dueño puede eliminar |

**Auth** (`lib/actions/auth.ts`):

| Acción | Propósito |
|--------|-----------|
| `signUpWithEmail(email, locale?)` | Crea usuario en Supabase Auth con password temporal + redirect a callback. Devuelve `{ exists: true }` si el email ya está registrado |

### Storage

Bucket `listing-images` (público): path `{userId}/{listingId}/{order}-{filename}`.
Bucket `avatars` (público, 006): avatares de perfil.

### Clientes Supabase

- **Server**: `lib/supabase/server.ts` — `createServerClient` de `@supabase/ssr` con manejo de cookies. Usar en Server Components y Server Actions.
- **Client**: `lib/supabase/client.ts` — `createBrowserClient` de `@supabase/ssr`. Usar en Client Components.
- **DB con sesión**: `createDbClient()` en `lib/supabase/server.ts` — cliente con `Authorization: Bearer <access_token>`. Usar en server actions y queries después de `auth.getUser()`.
- **Admin**: `lib/supabase/admin.ts` — `createAdminClient()` con service role, solo servidor. Hoy lo usa `createCheckoutSession` para `transactions`; el webhook tiene su propio cliente lazy.
- **Storage**: `lib/supabase/storage.ts` — `uploadImage`, `deleteImage`, `getImagePath` para el bucket `listing-images`.

---

## 5. Variables de entorno requeridas

| Variable | Pública | Descripción |
|----------|---------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ Sí | URL del proyecto Supabase (ej: `https://xxxx.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✅ Sí | Publishable (o anon) key de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | ❌ No | Service role de Supabase (webhook y `createAdminClient()`) |
| `STRIPE_SECRET_KEY` | ❌ No | Secret key de Stripe |
| `STRIPE_WEBHOOK_SECRET` | ❌ No | Secreto de firma del webhook `/api/stripe/webhook` |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | ✅ Sí | Publishable key de Stripe |
| `NEXT_PUBLIC_SITE_URL` | ✅ Sí | URL base del sitio (ej: `http://localhost:3000`). Usada en `signUpWithEmail()` para armar el `emailRedirectTo` del callback |
| `VERCEL_URL` | ❌ No | Seteada automáticamente en Vercel. Usada como fallback para `metadataBase` |

---

## 6. Rutas del sitio

Todas las rutas tienen el prefijo `[locale]` (en/ar). Con `localePrefix: "as-needed"` y `localeDetection: false`, la ruta raíz `/` redirige siempre a `/en`.

| Ruta | Tipo | Data fetch | Componentes clave |
|------|------|-----------|-------------------|
| `/` | Dinámica (searchParams) | `getCategories()`, `getListings()` | Navbar, CategoryFilter, PriceRangeFilter, ListingGrid |
| `/[locale]/listings` | Dinámica (searchParams) | `getCategories()`, `getListings()` | Navbar, CategoryFilter, PriceRangeFilter, ListingGrid |
| `/[locale]/listings/[id]` | Dinámica (params) | `getListingById(id)`, `supabase.auth.getUser()` | Navbar, Badge, galería, info de contacto |
| `/[locale]/dashboard` | Dinámica (auth) | `supabase.auth.getUser()`, `getUserListings()` | Navbar, DashboardListingCard |
| `/[locale]/dashboard/new` | Dinámica (auth) | `supabase.auth.getUser()`, `getCategories()`, subcategorías | Navbar, ListingForm (create) |
| `/[locale]/dashboard/[id]/edit` | Dinámica (params + auth) | `supabase.auth.getUser()`, listing query, `getCategories()`, subcategorías | Navbar, ListingForm (edit) |
| `/[locale]/dashboard/stripe` | Dinámica (auth) | `getStripeStatus()`, transacciones | SellerStatus, ConnectButton, TransactionList |
| `/[locale]/dashboard/stripe/success` | Dinámica (auth) | Ninguno | Retorno del onboarding de Stripe |
| `/[locale]/profile` | Dinámica (auth) | `getProfile()` | ProfileForm |
| `/[locale]/profile/chats` | Dinámica (auth) | `getConversations()` | ChatList |
| `/[locale]/profile/chats/[id]` | Dinámica (auth) | `getConversation()`, `getMessages()` | ChatView |
| `/api/stripe/webhook` | API (POST) | Service role | Webhook de Stripe |
| `/[locale]/auth/login` | Estática | Ninguno | LoginForm (redirect a `/`) |
| `/[locale]/auth/signup` | Estática | Ninguno | SignUpEmailForm (solo email) |
| `/[locale]/auth/signup/check-email` | Dinámica (searchParams) | Ninguno (lee `?email=` de URL) | CheckEmailCard |
| `/[locale]/auth/complete-signup` | Dinámica (auth) | `supabase.auth.getUser()` en useEffect | CompleteSignUpForm (redirect a `/`) |

### Protección de rutas
- `/dashboard/*`: redirige a `/auth/login` si no hay sesión
- `/listings/[id]`: muestra 404 si no está activo y el usuario no es el dueño
- `/dashboard/[id]/edit`: muestra 404 si el listing no pertenece al usuario
- `/auth/complete-signup`: redirige a `/auth/signup` si no hay usuario logueado (verificado en `CompleteSignUpForm` useEffect)
- `/auth/signup/check-email`: no requiere auth (es pantalla intermedia post registro)

### Flujo de registro
1. `GET /auth/signup` → SignUpEmailForm (ingresa email)
2. `POST` via `signUpWithEmail(email, locale)` → crea usuario con password temporal en Supabase, envía email con magic link
3. `GET /auth/signup/check-email?email=X` → CheckEmailCard (pantalla "Revisa tu casilla")
4. Usuario hace clic en el link del email → `GET /auth/callback` → intercambia code por session → redirect a `/auth/complete-signup`
5. `GET /auth/complete-signup` → CompleteSignUpForm (setea password + full_name)
6. `POST` via `supabase.auth.updateUser()` → redirect a `/`

---

## 7. Design System tokens

### Colores brand

Paleta UAE Resell (adoptada el 2026-11-12, reemplaza al dorado). Definida en `tailwind.config.ts`; los mismos hex en `lib/brand.ts` para imágenes generadas.

| Token | Valor | Uso |
|-------|-------|-----|
| `primary-main` | `#0B5D4B` (emerald) | Color principal: navbar, botón default, badges de no leídos |
| `primary-dark` | `#063A30` (deep pine) | Footer, encabezados, chips activos |
| `primary-light` | `#D6EBE3` (mint) | Fondos suaves, avisos |
| `text-primary` | `#063A30` | Texto principal |
| `text-secondary` | `#5B6B64` | Texto secundario, placeholders |
| `sand` / `sand-line` | `#E9DCC3` / `#D9CDB4` | Superficies / bordes |
| `cream` | `#FAF6EE` | Fondo de página, texto sobre emerald |
| `saffron` / `saffron-foreground` | `#F2A316` / `#2A1B02` | Solo acciones de dinero (`<Button variant="money">`) |
| `others-*` | blancos, negro, grises | Heredados |

Logo: `components/brand/logo.tsx` (`Logo`, `LogoMark`, prop `tone`). Íconos y Open Graph generados en `app/[locale]/icon.svg`, `apple-icon.tsx`, `opengraph-image.tsx`, `twitter-image.tsx` (dentro de `[locale]` porque el proxy reescribe todo lo que no es un archivo estático).

### Colores shadcn/ui (CSS variables)

Definidos en `app/globals.css` como `hsl(var(--variable))`. En modo claro están mapeados a la paleta: background cream, primary emerald, secondary/accent sand, border sand-line, ring emerald. El modo `.dark` sigue con los valores neutros del starter.

- `--background`, `--foreground`, `--card`, `--popover`
- `--primary`, `--primary-foreground` (shadcn — distintos de `primary-main`)
- `--secondary`, `--accent`, `--muted`, `--destructive`
- `--border`, `--input`, `--ring`, `--radius`
- `--chart-1` a `--chart-5`
- `--sidebar-*` (definidos en config pero sin implementar)

### Tipografía

**Font families:** Geist (cargada via `next/font/google`), expuesta como:
- `font-heading`: `var(--font-heading), sans-serif` (Geist)
- `font-body`: `var(--font-body), sans-serif` (Geist)
- Variable legacy: `--font-geist-sans`

**Font sizes custom:**

| Clase | Tamaño | Line-height | Font-weight |
|-------|--------|-------------|-------------|
| `text-h1` | 68px | 110% | 500 |
| `text-h2` | 36px | 100% | 700 |
| `text-h3` | 40px | 105% | 600 |
| `text-h4` | 28px | 100% | 700 |
| `text-h5` | 28px | 115% | 700 |
| `text-subtitle-1` | 20px | 100% | 300 |
| `text-subtitle-2` | 16px | 100% | 300 |
| `text-body-1` | 16px | 135% | 300 |
| `text-overline` | 14px | 120% | 300 |

Las escalas default de Tailwind (`text-sm`, `text-base`, `text-lg`, etc.) siguen disponibles.

### Spacing

Escala custom (no reemplaza la default de Tailwind):

| Clase | Valor |
|-------|-------|
| `space-0` | 4px |
| `space-1` | 8px |
| `space-2` | 16px |
| `space-3` | 24px |
| `space-4` | 32px |
| `space-5` | 40px |
| `space-6` | 48px |
| `space-7` | 56px |
| `space-8` | 64px |
| `space-9` | 72px |
| `space-10` | 80px |

### Border radius

| Clase | Valor |
|-------|-------|
| `rounded-sm` | `calc(var(--radius) - 4px)` |
| `rounded-md` | `calc(var(--radius) - 2px)` |
| `rounded-lg` | `var(--radius)` (~8px) |
| `rounded-1` | 8px |
| `rounded-2` | 16px |
| `rounded-3` | 24px |

### Convenciones de código

- **Merge de clases:** usar `cn()` de `@/lib/utils` (wrapper de `clsx` + `tailwind-merge`)
- **Variantes de componentes:** usar `cva()` de `class-variance-authority`
- **Componentes UI:** en `components/ui/` siguiendo shadcn/ui patterns
- **Server Components por defecto**, Client Components solo cuando sea necesario

---

## 8. Decisiones pendientes

- [ ] **Sidebar**: Los colores `sidebar-*` están definidos en tailwind config pero no hay implementación de sidebar. Definir si se va a implementar y con qué estructura.
- [ ] **Migrar `<img>` a `next/image`**: Varios componentes usan `<img>` nativo. Impacta performance (LCP) y best practices de Next.js.
- [ ] **generateMetadata por página**: Solo el locale layout tiene metadata. Cada página debería tener su propia metadata para SEO (especialmente listing detail).
- [ ] **hasEnvVars check**: `lib/utils.ts` tiene un check `hasEnvVars` que es boilerplate del starter. Decidir si mantenerlo o eliminarlo.
- [ ] **Colores brand vs shadcn**: La paleta `primary-main/dark/light` coexiste con `primary` (shadcn). Definir si se unifican o se mantienen separados.
- [ ] **Container queries**: El plugin `@tailwindcss/container-queries` está instalado pero no se usa aún. Definir dónde aplicarlo.
- [ ] **LocaleSwitcher / CurrencySwitcher huérfanos**: Ambos componentes existen como standalone pero ya no se renderizan en el navbar. Decidir si eliminarlos, moverlos al footer, o dejarlos para uso futuro.
- [ ] **localeDetection disabled**: `localeDetection: false` en `i18n/routing.ts` hace que la raíz `/` siempre cargue `/en`. Si se quiere detección por `Accept-Language`, hay que re-activarlo.
- [ ] **Root layout duplicado corregido**: `app/layout.tsx` solía tener tags `<html>` y `<body>` duplicados (por el template del starter). Se corrigió a un layout mínimo que solo retorna `children`. El HTML real está en `app/[locale]/layout.tsx`.

---

## 9. Historial de cambios relevantes

| Fecha | Cambio |
|------|--------|
| 2026-06-24 | **Creación inicial del proyecto** desde el starter Next.js + Supabase. Setup de autenticación, CRUD de listings, dashboard, i18n (en/ar), diseño responsive con Tailwind + shadcn/ui. |
| 2026-06-24 | **Design system actualizado:** se agregaron colores brand (`primary-main`, `text-*`, `others-grey-*`), escala de spacing custom (`space-0` a `space-10`), font sizes (h1-h5, subtitle, body, overline) y border radius. Se instaló `@tailwindcss/container-queries`. Se mapearon fuentes Geist a `font-heading`/`font-body`. |
| 2026-06-24 | **Agentes opencode creados:** `docwriter` (guardián de documentación) y `reviewer` (calidad de código) en `.opencode/agents/`. |
| 2026-06-24 | **Lint cleanup:** Se agregó `.next` a eslint ignore. Se eliminaron imports sin uso. |
| 2026-06-24 | **Documentación inicial** creada (este archivo). |
| 2026-06-30 | **Navbar redesign:** Se reemplazó `components/layout/header.tsx` por `components/layout/navbar.tsx` con layout `grid-cols-3`. LocaleSwitcher y CurrencySwitcher eliminados del navbar (quedan standalone). Login/Signup convertidos a Link con hover color. Search con bg-white centrado. Todos los icons con `strokeWidth={1}`. Logged-in: profile DropdownMenu (CircleUser + name) + Heart + Bell + ShoppingCart. Mobile menu con Menu/X de lucide-react. SubNavbar eliminado. |
| 2026-06-30 | **Multi-step signup flow:** Se reemplazó `SignUpForm` por `SignUpEmailForm` (solo email + Google disabled), `CheckEmailCard`, `CompleteSignUpForm` (Name + Password + Confirm). Nuevas rutas `/auth/signup/check-email` y `/auth/complete-signup`. Server action `signUpWithEmail()` en `lib/actions/auth.ts`. Callback route movida a `app/[locale]/auth/callback/route.ts`. Login y CompleteSignUp redirigen a `/` en vez de `/dashboard`. Botones de forms con `bg-text-primary text-others-white`. |
| 2026-06-30 | **localeDetection: false** seteado en `i18n/routing.ts` — la raíz `/` redirige siempre a `/en`. |
| 2026-06-30 | **Root layout corregido:** `app/layout.tsx` simplificado (eliminados html/body duplicados, solo retorna children). |
| 2026-06-30 | **Assets agregados:** Brand images en `/public/brand/`, favicons en `/public/favicon/`, iconos SVG de Instagram/LinkedIn en `components/ui/icons.tsx`. |
| 2026-11-12 | **Setup de Claude Code:** `CLAUDE.md`, `.claude/launch.json` y subagentes `context-keeper`, `reviewer`, `security-reviewer` en `.claude/agents/`. **Seguridad Stripe:** migración `011_transactions_rls_fix.sql` elimina las políticas INSERT/UPDATE abiertas de `transactions`; `createCheckoutSession` escribe con `createAdminClient()`. CONTEXT.md sincronizado con el código (Next 16, tablas de chat y transacciones, env vars de Stripe). |
| 2026-11-12 | **Seguridad chat:** migración `012_chat_functions_auth.sql` — las RPC del chat solo responden para `auth.uid()`, fijan `search_path` y se revoca `EXECUTE` a `anon`. Sin cambios en la app. |
| 2026-11-12 | **Fix flujo de compra Stripe:** migración `013_transactions_checkout_session.sql` agrega `stripe_checkout_session_id`. `createCheckoutSession` guarda el id de la sesión (el PaymentIntent no existe hasta el pago) y si falla el insert expira la sesión. El webhook busca por sesión, completa el PaymentIntent, solo procesa transacciones `pending` y maneja `checkout.session.expired` para liberar el producto. `success_url` va a `/dashboard/stripe?purchase=success` (con aviso traducido) y `success_url`/`cancel_url` respetan el locale. |
| 2026-11-12 | **Branding nuevo UAE Resell:** paleta emerald/pine/sand/cream/saffron en Tailwind y variables shadcn; `Logo` en navbar y footer; variante `money` de `Button` para Buy now; favicon, apple-icon y Open Graph generados (se eliminaron las imágenes del starter y el `favicon.ico`); metadata del sitio con nombre UAE Resell. |
