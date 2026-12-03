// Índice global de CPallet 3.0. Solo transforma datos existentes;
// nunca modifica colecciones, emite facturas ni confirma cobros.
const limpiar=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-AR').replace(/\s+/g,' ').trim();
const num=value=>limpiar(value).replace(/[^a-z0-9]/g,'');
const resultado=(tipo,id,titulo,subtitulo,ref,keywords)=>({
  tipo,id:String(id??''),titulo:String(titulo||'Sin nombre'),
  subtitulo:String(subtitulo||''),ref:String(ref||''),keywords:String(keywords||'')
});
export function indiceGlobalCPallet({cobros=[],pagos=[],cotizaciones=[],clientes=[]}={}){
  const all=[];
  for(const i of cobros)if(i)all.push(resultado('cobro',i.id,
    i.payee||'Sin cliente', 'Cobros · '+(i.number||'Sin número'),i.number,
    [i.payee,i.number,i.id,i.proof,i.dueDate].join(' ')));
  for(const i of pagos)if(i)all.push(resultado('pago',i.id||i.nro,
    i.nombre||i.proveedor||'Sin proveedor','Pagos · '+(i.nro||'Sin número'),i.nro,
    [i.nombre,i.proveedor,i.nro,i.id,i.fechaVencimiento].join(' ')));
  for(const i of cotizaciones)if(i)all.push(resultado('cotizacion',i.numero||i.id,
    i.cliente?.razonSocial||'Cotización sin cliente',
    'Cotización · '+(i.numero||i.id||'Sin número'),i.numero||i.id,
    [i.numero,i.id,i.cliente?.razonSocial,i.cliente?.cuit,i.nota,i.notaGestion,
      ...(Array.isArray(i.items)?i.items.map(x=>x.descripcion):[])].join(' ')));
  for(const i of clientes)if(i)all.push(resultado('cliente',i.id||i.cuit||i.razonSocial,
    i.razonSocial||'Cliente','Cliente · '+(i.cuit||'Sin CUIT'),i.cuit,
    [i.razonSocial,i.cuit,i.telefono,i.email,i.domicilio].join(' ')));
  return all;
}
export function buscarGlobalCPallet(indice,texto,max=18){
  const query=limpiar(texto),compacto=num(texto);
  if(query.length<2)return [];
  const tokens=query.split(/\s+/).filter(Boolean);
  return indice.map(item=>{
    const titulo=limpiar(item.titulo),referencia=limpiar(item.ref);
    const all=limpiar([item.titulo,item.subtitulo,item.ref,item.keywords].join(' '));
    const matches=tokens.every(t=>all.includes(t));
    const byNumber=compacto.length>=3&&num(item.ref).includes(compacto);
    if(!matches&&!byNumber)return null;
    const score=referencia===query?100:titulo===query?90:referencia.includes(query)&&referencia?75:
      titulo.startsWith(query)?60:byNumber?55:30;
    return{...item,score};
  }).filter(Boolean).sort((a,b)=>b.score-a.score||
    a.titulo.localeCompare(b.titulo,'es-AR')).slice(0,Math.max(1,max));
}
