// Árbol único de navegación: no altera rutas, IDs ni colecciones Firestore.
// El nombre visible "Análisis IVA" evita confundir reportes con emisión ARCA.
export const AREAS_GESTION=[
  {id:'inicio',titulo:'Inicio',descripcion:'Panorama de la empresa',items:[
    {id:'home',titulo:'Centro de operaciones',descripcion:'Resumen y pendientes'}]},
  {id:'comercial',titulo:'Comercial',descripcion:'Ventas y documentación',items:[
    {id:'quotesPDF',titulo:'Cotizaciones',descripcion:'Presupuestos y clientes'},
    {id:'remitos',titulo:'Remitos',descripcion:'Entrega por triplicado'}]},
  {id:'finanzas',titulo:'Finanzas',descripcion:'Saldos, pagos y bancos',items:[
    {id:'collect',titulo:'Cobranzas',descripcion:'Facturas y cuentas corrientes'},
    {id:'pay',titulo:'Pagos',descripcion:'Proveedores y vencimientos'},
    {id:'cashbox',titulo:'Caja',descripcion:'Entradas y salidas'},
    {id:'wallet',titulo:'Cartera de cheques',descripcion:'Cheques y eCheq'}]},
  {id:'operaciones',titulo:'Operaciones',descripcion:'Fabricación y costos',items:[
    {id:'pallets',titulo:'Pallets y costos',descripcion:'Modelos y producción'}]},
  {id:'direccion',titulo:'Dirección',descripcion:'Informes gerenciales',items:[
    {id:'balance',titulo:'Balance',descripcion:'Posición financiera'},
    {id:'billing',titulo:'Análisis IVA',descripcion:'Informe impositivo, sin emisión ARCA'}]},
  {id:'sistema',titulo:'Sistema',descripcion:'Herramientas y respaldo',items:[
    {id:'migration',titulo:'Respaldo',descripcion:'Migración y recuperación'}]}
];
export const MODOS_GESTION=AREAS_GESTION.flatMap(a=>a.items.map(i=>i.id));
export function areaPorModo(modo){
  return AREAS_GESTION.find(a=>a.items.some(i=>i.id===modo))||AREAS_GESTION[0];
}
export function moduloPorModo(modo){
  return areaPorModo(modo).items.find(i=>i.id===modo)||AREAS_GESTION[0].items[0];
}
export const ACCIONES_RAPIDAS=[
  {id:'quote',titulo:'Nueva cotización',descripcion:'Abrir formulario comercial'},
  {id:'remito',titulo:'Preparar remito',descripcion:'Triplicado con clientes de Cotizaciones'},
  {id:'collect',titulo:'Nuevo comprobante',descripcion:'Carga en Cobranzas'},
  {id:'cash',titulo:'Movimiento de caja',descripcion:'Registrar entrada o salida'}
];
