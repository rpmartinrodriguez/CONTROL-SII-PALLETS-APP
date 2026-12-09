# SII PALLETS · Cobranzas 360° — Guía de prueba

**Rama:** `feature/sii-gestion-ux-20261209` (PR #7, no fusionar a `main` sin aprobación).

## Recorrido de la interfaz

1. Entrar a **Finanzas → Cobranzas**.
2. Utilizar las vistas: **Todos los clientes**, **Con deuda**, **Con vencimientos**, **Con pagos parciales**, **Sin deuda**. La selección queda guardada solo en el navegador.
3. Hacer clic en el **nombre de un cliente** o en el icono de vista para abrir la ficha lateral; la flecha desplegable conserva la lista tradicional.
4. En la ficha: saldos, vencimientos, comprobantes pendientes/saldados, búsqueda por número, pagos parciales, correcciones y anulaciones históricas (cuando existan).
5. Acciones: Cobrar total, Cobro parcial, Editar, Historial, Imprimir estado, Descargar PDF, WhatsApp. Son las funciones existentes del sistema: ninguna operación financiera se registra desde un backend nuevo.
6. En iPhone: la ficha ocupa toda la pantalla; el botón «Volver» regresa al listado.
7. Abrir una ficha con filtros de fecha/vencimiento existentes. Los datos de la ficha deben incorporar el **historial completo del cliente cargado en Cobros**, no solo la porción filtrada.

## Qué **no** cambia

- No se alteran importes, fórmulas contables, identificadores, documentos, colecciones Firebase ni reportes originales.
- No se vinculan automáticamente facturas con Cotizaciones o Remitos cuando no existe una referencia inequívoca.
- La ficha es una vista sobre datos de Cobros, no un libro contable nuevo.
- Los cobros anulados no cuentan como pagos vigentes; su historial administrativo se ve separado.
- Al perder conexión se deshabilitan desde la ficha las acciones financieras que requieren conexión.
- El botón de WhatsApp **prepara un mensaje genérico** para que el usuario elija el destinatario; no adjunta un PDF automáticamente.
- Los montos abonados provienen solo del registro: comprobantes viejos pueden no incluir detalle histórico.

## Verificaciones automatizadas

- `src/utils/fichaCobranzas.test.mjs`: saldos, abonados parciales, aging por fecha argentina, historial, anulaciones/correcciones, filtros de clientes y conexiones de UI.
- `npm run build` ejecuta todos los tests existentes antes de compilar con Vite.
- GitHub Actions verifica la rama. La publicación en Netlify también debe quedar exitosa antes de presentar una vista previa como actualizada.

## Criterios para promover a producción

Comprobar el funcionamiento en PC y PWA móvil de la ficha lateral, navegación por teclado, impresión/descarga de estados, alta y edición de movimientos, cobro total/parcial, historial y anulación. Mantener `main` intacta hasta el visto bueno explícito.
