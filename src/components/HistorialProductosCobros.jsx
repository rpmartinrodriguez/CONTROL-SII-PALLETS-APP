import React,{useMemo,useState} from 'react';
import {buscarProductosFacturados,basesPrecioComprobante} from '../utils/productosComprobantes';
import {formatMoney} from '../utils/helpers';

const dateAR=iso=>{
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?m[3]+'/'+m[2]+'/'+m[1]:'Sin fecha';
};
const baseLabel=Object.fromEntries(basesPrecioComprobante.map(b=>[b.value,b.label]));
export default function HistorialProductosCobros({comprobantes=[]}){
  const [busqueda,setBusqueda]=useState('');
  const list=useMemo(()=>buscarProductosFacturados(comprobantes,busqueda),[comprobantes,busqueda]);
  const conDetalle=useMemo(()=>comprobantes.filter(i=>Array.isArray(i.productos)&&i.productos.length>0).length,[comprobantes]);
  return <section className="mb-4 bg-white border border-blue-200 rounded-2xl shadow-sm p-4 sm:p-5 space-y-3"
    aria-label="Buscar facturas por producto">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <div>
        <h3 className="font-black text-base text-slate-900">Historial comercial de productos</h3>
        <p className="text-xs text-slate-600 mt-1">Buscá un pallet, cliente o número de factura para consultar precios anteriores.</p>
      </div>
      <span className="text-[11px] rounded-full px-3 py-1 bg-blue-50 text-blue-800 font-bold">
        {conDetalle} facturas con productos cargados
      </span>
    </div>
    <label className="block">
      <span className="sr-only">Buscar factura por producto, cliente o número</span>
      <input type="search" value={busqueda} onChange={e=>setBusqueda(e.target.value)}
        className="w-full rounded-xl bg-slate-50 border border-slate-300 p-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-300"
        placeholder="Ej.: pallets nuevos, Manuchar, 0002-00000110…"/>
    </label>
    {busqueda.trim().length<2?
      <p className="text-xs text-slate-500">Escribí al menos dos caracteres. La consulta se hace sobre las facturas ya cargadas: sin consultas adicionales a Firebase.</p>:
      <div role="status" className="space-y-3">
        <p className="text-xs text-slate-600">
          {list.length} antecedente(s) encontrados. Solo se incluyen facturas con productos asociados.
        </p>
        {!list.length?<p className="text-sm rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-3">
          No hay facturas con ese producto registrado. Los comprobantes antiguos pueden completarse desde «Editar».
        </p>:
        <div className="max-h-[450px] overflow-auto border border-slate-200 rounded-xl">
          <table className="w-full min-w-[690px] text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 text-slate-700">
              <tr><th className="text-left p-3">Producto</th><th className="text-left p-3">Cliente</th>
                <th className="text-left p-3">Factura / fecha</th><th className="text-right p-3">Cantidad</th>
                <th className="text-right p-3">Precio por unidad</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">{list.map((p,i)=><tr key={p.id+':'+i} className="hover:bg-blue-50/50">
              <td className="p-3 font-bold text-slate-900">{p.descripcion}</td>
              <td className="p-3 text-slate-800">{p.cliente}</td>
              <td className="p-3"><strong className="text-slate-900">{p.factura}</strong>
                <span className="block text-slate-500 mt-1">{dateAR(p.fecha)}</span></td>
              <td className="p-3 text-right tabular-nums">{p.cantidad??'—'}</td>
              <td className="p-3 text-right">
                <strong className="text-blue-900 tabular-nums">{p.precioUnitario!==null?formatMoney(p.precioUnitario):'No registrado'}</strong>
                {p.precioUnitario!==null&&<span className="block text-[10px] text-slate-500 mt-1">{baseLabel[p.basePrecio]||'No especificado'}</span>}
              </td>
            </tr>)}</tbody>
          </table>
        </div>}
      </div>}
    <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-2">
      Consulta interna de precios históricos facturados. No implica que ese precio deba aplicarse hoy ni confirma la emisión fiscal ARCA.
    </p>
  </section>;
}
