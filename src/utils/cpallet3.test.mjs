import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {indiceGlobalCPallet,buscarGlobalCPallet} from './buscadorGlobalCPallet.js';
const leer=rel=>readFileSync(new URL(rel,import.meta.url),'utf8');

const buscar=()=>{
  const facturas=[{id:'fc1',payee:'Manuchar Argentina',number:'0002-00000110',amount:1000},
    {id:'fc2',payee:'Distribuidora Norte',number:'0002-00000112'}];
  const quotes=[{id:'q1',numero:'0005-00000522',cliente:{razonSocial:'Ñandú Logística',cuit:'30-12345678-9'},
    notaGestion:'OC-1234',items:[{descripcion:'Pallet exportación'}]}];
  const clientes=[{id:'cl1',razonSocial:'Ñandú Logística',cuit:'30-12345678-9',telefono:'3446-1234'}];
  const pagos=[{id:'p1',nombre:'Proveedor Madera',nro:'PAG-84'}];
  return indiceGlobalCPallet({cobros:facturas,cotizaciones:quotes,clientes,pagos});
};

test('busca por factura, cliente, CUIT, cotización y OC sin consultas ni mutaciones',()=>{
  const index=buscar();
  assert.equal(index.length,5);
  assert.equal(buscarGlobalCPallet(index,'0002-00000110')[0].tipo,'cobro');
  assert.equal(buscarGlobalCPallet(index,'000200000110')[0].ref,'0002-00000110');
  assert.equal(buscarGlobalCPallet(index,'522')[0].tipo,'cotizacion');
  assert.equal(buscarGlobalCPallet(index,'OC-1234')[0].tipo,'cotizacion');
  assert.ok(buscarGlobalCPallet(index,'nandu').some(i=>i.tipo==='cliente'));
  assert.ok(buscarGlobalCPallet(index,'30123456789').some(i=>i.tipo==='cliente'));
  assert.equal(buscarGlobalCPallet(index,'PAG-84')[0].tipo,'pago');
  assert.deepEqual(buscarGlobalCPallet(index,'x'),[]);
  assert.deepEqual(buscarGlobalCPallet(index,'nada'),[]);
});

test('el buscador global solo lee colecciones al abrir y no modifica datos',()=>{
  const component=leer('../components/BuscadorGlobalCPallet.jsx');
  assert.match(component,/getDocs\(collection\(db,'historial_presupuestos_sii'\)\)/);
  assert.match(component,/getDocs\(collection\(db,'clientes_presupuestos_sii'\)\)/);
  assert.doesNotMatch(component,/addDoc\(|setDoc\(|deleteDoc\(|runTransaction\(/);
});

test('la navegación de CPallet 3.0 preserva los módulos y la rama mantiene protegida ARCA',()=>{
  const app=leer('../App.jsx');
  const menu=leer('../components/ProWorkspace.jsx');
  const mobile=leer('../components/NavegacionMovil.jsx');
  const panel=leer('../pages/PanelCPallet.jsx');
  const accounts=leer('../pages/CuentasCPallet.jsx');
  const billing=leer('../pages/GestionCPallet.jsx');
  const styles=leer('../index.css');
  for(const id of ['gestion','quotesPDF','collect','pay','cashbox','wallet','pallets','balance','billing','migration'])
    assert.match(menu,new RegExp("id:'"+id+"'"));
  for(const id of ['gestion','quotesPDF','collect','pay','cashbox','wallet','pallets','balance','billing','migration'])
    assert.match(mobile,new RegExp("id:'"+id+"'|id: '"+id+"'"));
  assert.match(app,/onQuickAction=\{crearOperacionRapida\}/);
  assert.match(app,/onSelectGlobal=\{navegarResultadoGlobal\}/);
  assert.match(app,/pestanaDestino=\{pestanaGestionDestino\}/);
  assert.match(panel,/requieren atención/i);
  assert.match(accounts,/Imprimir estado/);
  assert.match(accounts,/resumirSaldosCuentasCorrientes/);
  assert.match(billing,/Paso \{pasoFactura\+1\} de 3/);
  assert.match(billing,/disabled aria-disabled="true"/);
  assert.match(styles,/CPallet Business 3.0/);
});
