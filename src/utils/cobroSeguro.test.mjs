import test from 'node:test';
import assert from 'node:assert/strict';
import {prepararCobroSeguro} from './cobroSeguro.js';
test('cobro transaccional rechaza duplicados e importes inválidos y conserva parciales',()=>{
 const a={amount:100,paidAmount:25,status:'partial',paymentHistory:[{amount:25,method:'cash'}]};
 const modal={type:'partial',amount:'30',method:'transfer',proof:''};
 const p=prepararCobroSeguro(a,a,modal,'2026-12-10');
 assert.equal(p.paidAmount,55);assert.equal(p.paymentHistory.length,2);assert.equal(p.status,'partial');
 assert.throws(()=>prepararCobroSeguro({...a,...p},a,modal),/cambió/);
 assert.throws(()=>prepararCobroSeguro(a,a,{...modal,amount:'80'}),/saldo/);
 assert.throws(()=>prepararCobroSeguro(a,a,{...modal,amount:'0'}),/saldo/);
 assert.equal(prepararCobroSeguro(a,a,{...modal,type:'total'}).paidAmount,100);
});
test('una factura saldada no admite otro cobro; un detalle parcial antiguo se conserva',()=>{
 const a={amount:100,paidAmount:10,status:'partial',paymentDetails:{amount:10,method:'cash'}};
 const p=prepararCobroSeguro(a,a,{type:'total',method:'transfer'},'2026-12-10');
 assert.equal(p.paymentHistory.length,2);assert.equal(p.paidAmount,100);
 assert.throws(()=>prepararCobroSeguro({...a,...p},a,{type:'total',method:'cash'}),/saldo/);
});

test('un parcial seguido de cancelación total permite mapas con distinto orden y conserva ambos pagos',()=>{
 const original={amount:937967.8,status:'pending',paidAmount:0,paymentHistory:[]};
 const parcial=prepararCobroSeguro(original,original,{type:'partial',amount:'916944.2',method:'transfer',proof:'P1'},'2026-12-11T12:00:00Z');
 const abierto={...original,...parcial};
 const registro=parcial.paymentHistory[0];
 const ordenado={date:registro.date,proof:registro.proof,method:registro.method,amount:registro.amount};
 const servidor={...abierto,paymentHistory:[ordenado],paymentDetails:ordenado};
 const total=prepararCobroSeguro(servidor,abierto,{type:'total',method:'retenciones',proof:'R1'},'2026-12-11T12:10:00Z');
 assert.equal(total.status,'paid');assert.equal(total.paidAmount,937967.8);
 assert.equal(total.paymentHistory.length,2);assert.equal(total.paymentHistory[1].amount,21023.6);
 assert.equal(total.paymentHistory[1].method,'retenciones');assert.deepEqual(total.paymentHistory[0],registro);
 assert.throws(()=>prepararCobroSeguro({...servidor,paymentDetails:{...ordenado,proof:'cambio real'}},abierto,{type:'total',method:'cash'}),/cambió/);
 assert.throws(()=>prepararCobroSeguro({...servidor,...total},abierto,{type:'total',method:'cash'}),/saldo/);
});
test('un cambio de medio o un reordenamiento real del historial mantiene la protección',()=>{
 const a={amount:100,paidAmount:20,status:'partial',paymentHistory:[{amount:10,method:'cash'},{amount:10,method:'cheque'}]};
 const modal={type:'total',method:'retenciones'};
 assert.throws(()=>prepararCobroSeguro({...a,paymentHistory:[...a.paymentHistory].reverse()},a,modal),/cambió/);
 assert.throws(()=>prepararCobroSeguro({...a,paymentHistory:[{amount:10,method:'transfer'},a.paymentHistory[1]]},a,modal),/cambió/);
});
