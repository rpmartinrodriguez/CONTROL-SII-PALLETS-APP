import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  normalizarProductosComprobante,buscarProductosFacturados,
  productoComprobanteVacio,MAX_PRODUCTOS_COMPROBANTE
} from './productosComprobantes.js';

const facturas=[
  {id:'f1',number:'0002-00000015',payee:'Cliente Norte',issueDate:'2026-12-01',
    subtype:'invoice',amount:26620,paidAmount:26620,status:'paid',productos:[
      {descripcion:'Pallet nuevo',cantidad:4,precioUnitario:5500,basePrecio:'sin_iva'},
      {descripcion:'Pallet reparado',cantidad:3,precioUnitario:1200,basePrecio:'con_iva'}]},
  {id:'f2',number:'0002-00000017',payee:'Ñandú Logística',issueDate:'2026-11-15',
    subtype:'invoice',amount:10000,paidAmount:0,status:'pending',productos:[
      {descripcion:'Pallets nuevos',cantidad:2,precioUnitario:5000,basePrecio:'sin_iva'}]},
  {id:'f3',number:'0002-00000018',payee:'Cliente Sur',issueDate:'2026-10-01',
    subtype:'invoice',amount:5000,paidAmount:0,status:'pending'},
  {id:'f4',number:'REC-20',payee:'Cliente Sur',issueDate:'2026-10-02',
    subtype:'transfer',productos:[{descripcion:'Pallet nuevo',cantidad:1,precioUnitario:4000}]}
];

test('normaliza varios productos por comprobante sin alterar importe, IVA ni cobros',()=>{
  const datos=[{descripcion:' Pallet nuevo ',cantidad:'4',precioUnitario:'5500.50',basePrecio:'sin_iva'},
    {descripcion:'Otro pallet',cantidad:'2',precioUnitario:'',basePrecio:'con_iva'}];
  const copia=JSON.stringify(datos);
  const clean=normalizarProductosComprobante(datos);
  assert.equal(clean.length,2);
  assert.equal(clean[0].cantidad,4);
  assert.equal(clean[0].precioUnitario,5500.5);
  assert.equal(clean[0].basePrecio,'sin_iva');
  assert.equal(clean[1].precioUnitario,null);
  assert.equal(clean[1].basePrecio,'no_indicado');
  assert.equal(JSON.stringify(datos),copia);
});

test('soporta registros históricos sin detalle y descarta renglones vacíos',()=>{
  assert.deepEqual(normalizarProductosComprobante([]),[]);
  assert.deepEqual(normalizarProductosComprobante([productoComprobanteVacio()]),[]);
  assert.deepEqual(buscarProductosFacturados(facturas,'pallet').filter(x=>x.factura==='0002-00000018'),[]);
});

test('busca facturas de todos los clientes por producto, singular/plural y acentos',()=>{
  const r=buscarProductosFacturados(facturas,'pallets nuevos');
  assert.equal(r.length,2);
  assert.equal(r[0].cliente,'Cliente Norte');
  assert.equal(r[1].cliente,'Ñandú Logística');
  assert.equal(r[0].precioUnitario,5500);
  assert.equal(r[1].precioUnitario,5000);
  assert.equal(buscarProductosFacturados(facturas,'nandu').length,1);
  assert.equal(buscarProductosFacturados(facturas,'000200000015').length,2);
  assert.equal(buscarProductosFacturados(facturas,'Cliente Sur').length,0,'No inventa renglones en facturas sin productos');
  assert.equal(buscarProductosFacturados(facturas,'Pallet reparado').length,1);
  assert.equal(buscarProductosFacturados(facturas,'x').length,0);
  assert.equal(buscarProductosFacturados(facturas,'zzz').length,0);
});

test('consulta facturas pagadas y pendientes pero excluye otros tipos de movimientos',()=>{
  const r=buscarProductosFacturados(facturas,'pallet nuevo');
  assert.equal(r.length,2);
  assert.ok(r.every(x=>x.factura!=='REC-20'));
  assert.ok(r.some(x=>x.basePrecio==='sin_iva'));
});

test('validación protege de descripciones sin datos y números inválidos',()=>{
  assert.throws(()=>normalizarProductosComprobante([{descripcion:'',cantidad:'3'}]),/descripción/);
  assert.throws(()=>normalizarProductosComprobante([{descripcion:'Pallet',cantidad:'0'}]),/unidades/);
  assert.throws(()=>normalizarProductosComprobante([{descripcion:'Pallet',cantidad:'1',precioUnitario:'xx'}]),/precio unitario/);
  assert.throws(()=>normalizarProductosComprobante(Array.from({length:MAX_PRODUCTOS_COMPROBANTE+1},()=>productoComprobanteVacio())),/hasta/);
});

test('persistencia y buscador solo están en Cobros; Cotizaciones conserva su formulario',()=>{
  const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
  const movimientos=readFileSync(new URL('../pages/Movimientos.jsx',import.meta.url),'utf8');
  const search=readFileSync(new URL('../components/HistorialProductosCobros.jsx',import.meta.url),'utf8');
  assert.match(app,/mode==='collect'&&newItem\.subtype==='invoice'\?\{productos:productosFactura\}/);
  assert.match(app,/normalizarProductosComprobante\(newItem\.productos\|\|\[\]\)/);
  assert.match(app,/productos: Array\.isArray\(item\.productos\)/);
  assert.match(movimientos,/mode==='collect'&&newItem\.subtype==='invoice'&&<ProductosEnComprobante/);
  assert.match(movimientos,/<HistorialProductosCobros comprobantes=\{collectItems\}\/>/);
  assert.match(search,/buscarProductosFacturados\(comprobantes,busqueda\)/);
  assert.doesNotMatch(search,/getDocs\(|onSnapshot\(/);
});
