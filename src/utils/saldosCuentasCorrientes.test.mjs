import test from 'node:test';
import assert from 'node:assert/strict';
import {resumirSaldosCuentasCorrientes,htmlSaldosCuentasCorrientes} from './saldosCuentasCorrientes.js';

const movimientos=[
  {id:'a',payee:'Cliente Uno',number:'F-01',amount:1000,paidAmount:250,status:'partial'},
  {id:'b',payee:'cliente uno ',number:'F-02',amount:500,paidAmount:0,status:'pending'},
  {id:'c',payee:'Cliente Dos',number:'F-03',amount:300,paidAmount:300,status:'paid'},
  {id:'d',payee:'Cliente Tres',number:'F-04',amount:1210,paidAmount:10,status:'partial'},
  {id:'e',payee:'Cliente Cuatro',number:'F-05',amount:90,paidAmount:0,status:'pending'}
];

test('el informe general suma saldos de todos los clientes sin incluir facturas pagadas',()=>{
  const copia=JSON.stringify(movimientos);
  const resumen=resumirSaldosCuentasCorrientes(movimientos);
  assert.equal(resumen.clientes,3);
  assert.equal(resumen.comprobantes,4);
  assert.equal(resumen.totalSaldoCentavos,254000);
  assert.equal(resumen.filas.find(x=>x.cliente==='Cliente Uno').saldoCentavos,125000);
  assert.equal(resumen.filas.find(x=>x.cliente==='Cliente Tres').saldoCentavos,120000);
  assert.equal(resumen.filas.find(x=>x.cliente==='Cliente Cuatro').saldoCentavos,9000);
  assert.equal(JSON.stringify(movimientos),copia);
});

test('una factura anulada y otra parcialmente cobrada se incluyen en su saldo actual',()=>{
  const r=resumirSaldosCuentasCorrientes([
    {payee:'Empresa A',amount:2500,paidAmount:0,status:'pending',historialAnulacionesCobro:[{importeAnulado:2500}]},
    {payee:'Empresa A',amount:1000,paidAmount:400,status:'partial'}
  ]);
  assert.equal(r.filas.length,1);
  assert.equal(r.filas[0].saldoCentavos,310000);
});

test('el informe no muestra clientes sin deuda y escapa el contenido del nombre',()=>{
  assert.equal(resumirSaldosCuentasCorrientes([{payee:'Cancelado',amount:100,paidAmount:100,status:'paid'}]).clientes,0);
  const r=resumirSaldosCuentasCorrientes([
    {payee:'<img src=x onerror=alert(1)>',amount:100,status:'pending'}
  ]);
  const html=htmlSaldosCuentasCorrientes(r,'01/12/2026');
  assert.match(html,/Estado general de cuentas corrientes/);
  assert.match(html,/TOTAL GENERAL/);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img'));
  assert.ok(html.includes('01/12/2026'));
});
