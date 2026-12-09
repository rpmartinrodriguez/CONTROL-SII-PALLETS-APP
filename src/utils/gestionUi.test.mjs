import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AREAS_GESTION,ACCIONES_RAPIDAS,MODOS_GESTION,areaPorModo,moduloPorModo} from './navegacionGestion.js';
import {indexarBusquedaGestion,filtrarBusquedaGestion} from './busquedaGestion.js';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');

test('todos los módulos existentes están presentes en la nueva navegación superior',()=>{
  const anterior=['pay','collect','balance','cashbox','billing','quotesPDF','remitos','wallet','pallets','migration'];
  for(const mode of anterior){
    assert.ok(MODOS_GESTION.includes(mode),'Falta '+mode);
    assert.equal(moduloPorModo(mode).id,mode);
  }
  assert.equal(new Set(MODOS_GESTION).size,MODOS_GESTION.length);
  assert.equal(areaPorModo('collect').titulo,'Finanzas');
  assert.equal(areaPorModo('quotesPDF').titulo,'Comercial');
  assert.equal(moduloPorModo('billing').titulo,'Análisis IVA');
  assert.equal(areaPorModo('home').titulo,'Inicio');
  assert.equal(ACCIONES_RAPIDAS.length,4);
});

test('busca factura, cotización, cliente con acento y número sin guiones',()=>{
  const data={
    cobros:[{id:'c1',payee:'Cliente Norte',number:'0002-00000110'}],
    pagos:[{id:'p1',nombre:'Maderas Industriales',nro:'PAG-84'}],
    cotizaciones:[{id:'q1',numero:'0005-00000522',cliente:{razonSocial:'Ñandú Logística',cuit:'30-12345678-9'},notaGestion:'OC-124'}],
    clientes:[{id:'a',razonSocial:'Ñandú Logística',cuit:'30-12345678-9'}]
  };
  const snapshot=JSON.stringify(data);
  const index=indexarBusquedaGestion(data);
  assert.equal(index.length,4);
  assert.equal(filtrarBusquedaGestion(index,'000200000110')[0].mode,'collect');
  assert.equal(filtrarBusquedaGestion(index,'522')[0].tipo,'cotizacion');
  assert.equal(filtrarBusquedaGestion(index,'OC-124')[0].mode,'quotesPDF');
  assert.ok(filtrarBusquedaGestion(index,'nandu').some(x=>x.tipo==='cliente'));
  assert.ok(filtrarBusquedaGestion(index,'30123456789').some(x=>x.tipo==='cliente'));
  assert.equal(filtrarBusquedaGestion(index,'PAG-84')[0].mode,'pay');
  assert.deepEqual(filtrarBusquedaGestion(index,'a'),[]);
  assert.equal(JSON.stringify(data),snapshot,'La búsqueda no modifica registros');
});

test('Inicio y navegación se integran sin modificar servicios de cobro ni nuevas colecciones',()=>{
  const app=read('../App.jsx');
  const top=read('../components/ProWorkspace.jsx');
  const mobile=read('../components/NavegacionMovil.jsx');
  const home=read('../pages/InicioGestion.jsx');
  const quotes=read('../pages/PresupuestosPDF.jsx');
  const css=read('../index.css');
  assert.match(app,/mode === 'home' && <InicioGestion/);
  assert.match(app,/onQuickAction=\{crearDesdeAccesoRapido\}/);
  assert.match(app,/onSelectSearch=\{seleccionarResultadoBusqueda\}/);
  assert.match(top,/AREAS_GESTION\.map\(area=>/);
  assert.match(top,/aria-expanded=\{abierto\}/);
  assert.match(top,/sii-erp-context-nav/);
  assert.match(mobile,/PRINCIPALES\.map/);
  assert.match(quotes,/setBusquedaGuardados\(String\(externalSearch\.texto\)\)/);
  assert.match(home,/diasDeAtraso/);
  assert.match(home,/pagosAvanzados\?\.ready/);
  assert.match(css,/\.sii-erp-shell \.sii-pro-sidebar\{display:none!important\}/);
  assert.doesNotMatch(top,/addDoc\(|updateDoc\(|setDoc\(|deleteDoc\(/);
});

test('el buscador carga datos comerciales solamente cuando se abre',()=>{
  const search=read('../components/BuscadorGestion.jsx');
  assert.match(search,/getDocs\(query\(collection\(db,'historial_presupuestos_sii'\),limit\(250\)\)\)/);
  assert.match(search,/getDocs\(query\(collection\(db,'clientes_presupuestos_sii'\),limit\(250\)\)\)/);
  assert.doesNotMatch(search,/addDoc\(|updateDoc\(|setDoc\(|deleteDoc\(/);
});
