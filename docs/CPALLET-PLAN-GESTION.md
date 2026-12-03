# CPallet | Evolución de SII PALLETS a ERP de gestión

Estado: **etapa 1 desarrollada en rama `staging/cpallet-gestion-v1`**. `main` sin cambios.
Fecha de diseño: 2026-12-01.

## Objetivo

Pasar de módulos operativos aislados a un circuito único:

**Cliente → Cotización → OC / aprobación → Pedido → Factura autorizada por ARCA → Cuenta corriente → Cobranza → Conciliación → Indicadores.**

La app existente conserva su base Firebase, sus movimientos, la numeración comercial, las notificaciones push y las funciones que hoy usan los usuarios. No se migran ni sobrescriben registros durante esta primera etapa.

## Etapa 1 implementada

- Menú **CPallet · Gestión** en escritorio y dispositivo móvil.
- **Panel de operaciones**: saldos abiertos, vencidos, facturación registrada y vencimientos próximos.
- **Cuentas corrientes ampliadas**: clientes, comprobantes, importes, parciales, vencimientos, saldos, total y acceso a la pantalla operativa de Cobros.
- **Borrador de facturación**: identificación y condición IVA del cliente, fecha, punto de venta, tipo, concepto, detalle y cálculo comercial preliminar de neto / IVA / total.
- **Cotizaciones realizadas → Preparar factura ARCA**: traspaso de cliente, CUIT, ítems y número de OC al borrador. El usuario verifica y confirma datos fiscales antes de futuros pasos.
- **Estado de preparación ARCA** protegido en `/.netlify/functions/arca-status`: exige Firebase Authentication de un usuario autorizado, se ejecuta en Netlify y no expone credenciales.
- La sección actual **Facturación e Impuestos** queda en el menú como **Análisis IVA**, sin alterar su lógica.
- El botón **Emitir factura y obtener CAE** está deshabilitado; no se simula una autorización real, no se genera deuda, no se consume numeración fiscal y no se escriben documentos fiscales en Firebase.

**Atención:** el nuevo borrador se guarda en `localStorage` del dispositivo; no está cifrado ni sincronizado y contiene datos de clientes. No es un respaldo contable. Es conveniente usar solo equipos administrados por la empresa y evitar navegadores compartidos.

## Etapa 2 | Facturación electrónica real ARCA

Fuentes oficiales:
- https://www.arca.gob.ar/ws/documentacion/ws-factura-electronica.asp
- https://www.arca.gob.ar/ws/documentacion/certificados.asp
- https://www.arca.gob.ar/fe/emision-autorizacion/solicitud-autorizacion.asp
- https://arca.gob.ar/fe/ayuda/homologacion_externa.asp

### Preparación fiscal y seguridad

- Confirmar con el contador: emisor/CUIT, situación IVA, tipos de comprobantes A/B/M habilitados, alícuotas, regímenes especiales, actividad y modalidad de autorización.
- Confirmar punto de venta **habilitado para web services**; no copiar automáticamente la serie comercial `0005` de Cotizaciones, ya que no acredita un punto de venta fiscal.
- Generar certificado digital X.509 y clave privada **fuera del navegador**; configurar servicio `wsfe` en las relaciones de ARCA.
- Separar credenciales de homologación y producción.
- **Nunca ingresar ni almacenar la clave fiscal personal** de ARCA, el certificado, la clave privada o el ticket WSAA en el frontend, Firestore público, chats, GitHub ni PDFs.
- Variables secretas en el contexto privado de Netlify: `ARCA_AMBIENTE` (`homologacion` / `produccion`), `ARCA_CUIT`, `ARCA_PUNTO_VENTA`, `ARCA_CERT_PEM`, `ARCA_KEY_PEM`. No colocar prefijo `VITE_` en ellas.
- El backend fiscal verifica el token de Firebase y el rol autorizado antes de cada operación; habilitar 2FA y permisos separados por perfil administrativo.

### Motor de autorización (todavía no implementado)

1. Backend Netlify verifica permisos y valida datos fiscales del cliente, concepto, condición IVA y tributos mediante catálogos oficiales.
2. Servicio **WSAA** obtiene y renueva el ticket de acceso usando firma criptográfica con certificado privado, nunca la clave fiscal.
3. **WSFEv1** consulta los parámetros, puntos de venta y último número autorizado.
4. Al confirmar emisión, registrar una **intención de emisión idempotente** por emisor/tipo/punto de venta/operación, bloquear solicitudes concurrentes y pedir CAE. No se puede hacer transacción atómica entre Firebase y el servidor ARCA: tras un timeout, consultar el comprobante en ARCA antes de reintentar.
5. Solo cuando ARCA responda autorizando, persistir CAE, vencimiento, tipo, número legal, datos tributarios completos y su referencia a Cotización, Pedido y cliente. El historial de autorización será inmutable y auditable.
6. Crear **una sola vez** la cuenta por cobrar correspondiente y su relación con la factura fiscal; no registrar simultáneamente la factura como alta manual duplicada en Cobros.
7. Generar PDF de factura autorizado, con datos fiscales, CAE, vencimiento y código QR reglamentario, y habilitar envío por correo/WhatsApp.
8. Incorporar notas de crédito/débito, consultas de comprobantes emitidos, impresión, anulación administrativa mediante documentos fiscales correctivos y conciliación.
9. Ensayar **homologación** con los tipos y situaciones reales; pasar a producción solamente después de conciliación de pruebas y autorización empresarial.

**Importante:** ARCA indica que WSFEv1 autoriza comprobantes sin detalle de renglones. El detalle de ítems de nuestros productos se representa en el PDF/comprobante comercial conforme al régimen aplicable; si se requiere un servicio que valide ítems, evaluar **WSMTXCA**.

## Etapa 3 | Cuentas corrientes y cobranzas ERP

- Ficha única del cliente con CUIT/DNI, condición frente IVA, domicilios de entrega, contactos, límites de crédito y plazo de pago.
- Libro de cuenta corriente con movimientos auditables: facturas fiscales, notas de crédito, ajustes, recibos, anticipos, saldos parciales y reversos.
- **Antigüedad de deuda:** corriente, 1–7, 8–15, 16–30, 31–60 y más de 60 días.
- Un cobro puede aplicarse a **una o varias facturas**; medios mixtos (efectivo, transferencia, cheques, eCheq), comprobantes y saldo de anticipos.
- Conciliación bancaria (Cuenta 1 / Cuenta 2), cheques en cartera, pagos y conciliación de caja sin duplicar movimientos.
- Estados de cuenta individuales y generales con vencidos y detalle de cómo se canceló cada factura.
- Alertas configurables; correcciones administrativas y anulaciones sin push de cobro nuevo.
- Límite de crédito y alertas de clientes morosos al preparar cotizaciones/pedidos.

## Etapa 4 | Compras, inventario y fabricación de pallets

- Catálogo único de artículos y estructuras de pallet: madera, clavos, insumos, pallets producidos/reparados.
- Compras y órdenes a proveedores, recepción y actualización de costos.
- Stock por depósito, lote o ubicación, movimientos, merma, alertas de reposición.
- **Órdenes de producción**: presupuesto aceptado, materiales previstos, consumo real, etapas, trabajadores, rendimiento y cierre.
- Costo teórico vs real por pallet, margen por cliente, estado de fabricación, entrega y trazabilidad del pedido.
- Logística: remitos, entregas parciales, camiones y control de fletes.

## Etapa 5 | Dirección y controles

- Inicio ejecutivo: facturación autorizada, cobranza efectiva, cuentas por cobrar, vencimientos, márgenes, compras, producción y liquidez.
- Reportes por cliente, producto, centro de costo, período y cuenta. Proyecciones de caja y desvíos.
- Usuarios y roles: administración, ventas, caja/cobranzas, operaciones, producción, consulta.
- Auditoría de cambios, respaldo y recuperación, trazabilidad desde cotización hasta factura/cobro, indicadores de fallas.
- Notificaciones y automatizaciones con filtros y deduplicación, evitando volver a superar cuotas de Firestore.

## Criterios de migración y publicación

- Nunca sobrescribir ni borrar Cobros históricos al introducir facturación autorizada.
- Diferenciar explícitamente `origen: manual` y `origen: arca`.
- No cambiar los IDs ni las rutas Firestore existentes hasta haber probado una migración reversible.
- Toda actualización de reglas Firestore y permisos Netlify debe probarse primero en entorno aislado con backup.
- La rama de prueba puede utilizar el **mismo Firebase** si se mantienen los módulos de lectura; las futuras pruebas de escritura fiscal requieren un proyecto o colecciones de homologación separadas.
- Ejecutar pruebas, compilar, validar en móvil y PC, ensayar operaciones concurrentes y confirmar expresamente antes de fusionar a `main`.

## Próximas entradas necesarias para activar emisión real

El dueño y su contador deben revisar: CUIT del emisor, situación fiscal, punto de venta Web Services, certificados digitales separados por entorno, autorización del servicio Facturación Electrónica en ARCA y los tipos de comprobantes habilitados. **No enviar claves privadas ni clave fiscal por chat.**
