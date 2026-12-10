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
