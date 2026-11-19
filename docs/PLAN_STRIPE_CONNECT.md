# Plan: Stripe Connect Express — Implementación

## Visión General

Integrar Stripe Connect Express para que los sellers puedan recibir pagos directos de buyers. La plataforma cobra 5% de comisión por transacción. Solo AED.

---

## Decisiones Clave

| Decisión | Elección | Razón |
|----------|----------|-------|
| Connect Type | Express | Stripe maneja onboarding y dashboard de sellers. Balance ideal para MVP. |
| Platform Fee | 5% | Se calcula server-side, nunca confiar en el cliente. |
| Payment Flow | Direct Payment | Buyer paga → plataforma cobra fee → seller recibe fondos. |
| Currency | Solo AED | Simplifica implementación. Multi-moneda se puede agregar después. |
| Payouts | Manual | Seller solicita payout cuando quiera (configurable en Stripe Dashboard). |

---

## Flujo de Usuario

### Seller (quien vende)

```
1. Crea producto en /dashboard/new
2. Ve su dashboard → clic en "Payments"
3. Clic en "Connect with Stripe"
   → Se crea cuenta Express en Stripe
   → Redirige al onboarding hosted de Stripe
4. Completa onboarding (datos fiscales, banco, etc.)
5. Vuelve a la plataforma → ve:
   - "Connected" badge
   - "Accept payments: Enabled"
   - "Receive payouts: Enabled"
6. Recibe compra → Stripe transfiere monto menos 5% a su banco
```

### Buyer (quien compra)

```
1. Explora productos en /listings o home
2. Entra al detalle de un listing activo
3. Clic en "Buy Now"
   → Se crea Checkout Session con:
     - Precio del producto
     - Platform fee del 5%
     - Transfer automático al seller
4. Stripe Checkout → ingresa datos de tarjeta y paga
5. Redirect a /dashboard/transactions?success=true
6. Webhook recibe checkout.session.completed:
   - Transaction status: pending → succeeded
   - Listing status: active → sold
```

---

## Arquitectura

```
Buyer                      Platform                     Seller
  │                            │                           │
  │  ─── Buy Now ──────────▶   │                           │
  │                            │  createCheckoutSession()  │
  │                            │  + insert transaction     │
  │  ◀── Stripe Checkout ────  │                           │
  │                            │                           │
  │  ─── Paga con tarjeta ──▶  │                           │
  │                            │                           │
  │  ◀── Redirect a success ─  │  webhook:                 │
  │                            │  transaction → succeeded  │
  │                            │  listing → sold           │
  │                            │  ─── Transfer (95%) ───▶  │
  │                            │                           │
  │                            │                           │  Stripe paga
  │                            │                           │  al banco
```

---

## Base de Datos

### Migración `010_stripe_connect.sql`

**Modificar `profiles`:**
- `stripe_account_id TEXT` — ID de cuenta Express del seller
- `stripe_customer_id TEXT` — ID de customer (opcional, para buyer)

**Crear tabla `transactions`:**

| Columna | Tipo | Notas |
|---------|------|-------|
| `id` | `uuid` | PK |
| `listing_id` | `uuid` | FK → listings |
| `buyer_id` | `uuid` | FK → profiles |
| `seller_id` | `uuid` | FK → profiles |
| `amount` | `numeric` | Monto total pagado |
| `platform_fee` | `numeric` | 5% de comisión |
| `seller_amount` | `numeric` | Lo que recibe el seller |
| `currency` | `text` | Default 'AED' |
| `stripe_payment_intent_id` | `text` | ID del payment intent |
| `stripe_transfer_id` | `text` | Nullable, se crea después del pago |
| `status` | `text` | pending / succeeded / failed / refunded |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |

**RLS Policies:**
- Buyers solo ven sus transacciones
- Sellers solo ven sus transacciones
- Sistema puede insertar y actualizar (via service role en webhooks)

---

## Archivos Creados

### Nuevos

| Archivo | Propósito |
|---------|-----------|
| `lib/stripe.ts` | Cliente Stripe + `PLATFORM_FEE_PERCENT` |
| `lib/actions/stripe.ts` | Server actions: crear cuenta, onboarding link, checkout session |
| `supabase/migrations/010_stripe_connect.sql` | Migración SQL |
| `app/api/stripe/webhook/route.ts` | Webhook handler |
| `app/[locale]/dashboard/stripe/page.tsx` | Dashboard de pagos |
| `app/[locale]/dashboard/stripe/success/page.tsx` | Post-onboarding success |
| `components/stripe/connect-button.tsx` | Botón "Connect with Stripe" |
| `components/stripe/buy-now-button.tsx` | Botón "Buy Now" |
| `components/stripe/seller-status.tsx` | Card de estado de conexión |
| `components/stripe/transaction-list.tsx` | Tabla de historial |
| `components/ui/table.tsx` | Componente Table (shadcn) |

### Modificados

| Archivo | Cambio |
|---------|--------|
| `.env.example` | Agregadas vars de Stripe + SUPABASE_SERVICE_ROLE_KEY |
| `lib/db/types.ts` | `Profile` con campos Stripe + interfaz `Transaction` |
| `lib/db/queries.ts` | Queries de transacciones |
| `app/[locale]/listings/[id]/page.tsx` | Botón Buy Now |
| `app/[locale]/dashboard/page.tsx` | Link a Payments |
| `messages/en.json` | Namespace `stripe` |
| `messages/ar.json` | Namespace `stripe` |

---

## Server Actions (`lib/actions/stripe.ts`)

| Función | Propósito |
|---------|-----------|
| `createStripeAccount()` | Crea cuenta Express, guarda `stripe_account_id` en profiles |
| `createOnboardingLink(accountId)` | Genera link de onboarding de Stripe |
| `getStripeStatus()` | Devuelve estado de conexión (charges_enabled, payouts_enabled, etc.) |
| `createCheckoutSession(listingId)` | Crea Checkout Session con platform fee + transfer al seller |

---

## Webhook Handler (`app/api/stripe/webhook/route.ts`)

### Eventos manejados

| Evento | Acción |
|--------|--------|
| `checkout.session.completed` | Transaction → succeeded, Listing → sold |
| `payment_intent.payment_failed` | Transaction → failed |
| `charge.refunded` | Transaction → refunded |

### Verificación
- Firma de Stripe verificada con `stripe.webhooks.constructEvent()`
- Usa `SUPABASE_SERVICE_ROLE_KEY` para operaciones en DB (sin RLS)

---

## Variables de Entorno

| Variable | Pública | Descripción |
|----------|---------|-------------|
| `STRIPE_SECRET_KEY` | ❌ | Secret key de Stripe (sk_test_...) |
| `STRIPE_WEBHOOK_SECRET` | ❌ | Signing secret del webhook (whsec_...) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | ✅ | Publishable key (pk_test_...) |
| `SUPABASE_SERVICE_ROLE_KEY` | ❌ | Service role key de Supabase (para webhooks) |

---

## Configuración de Stripe Dashboard

1. **Crear cuenta en Stripe** → https://dashboard.stripe.com
2. **Activar Connect** → Settings → Connect settings
3. **Configurar webhook:**
   - URL: `https://tudominio.com/api/stripe/webhook`
   - Eventos: `checkout.session.completed`, `payment_intent.payment_failed`, `charge.refunded`
4. **Copiar keys** a `.env.local`

---

## TODO / Próximos Pasos

- [ ] Correr migración `010_stripe_connect.sql` en Supabase
- [ ] Agregar env vars en `.env.local`
- [ ] Configurar webhook en Stripe Dashboard
- [ ] Testing con Stripe test mode
- [ ] Agregar página de transacciones (`/dashboard/transactions`)
- [ ] Notificaciones al seller cuando recibe un pago
- [ ] Panel de admin para ver todas las transacciones
- [ ] Migrar a Supabase Realtime para notificaciones en tiempo real
- [ ] Agregar soporte multi-moneda (Fase 2)
