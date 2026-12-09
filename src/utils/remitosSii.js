import { EMISOR,fechaHoyLocal } from './presupuestosSii.js';

export { EMISOR };
export const REMITO_COPIAS=Object.freeze(['ORIGINAL','DUPLICADO','TRIPLICADO']);
export const REMITO_MAX_ITEMS=14;
export const REMITO_BORRADOR_KEY='sii_remito_borrador_v1';
export const REMITO_CLIENTES_CACHE_KEY='sii_remito_clientes_v1';

export function lineaRemitoVacia(){
  return {codigo:'',descripcion:'',auxiliar:'',cantidad:'1'};
}
export function nuevoRemito(){
  return {
    numero:'',fecha:fechaHoyLocal(),
    clienteId:'',cliente:{razonSocial:'',cuit:'',domicilio:'',condicionIVA:''},
    condicionVenta:'Cuenta Corriente',vendedor:'',
    items:[lineaRemitoVacia()],
    origen:'',destino:'',transporte:'',chofer:'',nota:''
  };
}
const trim=v=>String(v??'').replace(/\s+/g,' ').trim();
const numeroNatural=v=>{
  if(typeof v==='number')return v;
  const s=trim(v);
  if(!s)return NaN;
  return Number(s.includes(',')?s.replace(/\./g,'').replace(',','.'):s);
};
const fechaValida=iso=>{
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m)return false;
  const [y,mo,d]=m.slice(1).map(Number);
  const f=new Date(Date.UTC(y,mo-1,d));
  return f.getUTCFullYear()===y&&f.getUTCMonth()===mo-1&&f.getUTCDate()===d;
};
export function validarRemito(input,{enBlanco=false}={}){
  const remito={...nuevoRemito(),...(input||{}),
    cliente:{...nuevoRemito().cliente,...(input?.cliente||{})}};
  if(!enBlanco){
    if(!/^\d{4}-\d{8}$/.test(trim(remito.numero)))
      throw Error('Ingresá el número de remito con formato 0005-00001401. Es una numeración que debés controlar.');
    if(!fechaValida(remito.fecha))throw Error('Ingresá una fecha de emisión válida.');
    if(!trim(remito.cliente.razonSocial))throw Error('Seleccioná un cliente o completá su razón social.');
  }
  const origenItems=Array.isArray(remito.items)?remito.items:[];
  if(!enBlanco&&origenItems.length>REMITO_MAX_ITEMS)
    throw Error('Para mantener cada remito en tres hojas, el máximo es de '+REMITO_MAX_ITEMS+' renglones.');
  const items=origenItems.filter(i=>!enBlanco&&(trim(i?.descripcion)||trim(i?.codigo)||trim(i?.auxiliar))).map((item,i)=>{
    const cantidad=numeroNatural(item.cantidad);
    if(!trim(item.descripcion))throw Error('Completá la descripción del producto '+(i+1)+'.');
    if(trim(item.descripcion).length>170)throw Error('La descripción del producto '+(i+1)+' es demasiado larga.');
    if(!Number.isFinite(cantidad)||cantidad<=0||cantidad>100000000)
      throw Error('Ingresá una cantidad válida para el producto '+(i+1)+'.');
    return {
      codigo:trim(item.codigo).slice(0,14)||String(i+1).padStart(4,'0'),
      descripcion:trim(item.descripcion),
      auxiliar:trim(item.auxiliar).slice(0,25),
      cantidad
    };
  });
  if(!enBlanco&&!items.length)throw Error('Agregá al menos un producto al remito.');
  if(!enBlanco&&trim(remito.nota).length>650)throw Error('Las notas admiten hasta 650 caracteres.');
  return {
    numero:enBlanco?'':trim(remito.numero),
    fecha:enBlanco?'':remito.fecha,
    cliente:enBlanco?{razonSocial:'',cuit:'',domicilio:'',condicionIVA:''}:{
      razonSocial:trim(remito.cliente.razonSocial),
      cuit:trim(remito.cliente.cuit),
      domicilio:trim(remito.cliente.domicilio),
      condicionIVA:trim(remito.cliente.condicionIVA)
    },
    condicionVenta:enBlanco?'':trim(remito.condicionVenta),
    vendedor:enBlanco?'':trim(remito.vendedor),
    items,
    origen:enBlanco?'':trim(remito.origen),
    destino:enBlanco?'':trim(remito.destino),
    transporte:enBlanco?'':trim(remito.transporte),
    chofer:enBlanco?'':trim(remito.chofer),
    nota:enBlanco?'':trim(remito.nota)
  };
}
export function nombreArchivoRemito(remito,enBlanco=false){
  if(enBlanco)return 'SII_PALLETS_Remito_Blanco_Triplicado.pdf';
  return 'SII_PALLETS_Remito_'+String(remito.numero||'').replace(/[^\d-]/g,'')+'_Triplicado.pdf';
}
