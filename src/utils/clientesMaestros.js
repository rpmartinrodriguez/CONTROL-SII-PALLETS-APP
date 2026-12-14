export const claveAlias=n=>String(n||'').trim().toLocaleUpperCase('es-AR');
export const claveGrupo=k=>String(k||'').startsWith('cliente:')?String(k):claveAlias(k)||'SIN NOMBRE';
export const claveCobro=i=>i?._siiClienteId?'cliente:'+i._siiClienteId:claveAlias(i?.payee)||'SIN NOMBRE';
export const nombreCobro=i=>i?._siiClienteNombre||String(i?.payee||'').trim()||'SIN NOMBRE';
export function proyectarClientesCobros(items=[],clientes=[],vinculos=[]){
 const ids=new Map(clientes.map(c=>[c.id,c])),aliases=new Map(vinculos.map(v=>[v.alias,v.clienteId]));
 return items.map(i=>{
  if(!i)return i;
  const c=ids.get(i.clienteMaestroId||aliases.get(claveAlias(i.payee)));
  return c?.razonSocial?.trim()?{...i,_siiClienteId:c.id,_siiClienteNombre:c.razonSocial.trim()}:i;
 });
}
export function gruposAliasCobros(items=[],vinculos=[]){
 const aliases=new Map(vinculos.map(v=>[v.alias,v.clienteId])),grupos=new Map();
 for(const i of items){
  if(!i||i.clienteMaestroId)continue;
  const alias=claveAlias(i.payee);if(!alias)continue;
  if(!grupos.has(alias))grupos.set(alias,{alias,nombre:String(i.payee).trim(),cantidad:0,clienteId:aliases.get(alias)||'',saldo:0});
  const g=grupos.get(alias);g.cantidad++;
  if(i.status!=='paid')g.saldo+=Math.max(0,(Number(i.amount)||0)-(Number(i.paidAmount)||0));
 }
 return [...grupos.values()].sort((a,b)=>Number(!!a.clienteId)-Number(!!b.clienteId)||a.nombre.localeCompare(b.nombre,'es-AR'));
}
export function cambiarVinculo(vinculos,alias,anterior,nuevo){
 if(!alias||alias!==claveAlias(alias))throw Error('Nombre de origen inválido.');
 const existentes=vinculos.filter(v=>v.alias===alias);
 if(existentes.length>1||(existentes[0]?.clienteId||'')!==anterior)throw Error('El vínculo cambió en otra sesión. Revisalo y volvé a confirmar.');
 const resto=vinculos.filter(v=>v.alias!==alias);
 return nuevo?[...resto,{alias,clienteId:nuevo}]:resto;
}

// Altas: solo la identidad de la base central. Ediciones: jamás reescribir
// el nombre histórico ni convertir un alias en vínculo explícito por accidente.
export function identidadFormularioCobro({clienteId='',clienteInicialId='',edicion=false,clientes=[],listo=false}={}){
 if(edicion&&clienteId===clienteInicialId)return {};
 if(!listo)throw Error('Esperá a que se confirme la base central de clientes.');
 const cliente=clientes.find(c=>c.id===clienteId);
 if(!cliente?.razonSocial?.trim())throw Error('Seleccioná un cliente válido de la base central.');
 return edicion?{clienteMaestroId:cliente.id}:{clienteMaestroId:cliente.id,payee:cliente.razonSocial.trim()};
}
