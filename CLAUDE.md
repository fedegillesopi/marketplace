# OPI Marketplace (UAE Resell)

Marketplace de usados tipo eBay para Emiratos (Dubai) de Off Plan International, marca "UAE Resell". El estado, las decisiones y las preguntas abiertas están en el roadmap "UAE Resell Roadmap" (https://claude.ai/artifact/LMEZhVHYAfsW2zobxMitSs, fuente en `docs/roadmap/`). Los vendedores publican productos; los compradores no ven el contacto del vendedor: hablan por un chat interno y pagan con Stripe Connect Express. La plataforma retiene el pago en una orden y lo transfiere al vendedor después de la entrega (comisión de referencia 9%, en `lib/marketplace.ts`). Solo AED. Idiomas: inglés (default) y árabe (RTL).

La documentación funcional viva es `docs/CONTEXT.md`: leerla antes de trabajar en una feature. Los planes de cada feature están en `docs/PLAN_*.md`.

**Stack:** Next.js 16 (App Router, `proxy.ts` en lugar de `middleware.ts`), React 19, TypeScript, Tailwind CSS 3 + shadcn/ui, Supabase (Postgres, Auth, Storage) vía `@supabase/ssr`, next-intl 4, Stripe, Zod 4, react-hook-form, pnpm.

## Idioma y estilo

- Responder siempre en español, conciso y directo.
- Docs y planes en español. Código, nombres y commits en inglés.
- No agregar comentarios al código salvo que se pida. Preferir editar archivos existentes antes que crear nuevos.

## Dónde está cada cosa

| Ruta | Qué |
|---|---|
| `app/[locale]/` | Páginas: home, `listings`, `listings/[id]`, `dashboard` (+ `new`, `[id]/edit`, `stripe`, `orders` = compras, `sales`), `profile` (inicio de cuenta + `details`, `chats`), `auth/*`. `dashboard`, `profile` y `ops` comparten el menú lateral `components/account/account-shell.tsx` (en su `layout.tsx`); las páginas usan `AccountPage` como encabezado |
| `app/api/stripe/webhook/route.ts` | Webhook de Stripe (service role, cliente propio con init lazy) |
| `components/ui/` | Primitivas shadcn/ui |
| `components/{listings,chat,stripe,filters,layout,orders,ops,auctions,offers,delivery}/` | Componentes de feature |
| `app/[locale]/ops/` | Panel de operaciones (solo usuarios en la tabla `admins`) |
| `app/api/cron/marketplace/route.ts` | Tareas programadas: cierra subastas vencidas y expira órdenes impagas (`Authorization: Bearer $CRON_SECRET`). Lo llama pg_cron cada 5 min (migración 016, URL y secreto en Supabase Vault) |
| `lib/actions/` | Server actions: `auth`, `listings`, `chat`, `profile`, `stripe`, `orders`, `ops`, `auctions`, `offers`, `delivery` (Buy now, paso de entrega, código de retiro) |
| `lib/db/` | `queries.ts`, `chat-queries.ts` (RPC), `order-queries.ts`, `ops-queries.ts` (service role), `types.ts`, `schema.ts` (Zod) |
| `lib/orders/` | `status.ts` (estados y transiciones), `service.ts` (server-only: transiciones, liberar pago, reembolsos), `create.ts` (crear orden pendiente y su checkout) |
| `lib/auctions/service.ts` | Server-only: crear, cerrar y volver a publicar subastas; ganadores que no pagan |
| `lib/drivers/rules.ts` | Conductores propios: estados, documentos, validación y versión vigente del contrato (`DRIVER_AGREEMENT`) |
| `lib/drivers/{job-rules,jobs,job-sync}.ts` | Tablero de trabajos: reglas, acciones del conductor y de ops (server-only) y sincronización con el estado de la orden. Páginas en `app/[locale]/drivers/jobs` |
| `lib/marketplace.ts` | Reglas de negocio: comisión, retenciones, leave at door, límites, zonas de Dubai y tarifas de entrega provisorias (`quoteDelivery`) |
| `lib/supabase/` | `server.ts` (`createClient`, `createDbClient`), `client.ts`, `storage.ts`, `admin.ts` (service role, solo servidor) |
| `lib/stripe.ts` | `getStripe()` lazy, `platformMetadata()`, `orderReference()` |
| `lib/email/` | `layout.ts` (plantilla HTML de la marca, en/ar), `send.ts` (Resend por API, server-only), `order-emails.ts` (emails por estado de orden, ofertas y cotización) |
| `lib/couriers/quiqup.ts` | Server-only: reservar y cancelar envíos en Quiqup, verificar y aplicar su webhook (`app/api/quiqup/webhook`) |
| `supabase/templates/` | Plantillas de los emails de auth de Supabase (generadas con `pnpm emails:auth`) y pasos para configurar el SMTP de Resend |
| `i18n/` | `routing.ts` (`en`/`ar`, `localePrefix: "as-needed"`, `localeDetection: false`), `navigation.ts`, `request.ts` |
| `messages/{en,ar}.json` | Traducciones; toda clave nueva va en los dos |
| `supabase/migrations/` | SQL numerado `NNN_nombre.sql` (001–025) |
| `tailwind.config.ts`, `app/globals.css` | Tokens del design system |
| `public/brand/` | Logos. Los vigentes son `svg/uae-resell-mark*.svg`; el resto es el branding anterior |
| `.opencode/agents/` | Agentes originales de opencode (los de Claude están en `.claude/agents/`) |

## Comandos

```bash
pnpm dev     # servidor de desarrollo (puerto 3000)
pnpm build   # build de producción
pnpm lint    # ESLint
pnpm exec tsc --noEmit   # chequeo de tipos
pnpm db:copy 11          # copia al portapapeles las migraciones 011 en adelante, en una transacción
pnpm emails:auth         # regenera supabase/templates/*.html desde lib/email/layout.ts
```

No hay tests ni stack local de Supabase: las migraciones se aplican a mano en el proyecto remoto, pegando en el SQL editor de Supabase lo que copia `pnpm db:copy <desde> [hasta]`. No conectarse ni aplicar migraciones al Supabase remoto sin pedirlo.

## Reglas del proyecto

**Next.js 16.** Esta versión tiene cambios respecto de lo que conocés. Ante dudas de API, leer `node_modules/next/dist/docs/`. El middleware es `proxy.ts` (combina next-intl + refresh de sesión de Supabase). Su matcher excluye `api/`: si next-intl toca esas rutas, las reescribe a `/en/api/...` y dan 404.

**Supabase**
- En server actions y queries con usuario: verificar con `createClient().auth.getUser()` y después usar `createDbClient()` para leer/escribir (pasa el access token como `Bearer`; arregla la propagación de cookies de `@supabase/ssr` con Next 16).
- RLS es la autorización real. Toda tabla nueva lleva RLS y políticas por comando.
- Service role solo en código de servidor (`lib/orders/service.ts`, `lib/db/ops-queries.ts`, checkout, webhook), con `import "server-only"` donde corresponda. Nunca importarlo desde un Client Component.
- `orders` y `order_events` solo se escriben con service role; los usuarios solo leen las suyas. Todo cambio de estado pasa por `transitionOrder` (chequea el estado anterior y registra el evento).
- Toda migración nueva: archivo siguiente en `supabase/migrations/`, idempotente cuando se pueda (`IF NOT EXISTS`).
- Subastas: las pujas pasan solo por la función `place_bid` (atómica, con puja máxima automática). La reserva, el líder y el ganador viven en `auction_private`, que ningún usuario puede leer; la posición propia se pide con `my_auction_position`.

**Emails**
- Todo email sale por Resend desde `uaeresell.com` con `renderEmail()` de `lib/email/layout.ts`, en el idioma del usuario (`user_metadata.locale`, guardado al registrarse). Los avisos de orden salen desde `recordOrderEvent` cuando cambia el estado; nunca deben romper la acción que los dispara (try/catch).

**Stripe**
- El fee y los montos se calculan en el servidor, nunca desde el cliente.
- El estado de la orden y el paso del listing a `sold` los decide el webhook, no el redirect de éxito.
- Todo lo que se manda a Stripe (checkout, payment intent, transferencias, reembolsos, cuentas) lleva `platformMetadata()` de `lib/stripe.ts` (`platform: uae_resell`) y la referencia `orderReference()`, porque la cuenta puede tener otros cobros.
- Pago retenido ("separate charges and transfers"): el checkout no lleva `transfer_data`; el pago al vendedor es un `transfer` con `source_transaction` al liberar la orden. Usar idempotency keys en cobros, transferencias y reembolsos.

**i18n**
- Textos visibles con `getTranslations()` (server) / `useTranslations()` (client); nada hardcodeado.
- Navegación con `Link`, `redirect`, `useRouter` de `@/i18n/navigation`, no `next/link`.
- Respetar RTL en árabe (usar `start`/`end` en vez de `left`/`right` cuando aplique).
- En la UI, "listing" se muestra como "Product".

**Design system**
- Paleta UAE Resell (desde 2026-11-12): `primary-main` emerald #0B5D4B (principal), `primary-dark` deep pine #063A30 (encabezados, footer, texto), `primary-light` mint #D6EBE3, `sand` #E9DCC3 (superficies), `sand-line` #D9CDB4 (bordes), `cream` #FAF6EE (fondo), `saffron` #F2A316 **solo para acciones de dinero** (Buy now, pagar): `<Button variant="money">`. Texto: `text-text-primary` (pine), `text-text-secondary` #5B6B64. Nada de colores hex o arbitrarios en JSX; los hex solo viven en `tailwind.config.ts`, `app/globals.css`, `lib/brand.ts` (para `ImageResponse`) y `lib/email/layout.ts` (los emails necesitan estilos inline).
- Logo: `<Logo tone="light|dark" />` y `<LogoMark />` de `components/brand/logo.tsx`. `tone="dark"` sobre fondo emerald/pine.
- Spacing del design system con prefijo `space-0`…`space-10`; tipografía `text-h1`…`text-h5`, `text-subtitle-*`, `text-body-1`, `text-overline`; radios `rounded-1/2/3`.
- `cn()` de `@/lib/utils` para clases; `cva` para variantes. Íconos lucide con `strokeWidth={1}`.
- Botones: variante default (emerald); `money` (saffron) para comprar o pagar.

**Componentes**: Server Components por defecto; `"use client"` solo si hay interactividad o hooks. Export nombrado.

**Secretos**: nunca commitear `.env.local`. Variables en `.env.example`.

## Workflow

- Después de un cambio relevante (componente, migración, ruta, dependencia, decisión técnica), usar el subagente `context-keeper` para actualizar `docs/CONTEXT.md` (incluida una línea en el historial).
- Al cerrar cada tarea que avance el roadmap, actualizar `docs/roadmap/roadmap.json` y republicar el artifact "UAE Resell Roadmap" (https://claude.ai/artifact/LMEZhVHYAfsW2zobxMitSs, slug `9cb0de70-794b-4c21-9a43-66747368ed90`): con las herramientas `claude-artifacts`, `get_artifact` para la versión, `list_files` y `publish_files` subiendo `roadmap.json` (y `index.html` si cambió la página), con `shared_live: "public"` y `artifact_title: "UAE Resell Roadmap"`. La pestaña "How it works" (knowledge base) sale de `docs/roadmap/knowledge.json`: actualizarla cuando cambie una regla o un flujo y publicarla junto con el resto. La página lee ese JSON, así que cualquiera con el link lo ve sin iniciar sesión (no usar la capacidad `db`, que exige login). Estructura: `meta` (`updatedAt`, `branch`, `docUrl`), `phases[]` (`id`, `order`, `label`, `name`, `status`, `goal`, `doneWhen`), `features[]` (`id`, `phase`, `order`, `title`, `status`, `summary`, `howToTest[]`, `done[]`, `missing[]`, `blockedBy[{what, fix}]`, `refs`) y `log[]` (`id`, `date`, `order`, `title`, `detail`), `decisions[]` (`topic`, `decision`, `date`), `rules[]` (`rule`, `value`), `questions[]` (`question`, `note`, `answered`), `risks[]` (`title`, `mitigation`) e `integrations[]` (`name`, `purpose`, `phase`, `status`). `status` es `done`, `in_progress`, `blocked` o `pending`. Textos en inglés. Cada feature terminada lleva "cómo probarlo"; cada una sin terminar, qué falta o qué la bloquea y cómo destrabarla. Las decisiones, reglas base, preguntas abiertas, riesgos e integraciones también viven en ese JSON; el doc "UAE Resell — Roadmap de producto" quedó como histórico y no se actualiza.
- Antes de mergear a `main`, pasar `reviewer` y `security-reviewer` sobre los cambios; presentan un plan de acción y Federico aprueba qué se aplica.
- Ramas: se trabaja en `dev`, PRs a `main`. Remoto: `fedegillesopi/marketplace`.
