import test from 'node:test';
import assert from 'node:assert/strict';
import {proyectarClientesCobros,cambiarVinculo,claveCobro,gruposAliasCobros} from './clientesMaestros.js';
import {crearFichaClienteCobros,filtrarClientesCobros} from './fichaCobranzas.js';
import {resumirSaldosCuentasCorrientes} from './saldosCuentasCorrientes.js';
test('aliases confirmados agrupan sin modificar movimientos ni saldo general',()=>{
 const items=[{id:'a',payee:'ABC',amount:100,paidAmount:10,status:'partial'},{id:'b',payee:'ABC SA',amount:200,status:'pending'},{id:'c',payee:'ABC SA',clienteMaestroId:'b',amount:400,status:'paid'},{id:'d',payee:'ABC SRL',amount:50,status:'pending'}];
 const clientes=[{id:'a',razonSocial:'ABC Oficial'},{id:'b',razonSocial:'Otra sociedad'}],antes=JSON.stringify(items);
 const links=[{alias:'ABC',clienteId:'a'},{alias:'ABC SA',clienteId:'a'}],vista=proyectarClientesCobros(items,clientes,links);
 assert.deepEqual(vista.map(claveCobro),['cliente:a','cliente:a','cliente:b','ABC SRL']);
 assert.equal(crearFichaClienteCobros(vista,'cliente:a').saldoCentavos,29000);
 assert.equal(resumirSaldosCuentasCorrientes(items).totalSaldoCentavos,resumirSaldosCuentasCorrientes(vista).totalSaldoCentavos);
 assert.equal(filtrarClientesCobros([{key:'cliente:a'}],vista,'conSaldo').length,1);
 assert.equal(JSON.stringify(items),antes);
 assert.equal(gruposAliasCobros(vista,links).reduce((n,g)=>n+g.cantidad,0),3);
 assert.deepEqual(proyectarClientesCobros(items,clientes,[]).map(claveCobro),['ABC','ABC SA','cliente:b','ABC SRL']);
});
test('desvincular es reversible y no sobrescribe una edición simultánea',()=>{
 const links=cambiarVinculo([],'ABC','','a');
 assert.throws(()=>cambiarVinculo(links,'ABC','','b'),/otra sesión/);
 assert.deepEqual(cambiarVinculo(links,'ABC','a',''),[]);
 assert.deepEqual(links,[{alias:'ABC',clienteId:'a'}]);
});
