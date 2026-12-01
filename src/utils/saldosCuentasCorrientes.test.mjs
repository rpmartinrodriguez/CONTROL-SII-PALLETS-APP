import test from 'node:test';
import assert from 'node:assert/strict';
import {resumirSaldosCuentasCorrientes,htmlSaldosCuentasCorrientes,diasDeAtraso,hoyArgentinaISO} from './saldosCuentasCorrientes.js';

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
  assert.equal(r.filas[0].facturas.length,2);
  assert.equal(r.filas[0].facturas[0].saldoCentavos,250000);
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

test('cada cliente tiene su sección, todas sus facturas y un subtotal propio',()=>{
  const data=[
    {payee:'Cliente A',number:'FAC-01',dueDate:'2026-12-05',amount:1200,paidAmount:200,status:'partial'},
    {payee:'Cliente B',number:'FAC-03',dueDate:'2026-12-10',amount:350,paidAmount:0,status:'pending'},
    {payee:'CLIENTE A ',number:'FAC-02',dueDate:'2026-12-07',amount:600,paidAmount:0,status:'pending'},
    {payee:'Cliente B',number:'FAC-04',dueDate:'2026-12-12',amount:400,paidAmount:400,status:'paid'}
  ];
  const resumen=resumirSaldosCuentasCorrientes(data);
  const html=htmlSaldosCuentasCorrientes(resumen,'01/12/2026');
  assert.equal(resumen.clientes,2);
  assert.equal(resumen.comprobantes,3);
  assert.equal(resumen.totalSaldoCentavos,195000);
  assert.equal((html.match(/class="sii-cuenta-cliente"/g)||[]).length,2);
  assert.equal((html.match(/class="sii-subtotal"/g)||[]).length,2);
  assert.match(html,/FAC-01/);
  assert.match(html,/FAC-02/);
  assert.match(html,/FAC-03/);
  assert.ok(!html.includes('FAC-04'));
  const sectionA=html.slice(html.indexOf('1. Cliente A'),html.indexOf('</section>',html.indexOf('1. Cliente A')));
  assert.match(sectionA,/FAC-01/);
  assert.match(sectionA,/FAC-02/);
  assert.ok(!sectionA.includes('FAC-03'),'No mezclar facturas de otro cliente en el mismo apartado');
  assert.match(sectionA,/SUBTOTAL/);
  assert.match(html,/TOTAL GENERAL DE TODAS LAS CUENTAS/);
});

test('marca en rojo facturas vencidas y muestra días exactos según Argentina',()=>{
  const data=[
    {payee:'Cliente A',number:'FACT-01',dueDate:'2026-11-20',amount:200,status:'pending'},
    {payee:'Cliente A',number:'FACT-02',dueDate:'2026-12-01',amount:100,status:'pending'},
    {payee:'Cliente A',number:'FACT-03',dueDate:'2026-12-05',amount:300,status:'pending'},
    {payee:'Cliente B',number:'FACT-04',dueDate:'2026-11-30',amount:500,status:'pending'},
    {payee:'Cliente B',number:'FACT-05',amount:125,status:'pending'}
  ];
  const resumen=resumirSaldosCuentasCorrientes(data);
  const originalTotal=resumen.totalSaldoCentavos;
  const html=htmlSaldosCuentasCorrientes(resumen,'01/12/2026','2026-12-01');
  assert.match(html,/Estado \/ atraso/);
  assert.match(html,/VENCIDA · 11 días/);
  assert.match(html,/VENCIDA · 1 día/);
  assert.match(html,/Vence hoy/);
  assert.match(html,/Faltan 4 días/);
  assert.match(html,/Sin fecha/);
  assert.equal((html.match(/class="sii-vencida"/g)||[]).length,2);
  assert.match(html,/style="color:#b91c1c;font-weight:900"/);
  assert.match(html,/colspan="3"><strong>SUBTOTAL/);
  assert.equal(resumen.totalSaldoCentavos,originalTotal,'No se altera el saldo con el cálculo de días');
});

test('días calendario: hoy, futuro, vencido, bisiestos y fechas inválidas',()=>{
  assert.equal(diasDeAtraso('2026-11-30','2026-12-01'),1);
  assert.equal(diasDeAtraso('2026-12-01','2026-12-01'),0);
  assert.equal(diasDeAtraso('2026-12-06','2026-12-01'),-5);
  assert.equal(diasDeAtraso('2024-02-29','2024-03-01'),1);
  assert.equal(diasDeAtraso('2026-02-30','2026-03-01'),null);
  assert.equal(diasDeAtraso('','2026-12-01'),null);
  assert.equal(hoyArgentinaISO(new Date('2026-12-01T02:30:00Z')),'2026-11-30');
  assert.equal(hoyArgentinaISO(new Date('2026-12-01T03:30:00Z')),'2026-12-01');
});

test('debajo de Cobrado a cuenta detalla fecha, medio, importe y referencia de cada parcial',()=>{
  const datos=[
    {payee:'Empresa X',number:'FC-101',status:'partial',amount:2000,paidAmount:750,
      paymentHistory:[
        {amount:250,method:'transfer',proof:'TRX-101',date:'2026-11-27T14:00:00.000Z'},
        {amount:500,method:'cheque',proof:'CHQ 012',date:'2026-11-30T14:00:00.000Z'}
      ]},
    {payee:'Empresa Y',number:'FC-102',status:'pending',amount:300,paidAmount:0,paymentHistory:[]}
  ];
  const snapshot=JSON.stringify(datos);
  const resumen=resumirSaldosCuentasCorrientes(datos);
  const factura=resumen.filas.find(x=>x.cliente==='Empresa X').facturas[0];
  const html=htmlSaldosCuentasCorrientes(resumen,'01/12/2026','2026-12-01');
  assert.equal(factura.detallesCobro.length,2);
  assert.equal(factura.abonadoCentavos,75000);
  assert.equal(factura.saldoCentavos,125000);
  assert.match(html,/27\/11\/2026 · Transferencia/);
  assert.match(html,/TRX-101/);
  assert.match(html,/30\/11\/2026 · Cheque/);
  assert.match(html,/CHQ 012/);
  assert.equal((html.match(/class="sii-pago-linea"/g)||[]).length,2);
  assert.equal(JSON.stringify(datos),snapshot);
});

test('usa el último comprobante histórico si no existe paymentHistory y nunca inventa un medio',()=>{
  const resumen=resumirSaldosCuentasCorrientes([
    {payee:'Antiguo',number:'F-01',amount:500,paidAmount:100,status:'partial',
      paymentDetails:{date:'2026-12-01T12:00:00.000Z',method:'cash',proof:'REC-22',amount:100}},
    {payee:'Sin detalle',number:'F-02',amount:500,paidAmount:120,status:'partial'}
  ]);
  const html=htmlSaldosCuentasCorrientes(resumen,'01/12/2026','2026-12-01');
  assert.match(html,/Efectivo/);
  assert.match(html,/REC-22/);
  assert.match(html,/Sin detalle registrado/);
});

test('escapa referencias del historial de pagos para no inyectar HTML',()=>{
  const resumen=resumirSaldosCuentasCorrientes([
    {payee:'Cliente',number:'F-01',amount:1000,paidAmount:300,status:'partial',
      paymentHistory:[{amount:300,method:'transfer',date:'2026-11-26T12:00:00Z',proof:'<img src=x onerror=alert(1)>'}]}
  ]);
  const html=htmlSaldosCuentasCorrientes(resumen,'01/12/2026','2026-12-01');
  assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
  assert.ok(html.includes('&lt;img src=x'));
});
