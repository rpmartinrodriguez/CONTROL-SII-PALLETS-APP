import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buscarCotizaciones} from './busquedaCotizaciones.js';

const leer = relative => readFileSync(new URL(relative,import.meta.url),'utf8');

test('buscar numeración entre pendientes y realizadas, independientemente del cliente',()=>{
  const items=[
    {numero:'0005-00000522',cliente:{razonSocial:'Ñandú'},estadoGestion:'realizado',notaGestion:'OC 851'},
    {numero:'0005-00000523',cliente:{razonSocial:'Cliente B'},estadoGestion:'pendiente'},
    {numero:'0005-00000524',cliente:{razonSocial:'Cliente C'}}
  ];
  assert.equal(buscarCotizaciones(items,'522')[0].numero,'0005-00000522');
  assert.equal(buscarCotizaciones(items,'0005-00000522').length,1);
  assert.equal(buscarCotizaciones(items,'OC 851').length,1);
  assert.equal(buscarCotizaciones(items,'NANDU').length,1);
  assert.equal(buscarCotizaciones(items,'0005-0000052').length,3);
  assert.equal(buscarCotizaciones(items,'999').length,0);
  assert.equal(buscarCotizaciones(items,'').length,3);
});

test('la PWA empaqueta JS/CSS y su HTML para abrirse offline',()=>{
  const vite=leer('../../vite.config.js');
  const worker=leer('../../public/sw.js');
  assert.match(vite,/readdir\(join\(dist,'assets'\)\)/);
  assert.match(vite,/__SII_PRECACHE__/);
  assert.match(vite,/\/index\.html/);
  assert.match(worker,/PRECACHE=__SII_PRECACHE__/);
  assert.match(worker,/caches\.open\(CACHE_NAME\)/);
  assert.match(worker,/request\.mode==='navigate'/);
  assert.match(worker,/startsWith\('\/\.netlify\/'\)/);
  assert.doesNotMatch(worker,/cache\.put\([^)]*firebase/i);
});

test('Firestore mantiene caché persistente de datos ya consultados',()=>{
  const firebase=leer('../firebase.js');
  assert.match(firebase,/persistentLocalCache/);
  assert.match(firebase,/persistentMultipleTabManager/);
});

test('guardados financieros no se encolan offline y cotizaciones ofrecen borrador local',()=>{
  const app=leer('../App.jsx');
  const quotes=leer('../pages/PresupuestosPDF.jsx');
  assert.match(app,/exigirConexion\('confirmar un cobro'\)/);
  assert.match(app,/exigirConexion\('registrar o editar movimientos'\)/);
  assert.match(app,/exigirConexion\('registrar movimientos de caja'\)/);
  assert.match(quotes,/BORRADOR_KEY/);
  assert.match(quotes,/Guardar borrador local/);
  assert.match(quotes,/Sin Internet: la cotización aún no puede registrarse/);
});
