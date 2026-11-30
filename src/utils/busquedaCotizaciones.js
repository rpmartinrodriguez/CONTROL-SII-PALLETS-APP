// Búsqueda local sobre el historial ya descargado de Firestore.
// No crea consultas adicionales ni depende de que esté abierto un grupo.
const normalizar = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function buscarCotizaciones(historial=[],texto=''){
  const q=normalizar(texto);
  if(!q)return historial;
  const limpio=q.replace(/[^a-z0-9]/g,'');
  return historial.filter(p=>{
    const numero=normalizar(p.numero||p.id);
    const numeroCompacto=numero.replace(/[^a-z0-9]/g,'');
    const datos=[
      numero,p.id,p.cliente?.razonSocial,p.cliente?.cuit,
      p.nota,p.notaGestion,
      ...(Array.isArray(p.items)?p.items.map(i=>i.descripcion):[])
    ].map(normalizar).join(' ');
    return datos.includes(q)||Boolean(limpio&&numeroCompacto.includes(limpio));
  });
}
