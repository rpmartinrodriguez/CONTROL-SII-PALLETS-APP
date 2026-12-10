import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  nuevoRemito,lineaRemitoVacia,validarRemito,nombreArchivoRemito,
  REMITO_COPIAS,REMITO_MAX_ITEMS,REMITO_BORRADOR_KEY,REMITO_CLIENTES_CACHE_KEY
} from './remitosSii.js';

const ejemplo={
  numero:'0005-00001401',
  fecha:'2026-12-07',
  clienteId:'cli1',
  cliente:{razonSocial:'SII PALLETS',cuit:'20257115543',
    domicilio:'PQUE. IND. CLUSTER ARTIGAS 325',condicionIVA:'IVA Responsable Inscripto'},
  condicionVenta:'Cuenta Corriente',vendedor:'00000',
  items:[{codigo:'0001',descripcion:'C - PALLETS DESCARTABLES',
    auxiliar:'',cantidad:'770,000'}],
  origen:'CONCORDIA',destino:'GUALEGUAYCHÚ',
  transporte:'RIOLFO',chofer:'CRISNEJO SEBASTIAN',nota:'Entrega de mercadería'
};
test('PDF del remito consta exactamente de Original, Duplicado y Triplicado',()=>{
  assert.deepEqual([...REMITO_COPIAS],['ORIGINAL','DUPLICADO','TRIPLICADO']);
  assert.equal(REMITO_COPIAS.length,3);
  const fuente=readFileSync(new URL('./generarPdfRemito.js',import.meta.url),'utf8');
  assert.match(fuente,/REMITO_COPIAS\.forEach/);
  assert.match(fuente,/if\(i>0\)pdf\.addPage/);
  assert.match(fuente,/t\(pdf,copia,105,12\.7/);
  assert.match(fuente,/firmasYNotas\(pdf,data\)/);
  assert.match(fuente,/logoOriginalPNG/);
  assert.match(fuente,/LOGO_PRESUPUESTO/);
  assert.doesNotMatch(fuente,/addImage\([^\n]*apollo/i);
  assert.match(fuente,/Firma/);
  assert.match(fuente,/Aclaración/);
  assert.match(fuente,/DNI/);
  assert.match(fuente,/ORIGEN/);
  assert.match(fuente,/DESTINO/);
  assert.match(fuente,/TRANSPORTE/);
  assert.match(fuente,/CHOFER/);
});

test('campos del documento respetan cliente, mercadería y numeración proporcionada',()=>{
  const guardado=JSON.stringify(ejemplo);
  const r=validarRemito(ejemplo);
  assert.equal(r.numero,'0005-00001401');
  assert.equal(r.fecha,'2026-12-07');
  assert.equal(r.cliente.razonSocial,'SII PALLETS');
  assert.equal(r.cliente.domicilio,'PQUE. IND. CLUSTER ARTIGAS 325');
  assert.equal(r.condicionVenta,'Cuenta Corriente');
  assert.equal(r.items.length,1);
  assert.equal(r.items[0].cantidad,770);
  assert.equal(r.items[0].descripcion,'C - PALLETS DESCARTABLES');
  assert.equal(r.origen,'CONCORDIA');
  assert.equal(r.destino,'GUALEGUAYCHÚ');
  assert.equal(r.transporte,'RIOLFO');
  assert.equal(r.chofer,'CRISNEJO SEBASTIAN');
  assert.equal(JSON.stringify(ejemplo),guardado,'Validar no modifica el formulario original.');
  assert.equal(nombreArchivoRemito(r),'SII_PALLETS_Remito_0005-00001401_Triplicado.pdf');
});

test('impresión en blanco no necesita cliente, productos ni número',()=>{
  const r=validarRemito(nuevoRemito(),{enBlanco:true});
  assert.equal(r.numero,'');
  assert.deepEqual(r.items,[]);
  assert.equal(r.cliente.razonSocial,'');
  assert.equal(nombreArchivoRemito(r,true),'SII_PALLETS_Remito_Blanco_Triplicado.pdf');
});

test('rechaza números, fechas, mercadería y cantidades inválidas',()=>{
  assert.throws(()=>validarRemito({...ejemplo,numero:'1401'}),/número de remito/);
  assert.throws(()=>validarRemito({...ejemplo,fecha:'2026-02-30'}),/fecha/);
  assert.throws(()=>validarRemito({...ejemplo,cliente:{}}),/razón social/);
  assert.throws(()=>validarRemito({...ejemplo,items:[]}),/al menos un producto/);
  assert.throws(()=>validarRemito({...ejemplo,items:[{descripcion:'Pallet',cantidad:0}]}),/cantidad válida/);
  assert.throws(()=>validarRemito({...ejemplo,items:Array.from({length:REMITO_MAX_ITEMS+1},
    ()=>({descripcion:'Pallet',cantidad:1}))}),/máximo/);
  assert.equal(lineaRemitoVacia().cantidad,'1');
});

test('remitos tiene menú escritorio/móvil y usa clientes de Cotizaciones sin nuevas escrituras',()=>{
  const pagina=readFileSync(new URL('../pages/Remitos.jsx',import.meta.url),'utf8');
  const app=readFileSync(new URL('../App.jsx',import.meta.url),'utf8');
  const menu=readFileSync(new URL('../components/ProWorkspace.jsx',import.meta.url),'utf8');
  const movil=readFileSync(new URL('../components/NavegacionMovil.jsx',import.meta.url),'utf8');
  assert.match(pagina,/collection\(db,'clientes_presupuestos_sii'\)/);
  assert.match(pagina,/REMITO_CLIENTES_CACHE_KEY/);
  assert.match(pagina,/REMITO_BORRADOR_KEY/);
  assert.match(pagina,/ejecutar\('blanco'\)/);
  assert.match(pagina,/ejecutar\('imprimir'\)/);
  assert.match(pagina,/ejecutar\('descargar'\)/);
  assert.doesNotMatch(pagina,/addDoc\(|setDoc\(|updateDoc\(|deleteDoc\(/);
  assert.match(app,/mode === 'remitos'/);
  // Tras el rediseño, los módulos comparten una única definición de
  // navegación. El remito debe figurar allí y ser consumido por PC/móvil.
  const navegacion=readFileSync(new URL('./navegacionGestion.js',import.meta.url),'utf8');
  assert.match(navegacion,/id:'remitos'/);
  assert.match(menu,/AREAS_GESTION/);
  assert.match(movil,/AREAS_GESTION/);
  assert.equal(REMITO_BORRADOR_KEY,'sii_remito_borrador_v1');
  assert.equal(REMITO_CLIENTES_CACHE_KEY,'sii_remito_clientes_v1');
});

test('membrete presenta Ingresos Brutos 20-25711554-3, coincidente con CUIT indicado',()=>{
  const generador=readFileSync(new URL('./generarPdfRemito.js',import.meta.url),'utf8');
  const emisor=readFileSync(new URL('./presupuestosSii.js',import.meta.url),'utf8');
  assert.match(emisor,/ingresosBrutos: '20-25711554-3'/);
  assert.match(generador,/Ingresos Brutos: '\+EMISOR\.ingresosBrutos/);
  assert.doesNotMatch(generador,/Ingresos Brutos: __________________/);
});

test('columna Auxiliar mide 12 mm, conserva 3 copias y controla desbordes',()=>{
  const generador=readFileSync(new URL('./generarPdfRemito.js',import.meta.url),'utf8');
  assert.match(generador,/const xs=\[8,20,148,160,202\]/);
  assert.match(generador,/getTextWidth\(auxiliar\)/);
  assert.match(generador,/xs\[3\]-xs\[2\]-1\.2/);
  assert.match(generador,/const parts=row\?textoLineas\(pdf,descripcion,123,2\)/);
  assert.match(generador,/REMITO_COPIAS\.forEach/);
});

test('no imprime origen ni destino vacíos y todas las notas figuran en negrita',()=>{
  const generador=readFileSync(new URL('./generarPdfRemito.js',import.meta.url),'utf8');
  assert.match(generador,/origen\?'ORIGEN: '\+origen:''/);
  assert.match(generador,/destino\?'DESTINO: '\+destino:''/);
  assert.match(generador,/const lines1=par1\?pdf\.splitTextToSize\(par1,185\):\[\]/);
  assert.match(generador,/notaLines\.forEach\(\(line,i\)=>t\(pdf,line,11,273\+i\*3\.85,7\.3,\{bold:true\}\)\)/);
  assert.match(generador,/else t\(pdf,'NOTAS:',11,273,7\.1,\{bold:true\}\)/);
});
