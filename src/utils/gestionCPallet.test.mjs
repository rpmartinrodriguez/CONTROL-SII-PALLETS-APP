import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  cuentasCorrientesGestion,hoyGestion,atrasoGestion,
  revisarBorradorFactura,crearBorradorDesdeCotizacion
} from './gestionCPallet.js';

const mov=[
  {id:'1',payee:'Cliente A',number:'F1',amount:1210,paidAmount:210,
    status:'partial',dueDate:'2026-11-20',paymentHistory:[{amount:210,method:'transfer'}]},
  {id:'2',payee:'cliente a ',number:'F2',amount:300,paidAmount:300,status:'paid',dueDate:'2026-11-18'},
  {id:'3',payee:'Cliente B',number:'F3',amount:500,status:'pending',dueDate:'2026-12-04'}
];

test('agrupa cuentas por cliente y respeta pagos parciales y saldadas',()=>{
  const snapshot=JSON.stringify(mov);
  const {clientes,totales}=cuentasCorrientesGestion(mov,'2026-12-01');
  assert.equal(clientes.length,2);
  assert.equal(totales.comprobantes,3);
  assert.equal(totales.conSaldo,2);
  assert.equal(totales.saldosCentavos,150000);
  assert.equal(totales.vencidosCentavos,100000);
  assert.equal(totales.proximosCentavos,50000);
  assert.equal(totales.registradosCentavos,201000);
  assert.equal(totales.cobradosCentavos,51000);
  assert.equal(clientes.find(c=>c.cliente==='Cliente A').comprobantes.length,2);
  assert.equal(clientes.find(c=>c.cliente==='Cliente A').vencidos,1);
  assert.equal(JSON.stringify(mov),snapshot,'No modifica Firebase ni datos originales');
});

test('cuenta saldada no genera deuda vencida, ni se duplica una factura',()=>{
  const result=cuentasCorrientesGestion([
    {id:'a',payee:'Saldada',number:'F-1',amount:150,paidAmount:150,status:'paid',dueDate:'2026-01-01'}
  ],'2026-12-01');
  assert.equal(result.totales.conSaldo,0);
  assert.equal(result.totales.saldosCentavos,0);
  assert.equal(result.totales.vencidosCentavos,0);
  assert.equal(result.totales.comprobantes,1);
});

test('días calendario argentinos y vencimiento sin fecha',()=>{
  assert.equal(atrasoGestion('2026-11-30','2026-12-01'),1);
  assert.equal(atrasoGestion('2026-12-01','2026-12-01'),0);
  assert.equal(atrasoGestion('2026-12-04','2026-12-01'),-3);
  assert.equal(atrasoGestion('','2026-12-01'),null);
  assert.equal(hoyGestion(new Date('2026-12-01T02:20:00Z')),'2026-11-30');
});

test('validación preliminar detecta CUIT, condición IVA, punto de venta y fecha',()=>{
  const incompleto=revisarBorradorFactura({
    cliente:'',cuitReceptor:'11',condicionIVA:'',tipo:'X',
    puntoVenta:0,fecha:'2026-13-99',items:[]
  });
  assert.equal(incompleto.valido,false);
  assert.ok(incompleto.errores.length>=6);
});

test('borrador completo calcula importes estimados pero no emite fiscalmente',()=>{
  const valido=revisarBorradorFactura({
    cliente:'Cliente S.A.',cuitReceptor:'30-12345678-9',condicionIVA:'Responsable inscripto',
    tipo:'A',puntoVenta:4,fecha:'2026-12-01',
    items:[{descripcion:'Pallet estándar',cantidad:'10',precioNeto:'1000'}]
  });
  assert.equal(valido.valido,true);
  assert.equal(valido.netoCentavos,1000000);
  assert.equal(valido.ivaEstimadoCentavos,210000);
  assert.equal(valido.totalEstimadoCentavos,1210000);
  assert.match(valido.advertencia,/no se asigna CAE/i);
});

test('cotización realizada prepara renglones y OC sin tomar su número como punto fiscal',()=>{
  const original={
    numero:'0005-00000522',cuenta:'2',notaGestion:'OC 2001',
    cliente:{razonSocial:'Cliente A',cuit:'30-12345678-9',condicionIVA:'Responsable inscripto'},
    items:[{descripcion:'Pallet 1',cantidad:'2',precioUnitario:'1.500,00'}]
  };
  const snapshot=JSON.stringify(original);
  const out=crearBorradorDesdeCotizacion(original,{
    tipo:'B',puntoVenta:'7',fecha:'2026-12-01'
  });
  assert.equal(out.referenciaCotizacion,original.numero);
  assert.equal(out.notaOC,'OC 2001');
  assert.equal(out.puntoVenta,'7');
  assert.equal(out.tipo,'B','La cuenta de cotización NO decide tipo fiscal');
  assert.equal(out.items[0].precioNeto,'1500');
  assert.equal(out.cuitReceptor,'30123456789');
  assert.equal(JSON.stringify(original),snapshot);
});

test('ARCA requiere autenticación administrativa y no expone secretos al navegador',()=>{
  const endpoint=readFileSync(new URL('../../netlify/functions/arca-status.mjs',import.meta.url),'utf8');
  const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
  const nav=readFileSync(new URL('../components/ProWorkspace.jsx',import.meta.url),'utf8');
  assert.match(endpoint,/verifyIdToken\(token,true\)/);
  assert.match(endpoint,/sign_in_provider/);
  assert.match(endpoint,/emisionHabilitada:false/);
  assert.match(endpoint,/Boolean\(String\(process\.env\.ARCA_KEY_PEM/);
  assert.doesNotMatch(endpoint,/jsonResponse\(200,\{[^}]*ARCA_KEY_PEM/);
  assert.match(app,/mode === 'gestion'/);
  assert.match(nav,/id:'gestion'/);
});

test('antigüedad de deuda discrimina 1–7, 8–30 y más de 30 días sin perder saldos',()=>{
  const items=[
    {payee:'Cliente C',amount:100,paidAmount:0,status:'pending',dueDate:'2026-11-30'},
    {payee:'Cliente C',amount:200,status:'pending',dueDate:'2026-11-15'},
    {payee:'Cliente C',amount:300,status:'pending',dueDate:'2026-10-01'},
    {payee:'Cliente C',amount:400,status:'pending',dueDate:'2026-12-02'},
    {payee:'Cliente C',amount:50,status:'pending'}
  ];
  const cuenta=cuentasCorrientesGestion(items,'2026-12-01').clientes[0];
  assert.equal(cuenta.antiguedadCentavos.de1a7,10000);
  assert.equal(cuenta.antiguedadCentavos.de8a30,20000);
  assert.equal(cuenta.antiguedadCentavos.mas30,30000);
  assert.equal(cuenta.antiguedadCentavos.corriente,40000);
  assert.equal(cuenta.antiguedadCentavos.sinFecha,5000);
  assert.equal(cuenta.saldoCentavos,105000);
});
