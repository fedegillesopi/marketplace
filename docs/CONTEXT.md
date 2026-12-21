# OPI Marketplace — Documentación Funcional

## 1. Estado actual del proyecto

**Última actualización:** 2026-12-17 (rama `dev`; fase 4 y cron mergeados en el PR #12; fase 2 (entrega) en `ac452c6`, páginas de marketing en `8cd93cb`, `runPageMaintenance` en `b8cb167`, etiquetado de Stripe, payouts diarios, liberación automática y comprobante en `a3dfb7a`; emails con Resend e integración con Quiqup en `68204b5`; Delivery portal de ops en `52380f4`/`ce5a75f`; rediseño del área de cuenta en la rama `feature/account-ui` (desde `dev`), sin commitear)

**Features completadas:**
- Autenticación con Supabase (login, signup, logout, sesión por cookies)
- CRUD de listings (crear, editar, eliminar) con server actions
- Dashboard de usuario con listados agrupados (active, sold, reserved, expired, draft)
- Subida de imágenes a Supabase Storage con previsualización
- Filtros por categoría y rango de precio (vía URL search params). Desde el 2026-11-19 `?category=` acepta slug o id e incluye subcategorías (`resolveCategoryIds()`); antes filtrar por categoría devolvía vacío porque navbar y `CategoryFilter` mandan el slug
- i18n inglés/árabe con next-intl, `localeDetection: false` (default siempre `/en`), soporte RTL
- Design system base con colores brand, tipografías y spacing custom
- Container queries via `@tailwindcss/container-queries`
- **Navbar redesign** con layout `grid-cols-3`, DropdownMenu para categorías/profile/currency/locale, logged-in state con iconos (Heart, Bell, ShoppingCart), Search centrado con bg-white
- **Multi-step signup flow** (1. Email → 2. Check email → 3. Name + Password + Confirm), server action `signUpWithEmail()`, callback route en `auth/callback/route.ts`
- **Chat** — Migraciones 007–009, tablas `conversations` (unique por listing_id + buyer_id) y `messages` con RLS. 3 RPC (`get_conversations`, `get_conversation_details`, `get_unread_count`). Server actions en `lib/actions/chat.ts` (mensajes de hasta 2000 caracteres, validado en el servidor), queries en `lib/db/chat-queries.ts`. `ChatView` usa Supabase Realtime (con fallback de 30 s) desde la fase 4. Páginas `/profile/chats` y `/profile/chats/[id]`. Navbar: badge de no leídos (polling 30 s).
- **Arreglo de auth para Supabase + Next.js 16** — `createDbClient()` en `lib/supabase/server.ts` extrae session token del server client y crea cliente Supabase con `Authorization: Bearer` explícito, solucionando bug de propagación de cookies entre `@supabase/ssr` 0.12.0 y Next.js 16. Refactorizadas todas las server actions para usar `createDbClient()`.
- **Frontend: "Listings" → "Products"** — Valores de i18n actualizados en `en.json` y `ar.json` ("Listing"/"إعلان" → "Product"/"منتج"). Hardcoded strings reemplazados por i18n keys en `listing-grid.tsx` y `dashboard-listing-card.tsx`. Botón default de shadcn/ui cambiado de `bg-primary` a `bg-text-primary`.
- **Stripe Connect Express (onboarding del vendedor)** — Migración `010_stripe_connect.sql` (`stripe_account_id`/`stripe_customer_id` en profiles). Server actions `createStripeAccount()` (cuenta Express con payouts `daily` desde el 2026-11-26; antes `manual` y la plata quedaba en el saldo de la cuenta), `createOnboardingLink()`, `getStripeStatus()`. UI: `ConnectButton`, `SellerStatus` en `/dashboard/stripe`. El cobro ya no usa `transactions` (ver abajo). Ver `docs/PLAN_STRIPE_CONNECT.md` (describe el modelo anterior de 5% con cargo directo).

- **Fase 1 del roadmap "Base": órdenes con pago retenido** (mergeada a `dev` en el PR #11; migraciones 011–014 aplicadas en Supabase el 2026-11-18):
  - **Órdenes:** `orders` reemplaza a `transactions` como fuente de verdad del cobro; `order_events` guarda el historial. Estados y transiciones permitidas en `lib/orders/status.ts`; lógica de transición, liberación y reembolso en `lib/orders/service.ts` (service role).
  - **Pago retenido:** se crea primero la orden (`awaiting_payment`) y después la Checkout Session sin `transfer_data`: la plataforma retiene el cobro. La sesión vence a los 30 min. (Desde la fase 2 el checkout se crea en el paso de entrega, ver abajo.) Ya no se exige que el vendedor tenga cuenta Stripe para vender; sí para liberar el pago.
  - **Liberación al vendedor:** `releaseOrderPayout` (con `source_transaction` y `transfer_group` = id de orden), manual desde `/ops` o automática. Al pasar a `delivered` se calcula `release_after` (48 h, o 72 h si el vendedor tiene menos de 3 órdenes `completed`). Desde el 2026-11-26 `releaseDueOrders()` libera en el cron las órdenes vencidas (ver abajo).
  - **Cancelación:** comprador o vendedor pueden cancelar en `paid`/`awaiting_pickup` con reembolso total (`cancelOrder`). Si cancela el comprador el producto vuelve a `active`; si cancela el vendedor, a `draft`.
  - **Panel de operaciones** `/ops` (solo admins, tabla `admins`): listado por estado, detalle con datos de retiro y teléfonos, transiciones manuales, liberar pago, reembolsar (con opción de republicar) y notas.
  - **Formulario de producto:** sin email/teléfono de contacto, condición en 4 niveles (`new`, `like_new`, `good`, `fair`), tamaño y banda de peso, dirección y ventana de retiro privadas (`listing_pickups`), vista previa de comisión y lo que recibe el vendedor, hasta 8 fotos (también validado en el servidor). Al editar ya no se pisa el `status`.
  - **Reglas de negocio** centralizadas en `lib/marketplace.ts` (comisión de referencia 9%, retenciones, tope leave at door AED 500, 8 fotos, enums de condición/tamaño/peso, `calculateFees`, `toMinorUnits`).

- **Fase 4 del roadmap: ofertas y subastas** (PR #12, mergeada; adelantada porque no depende de servicios externos). La migración `015_auctions_and_offers.sql` ya está aplicada en el remoto; antes se probó contra una imagen local de Postgres de Supabase aplicando 001–015 y simulando pujas.
  - **Formato de venta** por producto (`sale_format`): `buy_now`, `auction` o `both` (subasta con "Buy it now"). En `auction` el `price` del listing se guarda igual al precio de inicio. Duraciones 3/5/7 días; reserva opcional (tiene que superar el precio de inicio); en `both` el Buy it now tiene que superar el precio de inicio.
  - **Subastas con puja máxima automática** (`place_bid` en SQL): el comprador indica su máximo y el precio visible sube solo lo necesario para superar al segundo máximo; empate a favor del que pujó primero; si el máximo líder alcanza la reserva, el precio sube hasta la reserva. Incrementos por tramo (5/10/25/50/100 AED según precio, igual en SQL y en `bidIncrement`). Una vez que hay pujas, Buy it now y ofertas se cierran, el vendedor no puede cambiar precio ni formato y no puede borrar el producto.
  - **Cierre** (`lib/auctions/service.ts`): al vencer, si hay ganador que alcanza la reserva se crea una orden `awaiting_payment` (`source = auction`) con 24 h para pagar y el producto pasa a `reserved`; si no hubo pujas o no se alcanzó la reserva, el producto pasa a `expired`. Corre en el cron `/api/cron/marketplace` y de forma perezosa en el detalle de producto (esa subasta) y en las páginas de órdenes.
  - **Pago vencido** (`expireUnpaidOrders`): expira el checkout abierto, pasa la orden a `payment_failed`, registra un strike al comprador (`user_strikes`) y, si era subasta, ofrece al siguiente postor ("segunda oportunidad") **a su puja máxima**, o marca la subasta `unpaid` y el producto `expired`. Si era oferta, el producto vuelve a `active`.
  - **Ofertas dentro del chat** (`lib/actions/offers.ts`): solo el comprador abre; el otro puede aceptar, rechazar o contraofertar; quien propuso puede retirar. Una sola pendiente por conversación, válidas 48 h, siempre por debajo del Buy it now; no disponibles en `auction` puro ni con pujas. Aceptar crea una orden (`source = offer`) con 24 h para pagar y pasa el producto a `reserved`.
  - **Pago diferido**: órdenes con `payment_due_at` se pagan desde el detalle de la orden (botón "Pay now" → paso de entrega `/dashboard/orders/[id]/checkout`). Volver a publicar productos `expired` desde el dashboard (`relistListing`, recrea la subasta con los mismos parámetros).

- **Stripe: etiquetado, payouts y comprobante** (2026-11-26, commit `a3dfb7a`):
  - **Etiqueta de plataforma** (`lib/stripe.ts`): `STRIPE_PLATFORM = "uae_resell"`, `STRIPE_STATEMENT_SUFFIX = "UAE RESELL"`, `platformMetadata()` (agrega `platform: uae_resell` y omite valores vacíos) y `orderReference()` (`UAE-` + 8 primeros caracteres del id en mayúsculas). La llevan el checkout (`client_reference_id` = id de orden; metadata de sesión y de PaymentIntent con order/referencia/listing/buyer/seller/source; `description` "UAE Resell UAE-XXXX · título"; `statement_descriptor_suffix`), los productos de las líneas, las transferencias al vendedor (`description` y metadata), los reembolsos (metadata) y las cuentas Express (metadata). En el dashboard de Stripe se filtra con `metadata["platform"]:"uae_resell"`.
  - **Payouts diarios**: `createStripeAccount` crea las cuentas con `payouts.schedule.interval: "daily"`; `createOnboardingLink` actualiza las cuentas existentes a `daily` y les pone la metadata (en try/catch, si falla solo loguea).
  - **Liberación automática** (`releaseDueOrders()` en `lib/auctions/service.ts`): hasta 25 órdenes `delivered` con `release_after` vencido y sin `released_at`, vía `releaseOrderPayout` con actor `system`. Corre solo en `runMarketplaceMaintenance` (cron), nunca al cargar páginas. Si el vendedor no tiene cuenta o `transfers` no está activo, se saltea (warning) y la orden queda `delivered` hasta el próximo cron.
  - **Comprobante** `/dashboard/orders/[id]/receipt`: para el comprador, recibo (producto, envío, total, pagado por tarjeta); para el vendedor, "Sales statement" (precio, comisión, lo que recibe, estado del payout: liberado, programado o pendiente; aviso si fue reembolsada). Se imprime o guarda como PDF con `PrintButton`; navbar y footer tienen `print:hidden`. Aclara que no es factura fiscal. Botón "View receipt" en el detalle de la orden si `paid_at`. Namespace i18n `receipt` en en y ar.

**Features en progreso:**
- **Emails transaccionales con Resend** (2026-12-16, commit `68204b5`):
  - **Layout** (`lib/email/layout.ts`): `renderEmail()` arma HTML con tablas y estilos inline (en/ar, `dir="rtl"` en árabe): header emerald con logo, título, párrafos, filas clave/valor, código destacado, botón emerald (o saffron para pagar) y pie; `renderText()` arma la versión en texto plano. El logo es un PNG estático generado con `ImageResponse` en `app/api/brand/email-logo/route.tsx` (`force-static`), referenciado con URL fija `https://uaeresell.com/api/brand/email-logo` (en desarrollo no se ve si no está deployado).
  - **Envío** (`lib/email/send.ts`, `server-only`): `getRecipient(userId)` toma email, nombre e idioma (`user_metadata.locale`) desde la API de admin de auth; `sendEmail()` hace POST a `https://api.resend.com/emails` con `from` = `EMAIL_FROM`, `reply_to` = `EMAIL_REPLY_TO`, tags `platform: uae_resell` e `Idempotency-Key`. Sin `RESEND_API_KEY` solo loguea y no envía.
  - **Emails de órdenes y ofertas** (`lib/email/order-emails.ts`, `server-only`): `notifyOrderEvent(orderId, status)` avisa a comprador y/o vendedor según el estado (`awaiting_payment` de subasta u oferta, `paid`, `awaiting_pickup`, `out_for_delivery`, `delivered`, `completed`, `cancelled`/`refunded`, `payment_failed`, `delivery_failed`, `disputed`); `notifyDeliveryQuote(orderId)` (cotización lista para pagar); `notifyOfferEvent(offer, received | countered | declined)`. Se llaman desde `recordOrderEvent` (solo si cambia el estado), `opsSetDeliveryQuote` y `makeOffer`/`respondToOffer`, siempre en try/catch: un fallo de email no rompe la acción. `previewOrderEmail()` alimenta la vista previa.
  - **Emails de auth de Supabase** (dejan de ser los genéricos): plantillas en `supabase/templates/*.html` (`confirmation`, `magic_link`, `recovery`, `email_change`, `invite`, `reauthentication`) generadas con `pnpm emails:auth` (`scripts/build-auth-emails.mts`, excluido de `tsconfig.json`) a partir del mismo layout; eligen idioma con `{{ if eq .Data.locale "ar" }}`. `subjects.md` tiene los asuntos y `README.md` los pasos: SMTP de Resend (`smtp.resend.com`, puerto 465, usuario `resend`, password = API key) y dónde pegar cada plantilla. `signUpWithEmail` guarda `data.locale` en `user_metadata` y `CheckEmailCard` pasa el locale al reenviar.
  - **Vista previa** solo fuera de producción: `/api/email-preview?name=confirmation&locale=ar` o `?name=order_paid_seller` (404 en producción).
  - Configuración (2026-12-17, según lo informado): `RESEND_API_KEY`, `EMAIL_FROM` y `EMAIL_REPLY_TO` (= `info@uaeresell.com`) cargadas en Vercel; SMTP de Supabase con Resend configurado. Federico confirmó el 2026-12-17 que pegó las 6 plantillas de `supabase/templates/` en Supabase; falta confirmar un envío real.
- **Courier con Quiqup** (2026-12-16, commit `68204b5`; migración 018 aplicada en el remoto el 2026-12-17):
  - **Cliente** (`lib/couriers/quiqup.ts`, `server-only`): `quiqupConfigured()` (hay `QUIQUP_API_KEY`); `bookQuiqupShipment(orderId, actor)` para órdenes courier en `paid`/`delivery_failed`: hace POST `/orders` a la Last-mile API con `uuid` = id de la orden, `kind` = `QUIQUP_SERVICE_KIND`, origen = dirección de retiro (`listing_pickups`) y teléfono del vendedor (`profiles.phone`, obligatorio), destino = datos privados del comprador (`order_deliveries`); guarda `courier_order_id` y pasa la orden a `awaiting_pickup` con `courier_provider = quiqup` y `courier_tracking_url` (el email de `awaiting_pickup` avisa al vendedor). `cancelQuiqupShipment(orderId)` se llama desde `refundOrder` si el provider es Quiqup. `verifyQuiqupSignature` (HMAC-SHA256 de `timestamp.body` con `QUIQUP_WEBHOOK_SECRET`, ventana de 5 min). `applyQuiqupEvent` mapea estados de Quiqup (`collected`/`at_depot`/`scheduled`/`in_transit` → `picked_up`, `out_for_delivery`, `delivery_complete` → `delivered`, `delivery_failed`/`collection_failed` → `delivery_failed`), solo avanza hacia adelante y descarta eventos más viejos que `courier_state_at`.
  - **Webhook** `app/api/quiqup/webhook/route.ts` (POST; headers `x-quiqup-timestamp` y `x-quiqup-signature`; 401 sin firma válida).
  - **Ops**: `opsBookQuiqup(orderId)` y botón "Book with Quiqup" en `DeliveryActions` (si Quiqup está configurado y la orden está `paid`/`delivery_failed`); si ya hay envío muestra id, estado y link de seguimiento. El comprador ve "Track delivery" en `OrderDeliveryCard`.
  - **Riesgo abierto**: la doc de Quiqup describe su API para comercios que despachan desde sus depósitos y lista los marketplaces P2P como no soportados; no hay endpoint de cotización (las tarifas siguen siendo las provisorias). Federico decidió construir igual; falta confirmarlo con Quiqup.
- **Delivery portal de ops** (2026-12-17, commits `52380f4` y `ce5a75f` en `dev`): `/ops/deliveries` (`app/[locale]/ops/deliveries/page.tsx`, solo admins por el layout de ops). Tablero de las órdenes con `delivery_method = courier` en 5 columnas (`DeliveryLane`): `needs_courier` (pagada sin courier), `scheduled` (`awaiting_pickup`), `in_transit` (`picked_up`/`out_for_delivery`), `problems` (`delivery_failed`, `disputed`, o `courier_state` `collection_failed`/`on_hold`/`delivery_failed`) y `delivered` (`delivered`/`completed` de los últimos 7 días). Arriba, totales: sin courier, atrasadas, activas con Quiqup y manuales. "Atrasada": sin courier más de 12 h desde `paid_at`, o retiro agendado (`courier_pickup_at`) vencido. Cada tarjeta (`DeliveryCard`) lleva al detalle `/ops/orders/[id]`. Desde el rediseño de cuenta se navega con el grupo Operations del menú lateral (`OpsNav` y la pestaña "Drivers" se eliminaron).
- **Rediseño del área de cuenta** (2026-12-17, rama `feature/account-ui` desde `dev`, sin commitear; estilo Mercado Libre):
  - **Menú lateral** `AccountShell` (`components/account/account-shell.tsx`): colapsable (solo íconos o íconos + texto), grupos Account (My account `/profile`, Profile details `/profile/details`), Buying (Purchases `/dashboard/orders`, Messages `/profile/chats`), Selling (My products `/dashboard`, Sell a product `/dashboard/new`, Sales `/dashboard/sales`, Payouts `/dashboard/stripe`) y, solo admins, Operations (Orders `/ops`, Delivery portal `/ops/deliveries`). En celular es una barra con botón de menú que abre un panel a pantalla completa (cierra con Escape o al elegir una sección y bloquea el scroll de fondo) del contenido. No se muestra en `/checkout` ni `/receipt`. Lo montan `app/[locale]/dashboard/layout.tsx` y `app/[locale]/profile/layout.tsx` (calculan `isAdmin` con `getAdminUserId()`) y `app/[locale]/ops/layout.tsx` (siempre `isAdmin`, 404 si no es admin).
  - **Encabezado común** `AccountPage` (`components/account/account-page.tsx`): breadcrumb opcional, título, subtítulo y acciones. Lo usan details, chats, stripe, dashboard, compras y ventas.
  - **`/profile` = inicio de "Mi cuenta"**: avatar o iniciales, nombre, email, aviso (borde saffron) si no hay `stripe_account_id` y tarjetas a cada sección (Operations solo admins). El formulario de perfil pasó a `/profile/details`.
  - **Compras y ventas separadas**: `/dashboard/orders` solo compras, nueva `/dashboard/sales` con las ventas; ambas con `OrderRows` (`components/account/order-rows.tsx`).
  - **Detalle de orden** `/dashboard/orders/[id]` en dos columnas (ver sección 6).
  - **Mis productos** `/dashboard` con pestañas por estado (`?status=`); `/dashboard/stripe` y `/profile/chats` con `AccountPage`; el chat individual con el mismo ancho y bordes.
  - **Navbar**: el menú del usuario (desktop) lleva a My account, Purchases, Sales, My products y Sell a product, traducidos con `account.nav.items`.
  - **i18n**: namespace `account` (`nav`, `home`, `details`, `messages`, `listings`, `orders`, `detail`) en en y ar.
- **Conductores propios**: plan en `docs/PLAN_DRIVER_HUB.md`, en paralelo con Quiqup. Construido: alta y revisión (024) y tablero de trabajos (025). Falta: contrato publicado (`DRIVER_AGREEMENT`; sin él nadie se aprueba), aviso de trabajos nuevos, ganancias y pagos.
- **Precio de envío**: propuesta en `docs/PLAN_DELIVERY_PRICING.md` (2026-12-17): fórmula base + km + extras, 80% para el conductor, zonas por distancia tipo Mercado Envíos Flex. Sin código; siguen las tarifas planas provisorias.
- **Páginas públicas de marketing** (rama `dev`, commit `8cd93cb`; 2026-11-19). Todas Server Components con `generateMetadata` y textos del namespace `marketing` (en y ar):
  - `/` dejó de ser la grilla con filtros (que sigue en `/listings`) y es una landing: hero con fotos reales de los últimos productos activos (`getListings({ pageSize: 8 })`), productos nuevos, antes/después, 3 pasos, cards de categorías, tres formas de comprar (Buy now, ofertas, subastas) y `CtaBand`.
  - `/how-it-works` (pasos de compra y de venta, dónde está el dinero), `/features`, `/categories` (`CategoryCards detailed`), `/faq` (acordeón agrupado con `<details>`, sin JS) y `/about` (**texto inventado, a revisar**).
  - Los números (comisión, horas de retención, umbral de vendedor nuevo, tarifas de entrega, días de subasta, plazos de oferta y pago, tope de leave at door, cantidad de zonas, máximo de fotos) se interpolan desde `lib/marketplace.ts`; no están escritos en los mensajes. Nueva constante `SHOWCASE_CATEGORIES` (electronics, fashion, home-garden, vehicles): Jobs, Services, Property y Community no aparecen en las cards.
  - Navbar: links a las cinco páginas en el menú móvil; "How it works" en desktop solo desde `2xl`. Footer: los links "#" (developments, developers, communities, market news, FAQ) ahora van a categories, how-it-works, features, about y faq.
  - Falta: texto real de About (equipo, historia), fotos de marca para hero y categorías (hoy fotos de productos o ícono), Terms/Privacy/Contact siguen en "#".
- **Fase 2 del roadmap: base de entrega, sin mapa** (commit `ac452c6` en `dev`, sin mergear a `main`). Migración `017_order_delivery.sql` aplicada en el remoto el 2026-11-19. [DESACTUALIZADO] No consta si la UI con sesión ya se probó en navegador.
  - **Paso de entrega antes de pagar**: Buy now (`startBuyNow`, `lib/actions/delivery.ts`) crea la orden pendiente con `payment_due_at` = +30 min (si el mismo comprador ya tiene una `awaiting_payment` la reutiliza) y redirige a `/dashboard/orders/[id]/checkout`. Subastas ganadas y ofertas aceptadas llegan a la misma página desde "Pay now". El comprador elige courier (zona de Dubái, dirección, destinatario, teléfono, instrucciones, leave at door si el precio ≤ AED 500) o retiro en persona (solo si el vendedor lo habilitó).
  - **`saveDeliveryAndPay`**: valida con Zod, calcula el fee en el servidor (`quoteDelivery`), expira la sesión de Stripe abierta (`expireOpenCheckout`), guarda `order_deliveries` (conserva el código de entrega si ya existía), actualiza `delivery_method`/`delivery_area`/`delivery_fee`/`total` y crea el checkout (línea del producto + línea "Delivery"). Si hace falta cotización manual (zona `other` o peso `over_50kg`) queda `quote_status = pending`, no crea checkout y extiende `payment_due_at` a 24 h; si ya estaba `quoted` y no cambió la dirección, mantiene la cotización.
  - **Tarifas**: fijas por tamaño (small 25, medium 35, large 60 AED, **provisorias** hasta el documento de precios). La comisión es solo sobre el producto; la entrega la retiene la plataforma.
  - **Retiro en persona**: el vendedor lo habilita en el formulario del producto (`allows_local_pickup`). El comprador ve la dirección de retiro del vendedor después de pagar (`paid`, `awaiting_pickup`, `delivered`, `disputed`) y su código de 6 dígitos; el vendedor ingresa el código (`confirmHandover`, máximo 5 intentos fallidos) y la orden pasa a `delivered`.
  - **Courier manual desde ops** (`/ops/orders/[id]`, `DeliveryActions`): cotizar (`opsSetDeliveryQuote`), agendar el retiro del courier (`opsScheduleCourierPickup`, pasa a `awaiting_pickup` y guarda `courier_pickup_at` y referencia), subir foto de entrega (`opsSetProofPhoto`) y marcar entregado (`opsMarkDelivered`: exige el código del comprador o, con leave at door, la foto). `/ops` muestra arriba las "cotizaciones pendientes".
  - Las órdenes `buy_now` vencidas no generan strike.
  - **Reglas nuevas en `lib/marketplace.ts`**: `DELIVERY_METHODS`, `DELIVERY_FLAT_FEES_AED`, `MANUAL_QUOTE_WEIGHT_BANDS` (`over_50kg`), `DUBAI_AREAS` (29 claves, incluida `other` → cotización manual; nombres en `messages` bajo `delivery.areas`), `HANDOVER_CODE_MAX_ATTEMPTS` (5), `QUOTE_RESPONSE_HOURS` (24), `quoteDelivery()` (`free` / `flat` / `manual`), `canLeaveAtDoor()` (usa `LEAVE_AT_DOOR_MAX_AED`). `calculateFees(price, rate, deliveryFee)` ahora devuelve también `deliveryFee` y `total`.

**Deuda técnica conocida:**
- **Tarifas de entrega provisorias** (`DELIVERY_FLAT_FEES_AED`) hasta aprobar `docs/PLAN_DELIVERY_PRICING.md`; next-day sin horario de corte; Quiqup integrado pero sin confirmar que acepte envíos P2P ni cotización automática (el resto se coordina a mano desde ops).
- **Emails sin cola ni reintento**: se mandan en línea dentro de la acción (try/catch); si Resend falla, el email se pierde (solo queda en logs).
- **Logo de email con URL fija de producción** (`EMAIL_LOGO_URL`), no sigue `NEXT_PUBLIC_SITE_URL`.
- **Sin Google Maps**: la dirección es texto libre más una zona de una lista fija; no hay pin ni cálculo por distancia.
- **Buy now reserva el producto 30 min**: la orden pendiente bloquea otras compras (índice único de órdenes abiertas) hasta que vence; si queda en cotización manual, hasta 24 h.
- **Faltan 29 claves en `messages/ar.json`** (`chat.*` y `common.*`), desde antes de la fase 2; las claves nuevas de `delivery` están en los dos.
- **Cron activo**: `016_marketplace_cron.sql` está aplicada en el remoto desde el 2026-11-18, con los secretos de Vault creados y `CRON_SECRET` en Vercel; `pg_cron` llama a `/api/cron/marketplace` cada 5 minutos y respondió 200.
- **`/api/*` daba 404 hasta el fix del matcher de `proxy.ts`** (2026-11-18, commit `ed65adf`): next-intl reescribía `/api/*` a `/en/api/*`, así que ni el cron ni el webhook de Stripe respondían. Verificar en el deploy que el webhook vuelve a recibir eventos.
- **Mejoras de subasta (021)**: `place_bid` valida monto (NULL/NaN/infinito/> AED 10.000.000), `starts_at` y strikes; anti-sniping de 2 min (`AUCTION_EXTEND_MINUTES`); ya no devuelve ids de otros usuarios: registra el desplazado en `auction_outbid_events` (RLS sin políticas) y `placeBid` manda "te superaron" con `after()` vía `notifyOutbidEvents` (el cron reintenta los pendientes). Email al vendedor si la subasta termina sin venta (`no_bids`, `reserve_not_met`, `unpaid`) en `lib/email/auction-emails.ts`. El ganador sigue recibiendo el email de `awaiting_payment` ("You won the auction" + plazo); la segunda oportunidad (`orders.second_chance`) tiene su propio texto y no genera strike. Con 3+ strikes en 180 días (`user_is_restricted`, `STRIKE_RESTRICTION_THRESHOLD`/`STRIKE_WINDOW_DAYS`) no se puede pujar, comprar con Buy now ni ofertar/aceptar contraofertas (`lib/auctions/strikes.ts`, mensaje `common.accountRestricted`).
- **Segunda oportunidad al máximo del siguiente postor**, no al precio que habría resultado sin el ganador.
- **Mensajes de error de subastas y ofertas en inglés** desde las server actions (se muestran en toasts).
- Varios componentes usan `<img>` en vez de `next/image` (ver `listing-card.tsx`, `image-upload.tsx`, `dashboard-listing-card.tsx`, `listings/[id]/page.tsx`)
- Solo las páginas públicas (`/`, `/how-it-works`, `/features`, `/categories`, `/faq`, `/about`) exportan `generateMetadata()`; el resto (incluido el detalle de producto) usa la metadata global del locale layout
- La landing y `CategoryCards` usan `<img>` para las fotos de productos
- `getCategoryShowcase()` hace 2 queries de categorías + 1 de listings por categoría en cada render de `/` y `/categories` (sin caché)
- Los colores de `sidebar` en tailwind config están definidos pero no hay implementación de sidebar
- ESLint ignora `.next/` — no se lintcan los source maps de build
- `hasEnvVars` en `lib/utils.ts` es un check tutorial que podría eliminarse
- `LocaleSwitcher` y `CurrencySwitcher` existen como componentes standalone pero ya no se usan en el navbar — decidir si se eliminan o se colocan en otro lado (ej. footer)
- `localeDetection: false` está seteado en `i18n/routing.ts` — la ruta raíz `/` siempre redirige a `/en`. Si se quiere detección por navegador, hay que re-activarlo
- **`chat-queries.ts` depende de RPC functions de PostgreSQL** — si se cambia de DB hay que reimplementarlas.
- **Webhook de Stripe sin idempotencia explícita** — no guarda `event.id`; se apoya en que cada update de orden está condicionado al estado anterior (`.eq("status", ...)`), así que un evento repetido no hace nada.
- **`charge.refunded` desde el dashboard de Stripe** pasa la orden a `refunded` pero no republica el producto (queda `sold`).
- **Liberación automática sin aviso**: si el vendedor no conectó Stripe, `releaseDueOrders` reintenta cada 5 min sin notificar a nadie; ops tiene que detectarlo en `/ops`.
- **Comprobante sin datos fiscales**: no es factura con IVA ni TRN.
- **Incidente 2026-11-26**: faltaba `SUPABASE_SERVICE_ROLE_KEY` en Vercel Production y rompía `/dashboard/orders` y el cron; ya cargada. `runPageMaintenance` evita que un fallo así tire las páginas, pero el cron sí falla.
- **Stripe en vivo conectado** (webhook `https://uaeresell.com/api/stripe/webhook`, API `2026-08-26.dahlia`); falta que George confirme la configuración de Connect.
- **Tabla `transactions` obsoleta** — queda en la base (no se borra en 014) pero el código ya no la usa. Borrarla en una migración futura.
- **Textos hardcodeados en inglés**: `ImageUpload` ("Upload up to…"), y los mensajes de error de las server actions.
- **No hay enlace a `/ops` en el navbar**: los admins llegan desde el grupo Operations del menú lateral de cuenta o la tarjeta en `/profile`.
- **Layouts de cuenta sin redirect de login**: `dashboard/layout.tsx` y `profile/layout.tsx` solo calculan `isAdmin`; la protección sigue en cada página.
- **Delivery portal sin paginación**: `listDeliveriesForOps()` trae hasta 300 órdenes abiertas y 50 entregadas; los totales y el atraso se calculan en cada render.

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
6. **Chat con RPC functions y Realtime** — Listado, detalle y no leídos son RPC `SECURITY DEFINER` (`get_conversations`, `get_conversation_details`, `get_unread_count`); las escrituras son server actions en `lib/actions/chat.ts`. Nació con polling de 5 s; desde la fase 4 (2026-11-18) `ChatView` se suscribe por Realtime (`postgres_changes`, respetando RLS) a `messages` y `offers` de la conversación y recarga; queda un fallback cada 30 s. El badge del navbar sigue con polling de 30 s.
7. **Pago retenido con "separate charges and transfers"** (2026-11-18) — La Checkout Session cobra en la cuenta de la plataforma (sin `transfer_data` ni `application_fee`). El vendedor cobra recién con una transferencia explícita (`stripe.transfers.create` con `source_transaction` = charge de la orden) cuando la orden se entrega. Permite reembolsar sin revertir transferencias y retener mientras dura la entrega. La comisión se guarda por orden (`fee_rate`, `platform_fee`, `seller_amount`) para que un cambio de tarifa no afecte órdenes viejas.
8. **Órdenes escritas solo por el servidor** — `orders` y `order_events` no tienen políticas de escritura; todo pasa por `lib/orders/service.ts` y el webhook con service role. Cada cambio de estado es un update condicionado al estado actual (bloqueo optimista) más un `order_events`. Un índice único parcial impide dos órdenes abiertas para el mismo producto.
9. **Admins en tabla propia** — `admins` + función `is_admin()` (`SECURITY DEFINER`) en vez de claims en el JWT. Se dan de alta a mano en la base.
10. **Subasta pública/privada separada** (2026-11-18) — `auctions` es legible por todos (precio actual, cantidad de pujas, si hay reserva y si se alcanzó); la reserva, el líder, su máximo y el ganador viven en `auction_private`, sin políticas (solo service role o funciones `SECURITY DEFINER`). Las pujas solo entran por `place_bid`, que bloquea la fila con `FOR UPDATE` para ser atómica; cada usuario ve únicamente sus pujas.
11. **Una sola ruta de creación de órdenes** (2026-11-18) — compra directa, subasta y oferta usan `createPendingOrder` + `createCheckoutForOrder` (`lib/orders/create.ts`). Desde la fase 2 todas tienen `payment_due_at` (Buy now 30 min, subasta y oferta 24 h): vencer el checkout de Stripe no las falla (se puede volver a pagar hasta el plazo); las vence `expireUnpaidOrders`.
15. **Entrega elegida antes de pagar, en una tabla privada** (2026-11-18, fase 2) — el checkout de Stripe se crea recién en el paso de entrega, con el fee calculado en el servidor. Lo que ven las dos partes (`delivery_method`, `delivery_area`, `courier_pickup_at`) va en `orders`; la dirección del comprador, el destinatario y el código de entrega van en `order_deliveries`, que el vendedor no puede leer. Sin mapa ni integración con courier: zonas de una lista fija y coordinación manual desde ops.
12. **Mantenimiento por cron + ejecución perezosa** (2026-11-18) — cerrar subastas y vencer órdenes impagas es idempotente (updates condicionados al estado) y corre tanto en `/api/cron/marketplace` como al renderizar el detalle de producto y las páginas de órdenes, para no depender solo de la frecuencia del cron. Desde 2026-11-26 las páginas llaman a `runPageMaintenance()`, que atrapa errores para no tirar la página (y `getAuctionView` atrapa el del cierre perezoso); la liberación de pagos corre solo en el cron, nunca al renderizar.
13. **Cron desde Supabase, no Vercel Cron** (2026-11-18) — Vercel Cron en Hobby corre una vez por día; en su lugar `pg_cron` llama al endpoint cada 5 minutos con `pg_net` (migración 016). La URL del sitio y el secreto viven en Supabase Vault, no en el repo ni en la migración.
16. **Emails propios con Resend** (2026-12-16) — los transaccionales salen por la API HTTP de Resend (`fetch`, sin SDK) desde el servidor, con un layout HTML propio en `lib/email/layout.ts`; los de auth los sigue mandando Supabase, pero por el SMTP de Resend y con plantillas generadas desde el mismo layout. El idioma del destinatario se guarda en `user_metadata.locale` al registrarse.
17. **Courier como proveedor intercambiable** (2026-12-16) — `orders.courier_provider` (`manual`/`quiqup`/`driver`) y el link de seguimiento en `orders` (lo ven las dos partes); ids y estado crudo del proveedor en `order_deliveries` (privada). Los eventos del proveedor solo mueven la orden hacia adelante vía `transitionOrder`.
14. **`proxy.ts` no corre sobre `/api/*`** (2026-11-18) — el matcher excluye `api/` para que next-intl no agregue el prefijo de locale a las rutas de API (rompía webhook y cron con 404). Las rutas de API no pasan por el refresh de sesión del proxy.

---

## 3. Arquitectura de componentes

55 archivos `.tsx` en `components/` (algunos exportan más de un componente).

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
| `ListingCard` | `components/listings/listing-card.tsx` | Server (async) | `{ listing: ListingWithDetails }` | Props; con subasta viva (`latestAuction`) muestra puja actual, cantidad de pujas y tiempo restante en lugar del precio |
| `ListingGrid` | `components/listings/listing-grid.tsx` | Server | `{ listings: ListingWithDetails[] }` | Props |
| `DashboardListingCard` | `components/listings/dashboard-listing-card.tsx` | Client | `{ listing: ListingWithDetails }` | `deleteListing` (error por toast) y `relistListing` (botón solo si `expired`); estado traducido |
| `ListingForm` | `components/listings/listing-form.tsx` | Client | `{ categories, subcategories, initialData? }` (`initialData` incluye formato, precio de inicio, reserva, duración, `allows_local_pickup` y `bidding_started`) | Server actions `createListing`/`updateListing`; selector de formato de venta y campos de subasta; checkbox de retiro en persona; con `bidding_started` bloquea precio y formato; vista previa de comisión sobre Buy it now o precio de inicio; namespace `listingForm` |
| `AuctionPanel` | `components/auctions/auction-panel.tsx` | Client | `{ auction, position, listingId, mode: "bidder" \| "owner" \| "guest" }` | `placeBid()`; Realtime sobre la fila de `auctions` → `router.refresh()`; mínimo sugerido con `bidIncrement`; namespace `auction` |
| `TimeLeft` | `components/auctions/time-left.tsx` | Client | `{ endsAt, onEnd? }` | Cuenta regresiva por segundo; exporta `formatTimeLeft` |
| `OfferCard` | `components/offers/offer-card.tsx` | Client | `{ offer, currentUserId, onChange }` | `respondToOffer()` (aceptar, rechazar, contraofertar) y `withdrawOffer()`; namespace `offers` |
| `OfferComposer` | `components/offers/offer-composer.tsx` | Client | `{ conversationId, listingPrice, onSent, onCancel }` | `makeOffer()` |
| `DeliveryForm` | `components/delivery/delivery-form.tsx` | Client | `{ orderId, itemPrice, itemSize, weightBand, allowsLocalPickup, leaveAtDoorAllowed, currentDeliveryFee, initial }` | `saveDeliveryAndPay()`; elige courier o retiro, zona, dirección, destinatario, leave at door; muestra el fee estimado; redirige a Stripe o avisa cotización pendiente; namespace `delivery` |
| `OrderDeliveryCard` | `components/delivery/order-delivery-card.tsx` | Server (async) | `{ order, role, delivery, pickup, proofPhotoUrl }` | Props; al comprador: dirección de envío, su código de entrega (salvo courier con leave at door), dirección de retiro del vendedor si es retiro en persona, link "Track delivery" si hay `courier_tracking_url` y foto de entrega; al vendedor con retiro en persona: `HandoverCodeForm` |
| `HandoverCodeForm` | `components/delivery/handover-code-form.tsx` | Client | `{ orderId }` | `confirmHandover()` (vendedor ingresa el código del comprador) |
| `DeliveryActions` | `components/ops/delivery-actions.tsx` | Client | `{ orderId, status, method, quotePending, leaveAtDoor, hasProofPhoto, quiqupEnabled, courierOrderId, courierState, trackingUrl }` | `opsSetDeliveryQuote`, `opsBookQuiqup` (botón si Quiqup está configurado y la orden está `paid`/`delivery_failed`; con envío reservado muestra id, estado y seguimiento y oculta el agendado manual), `opsScheduleCourierPickup`, `opsSetProofPhoto`, `opsMarkDelivered`; la foto (jpeg/png/webp, ≤ 5 MB) se sube desde el navegador al bucket `delivery-proofs` con `lib/supabase/client.ts`. Con retiro en persona solo muestra un aviso |
| `ImageUpload` | `components/listings/image-upload.tsx` | Client | `{ onChange, existingImages?, maxImages? }` (default 5; el formulario pasa 8) | Props + local state |
| `CategoryFilter` | `components/filters/category-filter.tsx` | Client | `{ categories, current? }` | URL search params + i18n |
| `PriceRangeFilter` | `components/filters/price-range-filter.tsx` | Client | Ninguna | URL search params + i18n |
| `Navbar` | `components/layout/navbar.tsx` | Client | Ninguna | `supabase.auth.getUser()`, `onAuthStateChange` subscription |
| `LocaleSwitcher` | `components/layout/locale-switcher.tsx` | Client | Ninguna | next-intl locale + URL helpers — **standalone, no se usa en el navbar** |
| `CurrencySwitcher` | `components/currency/currency-switcher.tsx` | Client | Ninguna | Estado local `useState("AED")` — **standalone, no se usa en el navbar** |
| `InstagramIcon` | `components/ui/icons.tsx` | Server | `{ className? }` | Props |
| `LinkedInIcon` | `components/ui/icons.tsx` | Server | `{ className? }` | Props |
| `LoginForm` | `components/login-form.tsx` | Client | div attrs | Supabase auth — redirect a `/` |
| `SignUpEmailForm` | `components/sign-up-email-form.tsx` | Client | div attrs | Server action `signUpWithEmail()` — solo email + Google disabled |
| `CheckEmailCard` | `components/check-email-card.tsx` | Client | `{ email: string }` | Server action `signUpWithEmail(email, locale)` (reenvío con el idioma actual) |
| `CompleteSignUpForm` | `components/complete-signup-form.tsx` | Client | div attrs | `supabase.auth.updateUser()` (name + password) |
| `ProfileForm` | `components/profile-form.tsx` | Client | perfil | Server action `updateProfile()` (nombre, teléfono, dirección, avatar) |
| `Footer` | `components/layout/footer.tsx` | Server | Ninguna | Branding UAE Resell + redes; links a `/listings`, `/categories`, `/how-it-works`, `/features`, `/faq`, `/about` (Terms, Privacy y Contact siguen en `#`) |
| `ContactSellerButton` | `components/chat/contact-seller-button.tsx` | Client | `{ listingId, intent?: "chat" \| "offer" }` | `getOrCreateConversation()`; con `intent="offer"` abre el chat con `?offer=1` |
| `ChatList` | `components/chat/chat-list.tsx` | Client | conversaciones | Filtro All/Unread |
| `ChatView` | `components/chat/chat-view.tsx` | Client | `{ conversation, messages, offers, currentUserId, offersEnabled, startWithOffer }` | Mensajes y ofertas en una sola línea de tiempo; `sendMessage()` (máx. 2000), `markAsRead()`; Realtime sobre `messages` y `offers` + fallback de 30 s; `OfferComposer` para el comprador si no hay oferta pendiente |
| `BuyNowButton` | `components/stripe/buy-now-button.tsx` | Client | `{ listingId }` | `startBuyNow()`; error por toast, `router.push` al paso de entrega `/dashboard/orders/[id]/checkout`; muestra el texto de protección al comprador |
| `ConnectButton` | `components/stripe/connect-button.tsx` | Client | estado | `createStripeAccount()` + `createOnboardingLink()` |
| `SellerStatus` | `components/stripe/seller-status.tsx` | Client | estado Stripe | `getStripeStatus()` |
| `OrderList` | `components/orders/order-list.tsx` | Server (async) | `{ orders: OrderWithDetails[], role, hrefPrefix? }` | Props; hoy solo lo usa `/ops` (`hrefPrefix="/ops/orders"`) |
| `OrderStatusBadge` | `components/orders/order-status-badge.tsx` | Server (async) | `{ status }` | Mapea estado → variante de `Badge`; texto de `orders.statuses` |
| `OrderAmounts` | `components/orders/order-amounts.tsx` | Server (async) | `{ order, view: "buyer" \| "seller" \| "admin" }` | Desglose de precio, comisión y neto según quién mira |
| `OrderTimeline` | `components/orders/order-timeline.tsx` | Server (async) | `{ events, showNotes? }` | Historial de `order_events`; las notas solo con `showNotes` (ops) |
| `CancelOrderButton` | `components/orders/cancel-order-button.tsx` | Client | `{ orderId, role, circle? }` | `cancelOrder()` con `window.confirm`; `circle` lo dibuja como acceso rápido redondo (detalle de orden) |
| `PrintButton` | `components/orders/print-button.tsx` | Client | ninguna | `window.print()`; texto de `receipt.print`, `print:hidden` |
| `AccountShell` | `components/account/account-shell.tsx` | Client | `{ isAdmin, children }` | `usePathname()`; menú lateral colapsable (estado local) y chips en móvil; namespace `account.nav`. En layouts de dashboard, profile y ops |
| `AccountPage` | `components/account/account-page.tsx` | Server | `{ title, subtitle?, breadcrumb?: { href, label }, actions?, children }` | Props; `<main>` con breadcrumb, título y acciones |
| `OrderRows` | `components/account/order-rows.tsx` | Server (async) | `{ orders: OrderWithDetails[], role: "buyer" \| "seller" }` | Props; fila con imagen, estado, producto, fecha, monto (total o neto del vendedor), contraparte, `UAE-XXXX`; botones Pay now (comprador `awaiting_payment`) o View product, y View details; vacío con CTA; namespace `account.orders` |
| `DriverDetailsForm` | `components/drivers/driver-details-form.tsx` | Client | `{ initial, isNew }` | `saveDriverDetails`; datos, vehículo, zonas, horarios, IBAN; namespace `drivers.form` |
| `DriverDocuments` | `components/drivers/driver-documents.tsx` | Client | `{ userId, operatorType, documents }` | Sube JPEG (convertido) o PDF ≤ 5 MB directo a `driver-documents` y llama a `saveDriverDocument` |
| `DriverReviewActions` | `components/ops/driver-review-actions.tsx` | Client | `{ driverId, status, submittedAt, canApprove }` | `opsReviewDriver`: aprobar, pedir cambios, pausar, cerrar |
| `JobCard`, `JobRoute`, `JobFacts` | `components/drivers/job-card.tsx` | Server | `{ job, view }` | Tarjeta del tablero: ruta, tamaño, ganancia |
| `AcceptJobButton`, `JobSteps`, `ReportJobProblem` | `components/drivers/job-actions.tsx` | Client | `{ jobId, orderId, status, leaveAtDoor }` | Pasos del trabajo con foto o código; acciones de `lib/actions/jobs.ts`; namespaces `drivers.jobs` y `drivers.jobErrors` |
| `DriverJobPanel` | `components/ops/driver-job-panel.tsx` | Client | `{ orderId, job, pickupPhotoUrl, canPublish, pay }` | Publicar, retirar y seguir el trabajo desde la orden en ops; namespace `ops.job` |
| `DeliveryCard` | `components/ops/delivery-card.tsx` | Server (async) | `{ item: OpsDelivery }` | Props; link a `/ops/orders/[id]` con referencia `UAE-XXXX`, producto, zona de retiro → zona de entrega, proveedor (o "No courier"), `courier_state` de Quiqup, tamaño, leave at door, badge de atraso y tiempo desde el pago/retiro/entrega; namespace `ops.portal` |
| `OrderActions` | `components/ops/order-actions.tsx` | Client | `{ orderId, transitions, canRelease, canRefund, sellerAmount, total }` | `opsTransitionOrder`, `opsReleasePayout`, `opsRefundOrder` (con checkbox de republicar), `opsAddNote` |
| `Logo` / `LogoMark` | `components/brand/logo.tsx` | Server | `tone?` | Branding UAE Resell |
| `Container` / `SectionHeading` / `PageHeader` | `components/marketing/section.tsx` | Server | `Container { className?, children }`; `SectionHeading { eyebrow?, title, body?, align?: "start" \| "center", className? }`; `PageHeader { eyebrow?, title, body? }` | Props; layout común de las páginas públicas |
| `CtaBand` | `components/marketing/cta-band.tsx` | Server (async) | Ninguna | Banda final con links a `/listings` y `/dashboard/new`; namespace `marketing` |
| `CategoryCards` | `components/marketing/category-cards.tsx` | Server (async) | `{ detailed?: boolean }` | `getCategoryShowcase(SHOWCASE_CATEGORIES)`: foto del último producto activo con imagen (o ícono si no hay) y cantidad de activos; cada card lleva a `/listings?category=<slug>`; `detailed` agrega descripción y grilla de 2 columnas |
| `StepList` | `components/marketing/step-list.tsx` | Server | `{ steps: { icon, title, body }[] }` | Props; lista numerada con línea vertical |
| `FeatureCard` | `components/marketing/feature-card.tsx` | Server | `{ icon, title, body, tone?: "light" \| "dark" }` | Props |
| `Table` | `components/ui/table.tsx` | Server | HTML table attrs | shadcn/ui |

### Navbar — comportamiento interno

El navbar (`components/layout/navbar.tsx`) tiene tres estados visuales:

| Estado | Qué muestra |
|--------|-------------|
| **No autenticado** | Logo + "All Categories" dropdown + "Sell" link (left), Search centrado (center), Sign Up / Login links (right). Mobile: menú hamburguesa con X (lucide-react) |
| **Autenticado + complete-signup** | Logo + categorías + sell + search (sin iconos de usuario) |
| **Autenticado** | Logo + categorías + sell + search (center) + profile DropdownMenu (CircleUser + name + My account / Purchases / Sales / My products / Sell a product / Logout), Heart, Bell, MessageCircle con badge de no leídos (right). Mobile: los mismos iconos + links Profile / Dashboard / Publish your AD / Logout |

Layout: `grid-cols-3` con `max-w-[1440px]`. Search input: `bg-white`, íconos con `strokeWidth={1}`.

Páginas públicas: el menú móvil arranca con links a How it works, Features, Categories, FAQ y About (`MARKETING_LINKS`, namespace `marketing.nav`); en desktop solo "How it works", visible desde `2xl`.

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
| `condition` | `text` | `'new'`, `'like_new'`, `'good'`, `'fair'` (014; los `'used'` existentes pasan a `'good'`) |
| `status` | `text` | `'draft'`, `'active'`, `'reserved'` (015: hay una orden de subasta u oferta esperando pago), `'sold'` o `'expired'` |
| `sale_format` | `text` | `'buy_now'`, `'auction'`, `'both'`. Default `'buy_now'` (015) |
| `location` | `text` | Nullable |
| `item_size` | `text` | `'small'`, `'medium'`, `'large'`. Default `'small'` (014) |
| `weight_band` | `text` | `'under_5kg'`, `'5_to_20kg'`, `'20_to_50kg'`, `'over_50kg'`. Default `'under_5kg'` (014) |
| `allows_local_pickup` | `boolean` | NOT NULL, default `false` (017). El vendedor ofrece retiro en persona |
| `created_at` | `timestamptz` | Default `now()` |
| `updated_at` | `timestamptz` | Default `now()` |

`contact_email` y `contact_phone` se eliminan en 014: el contacto entre partes es solo por chat. Política extra (014): el comprador puede leer un producto si tiene una orden sobre él (para seguir viéndolo cuando pasa a `sold`).

**`listing_pickups`** (014) — Dirección de retiro privada, una por producto

| Columna | Tipo | Notas |
|---------|------|-------|
| `listing_id` | `uuid` | PK, FK → `listings.id` (cascade) |
| `seller_id` | `uuid` | FK → `profiles.id` |
| `address` | `text` | NOT NULL, 5–300 caracteres |
| `pickup_window` | `text` | Nullable, ≤ 100 caracteres |
| `created_at` / `updated_at` | `timestamptz` | Trigger de `updated_at` |

RLS: SELECT/INSERT/UPDATE/DELETE solo el vendedor (`seller_id = auth.uid()` y dueño del listing). El comprador no la puede leer por RLS: desde la fase 2, `getMyOrder` se la entrega con service role solo si eligió retiro en persona y la orden está `paid`, `awaiting_pickup`, `delivered` o `disputed`. Ops la lee con service role.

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
| `content` | `text` | NOT NULL; sin límite en la base, `sendMessage` rechaza más de 2000 caracteres |
| `created_at` | `timestamptz` | |
| `read_at` | `timestamptz` | Nullable |

RLS: SELECT/UPDATE para participantes; INSERT con `sender_id = auth.uid()` y participante.

**RPC functions** (009, endurecidas en 012; `SECURITY DEFINER`, `search_path = public`, solo `authenticated`): `get_conversations(current_user_id)`, `get_conversation_details(conversation_id, current_user_id)`, `get_unread_count(current_user_id)`. Si `current_user_id` no es `auth.uid()` devuelven vacío (o 0), así que hay que llamarlas con `createDbClient()`.

**`orders`** (014) — Una orden por compra; fuente de verdad del cobro

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK. También es `transfer_group` en Stripe |
| `listing_id` | `uuid` | FK → `listings.id` (restrict) |
| `buyer_id` / `seller_id` | `uuid` | FK → `profiles.id` (restrict); `CHECK buyer_id <> seller_id` |
| `item_price` / `delivery_fee` / `total` | `numeric(12,2)` | `total = item_price + delivery_fee`; el fee lo fija `saveDeliveryAndPay` (tarifa fija) u ops (cotización manual) |
| `delivery_method` | `text` | Nullable (017): `'courier'` o `'local_pickup'`; null hasta el paso de entrega |
| `delivery_area` | `text` | Nullable, ≤ 60 (017). Clave de `DUBAI_AREAS` |
| `courier_pickup_at` | `timestamptz` | Nullable (017). Retiro del courier agendado por ops |
| `courier_provider` | `text` | Nullable (018): `'manual'`, `'quiqup'` o `'driver'` |
| `courier_tracking_url` | `text` | Nullable, ≤ 500 (018). Link de seguimiento del proveedor, visible para las dos partes |
| `fee_rate` / `platform_fee` / `seller_amount` | `numeric` | Calculados en servidor con `calculateFees()` y congelados en la orden |
| `currency` | `text` | Solo `'AED'` |
| `status` | `text` | `awaiting_payment`, `paid`, `awaiting_pickup`, `picked_up`, `out_for_delivery`, `delivered`, `completed`, `payment_failed`, `cancelled`, `delivery_failed`, `disputed`, `refunded` |
| `source` | `text` | `'buy_now'`, `'auction'`, `'offer'`. Default `'buy_now'` (015) |
| `payment_due_at` | `timestamptz` | Nullable (015). Plazo para pagar: subasta u oferta 24 h; Buy now 30 min (desde la fase 2); se extiende a 24 h si la entrega queda en cotización manual |
| `stripe_checkout_session_id` | `text` | Único |
| `stripe_payment_intent_id` / `stripe_charge_id` / `stripe_transfer_id` / `stripe_refund_id` | `text` | Los completan webhook y `lib/orders/service.ts` |
| `paid_at` / `delivered_at` / `release_after` / `released_at` / `cancelled_at` | `timestamptz` | `release_after` se calcula al pasar a `delivered` |
| `created_at` / `updated_at` | `timestamptz` | Trigger de `updated_at` |

Índice único parcial `orders_one_open_per_listing`: una sola orden por producto fuera de `payment_failed`/`cancelled`/`refunded`. RLS: solo SELECT para comprador, vendedor o `is_admin()`. Sin políticas de escritura (service role).

**`order_deliveries`** (017) — Datos privados de entrega, una fila por orden (PK `order_id`, cascade): `buyer_id`, `method` (`courier`/`local_pickup`), `area`, `address` (5–300), `instructions` (≤ 300), `recipient_name`, `recipient_phone`, `leave_at_door`, `quote_status` (`auto`/`pending`/`quoted`, índice parcial sobre `pending`), `handover_code` (6 dígitos, CHECK por regex), `code_attempts`, `courier_reference`, `proof_photo_path`, `courier_order_id` (018, índice único parcial), `courier_state` (≤ 60) y `courier_state_at` (018, último estado recibido del proveedor), timestamps con trigger. CHECKs: con courier son obligatorios zona, dirección, destinatario y teléfono; leave at door solo con courier. RLS: SELECT solo el comprador o `is_admin()`; sin políticas de escritura (service role desde `lib/actions/delivery.ts` y `lib/actions/ops.ts`). El vendedor nunca la lee.

**`order_events`** (014) — Historial de estados: `order_id`, `from_status`, `to_status`, `actor_id`, `actor_role` (`buyer`/`seller`/`admin`/`system`), `note` (≤ 1000), `created_at`. Las notas de ops son eventos con `from = to`. RLS: SELECT para participantes de la orden o admins; escritura solo service role.

**`drivers`**, **`driver_documents`**, **`driver_agreements`**, **`driver_events`** (024) — Perfil de conductor sobre una cuenta normal (`drivers.user_id` PK). Estados `draft` → `applied` → `approved`/`rejected`, `paused`, `removed` (`lib/drivers/rules.ts`). RLS: cada conductor lee lo suyo; `driver_events` solo el servidor; toda escritura con service role (`lib/actions/drivers.ts`). Un trigger impide cambiar documentos fuera de `draft`/`rejected`. Bucket privado `driver-documents` (`{userId}/{uuid}.jpg|pdf`), se ve con URLs firmadas de 10 min.

**`delivery_jobs`** (025) — Un trabajo del tablero por orden courier. `status`: `open` → `accepted` → `picked_up` → `out_for_delivery` → `delivered`, o `failed` / `cancelled`; índice único: un solo trabajo activo por orden. `delivery_fee`, `driver_rate` y `driver_pay` quedan fijos al publicar. RLS: el conductor lee solo los suyos; los abiertos se sirven desde el servidor sin direcciones ni teléfonos; toda escritura con service role. Trigger: solo conductores `approved` que no sean parte de la orden. Las fotos van a `delivery-proofs/{orderId}/{uuid}.jpg`; el conductor solo puede subir con un trabajo activo.

**`admins`** (014) — `user_id` (PK, FK → `auth.users`), `created_at`. RLS: cada admin ve solo su fila. Alta manual en la base. Función `is_admin()` (`SECURITY DEFINER`, solo `authenticated`) usada en las políticas de `orders` y `order_events`.

**`transactions`** (010, 011, 013) — **Obsoleta desde 014.** Sigue en la base pero el código ya no la lee ni la escribe.

**`auctions`** (015) — Parte pública de una subasta: `listing_id` (cascade), `starting_price`, `current_price`, `has_reserve`, `reserve_met`, `bid_count`, `starts_at`, `ends_at`, `status` (`live`/`ended`/`cancelled`), `result` (`sold`/`no_bids`/`reserve_not_met`/`unpaid`), timestamps con trigger. Índice único parcial: una sola `live` por producto. RLS: SELECT para todos; escritura solo service role (`lib/auctions/service.ts`, webhook) o `place_bid`. Cada subasta nueva (relist) es una fila nueva; la vigente es la más reciente (`latestAuction` en `lib/db/types.ts`).

**`auction_private`** (015) — `auction_id` (PK), `reserve_price`, `leader_id`, `leader_max`, `winner_id`. RLS activado **sin políticas**: solo service role o funciones `SECURITY DEFINER`.

**`bids`** (015) — `auction_id`, `bidder_id`, `max_amount`, `created_at`. RLS: SELECT solo de las propias; se insertan solo vía `place_bid`.

**`offers`** (015) — `conversation_id`, `listing_id`, `buyer_id`, `seller_id`, `proposed_by` (comprador o vendedor), `amount`, `status` (`pending`/`accepted`/`declined`/`countered`/`withdrawn`/`expired`), `parent_offer_id` (contraoferta), `order_id`, `expires_at`, `responded_at`, `created_at`. Índice único parcial: una `pending` por conversación. RLS: SELECT para comprador o vendedor; escritura solo service role desde `lib/actions/offers.ts`.

**`user_strikes`** (015) — `user_id`, `reason` (`unpaid_auction`/`unpaid_offer`/`seller_cancelled`), `order_id`, `created_at`. RLS: SELECT el propio usuario o admins. Hoy solo se insertan al vencer el pago; `seller_cancelled` no se usa todavía y los strikes no tienen consecuencias.

**Funciones de subasta** (015, `search_path = public`):
- `bid_increment(price)`: 5 (< 100), 10 (< 500), 25 (< 1000), 50 (< 5000), 100.
- `place_bid(p_auction_id, p_max)` (`SECURITY DEFINER`, solo `authenticated`): valida subasta viva y no vencida, producto `active`, que no sea el vendedor y que no haya orden abierta; mínimo = precio de inicio sin pujas o precio actual + incremento; el líder solo puede subir su máximo. Puja máxima automática, empate al primero, sube al valor de la reserva cuando el máximo líder la alcanza. Devuelve `leading`, `current_price` y `outbid_user` (desde 021: `leading`, `current_price`, `ends_at`, `extended`; errores nuevos `invalid_amount`, `auction_not_started`, `account_restricted`). Errores como texto (`auction_closed`, `own_auction`, `must_exceed_your_max`, `bid_too_low:<mínimo>`), que `placeBid` traduce.
- `my_auction_position(p_auction_id)` (`SECURITY DEFINER`, solo `authenticated`): `has_bid`, `leading`, `my_max`, `won` del usuario actual.

**Realtime** (015): se agregan `messages`, `offers` y `auctions` a la publicación `supabase_realtime`.

### Ciclo de vida de una orden

- Compra directa: `startBuyNow` → `awaiting_payment` con `payment_due_at` = +30 min (si el mismo comprador ya tiene una abierta, la reutiliza) → paso de entrega → `saveDeliveryAndPay` crea la Checkout Session (o deja la orden esperando cotización manual).
- Subasta ganada u oferta aceptada: orden `awaiting_payment` creada por el sistema (o por quien acepta) con `payment_due_at` = +24 h, producto `reserved`. El comprador paga desde la orden pasando por el mismo paso de entrega.
- Al vencer el plazo, `expireUnpaidOrders` → `payment_failed`; strike solo en subasta u oferta (ver segunda oportunidad en sección 1). Con orden de oferta o Buy now el producto vuelve a `active` si estaba `reserved`.
- Cotización manual: ops fija el fee (`opsSetDeliveryQuote`, solo si no hay sesión de Stripe abierta) → `quote_status = quoted` → el comprador vuelve al paso de entrega y paga.
- Webhook: pago confirmado → `paid` + listing `sold` + cancela la subasta `live` del producto si la hubiera; sesión vencida o pago asíncrono fallido → `payment_failed`, **salvo** órdenes con `payment_due_at`, a las que solo se les limpia `stripe_checkout_session_id`; reembolso en Stripe → `refunded`; disputa → `disputed`.
- Ops (transiciones manuales genéricas, `MANUAL_TRANSITIONS` en `lib/orders/status.ts`): `paid → awaiting_pickup → picked_up → out_for_delivery`, cualquiera de esos → `delivery_failed`, `delivery_failed → awaiting_pickup | out_for_delivery`, `delivered → disputed`. Desde la fase 2 `out_for_delivery → delivered` ya no es manual genérica: pasa por `opsMarkDelivered` (código del comprador o foto con leave at door). `opsScheduleCourierPickup` lleva `paid`/`delivery_failed` → `awaiting_pickup`.
- Retiro en persona: `confirmHandover` (vendedor, código correcto) lleva `paid`/`awaiting_pickup` → `delivered`.
- Liberar pago (`delivered`/`disputed`) → `completed`. Reembolsable desde `paid` hasta `disputed` → `refunded`. Cancelable por las partes solo en `paid`/`awaiting_pickup` → `cancelled`.

### Migraciones

`supabase/migrations/001`–`018`, se aplican a mano en el proyecto remoto, en orden. Todas aplicadas en el remoto (017 el 2026-11-19, 018 el 2026-12-17).

**023 `ratings`**: tabla `order_ratings` (`order_id`, `rater_id`, `ratee_id`, `rater_role`, `stars` 1–5, `comment` ≤ 500, único `(order_id, rater_id)`), RLS con SELECT público y sin escritura para usuarios; trigger `guard_order_rating` (solo INSERT, orden `completed`, rater/ratee y rol deben coincidir con la orden); función `user_rating_summary(p_user_id)` (promedio y cantidad) para `anon`/`authenticated`. Idempotente.

**024 `drivers`**: perfil, documentos, aceptación de contrato e historial de conductores; bucket `driver-documents`.

**025 `delivery_jobs`**: tablero de trabajos, `driver` como `actor_role` en `order_events` y política de subida de fotos para conductores. Aplicarla antes de desplegar el código: programar un retiro consulta esa tabla.

**018 `courier_providers`**: `orders.courier_provider` (CHECK `manual`/`quiqup`/`driver`) y `courier_tracking_url`; en `order_deliveries` `courier_order_id` (único si no es null), `courier_state`, `courier_state_at`. Idempotente; probada en Postgres local aplicando 001–018.

**017 `order_delivery`**: `listings.allows_local_pickup`; `orders.delivery_method`, `delivery_area`, `courier_pickup_at`; tabla `order_deliveries` con RLS; bucket privado `delivery-proofs` con políticas de storage INSERT/SELECT/DELETE solo para `is_admin()`. Idempotente (`IF NOT EXISTS`, `DROP ... IF EXISTS`, `ON CONFLICT DO NOTHING`). Probada en Postgres local de Supabase.

**016 `marketplace_cron`**: habilita `pg_cron` (schema `pg_catalog`) y `pg_net` (schema `extensions`); crea `public.run_marketplace_cron()` (`SECURITY DEFINER`, `search_path = ''`, `EXECUTE` revocado a `public`, `anon` y `authenticated`), que lee de `vault.decrypted_secrets` `marketplace_site_url` y `marketplace_cron_secret` y hace `net.http_get` a `<site_url>/api/cron/marketplace` con `Authorization: Bearer <secret>` (timeout 30 s); si falta algún secreto emite un `warning` y no llama. Programa el job `marketplace-maintenance` cada 5 minutos (`*/5 * * * *`). Los secretos se crean a mano con `vault.create_secret` (instrucciones en el encabezado del archivo); el de cron tiene que ser igual a `CRON_SECRET` del deploy. Probada sobre Postgres local de Supabase: 401 con secreto incorrecto, 200 con el correcto, idempotente al reaplicar.

### Tipos TypeScript

Definidos en `lib/db/types.ts`:
- `ListingStatus`: `"draft" | "active" | "reserved" | "sold" | "expired"`
- `ListingCondition`, `ItemSize`, `WeightBand`, `SaleFormat`, `DeliveryMethod`, `DubaiArea`: derivados de las constantes de `lib/marketplace.ts`
- `OrderDelivery`: refleja `order_deliveries` (con `courier_order_id`, `courier_state`, `courier_state_at`); `Order` suma `delivery_method`, `delivery_area`, `courier_pickup_at`, `courier_provider`, `courier_tracking_url`; `Listing` suma `allows_local_pickup`
- `DeliveryInput` (en `lib/actions/delivery.ts`): unión discriminada por `method`
- `Currency`: `"AED"`
- `Profile`, `Category`, `Listing`, `ListingImage`, `ListingPickup`, `Order` (con `source` y `payment_due_at`), `OrderEvent`, `Auction`, `Offer` (+ `OfferStatus`): interfaces que reflejan las tablas
- `AuctionPosition`: resultado de `my_auction_position`
- `ListingWithDetails`: `Listing & { category; images; auctions? }`. Helper `latestAuction(listing)` devuelve la subasta más reciente
- `OrderSource` en `lib/orders/create.ts`
- `OrderWithDetails`: `Order` + `listing` (id, título, imágenes), `buyer` y `seller` (id, nombre)
- `OrderStatus`, `OrderActorRole`: en `lib/orders/status.ts`. `OpsOrder` (con teléfonos y datos de envío) en `lib/db/ops-queries.ts`

### Schema de validación Zod

Definido en `lib/db/schema.ts`:
- `listingFormSchema`: title (3-100), description (10-5000), sale_format (default `buy_now`), price, auction_starting_price, auction_reserve_price (opcionales positivos), auction_duration_days (3/5/7), currency (AED), condition (4 niveles), category_id (uuid), location (opcional, 2-200), item_size, weight_band, pickup_address (5-300, obligatorio), pickup_window (≤ 100, opcional), allows_local_pickup (boolean, acepta `"true"` de FormData), status (draft/active, default active). `superRefine`: price obligatorio salvo en `auction`; con subasta, precio de inicio y duración obligatorios; reserva > precio de inicio; en `both`, Buy it now > precio de inicio
- `lib/actions/auctions.ts` y `lib/actions/offers.ts` validan montos con Zod (positivo, ≤ 10.000.000)
- `lib/actions/ops.ts` tiene sus propios schemas para transición, reembolso y nota (uuid + nota ≤ 1000), y para entrega: cotización (0–10.000), retiro agendado (datetime ISO con offset + referencia ≤ 200), foto (path ≤ 300 que empieza con `<orderId>/`), entregado (código y nota opcionales)
- `lib/actions/delivery.ts`: `deliverySchema` (unión por `method`; courier exige zona de `DUBAI_AREAS`, dirección 5–300, destinatario 2–100, teléfono con regex de 7–20 caracteres, instrucciones ≤ 300, `leaveAtDoor`) y código de 6 dígitos

### Queries a Supabase

Definidas en `lib/db/queries.ts`:

| Función | Query | Uso |
|---------|-------|-----|
| `getListings(params)` | `listings` + `category` + `listing_images` + `auctions` con filtros opcionales (category, minPrice, maxPrice, status, userId) y paginación. `category` pasa por `resolveCategoryIds()`; si no existe devuelve vacío | Home (8 últimos), listings page |
| `resolveCategoryIds(slugOrId)` | Acepta slug o UUID; devuelve el id de la categoría más los de sus subcategorías directas (`[]` si no existe) | `getListings`, `getCategoryShowcase` |
| `getCategoryShowcase(slugs)` | Por slug: cantidad de listings `active` (con subcategorías) y primera foto del más reciente que tenga imagen | `CategoryCards` |
| `getListingById(id)` | Single listing con joins (incluye `auctions`) | Detalle de listing |
| `getUserListings(userId)` | Listings del usuario ordenados por fecha | Dashboard |
| `getCategories()` | Categorías raíz (parent_id IS NULL) | Filtros, formularios |
| `getSubcategories(parentId)` | Subcategorías por parent | Formularios |
| `getProfile(userId)` | Perfil | Perfil, detalle de orden (aviso de conectar Stripe) |

Órdenes del usuario en `lib/db/order-queries.ts` (con `createDbClient()`, RLS filtra):

| Función | Uso |
|---------|-----|
| `getMyOrders(role)` | Ventas o compras del usuario, incluidas las `awaiting_payment` (desde 015, para que el ganador vea lo que tiene que pagar) |
| `getMyOrder(id)` | Orden + rol del usuario + eventos + `delivery` (solo al comprador, por RLS) + `proofPhotoUrl` (URL firmada de 1 h) + dirección de retiro (al vendedor; al comprador con retiro en persona ya pagado, vía service role). `null` si no participa |
| `signedProofUrl(path)` | URL firmada (service role) de la foto en `delivery-proofs`; también la usa `getOrderForOps` |
| `getOpenOrderForListing(listingId)` | Orden abierta visible para el usuario sobre un producto (detalle de producto) |

Ops en `lib/db/ops-queries.ts` (`server-only`, service role; la página verifica admin antes): `listOrdersForOps(status?)` (hasta 200, sin `awaiting_payment` si no hay filtro) , `getOrderForOps(id)` (orden con teléfonos, eventos, retiro, `order_deliveries` y foto firmada), `listPendingQuotes()` (órdenes `awaiting_payment` con `quote_status = pending`) y `listDeliveriesForOps()` (órdenes courier abiertas, hasta 300 por `paid_at`, más entregadas en los últimos 7 días, hasta 50; junta sus `order_deliveries` y calcula `lane` y `late`; tipos `DeliveryLane` y `OpsDelivery`).

Subastas en `lib/db/auction-queries.ts`: `getAuctionView(listingId)` trae la subasta más reciente; si está `live` y vencida la cierra en el momento (`closeAuction`) y vuelve a leerla; con usuario agrega `my_auction_position`.

### Server actions

**Listings** (`lib/actions/listings.ts`):

| Acción | Propósito |
|--------|-----------|
| `createListing(formData)` | Valida con Zod y máximo 8 imágenes, crea listing, guarda `listing_pickups` (upsert) y sube imágenes. Si el formato incluye subasta y el producto se publica `active`, crea la subasta (si falla, el producto queda `draft`). Revalida `/listings` y `/dashboard` |
| `updateListing(id, formData)` | Igual que crear, pero no toca `status`; valida existentes − borradas + nuevas ≤ 8. Con pujas en la subasta viva conserva precio y formato. Sin pujas: actualiza la subasta viva, la cancela si se quitó el formato subasta, o crea una si el producto está `active` |
| `deleteListing(id)` | Elimina listing. Solo el dueño; error si hay una subasta viva con pujas |
| `relistListing(id)` | Solo productos `expired` del dueño: vuelve a `active` y, si el formato incluye subasta, crea una nueva con el precio de inicio, reserva y duración de la anterior (7 días si no había) |

**Subastas** (`lib/actions/auctions.ts`): `placeBid({ auctionId, listingId, maxAmount })` — rate limit 20/min, llama a la RPC `place_bid` con `createDbClient()`, traduce los errores; `bid_too_low` vuelve con el `minimum`.

**Ofertas** (`lib/actions/offers.ts`, verificación de usuario + escritura con service role): `makeOffer(conversationId, amount)` (solo el comprador, rate limit 10/min), `respondToOffer(offerId, { action: accept | decline | counter })` (solo la contraparte; aceptar crea la orden `source = offer` con `createPendingOrder` y marca `reserved`), `withdrawOffer(offerId)` (solo quien propuso), `getConversationOffers(conversationId)` (vence las pendientes pasadas de 48 h y lista por RLS). Reglas comunes: producto `active`, formato distinto de `auction`, sin pujas, sin orden abierta, monto menor al Buy it now.

**Stripe** (`lib/actions/stripe.ts`): solo onboarding: `createStripeAccount`, `createOnboardingLink`, `getStripeStatus`. `createCheckoutSession` y `payOrder` se eliminaron en la fase 2.

**Entrega** (`lib/actions/delivery.ts`, verificación de usuario + service role):
- `startBuyNow(listingId)`: rate limit 10/min; producto `active`, no propio, sin formato `auction` ni pujas; reutiliza la orden `awaiting_payment` propia o crea una (`source = buy_now`, plazo 30 min). Devuelve `orderId`.
- `saveDeliveryAndPay(orderId, input)`: rate limit 20/min; solo el comprador, orden `awaiting_payment` dentro del plazo; rechaza retiro si el vendedor no lo ofrece y leave at door sobre AED 500. Flujo descrito en la sección 1. Devuelve `url` de Stripe o `pendingQuote`.
- `confirmHandover(orderId, code)`: rate limit 10/min; solo el vendedor, retiro en persona, orden `paid`/`awaiting_pickup`; cada código incorrecto suma `code_attempts`; con 5 se bloquea ("contactar soporte").

**Creación de órdenes** (`lib/orders/create.ts`, `server-only`, service role): `createPendingOrder` (montos con `calculateFees`, `source`, `payment_due_at`, evento inicial; `conflict` si ya hay orden abierta), `expireOpenCheckout(order)` (expira la sesión abierta; `false` si ya se completó o falla Stripe; la usan `saveDeliveryAndPay` y `expireUnpaidOrders`) y `createCheckoutForOrder` (reutiliza la sesión abierta si existe; sesión de 30 min; línea del producto por `item_price` y línea "Delivery" si `delivery_fee > 0`; idempotency `checkout-<id>-<total en fils>-<updated_at>`; `success_url` a la orden, `cancel_url` al paso de entrega, con locale).

**Subastas, servicio** (`lib/auctions/service.ts`, `server-only`, service role): `createAuctionForListing`, `getAuctionReserve`, `updateAuctionBeforeBids`, `cancelAuctionWithoutBids`, `closeAuction`, `closeDueAuctions`, `expireUnpaidOrders`, `releaseDueOrders` (hasta 25), `runMarketplaceMaintenance` (cierra hasta 50 subastas vencidas, vence hasta 50 órdenes impagas y libera pagos vencidos; devuelve `{closed, expired, released}`), `runPageMaintenance(scope)` (`all`: cierra subastas y vence órdenes; `orders`: solo vence; con try/catch).

**Cron** (`app/api/cron/marketplace/route.ts`): `GET` con `Authorization: Bearer <CRON_SECRET>` (401 si falta la variable o no coincide) → `runMarketplaceMaintenance()`, responde `{closed, expired, released}`. Lo llama cada 5 minutos el job `marketplace-maintenance` de `pg_cron` (migración 016) vía `public.run_marketplace_cron()`.

**Órdenes** (`lib/actions/orders.ts`): `cancelOrder(orderId)` — comprador o vendedor, rate limit 5/min, reembolso total vía `refundOrder`.

**Ops** (`lib/actions/ops.ts`, todas exigen `getAdminUserId()` de `lib/auth/admin.ts`): `opsTransitionOrder`, `opsReleasePayout`, `opsRefundOrder` (`relist` opcional → producto `active`), `opsAddNote`. Entrega (fase 2): `opsSetDeliveryQuote` (orden `awaiting_payment` con courier y sin sesión abierta; recalcula `total`, marca `quoted`, evento con el monto), `opsScheduleCourierPickup` (courier en `paid`/`awaiting_pickup`/`delivery_failed`; guarda `courier_pickup_at` y `courier_reference`; transiciona a `awaiting_pickup` o solo registra evento si ya estaba), `opsSetProofPhoto` (guarda el path de la foto subida), `opsMarkDelivered` (solo `out_for_delivery`; código del comprador o foto si eligió leave at door), `opsBookQuiqup(orderId)` (reserva el envío con `bookQuiqupShipment`). `opsSetDeliveryQuote` manda `notifyDeliveryQuote`.

**Emails** (`lib/email/`): ver sección 1. Puntos de envío: `recordOrderEvent` (cambio de estado), `opsSetDeliveryQuote`, `makeOffer` (received), `respondToOffer` (declined, countered).

**Quiqup** (`lib/couriers/quiqup.ts` + `app/api/quiqup/webhook/route.ts`): ver sección 1.

**Servicio de órdenes** (`lib/orders/service.ts`, `server-only`, service role): `getOrderForUpdate`, `recordOrderEvent` (desde 2026-12-16 dispara `notifyOrderEvent` si cambia el estado), `transitionOrder` (update condicionado al estado + evento; calcula `release_after` al entregar), `releaseOrderPayout` (exige charge y cuenta del vendedor con `transfers` activo; idempotency `release-<id>`; transferencia con `description` y metadata de plataforma), `refundOrder` (reembolso total del PaymentIntent con metadata de plataforma, idempotency `refund-<id>`, republica opcionalmente si estaba `sold`; si el envío era de Quiqup, lo cancela con `cancelQuiqupShipment`).

**Webhook** (`app/api/stripe/webhook/route.ts`): `checkout.session.completed` y `async_payment_succeeded` → `paid` (guarda PaymentIntent y charge) + listing `sold` + cancela la subasta viva; `checkout.session.expired` y `async_payment_failed` → `payment_failed` (si la orden tiene `payment_due_at`, solo se desvincula la sesión); `charge.refunded` → `refunded` (si no estaba `refunded`/`cancelled`); `charge.dispute.created` → `disputed`. Busca la orden por `metadata.order_id` o por sesión/PaymentIntent. Esos eventos tienen que estar habilitados en el endpoint de Stripe.

**Auth** (`lib/actions/auth.ts`):

| Acción | Propósito |
|--------|-----------|
| `signUpWithEmail(email, locale?)` | Crea usuario en Supabase Auth con password temporal + redirect a callback; guarda `data.locale` (`en`/`ar`) en `user_metadata` para el idioma de los emails. Devuelve `{ exists: true }` si el email ya está registrado |

### Storage

Bucket `listing-images` (público): path `{userId}/{uuid}.jpg` (los anteriores al 2026-12-21, `{userId}/{listingId}/...`). El navegador convierte cada foto a JPEG de hasta 2000 px (`lib/images.ts`) y la sube directo al bucket; la server action solo recibe los paths (`imagePaths`) y valida que sean de la carpeta del usuario. No mandar archivos por server actions: el límite es 1 MB (y 4,5 MB en Vercel).
Bucket `avatars` (público, 006): avatares de perfil.
Bucket `delivery-proofs` (privado, 017): fotos de entrega, path `{orderId}/{timestamp}.{ext}`. Políticas de `storage.objects` INSERT/SELECT/DELETE solo para `is_admin()`; los admins suben desde el navegador con su sesión y el comprador ve la foto por URL firmada generada en el servidor.

### Clientes Supabase

- **Server**: `lib/supabase/server.ts` — `createServerClient` de `@supabase/ssr` con manejo de cookies. Usar en Server Components y Server Actions.
- **Client**: `lib/supabase/client.ts` — `createBrowserClient` de `@supabase/ssr`. Usar en Client Components.
- **DB con sesión**: `createDbClient()` en `lib/supabase/server.ts` — cliente con `Authorization: Bearer <access_token>`. Usar en server actions y queries después de `auth.getUser()`.
- **Admin**: `lib/supabase/admin.ts` — `createAdminClient()` con service role, solo servidor. Lo usan `lib/actions/delivery.ts`, `lib/actions/offers.ts`, `lib/actions/ops.ts`, `lib/db/order-queries.ts` (retiro para el comprador y URL firmada), el webhook, `lib/orders/service.ts`, `lib/orders/create.ts`, `lib/auctions/service.ts`, `lib/db/ops-queries.ts`, `lib/email/send.ts` (email e idioma del usuario vía `auth.admin`) y `lib/couriers/quiqup.ts`. Importa `server-only`.
- **Realtime**: los Client Components (`ChatView`, `AuctionPanel`) se suscriben con el cliente de `lib/supabase/client.ts`.
- **Storage**: `lib/supabase/storage.ts` — `deleteImage`, `getImagePath` para el bucket `listing-images`.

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
| `CRON_SECRET` | ❌ No | Secreto (string largo aleatorio) que exige `/api/cron/marketplace` en `Authorization: Bearer`. Sin él, el endpoint responde 401. El mismo valor va en Supabase Vault como `marketplace_cron_secret` (migración 016), junto con `marketplace_site_url` (URL pública del deploy) |
| `NEXT_PUBLIC_SITE_URL` | ✅ Sí | URL base del sitio (ej: `http://localhost:3000`). Usada en `signUpWithEmail()` para armar el `emailRedirectTo` del callback |
| `RESEND_API_KEY` | ❌ No | API key de Resend. Sin ella `sendEmail()` solo loguea. La misma (o otra con acceso de envío) va como password del SMTP en Supabase |
| `EMAIL_FROM` | ❌ No | Remitente (default `UAE Resell <noreply@uaeresell.com>`) |
| `EMAIL_REPLY_TO` | ❌ No | Reply-to opcional (en Vercel: `info@uaeresell.com`) |
| `QUIQUP_API_URL` | ❌ No | Base de la API de Quiqup (default staging `https://api.staging.quiqup.com`) |
| `QUIQUP_API_KEY` | ❌ No | API key de QuiqDash. Sin ella no aparece "Book with Quiqup" |
| `QUIQUP_WEBHOOK_SECRET` | ❌ No | Secreto de firma del webhook `/api/quiqup/webhook`; sin él el webhook responde 401 |
| `QUIQUP_SERVICE_KIND` | ❌ No | Tipo de servicio de Quiqup (default `partner_next_day`) |
| `VERCEL_URL` | ❌ No | Seteada automáticamente en Vercel. Usada como fallback para `metadataBase` |

---

## 6. Rutas del sitio

Todas las rutas tienen el prefijo `[locale]` (en/ar). Con `localePrefix: "as-needed"` y `localeDetection: false`, la ruta raíz `/` redirige siempre a `/en`.

| Ruta | Tipo | Data fetch | Componentes clave |
|------|------|-----------|-------------------|
| `/` | Dinámica | `getListings({ pageSize: 8 })`, `getCategoryShowcase()` | Landing: hero con fotos de productos, productos nuevos (ListingCard), antes/después, 3 pasos, CategoryCards, formas de comprar, CtaBand |
| `/[locale]/how-it-works` | Server, sin DB | Ninguno (constantes de `lib/marketplace.ts`) | PageHeader, StepList (comprar y vender), dónde está el dinero, CtaBand |
| `/[locale]/features` | Server, sin DB | Ninguno (constantes de `lib/marketplace.ts`) | PageHeader, FeatureCard, CtaBand |
| `/[locale]/categories` | Dinámica | `getCategoryShowcase()` | PageHeader, `CategoryCards detailed`, CtaBand |
| `/[locale]/faq` | Server, sin DB | Ninguno (constantes de `lib/marketplace.ts`) | PageHeader, preguntas agrupadas en `<details>`, CtaBand |
| `/[locale]/about` | Server, sin DB | Ninguno | SectionHeading, FeatureCard, CtaBand (texto provisorio) |
| `/[locale]/listings` | Dinámica (searchParams) | `getCategories()`, `getListings()` | Navbar, CategoryFilter, PriceRangeFilter, ListingGrid |
| `/[locale]/listings/[id]` | Dinámica (params) | `getListingById(id)`, `supabase.auth.getUser()`, `getOpenOrderForListing()`, `getAuctionView()` si el formato incluye subasta (cierra la subasta si venció) | Galería, precio Buy it now (no en `auction`), línea de entrega ("Courier delivery in Dubai" / "or in-person pickup" según `allows_local_pickup`), AuctionPanel, BuyNowButton + ContactSellerButton "offer" (solo si se puede comprar directo) + ContactSellerButton; si hay orden propia abierta (incluida `awaiting_payment`), botón a la orden en su lugar |
| `/[locale]/dashboard` | Dinámica (auth) | `supabase.auth.getUser()`, `getUserListings()` | AccountPage con botón crear; pestañas por estado (`?status=`: active, reserved, expired, draft, sold, con cantidad; sin parámetro, active o la primera con productos) y DashboardListingCard del estado elegido |
| `/[locale]/dashboard/new` | Dinámica (auth) | `supabase.auth.getUser()`, `getCategories()`, subcategorías | ListingForm (create) |
| `/[locale]/dashboard/[id]/edit` | Dinámica (params + auth) | listing + `listing_pickups` + `auctions` con `createDbClient()`, reserva con `getAuctionReserve()`, `getCategories()`, subcategorías | ListingForm (edit) |
| `/[locale]/dashboard/orders` | Dinámica (auth) | `runPageMaintenance()`, `getMyOrders("buyer")` | AccountPage + OrderRows (solo compras) |
| `/[locale]/dashboard/sales` | Dinámica (auth) | `runPageMaintenance()`, `getMyOrders("seller")` | AccountPage + OrderRows (ventas) |
| `/[locale]/dashboard/orders/[id]` | Dinámica (params + auth) | `runPageMaintenance("orders")`, `getMyOrder(id)`, `getProfile()` si es vendedor, conversación por `listing_id` + `buyer_id` con `createDbClient()` | Volver a Purchases o Sales; aviso de compra exitosa (`?purchase=success`). Columna izquierda: estado con punto de color y fecha del último evento, título, contraparte, imagen, tarjeta de pago con plazo y "Pay now" (comprador, `awaiting_payment`), aviso de conectar Stripe, accesos rápidos en círculos (recibo o sales statement si `paid_at`, mensaje a la contraparte si hay conversación, tracking de Quiqup, producto, CancelOrderButton `circle`), OrderDeliveryCard, dirección de retiro (vendedor), OrderTimeline. Columna derecha "Operation details": fecha, `UAE-XXXX`, OrderAmounts; pago con tarjeta (comprador) y nota de protección o estado del payout |
| `/[locale]/dashboard/orders/[id]/receipt` | Dinámica (params + auth) | `getMyOrder(id)` | Recibo (comprador) o Sales statement (vendedor), PrintButton; `generateMetadata` con la referencia `UAE-XXXX` |
| `/[locale]/dashboard/orders/[id]/checkout` | Dinámica (params + auth) | `runPageMaintenance("orders")`, `getMyOrder(id)`, tamaño/peso/retiro del producto con `createDbClient()` | Paso de entrega: resumen con plazo de reserva y DeliveryForm. Solo el comprador (404 si no); si la orden no está `awaiting_payment` redirige al detalle |
| `/[locale]/dashboard/stripe` | Dinámica (auth) | `getStripeStatus()` | AccountPage, SellerStatus, ConnectButton |
| `/[locale]/ops` | Dinámica (admin, `?status=`) | `listOrdersForOps(status)`, `listPendingQuotes()` (sin filtro) | Chips por estado, sección "cotizaciones pendientes", OrderList con `hrefPrefix="/ops/orders"` |
| `/[locale]/ops/deliveries` | Dinámica (admin) | `listDeliveriesForOps()` | Delivery portal: totales (sin courier, atrasadas, Quiqup, manuales) y 5 columnas de DeliveryCard |
| `/[locale]/ops/orders/[id]` | Dinámica (admin) | `getOrderForOps(id)` | OrderAmounts (admin), datos de retiro y teléfonos, tarjeta de entrega (dirección, destinatario, cotización, retiro del courier, foto) con DeliveryActions, OrderActions, OrderTimeline con notas |
| `/[locale]/dashboard/stripe/success` | Dinámica (auth) | Ninguno | Retorno del onboarding de Stripe |
| `/[locale]/profile` | Dinámica (auth) | `getProfile()`, `getAdminUserId()` | Inicio de Mi cuenta: avatar, nombre, email, aviso de cuenta de cobro, tarjetas a cada sección |
| `/[locale]/profile/details` | Dinámica (auth) | `getProfile()` | AccountPage (breadcrumb a My account) + ProfileForm |
| `/[locale]/profile/chats` | Dinámica (auth) | `getConversations()` | AccountPage + ChatList |
| `/[locale]/profile/chats/[id]` | Dinámica (auth, `?offer=1`) | `getConversation()`, `getMessages()`, `getConversationOffers()`, estado y subastas del producto | ChatView (`offersEnabled` si el producto está `active`, no es `auction` y no tiene pujas; `?offer=1` abre el compositor de oferta) |
| `/api/stripe/webhook` | API (POST) | Service role | Webhook de Stripe |
| `/api/cron/marketplace` | API (GET) | Service role | Cierra subastas vencidas y vence órdenes impagas; exige `CRON_SECRET` |
| `/api/quiqup/webhook` | API (POST) | Service role | Eventos de Quiqup → estado de la orden; exige firma HMAC |
| `/api/brand/email-logo` | API (GET, estática) | Ninguno | PNG del logo para los emails |
| `/api/email-preview` | API (GET, `?name=&locale=`) | Datos de ejemplo | Vista previa de emails; 404 en producción |
| `/[locale]/auth/login` | Estática | Ninguno | LoginForm (redirect a `/`) |
| `/[locale]/auth/signup` | Estática | Ninguno | SignUpEmailForm (solo email) |
| `/[locale]/auth/signup/check-email` | Dinámica (searchParams) | Ninguno (lee `?email=` de URL) | CheckEmailCard |
| `/[locale]/auth/complete-signup` | Dinámica (auth) | `supabase.auth.getUser()` en useEffect | CompleteSignUpForm (redirect a `/`) |

### Protección de rutas
- `/dashboard/*` y `/profile/*`: cada página redirige a `/auth/login` si no hay sesión (los layouts de cuenta no lo hacen; solo arman el menú lateral)
- `/listings/[id]`: muestra 404 si no está activo, el usuario no es el dueño y no tiene una orden abierta sobre él
- `/dashboard/[id]/edit`: muestra 404 si el listing no pertenece al usuario
- `/dashboard/orders/[id]`: 404 si el usuario no es comprador ni vendedor
- `/dashboard/orders/[id]/checkout`: login si no hay sesión; 404 si no es el comprador
- `/dashboard/orders/[id]/receipt`: login si no hay sesión; 404 si no es comprador ni vendedor; redirige al detalle si la orden no tiene `paid_at`
- `/ops/*`: `app/[locale]/ops/layout.tsx` devuelve 404 si `getAdminUserId()` es `null` (sin sesión o sin fila en `admins`); las actions de ops lo vuelven a verificar
- `/api/cron/marketplace`: 401 sin `Authorization: Bearer <CRON_SECRET>`
- `/api/quiqup/webhook`: 401 sin firma válida (`x-quiqup-signature` sobre `timestamp.body`, timestamp de menos de 5 min)
- `/api/email-preview`: 404 si `NODE_ENV === "production"`
- `proxy.ts` solo refresca la sesión y resuelve el locale: la protección está en cada página/layout. Su matcher excluye `api/`, `_next/static`, `_next/image`, `favicon.ico` e imágenes estáticas
- `/auth/complete-signup`: redirige a `/auth/signup` si no hay usuario logueado (verificado en `CompleteSignUpForm` useEffect)
- `/auth/signup/check-email`: no requiere auth (es pantalla intermedia post registro)

### Flujo de registro
1. `GET /auth/signup` → SignUpEmailForm (ingresa email)
2. `POST` via `signUpWithEmail(email, locale)` → crea usuario con password temporal en Supabase (guarda `locale` en `user_metadata`), envía email de confirmación (plantilla UAE Resell por SMTP de Resend una vez configurado)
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

Logo: `components/brand/logo.tsx` (`Logo`, `LogoMark`, prop `tone`). Íconos y Open Graph generados en `app/[locale]/icon.tsx`, `apple-icon.tsx`, `opengraph-image.tsx`, `twitter-image.tsx` (dentro de `[locale]` porque el proxy reescribe todo lo que no es un archivo estático ni `/api/*`).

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
- [ ] **generateMetadata por página**: las páginas públicas ya la tienen; falta en el resto, sobre todo el detalle de producto.
- [ ] **Contenido de marketing**: texto real de `/about` (equipo, historia), fotos de marca para hero y categorías, y páginas Terms/Privacy/Contact (hoy `#` en el footer).
- [ ] **Categorías visibles**: `SHOWCASE_CATEGORIES` muestra solo electronics, fashion, home-garden y vehicles; Jobs, Services, Property y Community siguen en el dropdown del navbar. Decidir si se quitan o se integran.
- [ ] **hasEnvVars check**: `lib/utils.ts` tiene un check `hasEnvVars` que es boilerplate del starter. Decidir si mantenerlo o eliminarlo.
- [ ] **Colores brand vs shadcn**: La paleta `primary-main/dark/light` coexiste con `primary` (shadcn). Definir si se unifican o se mantienen separados.
- [ ] **Container queries**: El plugin `@tailwindcss/container-queries` está instalado pero no se usa aún. Definir dónde aplicarlo.
- [ ] **LocaleSwitcher / CurrencySwitcher huérfanos**: Ambos componentes existen como standalone pero ya no se renderizan en el navbar. Decidir si eliminarlos, moverlos al footer, o dejarlos para uso futuro.
- [ ] **localeDetection disabled**: `localeDetection: false` en `i18n/routing.ts` hace que la raíz `/` siempre cargue `/en`. Si se quiere detección por `Accept-Language`, hay que re-activarlo.
- [ ] **Comisión**: el código usa 9% (`PLATFORM_FEE_RATE` en `lib/marketplace.ts`, "de referencia"); `docs/PLAN_STRIPE_CONNECT.md` todavía dice 5%. Confirmar la tarifa final con negocio.
- [x] **Liberación automática**: `releaseDueOrders` en el cron (2026-11-26); ops puede seguir liberando a mano.
- [ ] **Factura fiscal**: IVA y TRN de la plataforma para que el comprobante sea factura.
- [ ] **Configuración de Connect en vivo**: que George la confirme.
- [ ] **Borrar `transactions`**: en una migración posterior, una vez aplicada y validada la 014.
- [ ] **Alta de admins**: hoy es un insert manual en `admins`; definir si hace falta UI.
- [x] **Activar el cron de mantenimiento**: aplicar `016_marketplace_cron.sql` en el remoto y crear en Vault `marketplace_site_url` y `marketplace_cron_secret` (igual a `CRON_SECRET` del deploy) con `vault.create_secret`. Después revisar `cron.job_run_details` y `net._http_response` para confirmar 200.
- [ ] **Notificaciones de subasta**: enviar por email "te superaron" y "ganaste / tenés 24 h para pagar".
- [ ] **Anti-sniping**: decidir si se extiende la subasta cuando entra una puja en los últimos minutos.
- [ ] **Precio de la segunda oportunidad**: hoy es el máximo del siguiente postor; evaluar ofrecerlo a un precio menor.
- [x] **Aplicar `017_order_delivery.sql`** en el remoto (aplicada el 2026-11-19).
- [ ] **Tarifas de entrega reales**: reemplazar `DELIVERY_FLAT_FEES_AED` (25/35/60); propuesta en `docs/PLAN_DELIVERY_PRICING.md` (base + km + extras, 80% al conductor, zonas por distancia), a validar con el socio.
- [ ] **Courier**: Quiqup integrado (reserva desde ops + webhook); confirmar con Quiqup que soporta retiros en domicilios de vendedores P2P y si hay cotización por API. 018 ya aplicada; falta cargar las variables `QUIQUP_*` y registrar el webhook `https://uaeresell.com/api/quiqup/webhook`.
- [ ] **Conductores propios**: implementar `docs/PLAN_DRIVER_HUB.md` (el Delivery portal de ops ya existe; falta el lado del conductor y la pestaña Drivers).
- [ ] **Emails**: variables en Vercel y SMTP de Resend listos (2026-12-17); falta confirmar que se pegaron las plantillas de `supabase/templates/` en Supabase (pasos en su `README.md`); subir el rate limit de emails de auth.
- [ ] **Next-day**: definir horario de corte para la entrega al día siguiente.
- [ ] **Google Maps**: mapa, pin de dirección y cálculo de distancia en el paso de entrega.
- [ ] **Consecuencias de los strikes**: `user_strikes` se registra pero no bloquea pujas ni ofertas.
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
| 2026-11-18 | **Fase 1 "Base" — órdenes con pago retenido** (rama `feature/orders-held-payments`, sin commitear). Migración `014_orders_and_listing_base.sql` (sin aplicar): condición en 4 niveles, `item_size`/`weight_band`, se borran `contact_email`/`contact_phone`, tablas `admins` (+ `is_admin()`), `listing_pickups`, `orders`, `order_events`; `transactions` queda obsoleta. Checkout sin `transfer_data` (la plataforma retiene), sesión de 30 min, liberación por transferencia desde ops. Webhook reescrito sobre `orders` (+ `async_payment_*`, `charge.dispute.created`). Reglas en `lib/marketplace.ts` (comisión 9%), estados en `lib/orders/status.ts`, servicio en `lib/orders/service.ts`. Actions `orders.ts` y `ops.ts`, queries `order-queries.ts` y `ops-queries.ts`. Rutas `/dashboard/orders(/[id])` y `/ops(/orders/[id])`. Formulario de producto con retiro, tamaño, peso, vista previa de comisión y 8 fotos. Se eliminaron `TransactionList`, `getUserTransactions`, `getTransactionByPaymentIntent`, `CONDITION_OPTIONS` y `PLATFORM_FEE_PERCENT`. i18n: namespaces `listingForm`, `orders`, `ops`; `appName` = UAE Resell. |
| 2026-11-18 | **Fase 4 — ofertas y subastas** (rama `feature/offers-auctions`, sin commitear; adelantada por no depender de servicios externos). Migración `015_auctions_and_offers.sql` (sin aplicar; probada en Postgres local de Supabase): `listings.sale_format`, estado `reserved`, `orders.source` y `payment_due_at`, tablas `auctions`, `auction_private`, `bids`, `offers`, `user_strikes`, funciones `bid_increment`, `place_bid` (puja máxima automática) y `my_auction_position`, Realtime para `messages`/`offers`/`auctions`. Servicio `lib/auctions/service.ts` (cierre, pago vencido con strike y segunda oportunidad), cron `/api/cron/marketplace` con `CRON_SECRET` + ejecución perezosa en producto y órdenes. `lib/orders/create.ts` compartido por compra directa, subasta y oferta; `payOrder`; webhook no falla órdenes con plazo y cancela la subasta al pagarse. Actions `auctions.ts`, `offers.ts`, `relistListing`. UI: `AuctionPanel`, `TimeLeft`, `OfferCard`, `OfferComposer`, `PayOrderButton`; `ChatView` con Realtime (fallback 30 s) y mensajes de hasta 2000 caracteres. i18n: namespaces `auction` y `offers`. |
| 2026-11-18 | **Cron desde Supabase y fix de `/api/*`** (rama `feature/offers-auctions`, sin commitear). Migración `016_marketplace_cron.sql` (sin aplicar; probada en Postgres local): `pg_cron` + `pg_net`, `run_marketplace_cron()` lee URL y secreto de Vault y llama a `/api/cron/marketplace` cada 5 minutos (job `marketplace-maintenance`); reemplaza Vercel Cron. `proxy.ts`: el matcher excluye `api/`, porque next-intl reescribía `/api/*` a `/en/api/*` y el cron y el webhook de Stripe daban 404. 015 aplicada en el remoto. |
| 2026-11-18 | **Fase 2 (base de entrega, sin mapa)** (rama `dev`, sin commitear). Migración `017_order_delivery.sql` (sin aplicar; probada en Postgres local): `listings.allows_local_pickup`, `orders.delivery_method`/`delivery_area`/`courier_pickup_at`, tabla privada `order_deliveries` (RLS: comprador o admins leen, escribe service role), bucket privado `delivery-proofs` (solo admins). Paso de entrega `/dashboard/orders/[id]/checkout` antes de Stripe para Buy now, subastas y ofertas (`startBuyNow`, `saveDeliveryAndPay`, `confirmHandover` en `lib/actions/delivery.ts`); tarifa fija por tamaño provisoria y cotización manual (zona `other`, > 50 kg); retiro en persona con código de 6 dígitos; courier manual desde ops (`opsSetDeliveryQuote`, `opsScheduleCourierPickup`, `opsSetProofPhoto`, `opsMarkDelivered`) y lista de cotizaciones pendientes. Buy now con plazo de 30 min y sin strike al vencer. Se eliminaron `createCheckoutSession`, `payOrder` y `PayOrderButton`; `expireCheckoutSession` → `expireOpenCheckout`; idempotency key del checkout con total y `updated_at`; `out_for_delivery → delivered` sale de las transiciones genéricas. UI: `DeliveryForm`, `OrderDeliveryCard`, `HandoverCodeForm`, `DeliveryActions`. i18n: namespace `delivery`. |
| 2026-11-19 | **Páginas públicas y fix de filtro por categoría** (rama `dev`, sin commitear; fase 2 commiteada en `ac452c6` y 017 aplicada). `/` pasa a ser landing (la búsqueda queda en `/listings`); nuevas `/how-it-works`, `/features`, `/categories`, `/faq`, `/about` con `generateMetadata`. Componentes en `components/marketing/` (`section`, `cta-band`, `category-cards`, `step-list`, `feature-card`). Números interpolados desde `lib/marketplace.ts`; nueva `SHOWCASE_CATEGORIES`. `resolveCategoryIds()` (slug o id + subcategorías) arregla `getListings`, que comparaba `category_id` con el slug; nueva `getCategoryShowcase()`. i18n: namespace `marketing` en en y ar. Links en menú móvil, navbar desktop (`2xl`) y footer. About con texto provisorio. |
| 2026-11-26 | **Stripe: etiquetado, payouts diarios, liberación automática y comprobante** (rama `dev`, sin commitear). `lib/stripe.ts`: `STRIPE_PLATFORM`, `STRIPE_STATEMENT_SUFFIX`, `platformMetadata()`, `orderReference()`; metadata `platform: uae_resell` en checkout, productos, transferencias, reembolsos y cuentas Express. Cuentas con payouts `daily` (las existentes se actualizan en `createOnboardingLink`). `releaseDueOrders()` en el cron libera órdenes `delivered` vencidas. `runPageMaintenance()` (commit `b8cb167`) en las páginas de órdenes y checkout. Nueva ruta `/dashboard/orders/[id]/receipt` con `PrintButton` y namespace `receipt`. Incidente: faltaba `SUPABASE_SERVICE_ROLE_KEY` en Vercel Production (ya cargada); Stripe en vivo conectado. |
| 2026-12-16 | **Emails con Resend y courier Quiqup** (rama `dev`, sin commitear; Stripe del 2026-11-26 commiteado en `a3dfb7a`). Emails: `lib/email/layout.ts` (HTML en/ar con RTL), `send.ts` (API de Resend, tag `platform: uae_resell`, idempotency), `order-emails.ts` (`notifyOrderEvent` desde `recordOrderEvent`, `notifyDeliveryQuote`, `notifyOfferEvent`); logo `/api/brand/email-logo`; vista previa `/api/email-preview` (solo dev); plantillas de auth en `supabase/templates/` con `pnpm emails:auth` y SMTP de Resend; `signUpWithEmail` guarda `locale`. Quiqup: migración `018_courier_providers.sql` (sin aplicar), `lib/couriers/quiqup.ts`, webhook `/api/quiqup/webhook`, `opsBookQuiqup` y botón en ops, seguimiento para el comprador, cancelación al reembolsar. Variables `RESEND_*`/`EMAIL_*`/`QUIQUP_*`. Plan `docs/PLAN_DRIVER_HUB.md` (sin código). Riesgo: Quiqup dice no soportar marketplaces P2P. |
| 2026-12-17 | **Delivery portal de ops** (rama `dev`, sin commitear; emails y Quiqup commiteados en `68204b5`). Ruta `/ops/deliveries` con tablero de entregas courier en 5 columnas, totales y alertas de atraso (12 h sin courier, retiro vencido); `listDeliveriesForOps()`, `DeliveryLane`, `OpsDelivery` en `lib/db/ops-queries.ts`; componentes `DeliveryCard` y `OpsNav` (en el layout de ops); i18n `ops.nav` y `ops.portal` en en y ar. Variables `RESEND_API_KEY`/`EMAIL_FROM`/`EMAIL_REPLY_TO` en Vercel, SMTP de Supabase con Resend y migración 018 aplicada en el remoto. Planes (ya en `68204b5`): nuevo `docs/PLAN_DELIVERY_PRICING.md`; `PLAN_DRIVER_HUB.md` renombrado a "portal de repartidores (Delivery portal)". |
| 2026-12-17 | **Rediseño del área de cuenta** (rama `feature/account-ui` desde `dev`, sin commitear). Menú lateral `AccountShell` (grupos Account/Buying/Selling/Operations, colapsable, chips en móvil, oculto en checkout y receipt) montado en los layouts de dashboard, profile y ops; se borra `OpsNav`. `AccountPage` como encabezado común. `/profile` pasa a inicio de cuenta y el formulario a `/profile/details`. Compras (`/dashboard/orders`) y ventas (`/dashboard/sales`) separadas con `OrderRows`; detalle de orden en dos columnas con accesos rápidos; pestañas por estado en `/dashboard`; menú del usuario del navbar traducido. Namespace `account` en en/ar. |
| 2026-12-17 | **Mejoras de subastas** (rama `work/auctions`). Migración `021_auction_improvements.sql` (sin aplicar): `place_bid` endurecido (monto, `starts_at`, strikes, anti-sniping 2 min, sin `outbid_user`), tabla `auction_outbid_events`, `user_is_restricted()`, `orders.second_chance`. Emails "te superaron" y "subasta sin venta" (`lib/email/auction-emails.ts`, vista previa `auction_*` en `/api/email-preview`); texto propio para segunda oportunidad. Bloqueo por 3+ strikes en 180 días en pujas, `startBuyNow`, `makeOffer` y `respondToOffer` (comprador). |
| 2026-12-17 | **Valoraciones y traducciones al árabe** (rama `work/ratings`). Migración `023_ratings.sql` (sin aplicar). Comprador y vendedor se califican (1–5 estrellas y comentario opcional) en el detalle de una orden `completed`, hasta 30 días después de `released_at`: `OrderRatingCard` y `RatingForm` en `components/ratings/`, acción `rateOrder` (`lib/actions/ratings.ts`) que valida con `submitOrderRating` (`lib/ratings/service.ts`, service role) y reglas en `lib/ratings/rules.ts`. En el producto, `SellerRatingBlock` muestra vendedor, promedio, cantidad y hasta 5 comentarios (`lib/db/rating-queries.ts`). Emails: nuevo aviso al comprador en `completed` y línea con link en el de pago al vendedor. i18n: namespaces `ratings` y `auth`, las 29 claves faltantes en ar (chat y registro) y textos de `chat-list`, login, registro, completar cuenta y verificación de email pasados a next-intl. |
| 2026-12-21 | **Fix: error al publicar productos con fotos** (rama `fix/security-audit`, sin commitear). Las fotos viajaban en la server action y superaban el límite de 1 MB. Ahora se achican en el navegador (`lib/images.ts`) y se suben directo a `listing-images`; `createListing`/`updateListing` reciben `imagePaths`. El avatar se achica a 800 px antes de enviarse. |
| 2026-12-21 | **Alta de conductores, paso 1** (rama `feature/driver-onboarding`, sin commitear). Migración `024_drivers.sql` (sin aplicar). Landing `/drivers` (noindex, sin enlaces), solicitud `/drivers/apply`, revisión `/ops/drivers` y `/ops/drivers/[id]`, grupos "Driving" y "Drivers" en `AccountShell` (`getAccountNav()`), emails en `lib/email/driver-emails.ts`. Login y signup aceptan `?next=/drivers/apply` (`lib/auth/next-path.ts`); en el signup viaja en `user_metadata.signup_next`. No se puede aprobar hasta publicar el contrato en `DRIVER_AGREEMENT`. Verificado el 2026-12-21: las migraciones 019 a 023 no estaban aplicadas en el remoto. |
| 2026-12-21 | **Migraciones 019 a 024 aplicadas** en el remoto y solicitud de conductor probada de punta a punta. Decisiones: el conductor elige los trabajos del tablero y cobra el 80% de la tarifa de entrega (provisorio). Documento funcional para el equipo: "UAE Resell: cómo funciona la plataforma" (https://claude.ai/artifact/EaVRNXkWbMj2aqRYtygJQq). |
| 2026-12-21 | **Tablero de trabajos de conductores, paso 2** (rama `feature/driver-jobs`, sin commitear). Migración `025_delivery_jobs.sql` (sin aplicar). Rutas `/drivers/jobs` y `/drivers/jobs/[id]`; lógica en `lib/drivers/jobs.ts`, reglas en `job-rules.ts`, `lib/db/job-queries.ts`. `syncDeliveryJob` (`lib/drivers/job-sync.ts`) mantiene el trabajo al día desde `transitionOrder` y el webhook de Stripe. Una orden no puede estar en el tablero y en Quiqup a la vez. Máximo 3 trabajos activos por conductor (provisorio). `courier_provider = manual` se guarda al programar un retiro. Emails nuevos: al vendedor cuando un conductor acepta y al conductor si se cancela. La knowledge base pasó a la pestaña "How it works" del roadmap (`docs/roadmap/knowledge.json`, en inglés). |
