// Gestión de cobros de facturas. Funciones puras: permiten probar cambios
// sin modificar la factura hasta que finalice la transacción Firestore.
export const MEDIOS_COBRO = Object.freeze([
  {id:'transfer',nombre:'Transferencia'},
  {id:'cheque',nombre:'Cheque'},
  {id:'echeq',nombre:'E-Cheq'},
  {id:'cash',nombre:'Efectivo'},
  {id:'retenciones',nombre:'Retenciones'}
]);

const PREFIJO_MANUAL='manual:';
export const limpiarNombreMedio = nombre=>String(nombre||'').trim().replace(/\s+/g,' ');
const claveMedio=nombre=>limpiarNombreMedio(nombre).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-AR');
export const esMedioManual=id=>typeof id==='string'&&id.startsWith(PREFIJO_MANUAL)&&
  id.slice(PREFIJO_MANUAL.length).length>0&&id.slice(PREFIJO_MANUAL.length).length<=60&&
  limpiarNombreMedio(id.slice(PREFIJO_MANUAL.length))===id.slice(PREFIJO_MANUAL.length)&&
  !/[\x00-\x1f\x7f]/.test(id);
export const nombreMedioCobro = id =>
  MEDIOS_COBRO.find(m=>m.id===id)?.nombre || (esMedioManual(id)?id.slice(PREFIJO_MANUAL.length):String(id||'Sin medio'));
export const esMedioCobroValido=id=>MEDIOS_COBRO.some(m=>m.id===id)||esMedioManual(id);
export function mediosDisponibles(manuales=[]){
 const mapa=new Map(MEDIOS_COBRO.map(m=>[claveMedio(m.nombre),m]));
 for(const id of manuales){
  if(!esMedioManual(id))continue;
  const nombre=nombreMedioCobro(id),clave=claveMedio(nombre);
  if(!mapa.has(clave))mapa.set(clave,{id,nombre});
 }
 return [...mapa.values()];
}
export function agregarMedioManual(manuales,nombre){
 const limpio=limpiarNombreMedio(nombre);
 if(!limpio||limpio.length>60||/[\x00-\x1f\x7f]/.test(limpio))throw Error('Ingresá un nombre válido de hasta 60 caracteres.');
 const existente=mediosDisponibles(manuales).find(m=>claveMedio(m.nombre)===claveMedio(limpio));
 if(existente)return {id:existente.id,manuales,cambio:false};
 if(manuales.length>=200)throw Error('Se alcanzó el límite de medios personalizados.');
 const id=PREFIJO_MANUAL+limpio;
 return {id,manuales:[...manuales,id],cambio:true};
}

export function anularCobrosDeFactura(factura,usuario='',fecha=new Date().toISOString()){
  if(!factura || factura.status!=='paid'){
    throw Error('La factura no está cancelada. Solo se pueden anular cobros de facturas saldadas.');
  }
  const pagos=Array.isArray(factura.paymentHistory)?factura.paymentHistory:[];
  const abonado=Number(factura.paidAmount)||Number(factura.amount)||0;
  if(abonado<=0)throw Error('La factura no tiene importe cobrado para anular.');
  const anteriores=Array.isArray(factura.historialAnulacionesCobro)?factura.historialAnulacionesCobro:[];
  return {
    paidAmount:0,
    status:'pending',
    paymentHistory:[],
    paymentDetails:null,
    historialAnulacionesCobro:[...anteriores,{
      fecha,usuario,importeAnulado:abonado,pagos:pagos.map(p=>({...p}))
    }],
    cobrosActualizadosEn:fecha
  };
}

export function corregirMedioCobro(factura,indice,anterior,nuevo,usuario='',fecha=new Date().toISOString()){
  if(!factura)throw Error('No se encontró la factura.');
  const pagos=Array.isArray(factura.paymentHistory)?factura.paymentHistory:[];
  if(!Number.isSafeInteger(indice)||indice<0||indice>=pagos.length){
    throw Error('El cobro ya no existe. Actualizá el historial.');
  }
  const registrado=pagos[indice];
  if(registrado.date!==anterior.date || Number(registrado.amount)!==Number(anterior.amount) ||
    registrado.method!==anterior.method || String(registrado.proof||'')!==String(anterior.proof||'')){
    throw Error('Este cobro cambió desde otro equipo. Volvé a abrir el historial.');
  }
  if(!esMedioCobroValido(nuevo.method)&&nuevo.method!==registrado.method)throw Error('Seleccioná un medio de cobro válido.');
  const proof=String(nuevo.proof||'').trim().slice(0,180);
  const updated={...registrado,method:nuevo.method,proof};
  const historial=pagos.map((p,i)=>i===indice?updated:p);
  const cambios=Array.isArray(factura.historialCorreccionesCobro)?factura.historialCorreccionesCobro:[];
  const last=historial[historial.length-1];
  return {
    paymentHistory:historial,
    paymentDetails:last||null,
    historialCorreccionesCobro:[...cambios,{
      fecha,usuario,indice,fechaCobro:registrado.date,importe:registrado.amount,
      antes:{method:registrado.method,proof:registrado.proof||''},
      despues:{method:updated.method,proof:updated.proof}
    }],
    cobrosActualizadosEn:fecha
  };
}
