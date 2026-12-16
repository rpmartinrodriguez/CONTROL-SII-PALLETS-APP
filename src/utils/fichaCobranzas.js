import {diasDeAtraso,hoyArgentinaISO} from './saldosCuentasCorrientes.js';
import {nombreMedioCobro} from './gestionarCobros.js';
import {claveCobro,nombreCobro,claveGrupo} from './clientesMaestros.js';

// Solo lectura. No sustituye el libro contable ni el motor de cobranza.
const centavos=n=>Math.round((Number(n)||0)*100);
export const claveClienteCobros=nombre=>String(nombre||'').trim().toLocaleUpperCase('es-AR')||'SIN NOMBRE';
const fechaString=v=>typeof v==='string'?v:'';
const movimientosCobro=item=>{
  const history=Array.isArray(item.paymentHistory)&&item.paymentHistory.length?
    item.paymentHistory:item.paymentDetails&&typeof item.paymentDetails==='object'?[item.paymentDetails]:[];
  return history.filter(x=>x&&typeof x==='object').map(p=>({
    fecha:fechaString(p.date),
    metodo:nombreMedioCobro(String(p.method||'')),
    importeCentavos:centavos(p.amount),
    comprobante:String(p.proof||'').trim()
  }));
};
const auditoriaCobros=item=>({
  anulaciones:(Array.isArray(item.historialAnulacionesCobro)?item.historialAnulacionesCobro:[])
    .filter(Boolean).map(r=>({
      fecha:fechaString(r.fecha),importeCentavos:centavos(r.importeAnulado),
      pagos:Array.isArray(r.pagos)?r.pagos.length:0
    })),
  correcciones:(Array.isArray(item.historialCorreccionesCobro)?item.historialCorreccionesCobro:[])
    .filter(Boolean).map(r=>({
      fecha:fechaString(r.fecha),
      medioAnterior:nombreMedioCobro(r.antes?.method||''),
      medioNuevo:nombreMedioCobro(r.despues?.method||''),
      importeCentavos:centavos(r.importe),
      importeAnteriorCentavos:centavos(r.antes?.amount??r.importe),
      importeNuevoCentavos:centavos(r.despues?.amount??r.importe)
    }))
});
export function crearFichaClienteCobros(comprobantes=[],clave='',hoy=hoyArgentinaISO()){
  const key=claveGrupo(clave);
  const items=comprobantes.filter(i=>i&&claveCobro(i)===key);
  if(!items.length)return null;
  const resumen={
    key,nombre:nombreCobro(items[0]),
    totalCentavos:0,cobradoRegistradoCentavos:0,saldoCentavos:0,vencidoCentavos:0,
    pendientes:0,parciales:0,pagadas:0,vencidas:0,porVencer:0,sinFecha:0,
    documentos:[]
  };
  for(const item of items){
    const original=centavos(item.amount);
    const cobrado=centavos(item.paidAmount);
    const saldo=item.status==='paid'?0:Math.max(0,original-cobrado);
    const atraso=diasDeAtraso(item.dueDate,hoy);
    const saldado=item.status==='paid'||(original>0&&saldo===0);
    const parcial=!saldado&&cobrado>0;
    const estado=saldado?'pagada':parcial?'parcial':atraso===null?'sinFecha':atraso>0?'vencida':atraso===0?'hoy':'pendiente';
    if(saldado)resumen.pagadas++;
    else {
      resumen.pendientes++;
      if(parcial)resumen.parciales++;
      if(atraso===null)resumen.sinFecha++;
      else if(atraso>0){resumen.vencidas++;resumen.vencidoCentavos+=saldo;}
      else if(atraso>=-7)resumen.porVencer++;
    }
    resumen.totalCentavos+=original;
    resumen.cobradoRegistradoCentavos+=cobrado;
    resumen.saldoCentavos+=saldo;
    resumen.documentos.push({
      id:String(item.id||item.number||''),numero:String(item.number||'S/N'),
      emision:fechaString(item.issueDate),vencimiento:fechaString(item.dueDate),
      originalCentavos:original,cobradoCentavos:cobrado,saldoCentavos:saldo,
      atraso,estado,saldado,parcial,detalle:movimientosCobro(item),auditoria:auditoriaCobros(item),item
    });
  }
  const prioridad=d=>d.saldado?4:d.atraso===null?3:d.atraso>0?0:d.parcial?1:2;
  resumen.documentos.sort((a,b)=>prioridad(a)-prioridad(b)||
    (a.atraso!==null&&b.atraso!==null?b.atraso-a.atraso:0)||
    a.numero.localeCompare(b.numero,'es-AR',{numeric:true}));
  return resumen;
}

export const VISTAS_COBRANZAS=[
  {id:'todas',nombre:'Todos los clientes'},
  {id:'conSaldo',nombre:'Con deuda'},
  {id:'vencidas',nombre:'Con vencimientos'},
  {id:'parciales',nombre:'Con pagos parciales'},
  {id:'saldadas',nombre:'Sin deuda'}
];
export const VISTA_COBRANZAS_KEY='sii_cobranzas_vista_360_v1';
export function filtrarClientesCobros(grupos=[],comprobantes=[],vista='todas',hoy=hoyArgentinaISO()){
  if(vista==='todas')return grupos;
  const fichas=new Map();
  for(const i of comprobantes){
    if(!i)continue;
    const k=claveCobro(i);
    if(!fichas.has(k))fichas.set(k,[]);
    fichas.get(k).push(i);
  }
  return grupos.filter(grupo=>{
    const key=claveGrupo(grupo.key);
    const items=fichas.get(key)||[];
    const f=crearFichaClienteCobros(items,key,hoy);
    if(!f)return false;
    if(vista==='conSaldo')return f.saldoCentavos>0;
    if(vista==='vencidas')return f.vencidas>0;
    if(vista==='parciales')return f.parciales>0;
    if(vista==='saldadas')return f.saldoCentavos===0;
    return true;
  });
}
