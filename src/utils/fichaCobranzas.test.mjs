import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  claveClienteCobros,crearFichaClienteCobros,filtrarClientesCobros,
  VISTAS_COBRANZAS,VISTA_COBRANZAS_KEY
} from './fichaCobranzas.js';

const ayer='2026-12-08',hoy='2026-12-09';
const facturas=[
  {id:'a',type:'collect',payee:' DOMVIL SA ',number:'F-100',issueDate:'2026-11-20',dueDate:ayer,
    amount:10000,paidAmount:2000,status:'partial',
    paymentHistory:[{date:'2026-12-01',amount:2000,method:'transfer',proof:'TRX-001'}]},
  {id:'b',type:'collect',payee:'DOMVIL SA',number:'F-101',issueDate:'2026-12-02',dueDate:'2026-12-12',
    amount:3000,paidAmount:0,status:'pending'},
  {id:'c',type:'collect',payee:'DOMVIL SA',number:'F-099',issueDate:'2026-10-10',dueDate:'2026-10-30',
    amount:2200,paidAmount:2200,status:'paid',
    paymentHistory:[{date:'2026-11-01',amount:2200,method:'cash'}]},
  {id:'d',type:'collect',payee:'Manuchar Arg. SA',number:'F-200',dueDate:'2026-12-15',
    amount:4000,paidAmount:0,status:'pending'},
  {id:'e',type:'collect',payee:'Cliente sin deuda',number:'F-300',dueDate:'2026-10-01',
    amount:900,paidAmount:900,status:'paid'},
  {id:'f',type:'collect',payee:'Cliente sin fecha',number:'F-400',
    amount:700,status:'pending'}
];

test('la ficha obtiene todos los registros originales, aun si la lista estaba filtrada',()=>{
  const original=JSON.stringify(facturas);
  const ficha=crearFichaClienteCobros(facturas,'DOMVIL SA',hoy);
  assert.equal(ficha.documentos.length,3);
  assert.equal(ficha.nombre,'DOMVIL SA');
  assert.equal(ficha.totalCentavos,1520000);
  assert.equal(ficha.cobradoRegistradoCentavos,420000);
  assert.equal(ficha.saldoCentavos,1100000);
  assert.equal(ficha.vencidoCentavos,800000);
  assert.equal(ficha.pendientes,2);
  assert.equal(ficha.vencidas,1);
  assert.equal(ficha.parciales,1);
  assert.equal(ficha.pagadas,1);
  assert.equal(ficha.porVencer,1);
  assert.deepEqual(ficha.documentos.map(d=>d.numero),['F-100','F-101','F-099']);
  assert.equal(JSON.stringify(facturas),original,'La vista no modifica datos de Firebase');
});

test('identifica pagos parciales con fecha, medio y referencia sin inventar historiales',()=>{
  const ficha=crearFichaClienteCobros(facturas,'DOMVIL SA',hoy);
  const parcial=ficha.documentos.find(d=>d.numero==='F-100');
  assert.equal(parcial.detalle.length,1);
  assert.equal(parcial.detalle[0].comprobante,'TRX-001');
  assert.equal(parcial.detalle[0].importeCentavos,200000);
  assert.equal(parcial.saldoCentavos,800000);
  assert.equal(parcial.atraso,1);
  assert.equal(ficha.documentos.find(d=>d.numero==='F-101').detalle.length,0);
  const sinDetalle=crearFichaClienteCobros([{...facturas[0],paymentHistory:[],paidAmount:100}], 'DOMVIL SA',hoy);
  assert.equal(sinDetalle.documentos[0].detalle.length,0);
  assert.equal(sinDetalle.documentos[0].cobradoCentavos,10000);
});

test('clientes sin fecha, pagados y faltantes reciben estados correctos',()=>{
  assert.equal(claveClienteCobros('  Domvil sa  '),'DOMVIL SA');
  assert.equal(claveClienteCobros(''),'SIN NOMBRE');
  assert.equal(crearFichaClienteCobros(facturas,'No existe',hoy),null);
  const sinFecha=crearFichaClienteCobros(facturas,'Cliente sin fecha',hoy);
  assert.equal(sinFecha.sinFecha,1);
  assert.equal(sinFecha.vencidas,0);
  assert.equal(sinFecha.saldoCentavos,70000);
  const pagado=crearFichaClienteCobros(facturas,'Cliente sin deuda',hoy);
  assert.equal(pagado.saldoCentavos,0);
  assert.equal(pagado.pagadas,1);
});

test('filtros de clientes se aplican a la lista y se calculan con todos los datos',()=>{
  const grupos=['DOMVIL SA','Manuchar Arg. SA','Cliente sin deuda','Cliente sin fecha'].map(key=>({key,label:key,items:[]}));
  assert.equal(filtrarClientesCobros(grupos,facturas,'todas',hoy).length,4);
  assert.deepEqual(filtrarClientesCobros(grupos,facturas,'conSaldo',hoy).map(x=>x.key),
    ['DOMVIL SA','Manuchar Arg. SA','Cliente sin fecha']);
  assert.deepEqual(filtrarClientesCobros(grupos,facturas,'vencidas',hoy).map(x=>x.key),['DOMVIL SA']);
  assert.deepEqual(filtrarClientesCobros(grupos,facturas,'parciales',hoy).map(x=>x.key),['DOMVIL SA']);
  assert.deepEqual(filtrarClientesCobros(grupos,facturas,'saldadas',hoy).map(x=>x.key),['Cliente sin deuda']);
  assert.equal(new Set(VISTAS_COBRANZAS.map(v=>v.id)).size,VISTAS_COBRANZAS.length);
  assert.equal(VISTA_COBRANZAS_KEY,'sii_cobranzas_vista_360_v1');
});

test('la ficha lateral reutiliza acciones existentes y no escribe a Firestore',()=>{
  const path=rel=>readFileSync(new URL(rel,import.meta.url),'utf8');
  const mov=path('../pages/Movimientos.jsx');
  const drawer=path('../components/FichaCobranzas360.jsx');
  const app=path('../App.jsx');
  const css=path('../index.css');
  assert.match(mov,/setFichaAbierta\(group\.key\)/);
  assert.match(mov,/crearFichaClienteCobros\(collectItems,fichaAbierta\)/);
  assert.match(mov,/triggerClientReport\(\{/);
  assert.match(mov,/onMarkFull=\{markFullPayment\}/);
  assert.match(mov,/onMarkPartial=\{markPartialPayment\}/);
  assert.match(mov,/onEdit=\{item=>\{/);
  assert.match(mov,/handleEdit\(item\)/);
  assert.match(mov,/scrollIntoView\(\{behavior:'smooth',block:'start'\}\)/);
  assert.match(mov,/onAnular=\{anularCobro\}/);
  assert.match(mov,/onHistory=\{item=>setHistoryModal/);
  assert.match(app,/online=\{online\}\s+selectedDateFilter/);
  assert.match(drawer,/createPortal\(/);
  assert.match(drawer,/aria-modal="true"/);
  assert.match(drawer,/e\.key==='Escape'/);
  assert.match(drawer,/onMarkPartial,d\.item/);
  assert.match(drawer,/onReport,'download'/);
  assert.match(css,/Cobranzas 360°/);
  for(const f of [mov,drawer])assert.doesNotMatch(f,/addDoc\(|setDoc\(|updateDoc\(|deleteDoc\(|runTransaction\(/);
});

test('separación de cobros vigentes, anulaciones y correcciones de medio',()=>{
  const invoice={...facturas[0],
    historialAnulacionesCobro:[{fecha:'2026-11-30T11:00:00.000Z',importeAnulado:300,
      pagos:[{date:'2026-11-25',amount:300,method:'cash'}]}],
    historialCorreccionesCobro:[{fecha:'2026-12-02T10:00:00.000Z',importe:2000,
      antes:{amount:2000,method:'cash'},despues:{amount:1750,method:'transfer'}}]};
  const ficha=crearFichaClienteCobros([invoice],'DOMVIL SA',hoy);
  const doc=ficha.documentos[0];
  assert.equal(doc.detalle.length,1,'Solo se muestran los pagos vigentes');
  assert.equal(doc.auditoria.anulaciones.length,1);
  assert.equal(doc.auditoria.anulaciones[0].importeCentavos,30000);
  assert.equal(doc.auditoria.anulaciones[0].pagos,1);
  assert.equal(doc.auditoria.correcciones.length,1);
  assert.equal(doc.auditoria.correcciones[0].medioAnterior,'Efectivo');
  assert.equal(doc.auditoria.correcciones[0].medioNuevo,'Transferencia');
  assert.equal(doc.auditoria.correcciones[0].importeCentavos,200000);
  assert.equal(doc.auditoria.correcciones[0].importeAnteriorCentavos,200000);
  assert.equal(doc.auditoria.correcciones[0].importeNuevoCentavos,175000);
  const ui=readFileSync(new URL('../components/FichaCobranzas360.jsx',import.meta.url),'utf8');
  assert.match(ui,/d\.auditoria\.anulaciones\.map/);
  assert.match(ui,/d\.auditoria\.correcciones\.map/);
});
