# Plan: precio de envío

Fecha: 2026-12-17. Propuesta para discutir con el socio; reemplaza la tarifa plana provisoria (small 25, medium 35, large 60).

## Qué vimos afuera

| Fuente | Qué cobra | Dato |
|---|---|---|
| Lalamove UAE ([tarifas](https://www.lalamove.com/en-ae/all-vehicle-pricing-detail)) | Tarifa base por vehículo + km (el precio por km solo aparece en la app) | Moto desde AED 13, auto desde AED 18–19, SUV 23,8, van 42, camión 1 t desde AED 30,4–35, 3 t desde 53,2–62. Conductor + 1 ayudante: AED 70 (1 t) y 90 (3 t). Parada extra AED 5–10. Espera gratis 30–40 min, después AED 10–60 por tramo |
| Mudanzas de un objeto en Dubai ([ServiceMarket](https://servicemarket.com/en/blog/how-much-does-it-cost-to-move-furniture-in-dubai), [Sama Movers](https://samadubaimovers.com/blog/single-item-movers-dubai-furniture-delivery), [eHouse](https://ehousemovers.com/how-much-do-movers-cost-in-dubai/)) | Precio por objeto o por hora | Un objeto (sofá, cama, heladera) desde AED 299, entre AED 200 y 500. Camión + 2 personas desde AED 200/hora con mínimo de 3 h |
| Mercado Envíos Flex ([ayuda Colombia](https://www.mercadolibre.com.co/ayuda/14415), [Argentina](https://vendedores.mercadolibre.com.ar/nota/envios-flex-tarifas)) | Por zona de distancia, no por km exacto | El comprador paga según la zona (dentro de la zona, cercana, lejana) y Mercado Libre le pasa ese monto al vendedor, que paga al repartidor. Un envío por venta, no por producto |
| Combustible UAE, diciembre 2026 ([OneClickDrive](https://blog.oneclickdrive.com/uae-petrol-price-december-2026/), [Yallamotor](https://www.yallamotor.com/news/petrol-price-in-uae-9408)) | Precio oficial mensual | Special 95 AED 3,16/l, E-Plus 91 AED 3,09/l, diésel AED 4,24/l |

No encontramos precios públicos de Quiqup ni de Careem Box: hay que pedir el tarifario a Quiqup.

## Propuesta

### Fórmula

```
precio = base del vehículo + km estimados × precio por km + extras
conductor = 80% del precio + 100% de los extras  (Driver Partner Agreement)
plataforma = 20% del precio
```

### Vehículo según el producto

Sale del tamaño y peso que ya pide el formulario de publicación.

| Vehículo | Cuándo | Base | Por km |
|---|---|---|---|
| Auto | small, hasta 20 kg | AED 15 | AED 1,00 |
| Van | medium, o large hasta 50 kg | AED 40 | AED 1,80 |
| Camión 1 t + 1 ayudante | más de 50 kg o muebles | AED 100 | AED 2,50 |

Extras (van 100% al conductor): ayudante adicional AED 40, escaleras sin ascensor AED 15 por piso, espera después de 30 min AED 10 cada 30 min.

### Distancia sin Google Maps: zonas, como Mercado Envíos Flex

Mientras no haya Google Maps, agrupamos las 28 áreas de Dubai en 4 zonas y estimamos los km por par de zonas. Para eso el vendedor tiene que elegir su área de retiro en el formulario, igual que el comprador.

| Retiro → entrega | Km estimados |
|---|---|
| Misma área | 5 |
| Misma zona | 10 |
| Zona vecina | 20 |
| Zona lejana | 35 |

Con Google Maps se reemplaza la tabla por la distancia real por calle.

### Ejemplos

| Envío | Cálculo | Precio | Conductor (80%) | Plataforma |
|---|---|---|---|---|
| Ropa, misma zona | 15 + 10 × 1,00 | AED 25 | AED 20 | AED 5 |
| Ropa, zona lejana | 15 + 35 × 1,00 | AED 50 | AED 40 | AED 10 |
| Microondas en van, zona vecina | 40 + 20 × 1,80 | AED 76 | AED 61 | AED 15 |
| Sofá con ayudante, zona vecina, 2 pisos sin ascensor | 100 + 20 × 2,50 = 150, más 30 de escaleras | AED 180 | 80% de 150 + 30 = AED 150 | AED 30 |

### ¿Le conviene al conductor?

Combustible por km: auto 8 l/100 km × 3,16 = AED 0,25; van 11 l/100 km × 4,24 = AED 0,47; camión 14 l/100 km × 4,24 = AED 0,59. Sumando desgaste y Salik, calculamos alrededor del doble.

- Ropa, misma zona: el conductor cobra AED 20 por unos 40 minutos y 10 km (unos AED 5 de auto), le quedan unos AED 15, alrededor de AED 22 por hora.
- Sofá: cobra AED 150 por unas 2 horas entre dos personas y 20 km (unos AED 24 de camión), le quedan unos AED 126.

Estos números hay que validarlos con conductores reales: si el ingreso por hora queda bajo, nadie toma los envíos chicos.

## Preguntas para el socio

1. ¿Los precios de los ejemplos están bien para el mercado? ¿Queremos estar por debajo de Lalamove?
2. ¿El 80% para el conductor también aplica a envíos por Quiqup, o ahí cobramos lo que Quiqup nos factura más un margen?
3. ¿Subsidiamos envíos (envío gratis o bonificado), como hace Mercado Libre?
4. ¿Cómo agrupamos las áreas de Dubai en las 4 zonas?
