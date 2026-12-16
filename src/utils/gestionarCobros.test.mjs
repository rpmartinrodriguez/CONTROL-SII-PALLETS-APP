import test from 'node:test';
import assert from 'node:assert/strict';
import {anularCobrosDeFactura,corregirMedioCobro,corregirMovimientoCobro,nombreMedioCobro,agregarMedioManual,mediosDisponibles,esMedioCobroValido} from './gestionarCobros.js';

const factura=()=>({
  id:'invoice-9',type:'collect',status:'paid',amount:1200,paidAmount:1200,
  paymentHistory:[
    {amount:500,method:'transfer',proof:'T1',date:'2026-11-20T12:00:00.000Z'},
    {amount:700,method:'cheque',proof:'CH2',date:'2026-11-21T12:00:00.000Z'}
  ],
  paymentDetails:{amount:700,method:'cheque',proof:'CH2',date:'2026-11-21T12:00:00.000Z'}
});

test('anular factura saldada restablece la deuda y deja historial de reversión',()=>{
  const original=factura();
  const snapshot=JSON.stringify(original);
  const change=anularCobrosDeFactura(original,'UID','2026-11-27T15:00:00.000Z');
  assert.equal(change.paidAmount,0);
  assert.equal(change.status,'pending');
  assert.deepEqual(change.paymentHistory,[]);
  assert.equal(change.paymentDetails,null);
  assert.equal(change.historialAnulacionesCobro[0].importeAnulado,1200);
  assert.equal(change.historialAnulacionesCobro[0].pagos.length,2);
  assert.equal(JSON.stringify(original),snapshot);
});

test('no se anulan pagos de una factura pendiente ni dos veces la misma factura',()=>{
  assert.throws(()=>anularCobrosDeFactura({...factura(),status:'partial'}),/cancelada/);
  assert.throws(()=>anularCobrosDeFactura({...factura(),status:'pending'}),/cancelada/);
});

test('editar medio y referencia no modifica importe, saldo ni estado y guarda auditoría',()=>{
  const original=factura(),snapshot=JSON.stringify(original);
  const change=corregirMedioCobro(original,0,original.paymentHistory[0],
    {method:'cash',proof:'Caja 1'},'UID','2026-11-27T15:00:00Z');
  assert.equal(change.paymentHistory[0].method,'cash');
  assert.equal(change.paymentHistory[0].proof,'Caja 1');
  assert.equal(change.paymentHistory[0].amount,500);
  assert.deepEqual(change.paymentDetails,original.paymentDetails);
  assert.equal(change.historialCorreccionesCobro[0].antes.method,'transfer');
  assert.equal(change.historialCorreccionesCobro[0].despues.method,'cash');
  assert.equal(JSON.stringify(original),snapshot);
  assert.equal(nombreMedioCobro('echeq'),'E-Cheq');
});

test('no cambia un cobro modificado desde otro dispositivo',()=>{
  const old=factura(), other={...old,paymentHistory:[{...old.paymentHistory[0],method:'cash'},old.paymentHistory[1]]};
  assert.throws(()=>corregirMedioCobro(other,0,old.paymentHistory[0],{method:'cheque',proof:''}),/otro equipo/);
  assert.throws(()=>corregirMedioCobro(old,4,old.paymentHistory[0],{method:'cash'}),/ya no existe/);
  assert.throws(()=>corregirMedioCobro(old,0,old.paymentHistory[0],{method:'other'}),/válido/);
});

test('Retenciones y medios manuales conservan nombre histórico y evitan duplicados',()=>{
 assert.equal(nombreMedioCobro('retenciones'),'Retenciones');
 assert.equal(agregarMedioManual([],' retenciones ').id,'retenciones');
 const a=agregarMedioManual([],'  Compensación   comercial ');
 assert.equal(a.id,'manual:Compensación comercial');assert.equal(a.cambio,true);
 const b=agregarMedioManual(a.manuales,'COMPENSACION COMERCIAL');
 assert.equal(b.id,a.id);assert.equal(b.cambio,false);
 assert.equal(nombreMedioCobro(a.id),'Compensación comercial');
 assert.equal(mediosDisponibles(a.manuales).length,6);
 assert.ok(esMedioCobroValido(a.id));assert.ok(!esMedioCobroValido('other'));
 const original=factura(),cambio=corregirMedioCobro(original,0,original.paymentHistory[0],{method:a.id,proof:'R'});
 assert.equal(cambio.paymentHistory[0].method,a.id);assert.equal(cambio.paymentHistory[0].amount,500);
 assert.throws(()=>agregarMedioManual([],'  '),/válido/);
});


test('editar importe de un movimiento recalcula abonado y saldo sin alterar el total original',()=>{
  const original=factura();
  const change=corregirMovimientoCobro(original,0,original.paymentHistory[0],
    {method:'transfer',proof:'T1',amount:'300.00'},'UID','2026-12-16T12:00:00Z');
  assert.equal(change.paymentHistory[0].amount,300);
  assert.equal(change.paidAmount,1000);
  assert.equal(change.status,'partial');
  assert.equal(change.paymentDetails.amount,700);
  assert.equal(change.historialCorreccionesCobro[0].antes.amount,500);
  assert.equal(change.historialCorreccionesCobro[0].despues.amount,300);
  assert.equal(change.historialCorreccionesCobro[0].diferenciaImporte,-200);
  assert.equal(original.paidAmount,1200);
  assert.equal(original.amount,1200);
});
test('editar importe del último movimiento actualiza paymentDetails y conserva estado saldado cuando corresponde',()=>{
  const original=factura();
  const change=corregirMovimientoCobro(original,1,original.paymentHistory[1],
    {method:'cheque',proof:'CH2',amount:700},'UID','2026-12-16T12:00:00Z');
  assert.equal(change.paymentHistory[1].amount,700);
  assert.equal(change.paymentDetails.amount,700);
  assert.equal(change.paidAmount,1200);
  assert.equal(change.status,'paid');
  assert.equal(original.paidAmount,1200);
});
test('no permite importe cero, negativo ni que el total abonado supere la factura',()=>{
  const original=factura();
  assert.throws(()=>corregirMovimientoCobro(original,0,original.paymentHistory[0],
    {method:'transfer',proof:'',amount:0}),/mayor a cero/);
  assert.throws(()=>corregirMovimientoCobro(original,0,original.paymentHistory[0],
    {method:'transfer',proof:'',amount:-10}),/mayor a cero/);
  assert.throws(()=>corregirMovimientoCobro(original,0,original.paymentHistory[0],
    {method:'transfer',proof:'',amount:501}),/supera el total original/);
});
test('al corregir el importe se recalcula correctamente una factura parcial',()=>{
  const parcial={...factura(),status:'partial',paidAmount:500,
    paymentHistory:[{amount:500,method:'cash',proof:'P',date:'2026-12-01T12:00:00Z'}]};
  const change=corregirMovimientoCobro(parcial,0,parcial.paymentHistory[0],
    {method:'cash',proof:'P',amount:400},'UID','2026-12-16T12:00:00Z');
  assert.equal(change.paidAmount,400);
  assert.equal(change.status,'partial');
  assert.equal(change.paymentDetails.amount,400);
  const cero=corregirMovimientoCobro(parcial,0,parcial.paymentHistory[0],
    {method:'cash',proof:'P',amount:0},'UID','2026-12-16T12:00:00Z');
  assert.equal(cero.paidAmount,0);
  assert.equal(cero.status,'pending');
});
