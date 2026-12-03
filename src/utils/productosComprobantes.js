// Detalle comercial interno en facturas de Cobros. Nunca modifica el
// importe contable: el precio unitario solo aporta referencia histórica.
export const MAX_PRODUCTOS_COMPROBANTE=50;
export const basesPrecioComprobante=[
  {value:'sin_iva',label:'Sin IVA'},
  {value:'con_iva',label:'Con IVA'},
  {value:'no_indicado',label:'No especificado'}
];
export const productoComprobanteVacio=()=>({
  descripcion:'',cantidad:'1',precioUnitario:'',basePrecio:'no_indicado'
});
const texto=v=>String(v??'').replace(/\s+/g,' ').trim();
export const normalizarBusquedaProducto=v=>texto(v).normalize('NFD')
  .replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-AR');
const decimal=v=>{
  if(v===null||v===undefined||texto(v)==='')return null;
  const num=typeof v==='number'?v:Number(String(v).replace(',','.'));
  return Number.isFinite(num)?num:null;
};
export function normalizarProductosComprobante(items=[]){
  if(!Array.isArray(items))throw Error('El detalle de productos es inválido.');
  if(items.length>MAX_PRODUCTOS_COMPROBANTE)
    throw Error('El comprobante admite hasta '+MAX_PRODUCTOS_COMPROBANTE+' productos.');
  return items.reduce((out,item,index)=>{
    const descripcion=texto(item?.descripcion);
    const qty=decimal(item?.cantidad);
    const price=decimal(item?.precioUnitario);
    const precioVacio=item?.precioUnitario==null||texto(item.precioUnitario)==='';
    // Una fila completamente vacía no se guarda.
    if(!descripcion&&precioVacio&&(item?.cantidad===''||item?.cantidad==='1'||item?.cantidad===1||item?.cantidad==null))
      return out;
    if(!descripcion)throw Error('Ingresá la descripción del producto '+(index+1)+'.');
    if(descripcion.length>160)throw Error('La descripción del producto '+(index+1)+' supera 160 caracteres.');
    if(qty===null||qty<=0||qty>100000000)
      throw Error('Revisá las unidades del producto '+(index+1)+'.');
    if(!precioVacio&&(price===null||price<0||price>100000000000))
      throw Error('Revisá el precio unitario del producto '+(index+1)+'.');
    const base=['sin_iva','con_iva','no_indicado'].includes(item.basePrecio)
      ?item.basePrecio:'no_indicado';
    out.push({
      descripcion,cantidad:qty,
      precioUnitario:precioVacio?null:Math.round(price*100)/100,
      basePrecio:precioVacio?'no_indicado':base
    });
    return out;
  },[]);
}
const recordDate=item=>String(item.issueDate||item.createdAt||item.dueDate||'').slice(0,10);
export function buscarProductosFacturados(comprobantes=[],busqueda='',max=100){
  const needle=normalizarBusquedaProducto(busqueda);
  if(needle.length<2)return [];
  // Tolera plural/singular y orden de palabras: «pallets nuevos» encuentra
  // «Pallet nuevo», sin obligar a recordar una descripción idéntica.
  const tokens=v=>normalizarBusquedaProducto(v).split(/[^a-z0-9]+/)
    .filter(Boolean).map(t=>t.length>4&&t.endsWith('s')?t.slice(0,-1):t);
  const queryTokens=tokens(busqueda);
  const resultados=[];
  for(const factura of comprobantes){
    if(!factura||factura.subtype&&factura.subtype!=='invoice')continue;
    const lineas=Array.isArray(factura.productos)?factura.productos:[];
    for(const producto of lineas){
      if(!producto?.descripcion)continue;
      const palabrasRegistro=tokens([producto.descripcion,factura.payee,factura.number].join(' '));
      const normalizedNumber=String(factura.number||'').replace(/[^0-9a-z]/gi,'').toLowerCase();
      const matchWords=queryTokens.every(t=>palabrasRegistro.some(w=>w.includes(t)));
      const matchNumber=needle.replace(/[^0-9a-z]/g,'');
      if(!matchWords&&!(matchNumber.length>=3&&normalizedNumber.includes(matchNumber)))continue;
      resultados.push({
        id:String(factura.id||factura.number||''),
        factura:String(factura.number||'Sin número'),
        cliente:String(factura.payee||'Sin cliente'),
        fecha:recordDate(factura),
        descripcion:texto(producto.descripcion),
        cantidad:decimal(producto.cantidad),
        precioUnitario:decimal(producto.precioUnitario),
        basePrecio:producto.basePrecio||'no_indicado'
      });
    }
  }
  return resultados.sort((a,b)=>b.fecha.localeCompare(a.fecha)||
    a.cliente.localeCompare(b.cliente,'es-AR')||
    a.factura.localeCompare(b.factura,'es-AR',{numeric:true}))
    .slice(0,Math.max(1,max));
}
