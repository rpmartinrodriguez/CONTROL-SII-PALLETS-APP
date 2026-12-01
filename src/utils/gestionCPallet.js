// CPallet · Núcleo de gestión: solo cálculos puros sobre movimientos existentes.
// No migra colecciones ni escribe documentos; separa datos registrados de
// comprobantes fiscalmente autorizados por ARCA.
const centavos = v => Math.round((Number(v)||0)*100);
const normalizar = v => String(v||'').trim().replace(/\s+/g,' ');
export const pesosGestion = value => new Intl.NumberFormat('es-AR',{
  style:'currency',currency:'ARS',minimumFractionDigits:2,maximumFractionDigits:2
}).format(Number(value)||0);
export const hoyGestion = (instant=new Date())=>{
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Argentina/Buenos_Aires',
    year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(instant);
  const p=x=>parts.find(v=>v.type===x)?.value;
  return p('year')+'-'+p('month')+'-'+p('day');
};
const diaUTC=v=>{
  const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if(!m)return null;
  const [y,mo,d]=m.slice(1).map(Number);
  const timestamp=Date.UTC(y,mo-1,d);
  const date=new Date(timestamp);
  return date.getUTCFullYear()===y&&date.getUTCMonth()===mo-1&&date.getUTCDate()===d?timestamp:null;
};
export const atrasoGestion=(vence,hoy=hoyGestion())=>{
  const start=diaUTC(vence),end=diaUTC(hoy);
  return start===null||end===null?null:Math.round((end-start)/86400000);
};
const saldoDe=item=>{
  const facturado=Math.max(0,centavos(item.amount));
  const cobrado=Math.max(0,centavos(item.paidAmount));
  return item.status==='paid'?0:Math.max(0,facturado-cobrado);
};
export function cuentasCorrientesGestion(items=[],hoy=hoyGestion()){
  const cuentas=new Map();
  for(const item of items){
    if(!item)continue;
    const nombre=normalizar(item.payee)||'Sin cliente';
    const key=nombre.toLocaleUpperCase('es-AR');
    if(!cuentas.has(key))cuentas.set(key,{
      id:key,cliente:nombre,comprobantes:[],facturadoCentavos:0,
      cobradoCentavos:0,saldoCentavos:0,vencidoCentavos:0,
      proximosCentavos:0,vencidos:0,pendientes:0,
      antiguedadCentavos:{corriente:0,de1a7:0,de8a30:0,mas30:0,sinFecha:0}
    });
    const cuenta=cuentas.get(key);
    const bruto=Math.max(0,centavos(item.amount));
    const saldo=saldoDe(item);
    const cobrado=Math.max(0,Math.min(bruto,centavos(item.paidAmount)));
    const dias=atrasoGestion(item.dueDate,hoy);
    cuenta.facturadoCentavos+=bruto;
    cuenta.cobradoCentavos+=item.status==='paid'?bruto:cobrado;
    cuenta.saldoCentavos+=saldo;
    if(saldo>0){
      cuenta.pendientes++;
      if(dias!==null&&dias>0){
        cuenta.vencidos++;cuenta.vencidoCentavos+=saldo;
        if(dias<=7)cuenta.antiguedadCentavos.de1a7+=saldo;
        else if(dias<=30)cuenta.antiguedadCentavos.de8a30+=saldo;
        else cuenta.antiguedadCentavos.mas30+=saldo;
      }else if(dias===null)cuenta.antiguedadCentavos.sinFecha+=saldo;
      else{
        cuenta.antiguedadCentavos.corriente+=saldo;
        if(dias>=-7)cuenta.proximosCentavos+=saldo;
      }
    }
    cuenta.comprobantes.push({
      id:String(item.id||''),numero:String(item.number||'S/N'),
      fecha:String(item.issueDate||''),vencimiento:String(item.dueDate||''),
      tipo:String(item.subtype||''),status:String(item.status||'pending'),
      facturadoCentavos:bruto,cobradoCentavos:item.status==='paid'?bruto:cobrado,
      saldoCentavos:saldo,diasAtraso:dias,
      cobros:Array.isArray(item.paymentHistory)?item.paymentHistory.map(p=>({...p})):[]
    });
  }
  const clientes=[...cuentas.values()].sort((a,b)=>b.saldoCentavos-a.saldoCentavos||
    a.cliente.localeCompare(b.cliente,'es-AR'));
  for(const c of clientes)c.comprobantes.sort((a,b)=>
    (a.vencimiento||'9999').localeCompare(b.vencimiento||'9999')||
    a.numero.localeCompare(b.numero,'es-AR',{numeric:true}));
  const sumar=key=>clientes.reduce((t,c)=>t+c[key],0);
  return {clientes,totales:{
    clientes:clientes.length,conSaldo:clientes.filter(c=>c.saldoCentavos>0).length,
    registradosCentavos:sumar('facturadoCentavos'),
    cobradosCentavos:sumar('cobradoCentavos'),
    saldosCentavos:sumar('saldoCentavos'),
    vencidosCentavos:sumar('vencidoCentavos'),
    proximosCentavos:sumar('proximosCentavos'),
    comprobantes:clientes.reduce((t,c)=>t+c.comprobantes.length,0)
  }};
}

// Se valida como borrador; esta función NO autoriza facturas ni determina
// el régimen fiscal efectivo. El importe de los ítems es NETO, sin IVA.
export function revisarBorradorFactura(borrador){
  const errores=[];
  const cuit=String(borrador?.cuitReceptor||'').replace(/\D/g,'');
  const punto=Number(borrador?.puntoVenta);
  const fecha=String(borrador?.fecha||'');
  const tipo=String(borrador?.tipo||'');
  const condicion=String(borrador?.condicionIVA||'').trim();
  if(!String(borrador?.cliente||'').trim())errores.push('Ingresá la razón social del cliente.');
  if(cuit.length!==11)errores.push('Para esta etapa, ingresá un CUIT válido de 11 dígitos.');
  if(!['A','B'].includes(tipo))errores.push('Elegí un tipo de comprobante A o B.');
  if(!condicion||condicion.toLowerCase()==='no especificado')errores.push('Indicá la condición frente al IVA del receptor.');
  if(!Number.isInteger(punto)||punto<1||punto>99999)errores.push('Indicá un punto de venta habilitado para web services.');
  if(diaUTC(fecha)===null)errores.push('Ingresá una fecha válida.');
  const items=Array.isArray(borrador?.items)?borrador.items:[];
  if(!items.length)errores.push('Cargá al menos un renglón.');
  if(items.length>100)errores.push('El borrador admite hasta 100 renglones.');
  let netoCentavos=0;
  items.forEach((item,i)=>{
    const qty=Number(item.cantidad),precio=Number(item.precioNeto);
    if(!normalizar(item.descripcion)||!Number.isFinite(qty)||qty<=0||qty>1000000||
      !Number.isFinite(precio)||precio<0||precio>1e11){
      errores.push('Revisá descripción, cantidad y precio neto del renglón '+(i+1)+'.');
    }else netoCentavos+=Math.round(qty*centavos(precio));
  });
  return {valido:errores.length===0,errores,netoCentavos,
    ivaEstimadoCentavos:Math.round(netoCentavos*.21),
    totalEstimadoCentavos:netoCentavos+Math.round(netoCentavos*.21),
    advertencia:'Estimación preliminar al 21%. La alícuota y los campos exigidos por ARCA deberán validarse antes de emitir; no se asigna CAE ni número fiscal.'};
}

// Solo copia datos comerciales a un borrador. La cuenta comercial de la
// cotización (con/sin IVA) NO determina el tipo de factura autorizado por ARCA.
const decimal = value=>{
  const text=String(value??'').trim().replace(/\s|\$/g,'');
  const parsed=Number(text.includes(',')?text.replace(/\./g,'').replace(',','.'):text);
  return Number.isFinite(parsed)&&parsed>=0?parsed:0;
};
export function crearBorradorDesdeCotizacion(cotizacion,base={}){
  if(!cotizacion?.numero||!Array.isArray(cotizacion.items)||!cotizacion.items.length)
    throw Error('La cotización no tiene ítems válidos para preparar una factura.');
  return {
    ...base,
    cliente:String(cotizacion.cliente?.razonSocial||''),
    cuitReceptor:String(cotizacion.cliente?.cuit||'').replace(/\D/g,''),
    condicionIVA:String(cotizacion.cliente?.condicionIVA||''),
    referenciaCotizacion:String(cotizacion.numero),
    notaOC:String(cotizacion.notaGestion||''),
    items:cotizacion.items.map(i=>({
      descripcion:String(i.descripcion||''),cantidad:String(i.cantidad||1),
      precioNeto:String(decimal(i.precioUnitario))
    }))
  };
}
