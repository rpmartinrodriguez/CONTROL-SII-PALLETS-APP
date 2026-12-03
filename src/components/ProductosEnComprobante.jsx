import React,{useMemo} from 'react';
import {basesPrecioComprobante,MAX_PRODUCTOS_COMPROBANTE,productoComprobanteVacio} from '../utils/productosComprobantes';

// Solo metadatos comerciales del comprobante. No calcula saldos ni toca cobros.
export default function ProductosEnComprobante({productos=[],onChange,comprobantes=[]}){
  const sugeridos=useMemo(()=>{
    const nombres=new Map();
    for(const c of comprobantes){
      for(const p of Array.isArray(c.productos)?c.productos:[]){
        const nombre=String(p.descripcion||'').trim();
        if(nombre)nombres.set(nombre.toLocaleLowerCase('es-AR'),nombre);
      }
    }
    return [...nombres.values()].sort((a,b)=>a.localeCompare(b,'es-AR')).slice(0,200);
  },[comprobantes]);
  const actualizar=(index,key,value)=>onChange(productos.map((p,i)=>i===index?{...p,[key]:value}:p));
  const css='w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2.5 bg-white text-sm text-slate-900';
  return <section className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3 sm:p-4 space-y-3" aria-label="Productos incluidos en el comprobante">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h4 className="font-extrabold text-sm text-slate-900">Productos incluidos en la factura</h4>
        <p className="text-xs text-slate-600 mt-1">
          Uso interno: permite encontrar después a qué cliente se facturó cada pallet y a qué precio.
        </p>
      </div>
      <button type="button" disabled={productos.length>=MAX_PRODUCTOS_COMPROBANTE}
        onClick={()=>onChange([...productos,productoComprobanteVacio()])}
        className="rounded-xl bg-blue-800 text-white px-3 py-2 text-xs font-bold disabled:opacity-40">
        + Agregar producto
      </button>
    </div>
    {!productos.length&&<p className="text-xs text-slate-600 bg-white/70 rounded-lg p-3">
      Sin productos asociados. Podés agregar uno o varios; el total del comprobante se carga por separado y no se modifica.
    </p>}
    <datalist id="cpallet-historial-productos-sugerencias">
      {sugeridos.map((nombre,i)=><option key={i} value={nombre}/>)}
    </datalist>
    {productos.map((p,i)=><div key={i} className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
      <div className="flex items-center justify-between">
        <strong className="text-xs text-slate-700">Producto {i+1}</strong>
        <button type="button" className="text-xs font-bold text-rose-700 hover:underline"
          onClick={()=>onChange(productos.filter((_,index)=>index!==i))}>Quitar</button>
      </div>
      <label className="block text-xs font-bold text-slate-700">
        Descripción del producto *
        <input className={css+' mt-1'} list="cpallet-historial-productos-sugerencias"
          maxLength={160} placeholder="Ej.: Pallet nuevo de madera 1,00 × 1,20"
          value={p.descripcion??''} onChange={e=>actualizar(i,'descripcion',e.target.value)}/>
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <label className="block text-xs font-bold text-slate-700">Cantidad *
          <input type="number" min="0.001" step="any" className={css+' mt-1'}
            value={p.cantidad??'1'} onChange={e=>actualizar(i,'cantidad',e.target.value)}/>
        </label>
        <label className="block text-xs font-bold text-slate-700">Precio por unidad (opcional)
          <input type="number" min="0" step="0.01" className={css+' mt-1'}
            placeholder="Ej.: 6500" value={p.precioUnitario??''}
            onChange={e=>actualizar(i,'precioUnitario',e.target.value)}/>
        </label>
        <label className="block text-xs font-bold text-slate-700">Referencia IVA
          <select className={css+' mt-1'} value={p.basePrecio||'no_indicado'}
            onChange={e=>actualizar(i,'basePrecio',e.target.value)}>
            {basesPrecioComprobante.map(b=><option key={b.value} value={b.value}>{b.label}</option>)}
          </select>
        </label>
      </div>
    </div>)}
    <p className="text-[11px] text-slate-500">
      El precio unitario es optativo. No se calcula desde el total porque una factura puede contener varios productos o impuestos.
      Estos datos no afectan pagos, deudas, IVA ni stock.
    </p>
  </section>;
}
