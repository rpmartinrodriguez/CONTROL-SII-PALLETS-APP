// Matching comercial usado tanto en el historial como en el buscador de clientes.
export const normalizarBusqueda = texto => String(texto || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-AR').replace(/\s+/g, ' ').trim();

export const coincideCliente = (cliente, filtro) => {
  const q = normalizarBusqueda(filtro);
  if (!q) return false;
  return [cliente.razonSocial, cliente.cuit, cliente.telefono].some(v => normalizarBusqueda(v).includes(q));
};

export function historialPreciosCliente(historial, clienteId, producto, clienteNombre = '', excluirNumero = '') {
  if (!producto || !(producto.codigo || producto.descripcion) || !(clienteId || clienteNombre)) return [];
  const codigo = normalizarBusqueda(producto.codigo);
  const descripcion = normalizarBusqueda(producto.descripcion);
  const nombre = normalizarBusqueda(clienteNombre);
  const candidatos = [];
  for (const presupuesto of historial || []) {
    if(excluirNumero&&presupuesto.numero===excluirNumero)continue;
    const mismoCliente = clienteId
      ? presupuesto.clienteId === clienteId
      : normalizarBusqueda(presupuesto.cliente?.razonSocial) === nombre;
    if (!mismoCliente) continue;
    for (const item of presupuesto.items || []) {
      const codigoItem = normalizarBusqueda(item.codigo);
      const descripcionItem = normalizarBusqueda(item.descripcion);
      // Código identificado primero; cuando falta se usa la descripción exacta.
      const coincide = codigo && codigoItem ? codigo === codigoItem : descripcion && descripcionItem && descripcion === descripcionItem;
      if (!coincide) continue;
      if(item.precioUnitario==null||String(item.precioUnitario).trim()==='')continue;
      const precio = Number(item.precioUnitario);
      if (!Number.isFinite(precio)||precio<0) continue;
      candidatos.push({
        precioUnitario: precio,
        numero: presupuesto.numero,
        fecha: presupuesto.fecha,
        descripcion: item.descripcion,
        codigo: item.codigo,
        fechaGuardado: presupuesto.guardadoEn?.seconds || 0,
        id: presupuesto.id,
        estado: presupuesto.estadoGestion==='realizado'?'realizado':'pendiente',
        cuenta: presupuesto.cuenta||''
      });
    }
  }
  candidatos.sort((a, b) =>
    String(b.fecha || '').localeCompare(String(a.fecha || '')) ||
    b.fechaGuardado - a.fechaGuardado ||
    String(b.numero || '').localeCompare(String(a.numero || ''))
  );
  return candidatos.map((p,i)=>({...p,variacion:candidatos[i+1]?.precioUnitario>0?(p.precioUnitario/candidatos[i+1].precioUnitario-1)*100:null}));
}

export function ultimoPrecioCliente(historial,clienteId,producto,clienteNombre='',excluirNumero=''){
  return historialPreciosCliente(historial,clienteId,producto,clienteNombre,excluirNumero)[0]||null;
}
