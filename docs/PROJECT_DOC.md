# OPI Marketplace — Documentación Funcional

## 1. Estado actual del proyecto

**Última actualización:** 2026-06-24

**Features completadas:**
- Autenticación con Supabase (login, signup, logout, sesión por cookies)
- CRUD de listings (crear, editar, eliminar) con server actions
- Dashboard de usuario con listados agrupados (active, draft, sold)
- Subida de imágenes a Supabase Storage con previsualización
- Filtros por categoría y rango de precio (vía URL search params)
- i18n inglés/árabe con next-intl, detección por `Accept-Language`, soporte RTL
- Design system base con colores brand, tipografías y spacing custom
- Container queries via `@tailwindcss/container-queries`

**Features en progreso:**
- Ninguna activa

**Deuda técnica conocida:**
- Varios componentes usan `<img>` en vez de `next/image` (ver `listing-card.tsx`, `image-upload.tsx`, `dashboard-listing-card.tsx`, `listings/[id]/page.tsx`)
- Ninguna página exporta `generateMetadata()` propia (solo el locale layout tiene metadata global)
- Los colores de `sidebar` en tailwind config están definidos pero no hay implementación de sidebar
- ESLint ignora `.next/` — no se lintcan los source maps de build
- `hasEnvVars` en `lib/utils.ts` es un check tutorial que podría eliminarse

---

## 2. Stack técnico (versiones exactas)

### Dependencias de producción

| Paquete | Versión | Propósito |
|---------|---------|-----------|
| `next` | latest (15.x) | Framework React con App Router |
| `react` | ^19.0.0 | UI library |
| `react-dom` | ^19.0.0 | Renderizado React |
| `next-intl` | ^4.13.0 | Internacionalización (en/ar) |
| `@supabase/ssr` | latest | Supabase Auth con soporte SSR |
| `@supabase/supabase-js` | latest | Cliente Supabase (DB, Auth, Storage) |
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
2. **next-intl para i18n** — Se usó `localePrefix: "as-needed"` para que la ruta raíz `/` detecte el idioma del navegador. Árabe usa `dir: "rtl"`.
3. **Supabase para todo el backend** — Base de datos PostgreSQL, autenticación y storage de imágenes. No hay Sanity ni CMS externo.
4. **Server Components por defecto** — Solo se usa `"use client"` cuando es necesario (interactividad del usuario, hooks de estado/efecto, contextos).
5. **Spacing custom con prefijo `space-`** — Para no romper la escala default de Tailwind (usada por shadcn/ui), los valores de spacing del design system se definieron como `space-0` a `space-10`.

---

## 3. Arquitectura de componentes

Total: **20 componentes** (7 Server, 13 Client)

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
| `Header` | `components/layout/header.tsx` | Client | Ninguna | Supabase auth + i18n |
| `LocaleSwitcher` | `components/layout/locale-switcher.tsx` | Client | Ninguna | next-intl locale + URL helpers |
| `LoginForm` | `components/login-form.tsx` | Client | div attrs | Supabase auth |
| `SignUpForm` | `components/sign-up-form.tsx` | Client | div attrs | Supabase auth |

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

Definidas en `lib/actions/listings.ts`:

| Acción | Propósito |
|--------|-----------|
| `createListing(formData)` | Crea listing + sube imágenes a Storage. Valida con Zod. Revalida `/listings` y `/dashboard` |
| `updateListing(id, formData)` | Actualiza listing + sube nuevas imágenes. Revalida rutas afectadas |
| `deleteListing(id)` | Elimina listing. Solo el dueño puede eliminar |

### Storage

Bucket: `listing-images` (público). Las imágenes se suben con path `{userId}/{listingId}/{order}-{filename}`.

### Clientes Supabase

- **Server**: `lib/supabase/server.ts` — `createServerClient` de `@supabase/ssr` con manejo de cookies. Usar en Server Components y Server Actions.
- **Client**: `lib/supabase/client.ts` — `createBrowserClient` de `@supabase/ssr`. Usar en Client Components.
- **Storage**: `lib/supabase/storage.ts` — `uploadImage`, `deleteImage`, `getImagePath` para el bucket `listing-images`.

---

## 5. Variables de entorno requeridas

| Variable | Pública | Descripción |
|----------|---------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ Sí | URL del proyecto Supabase (ej: `https://xxxx.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | ✅ Sí | Publishable (o anon) key de Supabase |
| `VERCEL_URL` | ❌ No | Seteada automáticamente en Vercel. Usada como fallback para `metadataBase` |

---

## 6. Rutas del sitio

Todas las rutas tienen el prefijo `[locale]` (en/ar). Con `localePrefix: "as-needed"`, la ruta raíz `/` detecta el idioma del navegador.

| Ruta | Tipo | Data fetch | Componentes clave |
|------|------|-----------|-------------------|
| `/` | Dinámica (searchParams) | `getCategories()`, `getListings()` | Header, CategoryFilter, PriceRangeFilter, ListingGrid |
| `/[locale]/listings` | Dinámica (searchParams) | `getCategories()`, `getListings()` | Header, CategoryFilter, PriceRangeFilter, ListingGrid |
| `/[locale]/listings/[id]` | Dinámica (params) | `getListingById(id)`, `supabase.auth.getUser()` | Header, Badge, galería, info de contacto |
| `/[locale]/dashboard` | Dinámica (auth) | `supabase.auth.getUser()`, `getUserListings()` | Header, DashboardListingCard |
| `/[locale]/dashboard/new` | Dinámica (auth) | `supabase.auth.getUser()`, `getCategories()`, subcategorías | Header, ListingForm (create) |
| `/[locale]/dashboard/[id]/edit` | Dinámica (params + auth) | `supabase.auth.getUser()`, listing query, `getCategories()`, subcategorías | Header, ListingForm (edit) |
| `/[locale]/auth/login` | Estática | Ninguno | LoginForm |
| `/[locale]/auth/signup` | Estática | Ninguno | SignUpForm |

### Protección de rutas
- `/dashboard/*`: redirige a `/auth/login` si no hay sesión
- `/listings/[id]`: muestra 404 si no está activo y el usuario no es el dueño
- `/dashboard/[id]/edit`: muestra 404 si el listing no pertenece al usuario

---

## 7. Design System tokens

### Colores brand

| Token | Valor | Uso |
|-------|-------|-----|
| `primary-main` | `#ebc03f` | Dorado principal (marcas, CTAs) |
| `primary-dark` | `#827254` | Dorado oscuro |
| `primary-light` | `#f9ecc5` | Dorado claro / fondos |
| `text-primary` | `#1c1c1c` | Texto principal |
| `text-secondary` | `#333333` | Texto secundario |
| `text-hint` | `whitesmoke` | Texto de ayuda / placeholder |
| `others-white` | `#ffffff` | Blanco |
| `others-black` | `#000000` | Negro |
| `others-grey-50/100/200/300/400/500` | `#dbdbdb` → `#242424` | Escala de grises |

Uso en clases: `bg-primary-main`, `text-text-primary`, `border-others-grey-100`, etc.

### Colores shadcn/ui (CSS variables)

Definidos en `app/globals.css` como `hsl(var(--variable))`. Soportan dark mode con selector `.dark`.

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

---

## 9. Historial de cambios relevantes

| Fecha | Cambio |
|------|--------|
| 2026-06-24 | **Creación inicial del proyecto** desde el starter Next.js + Supabase. Setup de autenticación, CRUD de listings, dashboard, i18n (en/ar), diseño responsive con Tailwind + shadcn/ui. |
| 2026-06-24 | **Design system actualizado:** se agregaron colores brand (`primary-main`, `text-*`, `others-grey-*`), escala de spacing custom (`space-0` a `space-10`), font sizes (h1-h5, subtitle, body, overline) y border radius. Se instaló `@tailwindcss/container-queries`. Se mapearon fuentes Geist a `font-heading`/`font-body`. |
| 2026-06-24 | **Agentes opencode creados:** `docwriter` (guardián de documentación) y `reviewer` (calidad de código) en `.opencode/agents/`. |
| 2026-06-24 | **Lint cleanup:** Se agregó `.next` a eslint ignore. Se eliminaron imports sin uso. |
| 2026-06-24 | **Documentación inicial** creada (este archivo). |
