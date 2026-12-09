import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resumirVencimientosCliente,clasificarVencimientoCobro} from './presentacionCobranzas.js';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const hoy='2026-12-09';
const diff=fecha=>{
  if(!fecha)return NaN;
  const f=Date.parse(fecha+'T00:00:00.000Z');
  return Number.isNaN(f)?NaN:Math.round((f-Date.parse(hoy+'T00:00:00.000Z'))/86400000);
};
const docs=[
  {id:'1',payee:'Cliente A',number:'F1',dueDate:'2026-12-08',amount:1000,paidAmount:250,status:'partial'},
  {id:'2',payee:'Cliente A',number:'F2',dueDate:'2026-12-09',amount:300,status:'pending'},
  {id:'3',payee:'Cliente A',number:'F3',dueDate:'2026-12-16',amount:500,status:'pending'},
  {id:'4',payee:'Cliente A',number:'F4',dueDate:'2026-12-17',amount:700,status:'pending'},
  {id:'5',payee:'Cliente A',number:'F5',amount:110,status:'pending'},
  {id:'6',payee:'Cliente A',number:'F6',dueDate:'2026-01-01',amount:100,status:'paid'}
];

test('clasifica vencidos, dentro de siete días, futuro, sin fecha y pagados',()=>{
  assert.equal(clasificarVencimientoCobro(docs[0],diff),'vencidos');
  assert.equal(clasificarVencimientoCobro(docs[1],diff),'semana');
  assert.equal(clasificarVencimientoCobro(docs[2],diff),'semana');
  assert.equal(clasificarVencimientoCobro(docs[3],diff),'futuro');
  assert.equal(clasificarVencimientoCobro(docs[4],diff),'sinFecha');
  assert.equal(clasificarVencimientoCobro(docs[5],diff),'pagados');
});

test('informe visual descuenta pagos parciales y preserva saldos y todos los documentos',()=>{
  const antes=JSON.stringify(docs);
  const info=resumirVencimientosCliente(docs,diff);
  assert.equal(info.pendientes,5);
  assert.equal(info.total,6);
  assert.equal(info.grupos.vencidos.length,1);
  assert.equal(info.grupos.semana.length,2);
  assert.equal(info.grupos.futuro.length,1);
  assert.equal(info.grupos.sinFecha.length,1);
  assert.equal(info.grupos.pagados.length,1);
  assert.equal(info.saldos.vencidos,750);
  assert.equal(info.saldos.semana,800);
  assert.equal(info.saldos.futuro,700);
  assert.equal(info.saldos.sinFecha,110);
  assert.equal(JSON.stringify(docs),antes,'La nueva visualización no altera los registros.');
});

test('conserva el generador original del estado general y del informe por cuenta',()=>{
  const mov=read('../pages/Movimientos.jsx');
  const report=read('../pages/ResumenCuentasCobros.jsx');
  assert.match(mov,/onClick=\{imprimirSaldosGenerales\}/);
  assert.match(mov,/resumirSaldosCuentasCorrientes\(collectItems\)/);
  assert.match(mov,/htmlSaldosCuentasCorrientes\(resumen,fecha\)/);
  assert.match(mov,/triggerOpen=\{abrirInformeCuentas\}/);
  assert.match(report,/if\(triggerOpen>0\)setOpen\(true\)/);
  assert.match(report,/htmlResumenCuentas\(report,startDate,endDate,dateField\)/);
  assert.match(report,/!ocultarBoton&&/);
  assert.match(mov,/mode!=='collect'&&!/,'El botón viejo no debe duplicarse en Cobros');
});

test('tarjetas mantienen impresión, descarga, pagos parciales, historial y edición',()=>{
  const mov=read('../pages/Movimientos.jsx');
  for(const snippet of [
    "triggerClientReport(group,'print')",
    "triggerClientReport(group,'download')",
    "resumirVencimientosCliente(group.items,getDays)",
    "categoriasVencimiento.filter",
    "markFullPayment(item)",
    "markPartialPayment(item)",
    "setHistoryModal({isOpen: true, item: item})",
    "anularCobro(item)",
    "deleteItem(item)",
    "handleEdit(item)",
    "expandedHistory[group.key]",
    "activeFilter===filter.id",
    "setAbrirInformeCuentas(v=>v+1)",
    "alternarNuevoRegistro"
  ])assert.ok(mov.includes(snippet),'Falta '+snippet);
  const css=read('../index.css');
  assert.match(css,/Cobranzas 3\.2/);
  assert.match(css,/\.sii-cobros-acciones-grid/);
  assert.match(css,/\.sii-cobros-cliente-indicadores/);
  assert.match(css,/@media\(max-width:480px\)/);
});

test('modo de consulta no requiere crear colecciones ni cambia la lógica de Cobranzas',()=>{
  const mov=read('../pages/Movimientos.jsx');
  const resumen=read('../pages/ResumenCuentasCobros.jsx');
  assert.doesNotMatch(mov,/addDoc\(|setDoc\(|runTransaction\(/);
  assert.doesNotMatch(resumen,/addDoc\(|setDoc\(|runTransaction\(/);
});
