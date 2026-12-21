# Plan: portal de repartidores (Delivery portal)

Fecha: 2026-12-16. Basado en "Driver Onboarding Checklist" y "Driver Partner Agreement" (versión 10/12/2026).

## Estado (2026-12-21)

Paso 1 construido en la rama `feature/driver-onboarding`: `/drivers`, `/drivers/apply`, `/ops/drivers`, migración `024_drivers.sql` (aplicada). Solicitud completa probada contra la base real. 

Paso 2 construido en la rama `feature/driver-jobs`: tablero `/drivers/jobs`, publicación desde la orden en `/ops`, migración `025_delivery_jobs.sql` (sin aplicar). Sin probar con un trabajo real: hace falta un conductor aprobado y una orden courier paga.

Falta:

- **Avisos:** los conductores no reciben aviso cuando se publica un trabajo.
- **Paso 3:** ganancias y pagos.
- **Contrato:** la versión final se publica en `DRIVER_AGREEMENT` (`lib/drivers/rules.ts`, `version` y `url`). Mientras sea `null` se pueden enviar solicitudes, pero no aprobar conductores.
- **Teléfono:** no se verifica por SMS (falta proveedor).
- **Difusión:** `/drivers` no está enlazada en el sitio y lleva `noindex`. Antes de abrirla hace falta una política de privacidad publicada, porque se piden documentos de identidad.

## Contexto

Las entregas por courier tienen tres proveedores posibles por orden (`orders.courier_provider`, migración 018):

- `manual`: operaciones coordina por fuera y avanza los estados a mano (lo que existe hoy).
- `quiqup`: operaciones toca "Book with Quiqup" y el webhook de Quiqup avanza la orden.
- `driver`: un conductor propio toma el trabajo desde un tablero (este plan).

Quiqup cubre los envíos estándar; los conductores propios cubren lo que Quiqup no toma (muebles, objetos grandes, retiros en casas de vendedores si Quiqup no los acepta) y sirven de respaldo.

Precio de cada envío y parte del conductor: ver `docs/PLAN_DELIVERY_PRICING.md`.

## Cuentas de conductores (implementado)

- El conductor es un usuario normal de UAE Resell: mismo signup, login y Supabase Auth. Lo que lo hace conductor es su fila en `drivers`.
- Entrada: landing pública `/drivers` ("Drive with UAE Resell") → `/drivers/apply`. Sin cuenta, se registra ahí con el signup de siempre y sigue a la solicitud; con cuenta, inicia sesión y completa.
- Sigue pudiendo comprar y vender como cualquier usuario.
- El menú lateral suma el grupo "Driving" (trabajos, ganancias, documentos) solo si tiene fila en `drivers`, como Operations para admins. Antes de `approved` solo ve el estado de la solicitud y los documentos pendientes; el tablero aparece al aprobarse y se oculta si está pausado o con documentos vencidos.
- No puede tomar el envío de una orden donde es comprador o vendedor. Ve dirección y teléfono solo del trabajo aceptado y mientras dura.
- Una cuenta = un conductor. Agrupar conductores bajo una empresa (flota) queda para después.

## Qué construimos

### 1. Alta del conductor (`/drivers/apply`)

- Cuenta normal de UAE Resell + perfil de conductor (`drivers`).
- Datos: nombre, teléfono verificado con código, email, selfie, individuo o empresa (empresa: nombre, número de licencia comercial, persona de contacto), vehículo (tipo y patente), zonas, días y horarios, si acepta same-day, si usa ayudantes.
- Documentos (bucket privado `driver-documents`, solo el conductor y admins): Emirates ID (frente y dorso), licencia de conducir UAE vigente, licencia comercial (si opera como empresa), tarjeta de registro del vehículo, seguro del vehículo, cobertura de mercadería en tránsito (opcional), permiso de transporte si aplica, fotos del vehículo, IBAN, TRN (opcional). Cada documento con fecha de vencimiento.
- Aceptación del Driver Partner Agreement: checkbox + botón Accept; se guarda fecha, hora, IP y versión del contrato (`driver_agreements`).
- Estados del conductor: `applied` → `approved` / `rejected` → `paused` / `removed`. Un documento vencido pausa la recepción de trabajos.

### 2. Revisión en operaciones (`/ops/drivers`)

- Lista de solicitudes, vista de documentos, aprobar o rechazar con motivo, pausar.
- Aviso de documentos por vencer.

### 3. Tablero de trabajos (`/drivers/jobs`, implementado sin distancia, extras ni compensación por viaje fallido)

- Operaciones publica una orden pagada como trabajo (`delivery_jobs`) en vez de reservar Quiqup.
- El conductor ve zona de retiro, zona de entrega, distancia, detalles del producto y lo que gana (80% de la tarifa + 100% de extras aprobados) antes de aceptar. No ve direcciones exactas ni teléfonos hasta aceptar.
- Al aceptar: ve la dirección de retiro y el teléfono del vendedor, y después la dirección del comprador.
- Pasos: llegó al retiro → foto del producto → retirado → en camino → entrega con el código del comprador (o foto si es leave at door). Cada paso avanza la orden con `transitionOrder`.
- Trabajo fallido: pasos guiados (espera, llamadas, fotos) y compensación según tarifa.

### 4. Ganancias y pagos

- `driver_earnings` por trabajo: monto, extras, deducciones con motivo, estado (`pending`, `approved`, `paid`).
- Pago semanal por transferencia al IBAN (operaciones exporta el lote y lo marca pagado), o por Stripe Connect (ver preguntas).

## Datos nuevos (`024_drivers.sql`; `delivery_jobs` en 025; `driver_earnings` pendiente)

`drivers`, `driver_documents`, `driver_agreements`, `delivery_jobs`, `driver_earnings`, bucket `driver-documents`. Todas con RLS: el conductor ve lo suyo; los trabajos disponibles se ven sin datos personales; las direcciones solo después de aceptar (vista o RPC).

## Preguntas abiertas

1. ~~Porcentaje del conductor.~~ 80% de la tarifa de entrega por ahora (2026-12-21).
2. Límite de responsabilidad por objeto: "up to AED X". ¿Valor?
3. Tarifa de compensación por viaje fallido y de extras (ayudante, escaleras, espera).
4. Verificación del teléfono por código: necesita proveedor de SMS (registro de remitente en UAE). ¿Cuál?
5. Pago a conductores: ¿transferencia semanal al IBAN hecha por operaciones, o cuentas de Stripe Connect para conductores (automático, pero el conductor hace el alta de Stripe)?
6. ~~¿Quién asigna?~~ El conductor elige del tablero (2026-12-21).
7. ¿El contrato y el checklist están revisados por abogado? Hace falta la versión en árabe (cláusula 18).

## Orden sugerido

1. Alta + documentos + contrato + revisión en ops (sin trabajos todavía).
2. Tablero de trabajos y pasos de entrega.
3. Ganancias y pagos semanales.
