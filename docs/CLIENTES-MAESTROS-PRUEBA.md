# Preview 7: vinculación de clientes
- Base: clientes_presupuestos_sii. Asociaciones: config_sii/clientes_cobranzas_v1, sin reescribir comprobantes existentes. Vinculación manual y reversible por nombre exacto (ignorando mayúsculas y espacios exteriores). No vincular homónimos que sean sociedades distintas.
- Selección explícita en nuevos movimientos: clienteMaestroId. La ficha 360°, listado de Cobranzas y saldo general agrupan por ID. Facturación, Remitos y otros módulos aún no se modifican.
- Preview puede usar Firebase de producción. Antes de confirmar datos reales, revisar reglas efectivas y respaldo. No probar cobros con documentos reales.
- Comprobar saldo antes/después, nombre original, desvinculación, selección de nuevo cliente y consistencia de informes. No fusionar main sin aprobación.
