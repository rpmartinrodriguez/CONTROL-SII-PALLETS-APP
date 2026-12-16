// Archivo: src/pages/Movimientos.jsx
import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { 
    IconWallet, IconPrinter, IconDownload, IconPlus, IconCheck, IconEye, 
    IconMessage, IconPencil, IconTrash, IconChevronDown, IconUserGroup, IconChevronLeft, IconBank, IconFileText, IconCalendar 
} from '../components/Icons';
import { formatMoney, formatDate, getCategoryLabel, getCategoryColor } from '../utils/helpers';
import ResumenCuentasCobros from './ResumenCuentasCobros';
import { resumirSaldosCuentasCorrientes, htmlSaldosCuentasCorrientes } from '../utils/saldosCuentasCorrientes';
import { handleReportAction } from '../utils/helpers';
import { resumirVencimientosCliente } from '../utils/presentacionCobranzas';
import {crearFichaClienteCobros,filtrarClientesCobros,VISTAS_COBRANZAS,VISTA_COBRANZAS_KEY} from '../utils/fichaCobranzas';
import FichaCobranzas360 from '../components/FichaCobranzas360';
import VincularClientes from '../components/VincularClientes';
import {nombreMedioCobro} from '../utils/gestionarCobros';

export default function Movimientos({
    mode, theme, payTab, setPayTab, totalRealizados, balanceData, dashboardData, activeFilter, setActiveFilter,
    triggerMainReport, showAddForm, setShowAddForm, setEditingId, editingId, newItem, setNewItem, handleAdd, banks,
    getDays, markFullPayment, markPartialPayment, setHistoryModal, anularCobro, operandoCobro, avisoCobro, deleteItem, handleEdit,
    groupedView, expandedGroups, setExpandedGroups, triggerClientReport, selectedDateFilter, setSelectedDateFilter,
    newBank, setNewBank, addBank, deleteBank, collectItems = [],maestroClientes,online=true
}) {
    // Nuevo estado local para controlar qué cliente tiene su "Historial de Pagadas" abierto
    const [expandedHistory, setExpandedHistory] = useState({});
    const [abrirInformeCuentas, setAbrirInformeCuentas] = useState(0);
    const [fichaAbierta,setFichaAbierta]=useState(null);
    // Solo la preferencia visual se almacena en este navegador. No contiene
    // información financiera y no cambia filtros ni registros de Firebase.
    const [vistaClientes,setVistaClientes]=useState(()=>{
        try{
            const previa=localStorage.getItem(VISTA_COBRANZAS_KEY);
            return VISTAS_COBRANZAS.some(v=>v.id===previa)?previa:'todas';
        }catch{return 'todas';}
    });
    useEffect(()=>{
        try{localStorage.setItem(VISTA_COBRANZAS_KEY,vistaClientes);}catch{}
    },[vistaClientes]);
    const vistaAgrupada=useMemo(()=>{
        if(mode!=='collect'||groupedView?.type!=='client-grouped')return groupedView;
        return {...groupedView,data:filtrarClientesCobros(groupedView.data,collectItems,vistaClientes)};
    },[mode,groupedView,collectItems,vistaClientes]);
    const fichaActual=useMemo(()=>
        mode==='collect'&&fichaAbierta?
          crearFichaClienteCobros(collectItems,fichaAbierta):null,
        [mode,collectItems,fichaAbierta]);
    const cerrarFicha=useCallback(()=>setFichaAbierta(null),[]);
    const alternarNuevoRegistro=()=>{
        setEditingId(null);
        setNewItem({
            number:'',issueDate:new Date().toISOString().split('T')[0],dueDate:'',
            amount:'',payee:'',paidAmount:0,subtype:mode==='collect'?'invoice':'cheque',
            category:'others',status:'pending',isRecurring:false,installments:2,bank:''
        });
        setShowAddForm(!showAddForm);
    };
    const categoriasVencimiento=[
        {id:'vencidos',nombre:'Vencidos',className:'is-overdue'},
        {id:'semana',nombre:'Esta semana',className:'is-week'},
        {id:'futuro',nombre:'A futuro',className:'is-future'},
        {id:'sinFecha',nombre:'Sin fecha',className:'is-undated'}
    ];
    const imprimirSaldosGenerales = () => {
        // Usa todos los documentos de Cobros, sin limitarse a un cliente, fecha o filtro visual.
        const resumen=resumirSaldosCuentasCorrientes(collectItems);
        if(!resumen.clientes){
            window.alert('No hay saldos pendientes para imprimir.');
            return;
        }
        const fecha=new Date().toLocaleDateString('es-AR');
        handleReportAction(
            'SII PALLETS · Saldos generales de cuentas corrientes',
            htmlSaldosCuentasCorrientes(resumen,fecha),'print',
            'SII_Estado_General_Cuentas_Corrientes'
        );
    };

    const getTypeIcon = (subtype) => {
        switch(subtype) { 
            case 'transfer': return <IconBank className="w-4 h-4 text-blue-500"/>; 
            case 'cash': return <IconWallet className="w-4 h-4 text-emerald-500"/>; 
            case 'invoice': return <IconFileText className="w-4 h-4 text-indigo-500"/>;
            case 'fixed': 
            case 'salary': return <IconWallet className="w-4 h-4 text-orange-500"/>; 
            default: return <span className="font-mono text-[10px] border px-1 rounded bg-white text-gray-500">CHQ</span>; 
        }
    };

    // FUNCIÓN UNIFICADA: Dibuja la tarjeta visual de un movimiento. 
    // Al estar centralizada, evita duplicar 100 líneas de código y hace la app más ligera.
    const renderMovementCard = (item) => {
        const days = getDays(item.dueDate);
        const isPaid = item.status === 'paid';
        const isPartial = item.status === 'partial';
        let borderClass = 'border-l-4 ';
        
        if (isPaid) borderClass += 'border-emerald-500 bg-emerald-50'; 
        else if (isPartial) borderClass += 'border-yellow-400 bg-yellow-50';
        else if (days < 0) borderClass += 'border-red-500 bg-red-50';
        else if (days <= 7) borderClass += 'border-orange-400 bg-orange-50';
        else borderClass += 'border-green-400 bg-white';

        return (
            <div key={item.id} className={`p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col gap-3 ${borderClass} mb-3 bg-white`}>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center w-full">
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center flex-wrap gap-2">
                            <div className="text-gray-400">{getTypeIcon(item.subtype)}</div>
                            <h3 className={`font-extrabold text-sm sm:text-base text-slate-900 break-words whitespace-normal`}>{item.payee}</h3>
                            {isPaid && <span className="bg-emerald-200 text-emerald-800 text-[9px] px-1 rounded font-bold">PAGADO</span>}
                            {isPartial && <span className="bg-yellow-200 text-yellow-800 text-[9px] px-1 rounded font-bold">PARCIAL</span>}
                            {item.type === 'pay' && item.category !== 'others' && (
                                <span className={`text-white text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ml-1 ${getCategoryColor(item.category)}`}>
                                    {getCategoryLabel(item.category)}
                                </span>
                            )}
                            {item.type === 'pay' && item.bank && !isPaid && (
                                <span className="bg-blue-100 text-blue-700 text-[9px] px-1.5 py-0.5 rounded font-bold ml-1 flex items-center gap-1">
                                    <IconBank className="w-3 h-3"/> {item.bank}
                                </span>
                            )}
                        </div>
                        <div className="text-xs text-gray-500 flex flex-wrap gap-2 mt-1">
                            {item.number && <span className="font-mono bg-white px-1 rounded border">#{item.number}</span>}
                            <span>•</span>
                            <span className={days < 0 && !isPaid ? 'text-red-600 font-bold' : ''}>
                                {formatDate(item.dueDate)} 
                                {days < 0 && !isPaid && <span className="ml-1 bg-red-100 text-red-600 px-1 rounded">-{Math.abs(days)}d</span>}
                            </span>
                        </div>
                    </div>
                    <div className="w-full sm:w-auto flex flex-col sm:flex-row sm:justify-end sm:items-center gap-3 sm:gap-4 pl-0 sm:pl-3 border-t sm:border-t-0 pt-3 sm:pt-0 mt-2 sm:mt-0">
                        <div className="w-full sm:w-auto text-left sm:text-right min-w-0 rounded-xl bg-slate-50 sm:bg-transparent p-3 sm:p-0">
                            <p className="text-[10px] sm:hidden font-extrabold uppercase tracking-wide text-slate-500 mb-1">Importe del movimiento</p>
                            <div className="sii-amount-value font-black text-slate-900 tracking-tight tabular-nums">{formatMoney(item.amount)}</div>
                            {(isPartial || (isPaid && item.paidAmount < item.amount)) && (
                                <div className="text-[10px] text-red-500 font-bold">Resta: {formatMoney(item.amount - (item.paidAmount || 0))}</div>
                            )}
                        </div>
                        <div className="sii-movement-actions grid grid-cols-3 sm:flex gap-2 sm:justify-end w-full sm:w-auto">
                            {!isPaid && (
                                <button onClick={() => markFullPayment(item)} className="sii-pro-action-btn rounded-xl flex items-center justify-center bg-green-50 text-green-700 hover:bg-green-100" title="Marcar Pagado">
                                    <IconCheck className="w-4 h-4"/>
                                </button>
                            )}
                            {!isPaid && item.status !== 'paid' && mode !== 'expenses' && (
                                <button onClick={() => markPartialPayment(item)} className="sii-pro-action-btn rounded-xl flex items-center justify-center bg-amber-50 text-amber-700 hover:bg-amber-100" title="Pago Parcial">
                                    $
                                </button>
                            )}
                            <button onClick={() => setHistoryModal({isOpen: true, item: item})} className="sii-pro-action-btn rounded-xl flex items-center justify-center bg-violet-50 text-violet-700 hover:bg-violet-100" title="Ver Historial de Pagos">
                                <IconEye className="w-4 h-4"/>
                            </button>
                            <button 
                                onClick={() => { 
                                    const action = item.type === 'pay' ? 'PAGO' : 'COBRO';
                                    const text = `Hola *${item.payee}*, aviso sobre ${action} (Ref: ${item.number || 'S/N'}) por *${formatMoney(item.amount)}* con fecha: ${new Date(item.dueDate+'T00:00:00').toLocaleDateString('es-AR')}. Saludos, SII PALLETS.`;
                                    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                                }} 
                                className="sii-pro-action-btn rounded-xl flex items-center justify-center bg-emerald-50 text-emerald-700 hover:bg-emerald-100" title="Enviar WhatsApp"
                            >
                                <IconMessage className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleEdit(item)} className="sii-pro-action-btn rounded-xl flex items-center justify-center bg-blue-50 text-blue-700 hover:bg-blue-100" title="Editar">
                                <IconPencil className="w-4 h-4"/>
                            </button>
                            <button onClick={() => deleteItem(item)} className="sii-pro-action-btn rounded-xl flex items-center justify-center bg-rose-50 text-rose-700 hover:bg-rose-100" title="Eliminar">
                                <IconTrash className="w-4 h-4"/>
                            </button>
                        </div>
                    </div>
                </div>
                {mode === 'collect' && isPaid && <div className="flex justify-end border-t border-slate-100 pt-3">
                    <button type="button" disabled={operandoCobro} onClick={()=>anularCobro(item)}
                        className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-extrabold text-rose-800 hover:bg-rose-100 disabled:opacity-50">
                        Anular todos los cobros de esta factura
                    </button>
                </div>}
                {/* Detalle Integrado Cancelaciones Parciales */}
                {(item.status === 'partial' && item.paymentHistory && item.paymentHistory.length > 0) && (
                    <div className="mt-2 pt-2 border-t border-dashed border-gray-200 bg-gray-50/50 rounded-lg p-2">
                        <p className="text-[9px] font-bold text-gray-500 uppercase mb-1">Detalle de Cancelaciones Parciales:</p>
                        {item.paymentHistory.map((h, i) => (
                            <div key={i} className="flex justify-between items-center text-[10px] text-gray-600 py-0.5 px-1 hover:bg-gray-100 rounded">
                                <span>{new Date(h.date).toLocaleDateString('es-AR')} • Medio: {nombreMedioCobro(h.method)} {h.proof ? `(Ref: ${h.proof})` : ''}</span>
                                <span className="font-bold text-green-600">{formatMoney(h.amount)}</span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="animate-fade-in">
            {mode==='collect'&&avisoCobro&&<p role={avisoCobro.tipo==='error'?'alert':'status'}
                className={'rounded-xl border p-3 mb-4 text-sm font-semibold '+
                  (avisoCobro.tipo==='error'?'border-rose-200 bg-rose-50 text-rose-800':'border-emerald-200 bg-emerald-50 text-emerald-800')}>
                {avisoCobro.mensaje}
            </p>}
            {/* Sub-Tabs Módulo Pagos */}
            {mode === 'pay' && (
                <div className="flex bg-blue-100 p-1 rounded-xl mb-6 shadow-inner text-sm font-bold">
                    <button 
                        onClick={() => {
                            setPayTab('pendientes'); 
                            setShowAddForm(false); 
                            setEditingId(null);
                        }} 
                        className={`flex-1 py-2 rounded-lg transition-all ${payTab === 'pendientes' ? 'bg-white text-blue-800 shadow-sm' : 'text-blue-600 hover:bg-blue-50'}`}
                    >
                        Pendientes
                    </button>
                    <button 
                        onClick={() => {
                            setPayTab('realizados'); 
                            setShowAddForm(false); 
                            setEditingId(null);
                        }} 
                        className={`flex-1 py-2 rounded-lg transition-all ${payTab === 'realizados' ? 'bg-white text-blue-800 shadow-sm' : 'text-blue-600 hover:bg-blue-50'}`}
                    >
                        Realizados
                    </button>
                    <button 
                        onClick={() => {
                            setPayTab('bancos'); 
                            setShowAddForm(false); 
                            setEditingId(null);
                        }} 
                        className={`flex-1 py-2 rounded-lg transition-all ${payTab === 'bancos' ? 'bg-white text-blue-800 shadow-sm' : 'text-blue-600 hover:bg-blue-50'}`}
                    >
                        Bancos
                    </button>
                </div>
            )}

            {/* Cobranzas: todas las acciones generales juntas, siempre visibles.
                Ambos informes usan exactamente los generadores preexistentes. */}
            {mode==='collect'&&<section className="sii-cobros-acciones" aria-label="Acciones generales de Cobranzas">
                <div className="sii-cobros-acciones-title">
                    <div>
                        <p className="sii-cobros-eyebrow">Gestión de cuentas corrientes</p>
                        <h2>Cobranzas y estados de cuenta</h2>
                        <p>Informes generales y registros en un mismo lugar.</p>
                    </div>
                </div>
                <div className="sii-cobros-acciones-grid">
                    <button type="button" className="sii-cobros-accion is-listado" onClick={imprimirSaldosGenerales}
                        title="Imprimir los saldos de todos los clientes con deuda, sin aplicar filtros">
                        <span className="sii-cobros-accion-icon"><IconPrinter className="w-5 h-5"/></span>
                        <span><strong>Estado general de cuentas corrientes</strong><small>Todos los clientes y saldos</small></span>
                    </button>
                    <button type="button" className="sii-cobros-accion is-informe" onClick={()=>setAbrirInformeCuentas(v=>v+1)}
                        title="Informe de facturación Cuenta 1 y Cuenta 2 por período">
                        <span className="sii-cobros-accion-icon"><IconFileText className="w-5 h-5"/></span>
                        <span><strong>Informe de facturación · Cuentas 1 y 2</strong><small>Seleccionar fechas e imprimir</small></span>
                    </button>
                    <button type="button" className={'sii-cobros-accion is-nuevo '+(showAddForm?'is-cancelando':'')}
                        onClick={alternarNuevoRegistro} aria-expanded={showAddForm}
                        aria-controls="sii-movimiento-form">
                        <span className="sii-cobros-accion-icon"><IconPlus className="w-5 h-5"/></span>
                        <span><strong>{showAddForm?'Cancelar nuevo registro':'Nuevo registro'}</strong>
                          <small>{showAddForm?'Cerrar formulario':'Cargar comprobante o cobro'}</small></span>
                    </button>
                </div>
                {maestroClientes&&<VincularClientes items={collectItems} maestro={maestroClientes} online={online}/>}
                <ResumenCuentasCobros collectItems={collectItems}
                  ocultarBoton triggerOpen={abrirInformeCuentas}/>
            </section>}

            {/* Total Card */}
            {payTab !== 'bancos' && (
                <div className={`bg-white p-5 rounded-2xl shadow-md border-l-8 mb-6 flex items-center justify-between ${theme.border} ${mode==='collect'?'sii-cobros-total':''}`}>
                    <div>
                        <p className={`text-xs font-bold uppercase tracking-wide mb-1 ${theme.text}`}>
                            {mode === 'pay' 
                                ? (payTab === 'realizados' ? 'Total Pagado' : 'Deuda Total Pendiente') 
                                : (mode === 'wallet' ? 'Total en Cartera' : (mode === 'expenses' ? 'Total Gastos Mes' : 'Cobros Totales Pendientes'))}
                        </p>
                        <p className="sii-total-amount text-slate-900 font-black tabular-nums">
                            {mode === 'pay' 
                                ? (payTab === 'realizados' ? formatMoney(totalRealizados) : formatMoney(balanceData.pay)) 
                                : (mode === 'wallet' ? formatMoney(balanceData.wallet) : (mode === 'expenses' ? formatMoney(balanceData.expenses) : formatMoney(balanceData.collect)))}
                        </p>
                    </div>
                    <div className={`${theme.light} p-3 rounded-full`}>
                        <IconWallet className={`w-8 h-8 ${theme.text}`}/>
                    </div>
                </div>
            )}

            {!(mode === 'pay' && payTab === 'realizados') && payTab !== 'bancos' && (
                <div className={mode==='collect'?'sii-cobros-filtros grid grid-cols-3 gap-2 mb-6':'grid grid-cols-3 gap-2 mb-6'}>
                    {[
                        { id: 'expired', label: 'Vencidos', color: 'red', data: dashboardData.expired }, 
                        { id: 'urgent', label: 'Esta Semana', color: 'orange', data: dashboardData.urgent }, 
                        { id: 'future', label: 'A Futuro', color: 'green', data: dashboardData.future }
                    ].map(filter => (
                        <button 
                            key={filter.id} 
                            onClick={() => setActiveFilter(activeFilter === filter.id ? 'all' : filter.id)}
                            aria-pressed={activeFilter===filter.id}
                            className={`p-2 rounded-xl border-2 transition-all text-center flex flex-col items-center justify-center shadow-sm relative ${activeFilter === filter.id ? `bg-${filter.color}-50 border-${filter.color}-500 ring-2 ring-${filter.color}-200` : 'bg-white border-transparent hover:bg-gray-50'}`}
                        >
                            <span className={`text-[10px] font-bold text-${filter.color}-600 uppercase`}>{filter.label}</span>
                            <span className="text-lg font-black text-gray-800 leading-tight">{filter.data.count}</span>
                            <span className="text-[clamp(9px,2.4vw,12px)] leading-tight font-semibold text-slate-600 w-full tabular-nums break-words">{formatMoney(filter.data.total)}</span>
                            {activeFilter === filter.id && (
                                <div className={`absolute -bottom-2 w-3 h-3 bg-${filter.color}-500 rotate-45 border-r border-b border-white`}></div>
                            )}
                        </button>
                    ))}
                </div>
            )}

            {mode === 'pay' && payTab === 'realizados' && (
                <div className="flex justify-end mb-4 gap-2">
                    <button 
                        onClick={() => triggerMainReport('print')} 
                        className="bg-blue-100 text-blue-700 px-4 py-2 rounded-lg text-xs font-bold hover:bg-blue-200 transition-colors flex items-center gap-2"
                    >
                        <IconPrinter className="w-4 h-4"/> Imprimir {payTab === 'realizados' ? 'Realizados' : 'Pendientes'}
                    </button>
                    <button 
                        onClick={() => triggerMainReport('download')} 
                        className="bg-blue-100 text-blue-700 px-4 py-2 rounded-lg text-xs font-bold hover:bg-blue-200 transition-colors flex items-center gap-2"
                    >
                        <IconDownload className="w-4 h-4"/> Descargar PDF
                    </button>
                </div>
            )}

            {mode!=='collect'&&!(mode === 'pay' && payTab === 'realizados') && payTab !== 'bancos' && (
                <button type="button" onClick={alternarNuevoRegistro}
                    className={`w-full ${theme.btn} hover:opacity-90 text-white p-3 rounded-xl shadow-md mb-6 flex items-center justify-center gap-2 font-bold transition-all active:scale-95`}>
                    <IconPlus className="w-5 h-5"/> {showAddForm ? 'Cancelar' : 'Nuevo Registro'}
                </button>
            )}
            
            {showAddForm && !(mode === 'pay' && payTab === 'realizados') && payTab !== 'bancos' && (
                <form id="sii-movimiento-form" onSubmit={handleAdd} className="bg-white p-5 rounded-xl shadow-lg border border-gray-200 mb-6 animate-fade-in relative overflow-hidden scroll-mt-48">
                    <div className={`absolute top-0 left-0 w-1 h-full ${theme.bg}`}></div>
                    <h3 className="font-bold mb-4 text-gray-700">{editingId ? 'Editar Movimiento' : 'Nuevo Registro'}</h3>
                    <div className="space-y-3">
                        {(mode === 'pay' || mode === 'collect') && (
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs text-gray-500 block mb-1">Tipo</label>
                                    <select 
                                        className="w-full p-3 bg-gray-50 rounded-lg border text-sm outline-none text-gray-700" 
                                        value={newItem.subtype} 
                                        onChange={e => setNewItem({...newItem, subtype: e.target.value})}
                                    >
                                        {mode === 'collect' && <option value="invoice">📄 Factura</option>}
                                        <option value="cheque">🎫 Cheque</option>
                                        <option value="transfer">🏦 Transf</option>
                                        <option value="cash">💵 Efvo</option>
                                        {mode === 'pay' && <option value="fixed">🏢 Gasto Fijo</option>}
                                        {mode === 'pay' && <option value="salary">👥 Sueldo</option>}
                                    </select>
                                </div>
                                {mode === 'pay' && (
                                    <div>
                                        <label className="text-xs text-gray-500 block mb-1">Categoría</label>
                                        <select 
                                            className="w-full p-3 bg-gray-50 rounded-lg border text-sm outline-none text-gray-700" 
                                            value={newItem.category} 
                                            onChange={e => setNewItem({...newItem, category: e.target.value})}
                                        >
                                            <option value="others">Otros</option>
                                            <option value="raw">Mat Prima</option>
                                            <option value="logistics">Logística</option>
                                            <option value="salaries">RRHH</option>
                                            <option value="taxes">Impuestos</option>
                                            <option value="services">Servicios</option>
                                            <option value="maintenance">Mantenimiento</option>
                                        </select>
                                    </div>
                                )}
                            </div>
                        )}

                        {mode === 'pay' && (
                            <div>
                                <label className="text-xs text-gray-500 block mb-1">Banco / Origen de los fondos</label>
                                <select 
                                    className="w-full p-3 bg-gray-50 rounded-lg border text-sm outline-none text-gray-700" 
                                    value={newItem.bank} 
                                    onChange={e => setNewItem({...newItem, bank: e.target.value})}
                                >
                                    <option value="">Seleccionar Banco (Opcional)</option>
                                    {banks.map(b => (
                                        <option key={b.id} value={b.name}>{b.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {mode === 'expenses' ? (
                            <>
                                <div>
                                    <label className="text-xs text-gray-500 block mb-1">Concepto</label>
                                    <input 
                                        className="w-full p-3 bg-gray-50 rounded-lg border outline-none" 
                                        placeholder="Ej: Alquiler" 
                                        value={newItem.payee} 
                                        onChange={e=>setNewItem({...newItem, payee:e.target.value})} 
                                        required 
                                    />
                                </div>
                                <div>
                                    <label className="text-xs text-gray-500 block mb-1">Mes</label>
                                    <input 
                                        type="month" 
                                        className="w-full p-3 bg-gray-50 rounded-lg border outline-none" 
                                        value={newItem.monthYear} 
                                        onChange={e=>setNewItem({...newItem, monthYear:e.target.value})} 
                                        required 
                                    />
                                </div>
                            </>
                        ) : mode==='collect' ? (
                            <div className="space-y-1">
                                <label htmlFor="sii-cliente-central" className="block text-xs font-bold text-slate-600">Cliente de la base central</label>
                                <select id="sii-cliente-central" aria-label="Cliente de la base central"
                                    required={!editingId||Boolean(newItem.clienteInicialId)}
                                    disabled={!maestroClientes?.listo||!online}
                                    value={newItem.clienteMaestroId||''}
                                    onChange={e=>{const id=e.target.value;setNewItem(v=>({...v,clienteMaestroId:id}));}}
                                    className="w-full p-3 border rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500">
                                    <option value="" disabled={!editingId||Boolean(newItem.clienteInicialId)}>{editingId&&!newItem.clienteInicialId?'Registro anterior sin vincular':'Seleccionar cliente'}</option>
                                    {newItem.clienteMaestroId&&!maestroClientes?.clientes.some(c=>c.id===newItem.clienteMaestroId)&&<option value={newItem.clienteMaestroId}>Cliente vinculado no disponible</option>}
                                    {maestroClientes?.clientes.map(c=><option key={c.id} value={c.id}>{c.razonSocial}{c.cuit?' · '+c.cuit:''}</option>)}
                                </select>
                                {!maestroClientes?.listo||!online?<p role="status" className="text-xs text-amber-800">{maestroClientes?.error||'Esperando conexión y confirmación de la base de clientes.'}</p>:null}
                                {editingId?<p className="text-xs text-slate-500">Nombre original del comprobante: {newItem.payee||'Sin nombre'}. Se conserva al editar.</p>:
                                <p className="text-xs text-slate-500">Si el cliente no figura, crealo primero en Cotizaciones.</p>}
                            </div>
                        ) : (
                            <div>
                                <input
                                    className="w-full p-3 bg-gray-50 rounded-lg border focus:ring-2 focus:ring-blue-500 outline-none"
                                    placeholder={mode === 'pay' ? "Beneficiario" : "Cliente"}
                                    value={newItem.payee}
                                    onChange={e=>setNewItem({...newItem,payee:e.target.value})}
                                    required
                                />
                            </div>
                        )}
                        <div className="flex gap-3">
                            {mode !== 'expenses' && (
                                <input 
                                    className="w-1/2 p-3 bg-gray-50 rounded-lg border outline-none" 
                                    placeholder="Nº Doc" 
                                    value={newItem.number} 
                                    onChange={e=>setNewItem({...newItem, number:e.target.value})} 
                                    required={mode === 'collect' || newItem.subtype === 'cheque' || mode === 'wallet'} 
                                />
                            )}
                            <input 
                                type="number" 
                                step="0.01" 
                                className={`${mode === 'expenses' ? 'w-full' : 'w-1/2'} p-3 bg-gray-50 rounded-lg border outline-none`} 
                                placeholder="$ Importe" 
                                value={newItem.amount} 
                                onChange={e=>setNewItem({...newItem, amount:e.target.value})} 
                                required 
                            />
                        </div>
                        <div className="flex gap-3">
                            {mode !== 'expenses' && (
                                <div className="w-1/2">
                                    <label className="text-xs text-gray-500 block mb-1">Emisión</label>
                                    <input 
                                        type="date" 
                                        className="w-full p-3 bg-gray-50 rounded-lg border outline-none" 
                                        value={newItem.issueDate} 
                                        onChange={e=>setNewItem({...newItem, issueDate:e.target.value})} 
                                        required={mode === 'collect'}
                                    />
                                </div>
                            )}
                            <div className={mode === 'expenses' ? 'w-full' : 'w-1/2'}>
                                <label className="text-xs text-gray-500 block mb-1">Vencimiento</label>
                                <input 
                                    type="date" 
                                    className="w-full p-3 bg-gray-50 rounded-lg border outline-none font-bold text-gray-700" 
                                    value={newItem.dueDate} 
                                    onChange={e=>setNewItem({...newItem, dueDate:e.target.value})} 
                                    required 
                                />
                            </div>
                        </div>
                        {mode === 'expenses' && !editingId && (
                            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border mt-2">
                                <label className="flex items-center gap-2 text-sm font-bold text-gray-700 cursor-pointer">
                                    <input 
                                        type="checkbox" 
                                        checked={newItem.isRecurring} 
                                        onChange={e => setNewItem({...newItem, isRecurring: e.target.checked})} 
                                        className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500" 
                                    />
                                    Gasto Recurrente / Cuotas
                                </label>
                                {newItem.isRecurring && (
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-gray-500">Cantidad:</span>
                                        <input 
                                            type="number" 
                                            min="2" 
                                            max="120" 
                                            value={newItem.installments} 
                                            onChange={e => setNewItem({...newItem, installments: parseInt(e.target.value) || 2})} 
                                            className="w-16 p-1 border rounded-lg outline-none text-sm text-center" 
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                        <button 
                            type="submit"
                            disabled={mode==='collect'&&(!online||(!editingId&&(!maestroClientes?.listo||!newItem.clienteMaestroId))||(editingId&&newItem.clienteMaestroId!==newItem.clienteInicialId&&!maestroClientes?.listo))}
                            className={`w-full ${theme.btn} text-white p-3 rounded-lg font-bold mt-2 disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                            Guardar
                        </button>
                    </div>
                </form>
            )}

            {/* LIST (COBROS, PAGOS, CARTERA, GASTOS) */}
            {payTab !== 'bancos' && (
            <div className={mode==='collect'?'sii-cobros-lista space-y-3':'space-y-3'}>
                {mode==='collect'&&groupedView?.type==='client-grouped'&&
                  <div className="sii-c360-filters" role="group" aria-label="Vistas de cuentas corrientes">
                    <div className="sii-c360-filters-heading">
                      <strong>Vista de clientes</strong>
                      <small>Se recuerda tu elección en este dispositivo</small>
                    </div>
                    <div className="sii-c360-filter-buttons">
                      {VISTAS_COBRANZAS.map(v=><button key={v.id} type="button"
                        aria-pressed={vistaClientes===v.id} onClick={()=>setVistaClientes(v.id)}
                        className={vistaClientes===v.id?'is-active':''}>{v.nombre}</button>)}
                    </div>
                  </div>}
                {selectedDateFilter && (
                    <div className="mb-4 flex justify-between items-center bg-violet-50 p-3 rounded-lg border border-violet-100 mt-4">
                        <span className="text-sm text-violet-800 font-bold flex items-center gap-2">
                            <IconCalendar className="w-4 h-4"/> Filtrado: {new Date(selectedDateFilter+'T00:00:00').toLocaleDateString('es-AR')}
                        </span>
                        <button 
                            onClick={() => setSelectedDateFilter(null)} 
                            className="text-xs bg-white text-red-500 border border-red-200 px-2 py-1 rounded font-bold hover:bg-red-50"
                        >
                            Borrar
                        </button>
                    </div>
                )}

                {vistaAgrupada && (vistaAgrupada.type === 'flat' ? vistaAgrupada.data.map(item => renderMovementCard(item)) : vistaAgrupada.data.map((group, idx) => {
                    const isClientGroup = groupedView.type === 'client-grouped';
                    const resumenCliente=isClientGroup?resumirVencimientosCliente(group.items,getDays):null;
                    return (
                    <div key={isClientGroup?group.key:idx} className={'sii-client-card bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-3 '+(isClientGroup?'sii-cobros-cliente':'')}>
                        <div className="sii-client-card-layout">
                            <button type="button"
                                aria-expanded={isClientGroup?undefined:Boolean(expandedGroups[group.key])}
                                aria-label={isClientGroup?'Abrir ficha 360° de '+String(group.label||'cliente'):
                                  (expandedGroups[group.key]?'Contraer ':'Desplegar ')+String(group.label||'grupo')}
                                onClick={()=>isClientGroup?setFichaAbierta(group.key):
                                  setExpandedGroups(p=>({...p,[group.key]:!p[group.key]}))}
                                className="sii-client-card-toggle text-left">
                                {isClientGroup ? (
                                    <span className="sii-cobros-cliente-avatar bg-emerald-100 text-emerald-700 rounded-xl w-11 h-11 shrink-0 flex items-center justify-center">
                                        <IconUserGroup className="w-5 h-5"/>
                                    </span>
                                ) : (
                                    <span className={theme.light+' '+theme.text+' rounded-xl p-2 text-center min-w-[50px]'}>
                                        <span className="block text-xs uppercase">
                                            {group.label && group.label.includes(' ') ? group.label.split(' ')[0] : new Date(group.key+'T00:00:00').toLocaleDateString('es-AR',{month:'short'})}
                                        </span>
                                        <span className="block text-lg font-black">
                                            {group.key.includes('-') && group.key.length===7 ? '' : new Date(group.key+'T00:00:00').getDate()}
                                        </span>
                                    </span>
                                )}
                                <span className="sii-client-card-name">
                                    <strong className="text-sm sm:text-base font-black text-slate-900 break-words leading-snug">{groupedView.type==='client-grouped'||mode==='expenses'?group.label:`${group.items.length} ítems`}</strong>
                                    {(groupedView.type==='client-grouped'||mode==='expenses')&&<small className="block mt-1 text-xs font-medium text-slate-500">
                                      {isClientGroup?resumenCliente.pendientes:group.count} {mode==='pay'&&payTab==='realizados'?'pagados':'pendientes'}
                                    </small>}
                                    {isClientGroup&&<span className="sii-cobros-cliente-indicadores">
                                      <span className="is-overdue">Vencidos: <b>{resumenCliente.grupos.vencidos.length}</b></span>
                                      <span className="is-week">Esta semana: <b>{resumenCliente.grupos.semana.length}</b></span>
                                      <span className="is-future">A futuro: <b>{resumenCliente.grupos.futuro.length}</b></span>
                                      {resumenCliente.grupos.sinFecha.length>0&&
                                        <span className="is-undated">Sin fecha: <b>{resumenCliente.grupos.sinFecha.length}</b></span>}
                                    </span>}
                                </span>
                            </button>
                            <div className="sii-client-card-bottom">
                                <div className="sii-client-card-amount">
                                    <span className="sii-cobros-saldo-label text-[10px] uppercase font-extrabold tracking-wider text-slate-500">Saldo pendiente</span>
                                    <strong className="text-slate-900 tabular-nums">{formatMoney(group.total)}</strong>
                                </div>
                                <div className="sii-client-card-controls" role="group" aria-label={'Acciones de '+String(group.label||'grupo')}>
                                    {isClientGroup&&<>
                                        <button type="button" onClick={()=>setFichaAbierta(group.key)}
                                            className="sii-client-card-icon sii-c360-open"
                                            aria-label={'Abrir ficha 360° de '+group.label} title="Ficha 360° de cliente">
                                            <IconEye className="w-5 h-5"/>
                                        </button>
                                        <button type="button" onClick={()=>triggerClientReport(group,'print')}
                                            className="sii-client-card-icon" aria-label={'Imprimir estado de '+group.label} title="Imprimir estado">
                                            <IconPrinter className="w-5 h-5"/>
                                        </button>
                                        <button type="button" onClick={()=>triggerClientReport(group,'download')}
                                            className="sii-client-card-icon" aria-label={'Descargar PDF de '+group.label} title="Descargar PDF">
                                            <IconDownload className="w-5 h-5"/>
                                        </button>
                                    </>}
                                    <button type="button" onClick={()=>setExpandedGroups(p=>({...p,[group.key]:!p[group.key]}))}
                                        aria-expanded={Boolean(expandedGroups[group.key])} aria-label={'Ver comprobantes de '+String(group.label||'grupo')}
                                        className="sii-client-card-icon sii-client-expand">
                                        <IconChevronDown className={`w-5 h-5 transition-transform ${expandedGroups[group.key]?'rotate-180':''}`}/>
                                    </button>
                                </div>
                            </div>
                        </div>
                        {/* CONTENIDO DESPLEGADO DEL CLIENTE/FECHA */}
                        {expandedGroups[group.key] && (
                            <div className={'border-t border-gray-100 animate-fade-in bg-gray-50 p-2 space-y-2 '+(isClientGroup?'sii-cobros-detalle':'')}>
                                {(() => {
                                    // Separar las pagadas de las pendientes
                                    const pendingItems = group.items.filter(i => i.status !== 'paid');
                                    const paidItems = group.items.filter(i => i.status === 'paid');
                                    const isHistExpanded = expandedHistory[group.key];
                                    
                                    return (
                                        <>
                                            {/* Vencidos primero, luego semana y a futuro.
                                                No cambia el orden almacenado ni los importes. */}
                                            {pendingItems.length>0 ? (
                                                isClientGroup?
                                                <div className="sii-cobros-bloques">
                                                  {categoriasVencimiento.filter(c=>resumenCliente.grupos[c.id].length>0).map(c=>
                                                    <section key={c.id} className={'sii-cobros-bloque '+c.className}>
                                                      <div className="sii-cobros-bloque-titulo">
                                                        <strong>{c.nombre}</strong>
                                                        <span>{resumenCliente.grupos[c.id].length} comprobante(s) · {formatMoney(resumenCliente.saldos[c.id])}</span>
                                                      </div>
                                                      {resumenCliente.grupos[c.id].map(item=>renderMovementCard(item))}
                                                    </section>)}
                                                </div>:
                                                pendingItems.map(item=>renderMovementCard(item))
                                            ) : (
                                                <p className="text-xs text-gray-400 text-center py-2 italic">No hay comprobantes pendientes.</p>
                                            )}
                                            
                                            {/* SECCIÓN HISTORIAL DE PAGADAS (Colapsable) */}
                                            {paidItems.length > 0 && (
                                                <div className="mt-3">
                                                    <button 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setExpandedHistory(prev => ({...prev, [group.key]: !prev[group.key]}));
                                                        }}
                                                        className="w-full bg-gray-200 text-gray-600 hover:bg-gray-300 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-inner"
                                                    >
                                                        <IconCheck className="w-4 h-4" /> 
                                                        {isHistExpanded ? 'Ocultar Historial' : `Ver Historial de Pagadas (${paidItems.length})`}
                                                        <IconChevronDown className={`w-4 h-4 transition-transform ${isHistExpanded ? 'rotate-180' : ''}`} />
                                                    </button>
                                                    
                                                    {isHistExpanded && (
                                                        <div className="mt-2 space-y-2 animate-fade-in border-t border-gray-200 pt-2">
                                                            {paidItems.map(item => renderMovementCard(item))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    );
                                })()}
                            </div>
                        )}
                    </div>
                );
                })
                )}
                {(!vistaAgrupada || vistaAgrupada.data.length === 0) && (
                    <div className="text-center py-10 text-gray-500 bg-white border border-slate-200 rounded-xl">
                      {mode==='collect'&&vistaClientes!=='todas'?
                        'No hay clientes que coincidan con esta vista y los filtros activos.':
                        'No hay registros.'}
                      {mode==='collect'&&vistaClientes!=='todas'&&
                        <button type="button" className="ml-2 font-bold text-blue-700 hover:underline"
                          onClick={()=>setVistaClientes('todas')}>Ver todos</button>}
                    </div>
                )}
                {selectedDateFilter && (
                    <button 
                        onClick={() => setSelectedDateFilter(null)} 
                        className="w-full mt-4 py-4 bg-gray-200 text-gray-600 font-bold rounded-xl text-sm hover:bg-gray-300 shadow-inner flex items-center justify-center gap-2"
                    >
                        <IconChevronLeft className="w-4 h-4" /> Volver a ver todo
                    </button>
                )}
            </div>
            )}

            {mode==='collect'&&fichaActual&&<FichaCobranzas360
                ficha={fichaActual} onClose={cerrarFicha}
                online={online} operandoCobro={operandoCobro}
                onReport={tipo=>triggerClientReport({
                    key:fichaActual.key,label:fichaActual.nombre,
                    items:fichaActual.documentos.map(d=>d.item),
                    total:fichaActual.saldoCentavos/100
                },tipo)}
                onMarkFull={markFullPayment}
                onMarkPartial={markPartialPayment}
                onHistory={item=>setHistoryModal({isOpen:true,item})}
                onEdit={item=>{
                    handleEdit(item);
                    window.requestAnimationFrame(()=>document.getElementById('sii-movimiento-form')
                      ?.scrollIntoView({behavior:'smooth',block:'start'}));
                }} onAnular={anularCobro}
            />}
            {/* MODO PAGOS: BANCOS (Gestión de Bancos) */}
            {mode === 'pay' && payTab === 'bancos' && (
                <div className="p-4 pt-0 animate-fade-in">
                    <div className="bg-white p-5 rounded-2xl shadow-md border border-gray-100 flex flex-col gap-4 mb-6">
                        <div>
                            <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                <IconBank className="text-blue-500"/> Gestión de Bancos
                            </h3>
                            <p className="text-xs text-gray-500 mt-1">Carga las cuentas bancarias o billeteras virtuales para asociarlas a los pagos y obtener reportes agrupados.</p>
                        </div>
                        <form onSubmit={addBank} className="flex gap-2">
                            <input 
                                type="text" 
                                className="flex-1 p-3 bg-gray-50 rounded-lg border outline-none focus:ring-2 focus:ring-blue-500" 
                                placeholder="Ej. Galicia, MercadoPago..." 
                                value={newBank} 
                                onChange={e => setNewBank(e.target.value)} 
                                required 
                            />
                            <button 
                                type="submit" 
                                className="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700 transition-colors shadow-sm whitespace-nowrap"
                            >
                                Añadir Banco
                            </button>
                        </form>
                    </div>
                    
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                        <div className="p-3 bg-gray-50 border-b font-bold text-sm text-gray-600">
                            Bancos Registrados ({banks.length})
                        </div>
                        <div className="divide-y divide-gray-100">
                            {banks.length === 0 ? (
                                <p className="p-4 text-center text-xs text-gray-400">No hay bancos registrados.</p>
                            ) : banks.map(b => (
                                <div key={b.id} className="p-3 flex justify-between items-center hover:bg-gray-50">
                                    <span className="font-bold text-gray-700 flex items-center gap-2">
                                        <IconBank className="w-4 h-4 text-gray-400"/> {b.name}
                                    </span>
                                    <button onClick={() => deleteBank(b.id)} className="text-red-400 hover:text-red-600 p-2">
                                        <IconTrash className="w-4 h-4"/>
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
