# Plan de Implementación — Publicación y Visualización de Listings

## Resumen

El proyecto tiene los componentes de UI creados (`ListingCard`, `ListingGrid`, `CategoryFilter`, `PriceRangeFilter`, `ListingForm`, `ImageUpload`) y las server actions (`createListing`, `updateListing`, `deleteListing`), pero faltan las páginas de ruta para ver el listado completo y el detalle de cada item, y el flujo post-creación no tiene feedback para el usuario.

---

## Fase 1 — Páginas de visualización (PRIORIDAD ALTA)

### 1.1 Página de listado: `/[locale]/listings/page.tsx`

Similar a la home page pero sin el hero section. Reutiliza los mismos componentes.

**Archivos a crear:**
- `app/[locale]/listings/page.tsx`

**Estructura propuesta:**
```tsx
// Server Component
- auth check (opcional, puede ver cualquiera)
- getCategories() + getListings(searchParams)
- Render:
  <main>
    <section> (filtros)
      <CategoryFilter categories={categories} current={category} />
      <PriceRangeFilter />
    </section>
    <ListingGrid listings={listings} />
  </main>
```

**SearchParams:** `category`, `minPrice`, `maxPrice` (igual que home)

**Dependencias:** `ListingGrid`, `CategoryFilter`, `PriceRangeFilter` (ya existen)

### 1.2 Página de detalle: `/[locale]/listings/[id]/page.tsx`

Página individual del listing con galería, info y contacto.

**Archivos a crear:**
- `app/[locale]/listings/[id]/page.tsx`

**Estructura propuesta:**

```
┌─────────────────────────────────────┐
│  Navbar                             │
├──────────────────┬──────────────────┤
│  Galería         │  Título          │
│  (img grande +   │  Precio + moneda │
│   thumbnails)    │  Badge condición │
│                  │  Badge estado    │
│                  │  Categoría       │
│                  │  Ubicación       │
│                  │  Fecha publicación│
│                  │                  │
│                  │  ─── Contacto ── │
│                  │  Email           │
│                  │  Teléfono        │
│                  │                  │
│                  │  Si es dueño:    │
│                  │  [Edit] [Delete] │
├──────────────────┴──────────────────┤
│  Descripción completa               │
├─────────────────────────────────────┤
│  Related listings (misma categoría) │
└─────────────────────────────────────┘
```

**Data fetch:**
- `getListingById(id)` (ya existe)
- `supabase.auth.getUser()` (para saber si es el dueño)
- `getListings({ category: listing.category_id })` para related (excluyendo el actual)

**Protección:**
- Si el listing no existe → `notFound()`
- Si el listing no está activo y el usuario no es el dueño → `notFound()`
- Los datos de contacto solo se muestran si el listing está activo

### 1.3 Componente de galería de imágenes (si es necesario)

Si `listing-card.tsx` ya maneja imagen principal, pero para el detalle necesitamos galería con thumbnails.

**Archivo a crear (opcional):**
- `components/listings/listing-gallery.tsx` — Client Component con:
  - Imagen grande seleccionada
  - Thumbnails cliqueables
  - Navegación anterior/siguiente
  - Si solo hay 1 imagen, no muestra thumbnails

---

## Fase 2 — UX post-submission (PRIORIDAD ALTA)

### 2.1 Toast de éxito/error en listing-form

**Archivos a modificar:**
- `components/listings/listing-form.tsx`
- `lib/actions/listings.ts`

**Cambios:**
- `createListing` y `updateListing` deben retornar una señal clara de éxito
- `listing-form.tsx` debe interpretar el éxito y:
  - Mostrar toast con `sonner` (`toast.success(...)`)
  - Redirigir a `/dashboard` después de 1-2 segundos

**Detalle:**
```tsx
// En listing-form.tsx
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";

// Cuando el estado indica éxito:
if (state && typeof state === "object" && "success" in state) {
  toast.success(isEditing ? "Listing updated" : "Listing created");
  router.push("/dashboard");
}
```

### 2.2 Redirect en server actions

`createListing` y `updateListing` ya hacen `revalidatePath`. No necesitan `redirect()` porque el cliente redirige.

---

## Fase 3 — Manejo de imágenes (PRIORIDAD ALTA)

### 3.1 Eliminar imágenes en edición

**Archivos a modificar:**
- `components/listings/image-upload.tsx`
- `components/listings/listing-form.tsx`
- `lib/actions/listings.ts`

**Cambios en `ImageUpload`:**
- Agregar prop `onRemoveExisting?: (url: string) => void`
- Las imágenes existentes deben tener un botón de eliminar (ya existe pero no notifica)
- Separar el estado de `previews` en: `existingUrls` + `newFiles`

**Cambios en `listing-form.tsx`:**
- Trackear URLs de imágenes existentes que se eliminan
- Pasarlas al formData como campo adicional `removedImages[]`

**Cambios en `updateListing`:**
- Recibir `removedImages` del formData
- Por cada URL eliminada: borrar de `listing_images` y de Storage
- Extraer el path de la URL pública para borrar de Storage

### 3.2 Eliminar imágenes al borrar listing

**Cambios en `deleteListing`:**
- Antes de borrar el listing, obtener sus imágenes
- Borrar cada imagen de Storage
- Borrar los registros de `listing_images`
- Luego borrar el listing

---

## Fase 4 — Optimización de queries (PRIORIDAD MEDIA)

### 4.1 Query única de categorías + subcategorías

**Archivos a modificar:**
- `lib/db/queries.ts`

**Cambio:**
Crear una función `getCategoriesWithSubcategories()` que haga una sola query:

```ts
supabase
  .from("categories")
  .select("*, subcategories:categories(*)")
  .is("parent_id", null)
```

Luego en las páginas `new/page.tsx` y `edit/page.tsx`, usar esta función en vez de `getCategories()` + N llamadas a `getSubcategories()`.

---

## Fase 5 — Refactor del formulario (PRIORIDAD MEDIA)

### 5.1 Migrar a react-hook-form + zod

**Archivos a modificar:**
- `components/listings/listing-form.tsx`
- `lib/db/schema.ts`

**Cambios:**
- Reemplazar `useActionState` por `useForm` de react-hook-form
- Usar `zodResolver` con `listingFormSchema`
- Validación en tiempo real del lado cliente
- Seguir usando server action en el `onSubmit`

### 5.2 Reemplazar DataTransfer hack

**Archivos a modificar:**
- `components/listings/listing-form.tsx`

**Cambio:**
Usar un `<input type="file" ref={fileInputRef} className="hidden" name="images" multiple />` dentro del form, y que `ImageUpload` reciba una ref a ese input en vez de manipular el DOM.

### 5.3 Memory leak en ImageUpload

**Archivos a modificar:**
- `components/listings/image-upload.tsx`

**Cambio:**
Agregar `useEffect` cleanup que llame a `URL.revokeObjectURL()` por cada preview creada con `createObjectURL`.

### 5.4 Unificar selects con shadcn/ui

**Archivos a modificar:**
- `components/listings/listing-form.tsx`

**Cambio:**
Reemplazar los `<select>` nativos por el componente `Select` de shadcn/ui (ya está en `components/ui/select.tsx`) para consistencia visual.

---

## Fase 6 — Robustez (PRIORIDAD BAJA)

### 6.1 Validación de imágenes

**Archivos a modificar:**
- `lib/actions/listings.ts`

**Cambio:**
Antes de subir cada imagen, validar:
- Tipo MIME: solo `image/jpeg`, `image/png`, `image/webp`
- Tamaño máximo: 5MB por imagen

### 6.2 Unificar errores

**Archivos a modificar:**
- `lib/actions/listings.ts`

**Cambio:**
Todas las server actions deben retornar el mismo formato:
- Éxito: `{ success: true }`
- Error: `{ error: string }`

### 6.3 Rate limiting

Considerar agregar rate limiting vía middleware o headers.

---

## Lo que necesitás hacer en Supabase

| Ítem | Cuándo | Detalle |
|------|--------|---------|
| ✅ Ejecutar `006_profiles_add_address.sql` | Ya (del paso anterior) | Agrega columna `address` y bucket `avatars` |
| ❌ Nada nuevo | — | Las tablas `listings`, `categories`, `listing_images` ya existen y tienen las políticas RLS necesarias |

Para las Fases 1-6 **no se requieren cambios en Supabase**. Todo el trabajo es del lado del código.

---

## Orden de implementación sugerido

```
Fase 1 (páginas) — porque sin esto los listings no son visibles
  └── 1.1 Listado /listings
  └── 1.2 Detalle /listings/[id]
  └── 1.3 Galería de imágenes

Fase 2 (UX post-submission) — porque crear un listing y no ver feedback es UX rota
  └── 2.1 Toast + redirect

Fase 3 (imágenes) — porque hoy quedan imágenes huérfanas
  └── 3.1 Eliminar en edición
  └── 3.2 Eliminar al borrar

Fase 4-6 (optimización y refactor) — mejoras progresivas
```

¿Arrancamos por la Fase 1?
