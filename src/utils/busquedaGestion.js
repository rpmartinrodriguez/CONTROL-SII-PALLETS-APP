// Búsqueda sin dependencias de React, para pruebas de regresión.
// Consulta únicamente los registros entregados por el componente.
const normalizar=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .toLocaleLowerCase('es-AR').replace(/\s+/g,' ').trim();
const compactar=v=>normalizar(v).replace(/[^a-z0-9]/g,'');
export function indexarBusquedaGestion({cobros=[],pagos=[],cotizaciones=[],clientes=[]}={}){
  return [
    ...cobros.filter(Boolean).map(c=>({
      id:'c:'+String(c.id||c.number||''),tipo:'cobro',mode:'collect',
      titulo:String(c.payee||'Cliente sin nombre'),
      subtitulo:'Cobranzas · '+String(c.number||'Sin número'),
      numero:String(c.number||''),clave:String(c.number||c.payee||''),
      buscable:[c.payee,c.number,c.id].join(' ')
    })),
    ...pagos.filter(Boolean).map(p=>({
      id:'p:'+String(p.id||p.nro||''),tipo:'pago',mode:'pay',
      titulo:String(p.nombre||p.proveedor||'Proveedor sin nombre'),
      subtitulo:'Pagos · '+String(p.nro||'Sin número'),
      numero:String(p.nro||''),clave:String(p.nro||p.nombre||p.proveedor||''),
      buscable:[p.nombre,p.proveedor,p.nro,p.id].join(' ')
    })),
    ...cotizaciones.filter(Boolean).map(c=>({
      id:'q:'+String(c.numero||c.id||''),tipo:'cotizacion',mode:'quotesPDF',
      titulo:String(c.cliente?.razonSocial||'Cotización sin cliente'),
      subtitulo:'Cotización · '+String(c.numero||'Sin número'),
      numero:String(c.numero||''),clave:String(c.numero||''),
      buscable:[c.numero,c.id,c.cliente?.razonSocial,c.cliente?.cuit,c.nota,c.notaGestion].join(' ')
    })),
    ...clientes.filter(Boolean).map(c=>({
      id:'cl:'+String(c.id||c.cuit||c.razonSocial||''),tipo:'cliente',mode:'quotesPDF',
      titulo:String(c.razonSocial||'Cliente'),
      subtitulo:'Cliente · '+String(c.cuit||'Sin CUIT'),
      numero:String(c.cuit||''),clave:String(c.razonSocial||''),
      buscable:[c.razonSocial,c.cuit,c.domicilio].join(' ')
    }))
  ];
}
export function filtrarBusquedaGestion(index,busqueda,max=25){
  const q=normalizar(busqueda);
  if(q.length<2)return [];
  const terms=q.split(' ').filter(Boolean);
  const compact=compactar(busqueda);
  return index.map(item=>{
    const all=normalizar([item.buscable,item.titulo,item.subtitulo].join(' '));
    const num=compactar(item.numero);
    const match=terms.every(t=>all.includes(t))||
      compact.length>=3&&num.includes(compact);
    if(!match)return null;
    const score=normalizar(item.numero)===q?100:
      normalizar(item.titulo)===q?85:
      num&&compact.length>=3&&num.includes(compact)?75:
      normalizar(item.titulo).startsWith(q)?60:30;
    return {...item,score};
  }).filter(Boolean).sort((a,b)=>b.score-a.score||a.titulo.localeCompare(b.titulo,'es-AR'))
    .slice(0,Math.max(1,max));
}
