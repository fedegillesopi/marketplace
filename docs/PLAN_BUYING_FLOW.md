# Plan: Flujo de Compra (Chat + Stripe Connect)

## Visión General

El comprador ve un producto, no ve datos de contacto del vendedor, hace clic en "Contact Seller", se abre un chat interno. Negocian precio/método de envío. Cuando se ponen de acuerdo, se genera un pago vía Stripe Connect. La plataforma retiene una comisión.

---

## 1. Base de Datos — Migraciones

### `007_conversations.sql`
```sql
CREATE TABLE conversations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  seller_id   UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Evita duplicados: un comprador no puede abrir dos chats por el mismo producto
CREATE UNIQUE INDEX idx_conversations_unique
  ON conversations (listing_id, buyer_id);

CREATE INDEX idx_conversations_buyer ON conversations (buyer_id);
CREATE INDEX idx_conversations_seller ON conversations (seller_id);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

-- Cada participante ve sus propias conversaciones
CREATE POLICY "Users can view their conversations"
  ON conversations FOR SELECT
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

-- Solo compradores pueden crear (el seller se asigna del listing)
CREATE POLICY "Buyers can create conversations"
  ON conversations FOR INSERT
  WITH CHECK (auth.uid() = buyer_id);
```

### `008_messages.sql`
```sql
CREATE TABLE messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content         TEXT NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at         TIMESTAMPTZ
);

CREATE INDEX idx_messages_conversation ON messages (conversation_id, created_at);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Cada participante ve los mensajes de sus conversaciones
CREATE POLICY "Users can view messages in their conversations"
  ON messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = conversation_id
      AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

-- Cada participante puede insertar mensajes en sus conversaciones
CREATE POLICY "Users can insert messages in their conversations"
  ON messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = conversation_id
      AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  );

-- Marcar como leído (solo el propio receiver)
CREATE POLICY "Users can mark messages as read"
  ON messages FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = conversation_id
      AND (c.buyer_id = auth.uid() OR c.seller_id = auth.uid())
    )
  )
  WITH CHECK (
    -- Solo permite cambiar read_at
    read_at IS NOT NULL
    AND sender_id = OLD.sender_id
    AND conversation_id = OLD.conversation_id
    AND content = OLD.content
    AND created_at = OLD.created_at
  );
```

### `009_stripe_connect.sql` (fase 2 — opcional para el MVP)
```sql
CREATE TABLE stripe_accounts (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE UNIQUE,
  stripe_account_id   TEXT NOT NULL UNIQUE,
  onboarding_complete BOOLEAN NOT NULL DEFAULT false,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE stripe_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own stripe account"
  ON stripe_accounts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own stripe account"
  ON stripe_accounts FOR INSERT WITH CHECK (auth.uid() = user_id);
```

### `010_transactions.sql` (fase 2)
```sql
CREATE TYPE transaction_status AS ENUM (
  'pending', 'completed', 'refunded', 'cancelled'
);

CREATE TABLE transactions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id       UUID NOT NULL REFERENCES conversations(id),
  listing_id            UUID NOT NULL REFERENCES listings(id),
  buyer_id              UUID NOT NULL REFERENCES profiles(id),
  seller_id             UUID NOT NULL REFERENCES profiles(id),
  amount                INTEGER NOT NULL,  -- cents
  platform_fee          INTEGER NOT NULL,  -- cents
  seller_payout         INTEGER NOT NULL,  -- cents
  currency              TEXT NOT NULL DEFAULT 'AED',
  stripe_payment_intent TEXT,
  status                transaction_status NOT NULL DEFAULT 'pending',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 2. Arquitectura del Stack

```
Componentes UI (React Server Components / Client Components)
  │
  ├── ContactSellerButton → crea conversación, redirige al chat
  ├── ChatList → lista de conversaciones con último mensaje, badge no-leídos
  ├── ChatView → mensajes de una conversación, input, enviar
  ├── ChatLayout → layout con sidebar de lista + panel de chat
  │
  ▼
Server Actions
  ├── createConversation(listingId) → crea o devuelve conversation_id
  ├── sendMessage(conversationId, content) → inserta mensaje
  ├── markAsRead(conversationId) → update read_at
  ├── getUnreadCount() → COUNT de mensajes no leídos
  │
  ▼
DB Queries
  ├── getConversations(userId) → lista con último mensaje + unread count
  ├── getMessages(conversationId) → mensajes paginados
  ├── getConversation(conversationId) → datos de la conversación
  │
  ▼
Client Polling / Realtime
  ├── Opción MVP: react-query con refetchInterval (5s)
  └── Opción prod: Supabase Realtime subscriptions (canal por conversación)
```

---

## 3. Implementación Paso a Paso

### Fase 1 — MVP de Chat (sin pagos)

#### Paso 1: Migraciones + Types
- Crear `007_conversations.sql` y `008_messages.sql`
- Aplicar en Supabase SQL Editor
- Crear tipos en `lib/db/types.ts`: `Conversation`, `Message`, `ConversationWithDetails`
- Exportar schemas en `lib/db/schema.ts` si se necesita validación

#### Paso 2: Server Actions (`lib/actions/chat.ts`)
- `"use server"`
- `getOrCreateConversation(listingId)`:
  1. Verifica usuario autenticado
  2. Verifica que el listing existe
  3. Busca si ya hay conversación (listing_id + buyer_id)
  4. Si no, crea una nueva con `buyer_id = auth.uid()`, `seller_id = listing.user_id`
  5. Retorna `{ conversationId }`
- `sendMessage(conversationId, content: string)`:
  1. Verifica que el usuario es participante
  2. Inserta mensaje
  3. Actualiza `conversations.updated_at`
  4. Retorna `{ success: true }`
- `markAsRead(conversationId)`:
  1. UPDATE messages SET read_at = now() WHERE conversation_id = X AND sender_id != auth.uid() AND read_at IS NULL

#### Paso 3: Queries (`lib/db/chat-queries.ts`)
- `getConversations(userId)`:
  ```sql
  SELECT c.*, l.title, l.price, l.images[0].url,
    (SELECT content FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message,
    (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id AND sender_id != userId AND read_at IS NULL) as unread_count
  FROM conversations c
  JOIN listings l ON c.listing_id = l.id
  WHERE c.buyer_id = userId OR c.seller_id = userId
  ORDER BY c.updated_at DESC
  ```
- `getMessages(conversationId)`:
  SELECT mensajes ordenados por created_at ASC

#### Paso 4: UI — Contact Seller Button
- En `app/[locale]/listings/[id]/page.tsx`:
  - Ocultar `contact_email` y `contact_phone`
  - Mostrar botón "Contact Seller" si el usuario loggeado NO es el seller
  - Botón llama a `getOrCreateConversation(listingId)` y redirige a `/profile/chats/[conversationId]`

#### Paso 5: UI — Chat Pages
- **Ruta:** `app/[locale]/profile/chats/page.tsx` → lista de conversaciones
- **Ruta:** `app/[locale]/profile/chats/[id]/page.tsx` → vista de una conversación
- **Componentes:**
  - `components/chat/chat-list.tsx` — sidebar/lista con filtro (all / unread)
  - `components/chat/chat-view.tsx` — burbujas de mensajes + input
  - `components/chat/contact-seller-button.tsx` — botón en detalle del producto
- **Estilo:** burbujas estilo WhatsApp/Telegram, `sender_id === auth.uid()` alineado a la derecha

#### Paso 6: Navbar — Chat Icon + Badge
- En navbar component, agregar badge con `unreadCount` al lado del icono de chat
- Fetch `getUnreadCount()` en el layout y pasar al navbar

### Fase 2 — Stripe Connect (post-MVP)

#### Stripe Setup
- `stripe/` directory con helpers:
  - `createStripeAccount(userId)` → crea connected account
  - `createStripeOnboardingLink(accountId)` → link de onboarding
  - `createPaymentIntent(conversationId, amount)` → payment intent
- Webhook handler para `payment_intent.succeeded`

#### Seller Onboarding
- En dashboard/profile, sección "Payment Setup"
- Botón "Connect Stripe" → redirige a onboarding de Stripe
- Webhook actualiza `stripe_accounts.onboarding_complete`

#### Payment UI
- En el chat, botón "Pay" (solo el buyer, solo si hay acuerdo)
- Modal/Form con monto acordado
- Stripe Payment Element / Checkout
- Confirmación + recibo

#### Platform Fee
- `lib/constants.ts`: `PLATFORM_FEE_PERCENT = 5` (5%)
- Calcular fee en el backend, nunca confiar en el cliente

---

## 4. Archivos a Crear/Modificar

### Crear:
```
lib/db/chat-queries.ts               ← queries de chat
lib/actions/chat.ts                  ← server actions de chat
lib/stripe/server.ts                 ← helpers de Stripe (fase 2)
lib/stripe/webhook.ts                ← webhook handler (fase 2)
components/chat/chat-list.tsx        ← lista de conversaciones
components/chat/chat-view.tsx        ← vista de mensajes
components/chat/contact-seller-button.tsx  ← botón "Contact Seller"
components/chat/chat-layout.tsx      ← layout sidebar + panel
app/[locale]/profile/chats/page.tsx  ← página de lista de chats
app/[locale]/profile/chats/[id]/page.tsx  ← página de conversación
supabase/migrations/007_conversations.sql
supabase/migrations/008_messages.sql
supabase/migrations/009_stripe_connect.sql (fase 2)
supabase/migrations/010_transactions.sql (fase 2)
```

### Modificar:
```
lib/db/types.ts                      ← agregar tipos Conversation, Message
lib/constants.ts                     ← agregar PLATFORM_FEE_PERCENT
app/[locale]/listings/[id]/page.tsx  ← ocultar contacto, agregar ContactSellerButton
components/layout/navbar.tsx         ← agregar badge de chat no-leídos
messages/en.json                     ← agregar namespace "chat"
messages/ar.json                     ← agregar namespace "chat"
docs/PROJECT_DOC.md                  ← actualizar estado
```

---

## 5. Consideraciones de Seguridad

- **RLS estricto:** cada política verifica que el usuario es participante de la conversación
- **Rate limiting:** `sendMessage` no más de 30 msg/min por usuario
- **Stripe:** nunca enviar el secret key al cliente; usar Payment Intents API server-side
- **Webhooks:** validar firma de Stripe con `stripe.webhooks.constructEvent()`
- **XSS:** sanitizar contenido de mensajes (no renderizar HTML)

---

## 6. Alternativas / Trade-offs

| Decisión | Opción | Por qué |
|----------|--------|---------|
| Polling vs Realtime | MVP: polling 5s (react-query) | Menos complejidad inicial, sin setup de Supabase Realtime |
| Chat interno vs externo | Interno | Mejor experiencia, control de datos, sin depender de WhatsApp/Telegram |
| Stripe Connect vs link directo | Stripe Connect | Permite fee de plataforma, experiencia integrada |
| Ocultar contacto vs mostrarlo | Ocultar siempre | Obliga a usar el chat, mantiene al usuario en la plataforma |

---

## 7. Tiempo Estimado

- **Fase 1 (Chat MVP):** 3-4 días
- **Fase 2 (Stripe Connect):** 5-7 días adicionales
- **Testing + fixes:** 2-3 días

**Total estimado: ~2 semanas**
