// Archivo: src/App.jsx
import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { onAuthStateChanged, signInAnonymously, signOut } from "firebase/auth";
import { collection, onSnapshot, doc, updateDoc, deleteDoc, addDoc, setDoc, runTransaction, getDocFromServer } from "firebase/firestore";
import { auth, db } from './firebase';
import { getDays, formatMoney, formatDate, getTheme, handleReportAction, getCategoryLabel, getCategoryColor } from './utils/helpers';
import { 
    IconDownload, IconPrinter, IconBell, IconBellRing, IconSearch, 
    IconBox, IconTag, IconWallet, IconTrendingUp, IconBriefcase, 
    IconFolder, IconLayers, IconCheck, IconEye, IconPencil, IconTrash, IconMessage, IconBank, IconChevronLeft, IconChevronRight, IconX, IconFileText, IconCalendar
} from './components/Icons';

import NavegacionMovil from './components/NavegacionMovil';
import ProWorkspace from './components/ProWorkspace';
import LoginSii from './components/LoginSii';
import { desvincularPushDeEsteEquipo, reconectarPushSiAutorizado } from './components/PushControl';
import { exportarExcelCategorias, exportarPdfCategorias } from './pages/ExportarCategoriasPagos';
import { categoriasPagos } from './utils/balanceSemanal';
import { usePagosReales } from './hooks/usePagosReales';
import useClientesMaestros from './hooks/useClientesMaestros';
import {claveCobro,nombreCobro,identidadFormularioCobro} from './utils/clientesMaestros';
import {prepararCobroSeguro} from './utils/cobroSeguro';
import useMediosCobro from './hooks/useMediosCobro';
import SelectorMedioCobro from './components/SelectorMedioCobro';
// Vistas pesadas: se descargan sólo al ingresar en el módulo.
const Pallets = lazy(() => import('./pages/Pallets'));
const Caja = lazy(() => import('./pages/Caja'));
const Movimientos = lazy(() => import('./pages/Movimientos'));
const Balance = lazy(() => import('./pages/Balance'));
const Facturacion = lazy(() => import('./pages/Facturacion'));
const PresupuestosPDF = lazy(() => import('./pages/PresupuestosPDF'));
const Remitos = lazy(() => import('./pages/Remitos'));
const InicioGestion = lazy(() => import('./pages/InicioGestion'));
const TransferenciaFirestore = lazy(() => import('./pages/TransferenciaFirestore'));
import { conectarBasesOriginales } from './utils/conectarFirebaseOriginales';
import { solicitarChequeoPush } from './utils/pushClient';
import { exigirConexion } from './utils/offlineGuard';
import { anularCobrosDeFactura, corregirMovimientoCobro, nombreMedioCobro } from './utils/gestionarCobros';
import { abrirVisorImpresion } from './utils/visorImpresion';

const LOGIN_REQUIRED=import.meta.env.VITE_SII_LOGIN_REQUIRED==='true';
const EMAILS_AUTORIZADOS=String(import.meta.env.VITE_SII_ALLOWED_EMAILS||'')
  .split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
const usuarioAutorizado = user=>Boolean(user && !user.isAnonymous &&
  EMAILS_AUTORIZADOS.includes(String(user.email||'').toLowerCase()));

export default function App() {
    const [mode, setMode] = useState(() => (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('migracion') === '1' ? 'migration' : 'home'));
    const [sidebarMinimizado,setSidebarMinimizado]=useState(()=>{
        try{return window.localStorage.getItem('sii-sidebar-minimizado-v1')==='true';}
        catch{return false;}
    });
    useEffect(()=>{
        try{window.localStorage.setItem('sii-sidebar-minimizado-v1',String(sidebarMinimizado));}catch{}
    },[sidebarMinimizado]); // Inicia en la nueva pestaña de Pagos
    const [user, setUser] = useState(null);
    const [authReady,setAuthReady] = useState(false);
    const [online,setOnline]=useState(()=>typeof navigator==='undefined'||navigator.onLine);
    useEffect(()=>{
        const connect=()=>setOnline(true);
        const disconnect=()=>setOnline(false);
        window.addEventListener('online',connect);
        window.addEventListener('offline',disconnect);
        return ()=>{
            window.removeEventListener('online',connect);
            window.removeEventListener('offline',disconnect);
        };
    },[]);
    const pagosAvanzados = usePagosReales(!LOGIN_REQUIRED || !!user); // No consultar finanzas antes del login
    const pagosIframeRef = useRef(null); 
    const [payItems, setPayItems] = useState([]); 
    const [collectItems, setCollectItems] = useState([]);
    const maestroClientes=useClientesMaestros(user,collectItems);
    const cobrosConCliente=maestroClientes.proyectados;
    const cobroEnCurso=useRef(false);
    const aperturaCobro=useRef(false);
    const catalogoMedios=useMediosCobro(user);
    const [walletItems, setWalletItems] = useState([]);
    const [expenseItems, setExpenseItems] = useState([]);
    const [cashItems, setCashItems] = useState([]); 
    const [banks, setBanks] = useState([]); 
    const [loading, setLoading] = useState(true);
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [activeFilter, setActiveFilter] = useState('all'); 
    const [showAddForm, setShowAddForm] = useState(false);
    
    const [newItem, setNewItem] = useState({ 
        number: '', 
        issueDate: '', 
        dueDate: '', 
        amount: '', 
        payee: '', 
        paidAmount: 0, 
        subtype: 'cheque', 
        category: 'others', 
        status: 'pending', 
        monthYear: '', 
        cashType: 'income', 
        bank: '', 
        isRecurring: false, 
        installments: 2
    });
    const [newBank, setNewBank] = useState(""); 
    
    const [editingId, setEditingId] = useState(null); 
    const [expandedGroups, setExpandedGroups] = useState({});
    const [searchTerm, setSearchTerm] = useState("");
    const [busquedaCotizacionExterna,setBusquedaCotizacionExterna]=useState(null);
    const [showNotifPanel, setShowNotifPanel] = useState(false);
    const [focoPago, setFocoPago] = useState('');
    const [notifPermission, setNotifPermission] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'default');
    const [selectedDateFilter, setSelectedDateFilter] = useState(null);
    const [showCalendar, setShowCalendar] = useState(false);
    const [currentCalDate, setCurrentCalDate] = useState(new Date());
    
    const [paymentModal, setPaymentModal] = useState({ isOpen: false, item: null, method: 'transfer', proof: '', type: 'total', amount: '' });
    const [historyModal, setHistoryModal] = useState({ isOpen: false, item: null });
    const [edicionCobro,setEdicionCobro] = useState(null);
    const [operandoCobro,setOperandoCobro] = useState(false);
    const [avisoCobro,setAvisoCobro] = useState(null);
    const [errorCobro,setErrorCobro] = useState('');
    const [rangeReportModal, setRangeReportModal] = useState({ isOpen: false, startDate: new Date().toISOString().split('T')[0], endDate: new Date().toISOString().split('T')[0] });

    const [payTab, setPayTab] = useState('pendientes');

    const [produccionMensual, setProduccionMensual] = useState(7000);
    const [costosMadres, setCostosMadres] = useState([]);
    const [palletsTemplates, setPalletsTemplates] = useState([]);
    const [presupuestos, setPresupuestos] = useState([]);

    const theme = getTheme(mode);

    // Comunicación únicamente con la copia local de Pagos incluida en ESTA vista previa.
    // Los informes se generan a pedido; ningún movimiento de Firebase es modificado.
    useEffect(() => {
        const handler = event => {
            if (event.origin !== window.location.origin ||
                event.source !== pagosIframeRef.current?.contentWindow ||
                event.data?.type !== 'SII_PAGOS_GUARDADOS_V1') return;
            const kind=event.data?.kind;
            const id=event.data?.id;
            const action=event.data?.action;
            if(kind==='pago_avanzado' && (action==='create'||action==='payment') && id!=null){
                solicitarChequeoPush({kind,id:String(id),action});
            }
        };
        window.addEventListener('message', handler);
        return () => window.removeEventListener('message', handler);
    }, []);

    useEffect(() => {
        const onExport = async event => {
            const message=event.data;
            if (event.origin !== window.location.origin ||
                event.source !== pagosIframeRef.current?.contentWindow ||
                !message || message.type !== 'SII_CATEGORIAS_EXPORT_V1') return;
            const reply=(ok,error='')=>{
                try {event.source.postMessage({type:'SII_CATEGORIAS_EXPORT_RESULT_V1',ok,error},event.origin);}
                catch(err){console.warn('No se pudo notificar a Pagos',err);}
            };
            try{
                if (!['xlsx','pdf'].includes(message.format) ||
                    !Array.isArray(message.items) || message.items.length>50000) {
                    throw new Error('Solicitud de informe no válida.');
                }
                const items=message.items.map(item => {
                    if (!item || typeof item !== 'object' ||
                        typeof item.categoria !== 'string' || item.categoria.length>300 ||
                        typeof item.estado !== 'string' || item.estado.length>80 ||
                        typeof item.importe !== 'number' || !Number.isFinite(item.importe)) {
                        throw new Error('Hay datos de categoría o importes inválidos; revisá los registros.');
                    }
                    return {categoria:item.categoria,estado:item.estado,importe:item.importe};
                });
                const categories=categoriasPagos(items);
                if (message.format==='xlsx') await exportarExcelCategorias(categories);
                else await exportarPdfCategorias(categories);
                reply(true);
            }catch(err) {
                console.error('Error al exportar categorías de Pagos:',err);
                reply(false,err?.message||String(err));
            }
        };
        window.addEventListener('message',onExport);
        return ()=>window.removeEventListener('message',onExport);
    }, []);

    useEffect(() => {
        window.addEventListener('beforeinstallprompt', (e) => { 
            e.preventDefault(); 
            setDeferredPrompt(e); 
        });
        
        const unsubscribe = onAuthStateChanged(auth, (u) => {
            setAuthReady(true);
            if(LOGIN_REQUIRED){
                // Nunca aceptar usuarios anónimos ni correos sin autorizar.
                setUser(usuarioAutorizado(u)?u:null);
            } else if(u) {
                setUser(u);
            } else {
                setUser(null);
                signInAnonymously(auth).catch(console.error);
            }
        });
        return () => unsubscribe();
    }, []);

    useEffect(()=>{
        if(!user?.uid)return undefined;
        const revisar=()=>{
            if(document.visibilityState!=='visible')return;
            void reconectarPushSiAutorizado(user.uid).catch(err=>
                console.warn('SII: registro push pendiente de reconexión:',err?.message||String(err)));
        };
        revisar();
        document.addEventListener('visibilitychange',revisar);
        window.addEventListener('online',revisar);
        return ()=>{
            document.removeEventListener('visibilitychange',revisar);
            window.removeEventListener('online',revisar);
        };
    },[user?.uid]);

    useEffect(() => {
        if (!user) return; 
        setLoading(true);
        
        const unsubPay = onSnapshot(collection(db, 'cheques_public_shared', 'main_list', 'items'), (snap) => {
            const data = snap.docs.map(d => { 
                const dat = d.data(); 
                return { id: d.id, ...dat, dueDate: dat.dueDate || dat.date, type: 'pay', subtype: dat.subtype || 'cheque', category: dat.category || 'others' }; 
            });
            setPayItems(data);
        });

        const unsubCollect = onSnapshot(collection(db, 'cobros_public_shared', 'main_list', 'items'), (snap) => {
            const data = snap.docs.map(d => { 
                const dat = d.data(); 
                return { id: d.id, ...dat, dueDate: dat.dueDate || dat.date, type: 'collect', subtype: dat.subtype || 'invoice' }; 
            });
            setCollectItems(data);
        });

        const unsubWallet = onSnapshot(collection(db, 'cartera_public_shared', 'main_list', 'items'), (snap) => {
            const data = snap.docs.map(d => { 
                const dat = d.data(); 
                return { id: d.id, ...dat, dueDate: dat.dueDate || dat.date, type: 'wallet', subtype: 'cheque' }; 
            });
            setWalletItems(data);
        });

        const unsubExpenses = onSnapshot(collection(db, 'gastos_public_shared', 'main_list', 'items'), (snap) => {
            const data = snap.docs.map(d => { 
                const dat = d.data(); 
                return { id: d.id, ...dat, dueDate: dat.dueDate || dat.date || new Date().toISOString().split('T')[0], type: 'expense' }; 
            });
            setExpenseItems(data);
        });

        const unsubCash = onSnapshot(collection(db, 'caja_public_shared', 'main_list', 'items'), (snap) => {
            const data = snap.docs.map(d => { 
                const dat = d.data(); 
                return { id: d.id, ...dat, type: 'cash' }; 
            });
            setCashItems(data);
        });
        
        const unsubBanks = onSnapshot(collection(db, 'bancos_sii', 'main_list', 'items'), (snap) => {
            setBanks(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => a.name.localeCompare(b.name)));
        });

        const unsubCostos = onSnapshot(collection(db, 'costos_madres_sii', 'main_list', 'items'), (snap) => {
            setCostosMadres(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)));
        });
        
        const unsubPallets = onSnapshot(collection(db, 'pallets_templates_sii', 'main_list', 'items'), (snap) => {
            setPalletsTemplates(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)));
        });
        
        const unsubQuotes = onSnapshot(collection(db, 'presupuestos_sii', 'main_list', 'items'), (snap) => {
            setPresupuestos(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => new Date(b.date) - new Date(a.date)));
        });
        
        const unsubConfig = onSnapshot(doc(db, 'config_sii', 'general'), (docSnap) => {
            if (docSnap.exists()) {
                setProduccionMensual(docSnap.data().produccionMensual || 7000);
            }
        });
        
        setTimeout(() => setLoading(false), 800); 
        
        return () => { 
            unsubPay(); unsubCollect(); unsubWallet(); unsubExpenses(); unsubCash(); 
            unsubBanks(); unsubCostos(); unsubPallets(); unsubQuotes(); unsubConfig(); 
        };
    }, [user]);

    const totalRealizados = useMemo(() => {
        return payItems.filter(i => i.status === 'paid').reduce((acc, i) => acc + (i.paidAmount || i.amount), 0);
    }, [payItems]);

    const checkAlerts = (allItems) => { 
        if(typeof Notification === 'undefined' || Notification.permission !== 'granted') return; 
        const urgentCount = allItems.filter(c => c.status !== 'paid' && getDays(c.dueDate) <= 5 && getDays(c.dueDate) >= 0).length; 
    };

    useEffect(() => { 
        checkAlerts([...payItems, ...collectItems, ...walletItems, ...expenseItems]); 
    }, [payItems, collectItems, walletItems, expenseItems]);

    const requestNotify = () => { 
        if (typeof Notification === 'undefined') return; 
        Notification.requestPermission().then(perm => { 
            setNotifPermission(perm); 
            if(perm === 'granted') { 
                try { new Notification("SII PALLETS APP", { body: "¡Notificaciones activadas!" }); } catch(e) {} 
            } 
        }); 
    };

    const alerts = useMemo(() => {
        const all = [...payItems, ...collectItems, ...walletItems, ...expenseItems];
        return all.filter(item => { 
            if (item.status === 'paid') return false; 
            const d = getDays(item.dueDate); 
            return d <= 10; 
        }).sort((a,b) => getDays(a.dueDate) - getDays(b.dueDate));
    }, [payItems, collectItems, walletItems, expenseItems]);

    const cashData = useMemo(() => {
        const sorted = [...cashItems].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || (a.createdAt || '').localeCompare(b.createdAt || ''));
        let balance = 0;
        const itemsWithBalance = sorted.map(item => {
            if (item.cashType === 'open' || item.cashType === 'income') balance += item.amount;
            else if (item.cashType === 'expense') balance -= item.amount;
            return { ...item, balance };
        });
        const groups = {};
        itemsWithBalance.forEach(item => {
            const monthKey = item.date.substring(0, 7); 
            if (!groups[monthKey]) { 
                const [y, m] = monthKey.split('-'); 
                const dateObj = new Date(y, m-1); 
                const label = dateObj.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); 
                groups[monthKey] = { key: monthKey, label: label.charAt(0).toUpperCase() + label.slice(1), items: [] }; 
            }
            groups[monthKey].items.push(item);
        });
        const sortedGroups = Object.values(groups).sort((a, b) => b.key.localeCompare(a.key));
        return { balance, groups: sortedGroups };
    }, [cashItems]);

    const balanceData = useMemo(() => {
        const calcPending = (list) => list.filter(i => i.status !== 'paid').reduce((sum, i) => sum + (i.amount - (i.paidAmount || 0)), 0);
        const pendingPay = calcPending(payItems); 
        const pendingCollect = calcPending(collectItems); 
        const pendingWallet = calcPending(walletItems); 
        const pendingExpenses = calcPending(expenseItems);
        
        const expensesByCategory = {};
        payItems.filter(i => i.status !== 'paid').forEach(item => { 
            const cat = item.category || 'others'; 
            if (!expensesByCategory[cat]) expensesByCategory[cat] = 0; 
            expensesByCategory[cat] += (item.amount - (item.paidAmount || 0)); 
        });
        
        const sortedCategories = Object.entries(expensesByCategory).sort(([,a], [,b]) => b - a).map(([cat, amount]) => ({ cat, amount }));
        let dailyAgenda = [];
        
        if (mode === 'balance') {
            const dates = new Set();
            [...payItems, ...collectItems, ...walletItems, ...expenseItems]
                .filter(i => i.status !== 'paid')
                .forEach(i => { if(i.dueDate) dates.add(i.dueDate); });
                
            const sortedDates = Array.from(dates).sort((a,b) => new Date(a) - new Date(b));
            
            dailyAgenda = sortedDates.map(date => {
                const dayPays = payItems.filter(i => i.dueDate === date && i.status !== 'paid'); 
                const dayCollects = collectItems.filter(i => i.dueDate === date && i.status !== 'paid'); 
                const dayWallet = walletItems.filter(i => i.dueDate === date && i.status !== 'paid'); 
                const dayExpenses = expenseItems.filter(i => i.dueDate === date && i.status !== 'paid');
                
                const outflow = dayPays.reduce((s, i) => s + (i.amount - (i.paidAmount||0)), 0) + dayExpenses.reduce((s, i) => s + (i.amount - (i.paidAmount||0)), 0);
                const inflow = dayCollects.reduce((s, i) => s + (i.amount - (i.paidAmount||0)), 0) + dayWallet.reduce((s, i) => s + (i.amount - (i.paidAmount||0)), 0);
                
                return { date, outflow, inflow, net: inflow - outflow };
            });
        }
        return { pay: pendingPay, collect: pendingCollect, wallet: pendingWallet, expenses: pendingExpenses, net: (pendingCollect + pendingWallet) - (pendingPay + pendingExpenses), dailyAgenda, sortedCategories };
    }, [payItems, collectItems, walletItems, expenseItems, mode]);

    const dashboardData = useMemo(() => {
        const currentItems = mode === 'pay' ? payItems : (mode === 'collect' ? collectItems : (mode === 'wallet' ? walletItems : (mode === 'expenses' ? expenseItems : [])));
        const pending = currentItems.filter(i => i.status !== 'paid');
        const calcDebt = (list) => list.reduce((s, i) => s + (i.amount - (i.paidAmount || 0)), 0);
        
        return { 
            expired: { count: pending.filter(i => getDays(i.dueDate) < 0).length, total: calcDebt(pending.filter(i => getDays(i.dueDate) < 0)) }, 
            urgent: { count: pending.filter(i => getDays(i.dueDate) >= 0 && getDays(i.dueDate) <= 7).length, total: calcDebt(pending.filter(i => getDays(i.dueDate) >= 0 && getDays(i.dueDate) <= 7)) }, 
            future: { count: pending.filter(i => getDays(i.dueDate) > 7).length, total: calcDebt(pending.filter(i => getDays(i.dueDate) > 7)) } 
        };
    }, [payItems, collectItems, walletItems, expenseItems, mode]);

    const forecastData = useMemo(() => {
        const days = []; const today = new Date(); today.setHours(0,0,0,0);
        for (let i = 0; i < 15; i++) {
            const current = new Date(today); current.setDate(today.getDate() + i);
            const year = current.getFullYear(); 
            const month = String(current.getMonth() + 1).padStart(2, '0'); 
            const day = String(current.getDate()).padStart(2, '0');
            const dateKey = `${year}-${month}-${day}`;
            
            const dayPays = payItems.filter(item => item.dueDate === dateKey && item.status !== 'paid'); 
            const dayCollects = collectItems.filter(item => item.dueDate === dateKey && item.status !== 'paid'); 
            const dayWallet = walletItems.filter(item => item.dueDate === dateKey && item.status !== 'paid'); 
            const dayExpenses = expenseItems.filter(item => item.dueDate === dateKey && item.status !== 'paid');
            
            const outflow = dayPays.reduce((sum, item) => sum + (item.amount - (item.paidAmount || 0)), 0) + dayExpenses.reduce((sum, item) => sum + (item.amount - (item.paidAmount || 0)), 0);
            const inflow = dayCollects.reduce((sum, item) => sum + (item.amount - (item.paidAmount || 0)), 0) + dayWallet.reduce((sum, item) => sum + (item.amount - (item.paidAmount || 0)), 0);
            
            days.push({ date: current, dateKey, net: inflow - outflow, inflow, outflow });
        }
        return days;
    }, [payItems, collectItems, walletItems, expenseItems]);

    const generateCalendarDays = () => {
        const year = currentCalDate.getFullYear(); 
        const month = currentCalDate.getMonth(); 
        const daysInMonth = new Date(year, month + 1, 0).getDate(); 
        const firstDay = new Date(year, month, 1).getDay(); 
        const firstDateStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
        
        let runningBalance = 0;
        [...payItems, ...collectItems, ...walletItems, ...expenseItems].forEach(item => { 
            if (item.status === 'paid') return; 
            if (item.dueDate < firstDateStr) { 
                if (item.type === 'pay' || item.type === 'expense') { 
                    runningBalance -= (item.amount - (item.paidAmount || 0)); 
                } else { 
                    runningBalance += (item.amount - (item.paidAmount || 0)); 
                } 
            } 
        });
        
        const days = [];
        for (let i = 0; i < firstDay; i++) days.push(null);
        
        for (let d = 1; d <= daysInMonth; d++) {
            const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const dayPays = payItems.filter(i => i.dueDate === dateKey && i.status !== 'paid'); 
            const dayCollects = collectItems.filter(i => i.dueDate === dateKey && i.status !== 'paid'); 
            const dayWallet = walletItems.filter(i => i.dueDate === dateKey && i.status !== 'paid'); 
            const dayExpenses = expenseItems.filter(i => i.dueDate === dateKey && i.status !== 'paid');
            
            const outflow = dayPays.reduce((s,i)=>s+(i.amount-(i.paidAmount||0)),0) + dayExpenses.reduce((s,i)=>s+(i.amount-(i.paidAmount||0)),0);
            const inflow = dayCollects.reduce((s,i)=>s+(i.amount-(i.paidAmount||0)),0) + dayWallet.reduce((s,i)=>s+(i.amount-(i.paidAmount||0)),0);
            
            const net = inflow - outflow; 
            runningBalance += net; 
            
            const inflowItems = [...dayCollects, ...dayWallet]; 
            const outflowItems = [...dayPays, ...dayExpenses];
            
            days.push({ day: d, dateKey, inflow, outflow, net, accumulated: runningBalance, inflowItems, outflowItems });
        }
        return days;
    };

    const changeMonth = (offset) => { 
        const newDate = new Date(currentCalDate); 
        newDate.setMonth(newDate.getMonth() + offset); 
        setCurrentCalDate(newDate); 
    };

    const groupedView = useMemo(() => {
        if (mode === 'balance' && !selectedDateFilter) return null;
        if (mode === 'cashbox' || mode === 'pallets' || mode === 'billing' || mode === 'pay') return null;

        let items = [];
        if (mode === 'balance' && selectedDateFilter) { 
            items = [...payItems, ...collectItems, ...walletItems, ...expenseItems]; 
        } else if (mode === 'collect') { 
            items = cobrosConCliente; 
        } else if (mode === 'wallet') { 
            items = walletItems; 
        } else if (mode === 'expenses') { 
            items = expenseItems; 
        }
        
        if (searchTerm) { 
            const lowerSearch = searchTerm.toLowerCase(); 
            items = items.filter(i => (i.payee && i.payee.toLowerCase().includes(lowerSearch)) || (i._siiClienteNombre && i._siiClienteNombre.toLowerCase().includes(lowerSearch)) || (i.number && i.number.toLowerCase().includes(lowerSearch))); 
        }
        
        if (selectedDateFilter) { 
            items = items.filter(i => i.dueDate === selectedDateFilter); 
        } else if (activeFilter !== 'all') { 
            items = items.filter(i => { 
                if (i.status === 'paid') return false; 
                const d = getDays(i.dueDate); 
                if (activeFilter === 'expired') return d < 0; 
                if (activeFilter === 'urgent') return d >= 0 && d <= 7; 
                if (activeFilter === 'future') return d > 7; 
                return true; 
            }); 
        }

        let filtered = items;
        
        if (mode === 'collect' && !selectedDateFilter) {
            const groups = {};
            filtered.forEach(item => { 
                const clientName = claveCobro(item); 
                if (!groups[clientName]) {
                    groups[clientName] = { key: clientName, label: nombreCobro(item), total: 0, items: [], count: 0 }; 
                }
                const pendingAmount = item.amount - (item.paidAmount || 0); 
                if (item.status !== 'paid') groups[clientName].total += pendingAmount; 
                groups[clientName].count += 1; 
                groups[clientName].items.push(item); 
            });
            const resultData = Object.values(groups).sort((a,b) => b.total - a.total);
            resultData.forEach(group => { 
                group.items.sort((a, b) => { 
                    const numA = a.number || ''; 
                    const numB = b.number || ''; 
                    return numA.localeCompare(numB, undefined, { numeric: true }); 
                }); 
            });
            return { type: 'client-grouped', data: resultData };
            
        } else if (mode === 'expenses' && !selectedDateFilter) {
            const groups = {};
            filtered.forEach(item => { 
                const rawDate = item.dueDate || new Date().toISOString().split('T')[0];
                const monthKey = item.monthYear || rawDate.substring(0, 7); 
                if (!groups[monthKey]) { 
                    const parts = monthKey.split('-');
                    let label = monthKey;
                    if(parts.length >= 2) {
                        const dateObj = new Date(parts[0], parseInt(parts[1])-1); 
                        label = dateObj.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); 
                        label = label.charAt(0).toUpperCase() + label.slice(1);
                    }
                    groups[monthKey] = { key: monthKey, label: label, total: 0, items: [], count: 0 }; 
                } 
                const pendingAmount = item.amount - (item.paidAmount || 0); 
                if (item.status !== 'paid') groups[monthKey].total += pendingAmount; 
                groups[monthKey].count += 1; 
                groups[monthKey].items.push(item); 
            });
            const resultData = Object.values(groups).sort((a,b) => a.key.localeCompare(b.key));
            resultData.forEach(group => { 
                group.items.sort((itemA, itemB) => new Date(itemA.dueDate || 0) - new Date(itemB.dueDate || 0)); 
            });
            return { type: 'month-grouped', data: resultData };
            
        } else {
            filtered.sort((a,b) => new Date(a.dueDate || 0) - new Date(b.dueDate || 0));
            if ((activeFilter === 'all' && !selectedDateFilter) || (mode === 'balance' && selectedDateFilter)) {
                return { type: 'flat', data: filtered };
            }
            const groups = {};
            filtered.forEach(item => { 
                const dateKey = item.dueDate || new Date().toISOString().split('T')[0]; 
                if (!groups[dateKey]) {
                    groups[dateKey] = { key: dateKey, total: 0, items: [] }; 
                }
                const valueToAdd = (item.amount - (item.paidAmount || 0));
                groups[dateKey].total += valueToAdd;  
                groups[dateKey].items.push(item); 
            });
            return { type: 'date-grouped', data: Object.values(groups).sort((a,b) => new Date(a.key) - new Date(b.key)) };
        }
    }, [payItems, collectItems, cobrosConCliente, walletItems, expenseItems, activeFilter, mode, searchTerm, selectedDateFilter, payTab]);

    // =====================================
    // FUNCIONES DE REPORTES 
    // =====================================
    const triggerMainReport = (action) => {
        if (mode !== 'balance' && (!groupedView || !groupedView.data || groupedView.data.length === 0)) {
            return alert("No hay datos para procesar.");
        }
        
        let titleMode = mode === 'pay' 
            ? (payTab === 'realizados' ? 'Pagos Realizados' : 'Pagos Pendientes') 
            : (mode === 'collect' ? 'Cobros' : (mode === 'wallet' ? 'Cartera Cheques' : (mode === 'expenses' ? 'Gastos Mensuales' : 'Balance')));
        
        let bodyHTML = `<h1>Reporte de ${titleMode}</h1><p class="meta">Generado: ${new Date().toLocaleDateString('es-AR')} • SII PALLETS APP</p>`;

        if (mode === 'balance') {
            bodyHTML += `<div class="total-box">Neto Proyectado: ${formatMoney(balanceData.net)}</div><table><thead><tr><th>Fecha</th><th style="text-align:right">Entradas</th><th style="text-align:right">Salidas</th><th style="text-align:right">Neto</th></tr></thead><tbody>`;
            
            balanceData.dailyAgenda.forEach(day => { 
                bodyHTML += `
                    <tr>
                        <td>${new Date(day.date + 'T00:00:00').toLocaleDateString('es-AR')}</td>
                        <td class="amount green">${day.inflow > 0 ? formatMoney(day.inflow) : '-'}</td>
                        <td class="amount" style="color:blue">${day.outflow > 0 ? formatMoney(day.outflow) : '-'}</td>
                        <td class="amount">${formatMoney(day.net)}</td>
                    </tr>
                `; 
            });
            bodyHTML += `</tbody></table>`;
        } else {
            let modeTotal = 0;
            if (mode === 'wallet') {
                modeTotal = balanceData.wallet; 
            } else if (mode === 'expenses') {
                modeTotal = balanceData.expenses; 
            } else {
                modeTotal = balanceData.collect;
            }
            
            bodyHTML += `<div class="total-box">Total Pendiente: ${formatMoney(modeTotal)}</div>`;
            
            bodyHTML += `
                <table>
                    <thead>
                        <tr>
                            <th style="width:30%">Referencia</th>
                            <th style="width:15%">Vencimiento</th>
                            <th style="text-align:right;width:15%">Total Original</th>
                            <th style="text-align:right;width:20%">Pendiente</th>
                            <th style="text-align:right;width:20%">Acumulado</th>
                        </tr>
                    </thead>
                    <tbody>
            `;
            
            let runningAccumulator = 0;
            
            let groupsToProcess = groupedView.type === 'flat' 
                ? [{ key: 'General', label: 'Listado General', total: modeTotal, items: groupedView.data }] 
                : groupedView.data;

            groupsToProcess.forEach(group => {
                const sortedItems = [...group.items]
                    .filter(item => item.status !== 'paid')
                    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
                
                if (sortedItems.length === 0) return;
                
                let groupTitle = '';
                if (groupedView.type === 'client-grouped') { 
                    groupTitle = group.label; 
                    runningAccumulator = 0; 
                } else if (groupedView.type === 'month-grouped') { 
                    groupTitle = group.label; 
                } else if (groupedView.type === 'flat') { 
                    groupTitle = 'Listado General'; 
                } else {
                    groupTitle = new Date(group.key + 'T00:00:00').toLocaleDateString('es-AR');
                }
                
                bodyHTML += `<tr class="group-row"><td colspan="2">${groupTitle}</td><td class="amount" colspan="3">Grupo: ${formatMoney(group.total)}</td></tr>`;
                
                sortedItems.forEach(item => {
                    const details = item.number ? `Ref: ${item.number}` : '';
                    const displayValue = (item.amount - (item.paidAmount||0));
                    runningAccumulator += displayValue;
                    
                    bodyHTML += `
                        <tr>
                            <td>${item.payee} <br/><span style="color:#666;font-size:9px">${details}</span></td>
                            <td class="date">${new Date(item.dueDate+'T00:00:00').toLocaleDateString('es-AR')}</td>
                            <td class="amount">${formatMoney(item.amount)}</td>
                            <td class="amount red">${formatMoney(displayValue)}</td>
                            <td class="amount" style="color:#555;font-weight:bold">${formatMoney(runningAccumulator)}</td>
                        </tr>
                    `;
                });
            });
            bodyHTML += `</tbody></table>`;
        }
        
        handleReportAction(`Reporte ${titleMode}`, bodyHTML, action, `Reporte_${titleMode.replace(/\s+/g, '_')}`);
    };

    const triggerClientReport = (group, action) => {
        const pendingItems = group.items.filter(i => i.status !== 'paid').sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
        if (pendingItems.length === 0) return alert("Este cliente no tiene facturas pendientes.");
        
        const totalPending = pendingItems.reduce((acc, item) => acc + (item.amount - (item.paidAmount || 0)), 0);
        
        let bodyHTML = `
            <h1>Estado de Cuenta</h1>
            <p class="meta">Generado: ${new Date().toLocaleDateString('es-AR')} • SII PALLETS APP</p>
            <div class="client-info">
                <div class="client-name">${group.label}</div>
                <div>Total Pendiente: <strong>${formatMoney(totalPending)}</strong></div>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>Factura / Ref</th>
                        <th>Vencimiento</th>
                        <th style="text-align:center">Estado / Días</th>
                        <th style="text-align:right">Importe Original</th>
                        <th style="text-align:right">A Cuenta / Parcial</th>
                        <th style="text-align:right">Saldo Pendiente</th>
                    </tr>
                </thead>
                <tbody>
        `;
        
        pendingItems.forEach(item => {
            const original = item.amount; 
            const paid = item.paidAmount || 0; 
            const remaining = original - paid; 
            const details = item.number ? `${item.number}` : 'S/N';
            const d = getDays(item.dueDate); 
            const daysText = d < 0 ? `Vencida (${Math.abs(d)} días)` : `Faltan ${d} días`; 
            const daysClass = d < 0 ? 'red' : 'green';
            
            bodyHTML += `
                <tr>
                    <td>${details}</td>
                    <td class="date">${new Date(item.dueDate + 'T00:00:00').toLocaleDateString('es-AR')}</td>
                    <td style="text-align:center; font-size:11px;" class="${daysClass}">${daysText}</td>
                    <td class="amount">${formatMoney(original)}</td>
                    <td class="amount" style="color:#666">${paid > 0 ? formatMoney(paid) : '-'}</td>
                    <td class="amount red">${formatMoney(remaining)}</td>
                </tr>
            `;
        });
        
        bodyHTML += `
                    <tr class="total-row">
                        <td colspan="5" style="text-align:right;">TOTAL A PAGAR:</td>
                        <td class="amount red">${formatMoney(totalPending)}</td>
                    </tr>
                </tbody>
            </table>
            <div style="margin-top: 40px; font-size: 10px; color: #888; text-align: center;">Documento generado automáticamente por SII PALLETS APP</div>
        `;
        
        handleReportAction(`Estado de Cuenta - ${group.label}`, bodyHTML, action, `Estado_Cuenta_${group.label.replace(/\s+/g, '_')}`);
    };

    const triggerCalendarReport = (action) => {
        const days = generateCalendarDays();
        const monthName = currentCalDate.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
        
        const year = currentCalDate.getFullYear(); 
        const month = currentCalDate.getMonth();
        const firstDateStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
        const lastDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(new Date(year, month + 1, 0).getDate()).padStart(2, '0')}`;
        
        const bTotals = {};
        payItems.forEach(item => {
            if(item.dueDate >= firstDateStr && item.dueDate <= lastDateStr && item.status !== 'paid') {
                const bankName = item.bank || 'Sin Banco Especificado';
                if (!bTotals[bankName]) bTotals[bankName] = 0;
                bTotals[bankName] += (item.amount - (item.paidAmount || 0));
            }
        });

        let bodyHTML = `<h1>Proyección Mensual (Pendientes): ${monthName}</h1>`;
        
        if (Object.keys(bTotals).length > 0) {
            bodyHTML += `
                <div style="margin-bottom:20px; padding:10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px;">
                    <h3 style="margin-top:0; font-size:12px; color:#334155; border-bottom:1px solid #cbd5e1; padding-bottom:4px;">Totales de Pagos Pendientes por Banco (Este mes)</h3>
                    <ul style="margin:0; padding-left:20px; font-size:11px; font-family:monospace;">
            `;
            Object.entries(bTotals).sort((a,b)=>b[1]-a[1]).forEach(([bank, total]) => {
                bodyHTML += `<li><strong>${bank}:</strong> ${formatMoney(total)}</li>`;
            });
            bodyHTML += `</ul></div>`;
        }

        bodyHTML += `
            <table>
                <thead>
                    <tr>
                        <th class="date-col">Fecha</th>
                        <th>Ingresos (Pendientes)</th>
                        <th>Egresos (Pendientes)</th>
                        <th>Acumulado</th>
                    </tr>
                </thead>
                <tbody>
        `;
        
        days.forEach(day => {
            if(!day) return;
            
            let inflowHTML = ""; 
            if(day.inflowItems.length > 0) { 
                const pendingInflows = day.inflowItems.filter(i => i.status !== 'paid');
                if (pendingInflows.length > 0) {
                    pendingInflows.forEach(i => { 
                        const ref = i.number ? `Ref: ${i.number}` : ''; 
                        const remaining = i.amount - (i.paidAmount || 0);
                        inflowHTML += `<div style="margin-bottom:6px;"><div style="font-weight:bold; color:#16a34a;">${formatMoney(remaining)}</div><div style="font-size:9px; color:#555;">(${i.payee} ${ref ? '- '+ref : ''})</div></div>`; 
                    }); 
                } else {
                    inflowHTML = "-";
                }
            } else { 
                inflowHTML = "-"; 
            }
            
            let outflowHTML = ""; 
            if(day.outflowItems.length > 0) { 
                const pendingOutflows = day.outflowItems.filter(i => i.status !== 'paid');
                if (pendingOutflows.length > 0) {
                    pendingOutflows.forEach(i => { 
                        const ref = i.number ? `Ref: ${i.number}` : ''; 
                        const bankTag = i.bank ? ` 🏦 ${i.bank}` : '';
                        const remaining = i.amount - (i.paidAmount || 0);
                        outflowHTML += `<div style="margin-bottom:6px;"><div style="font-weight:bold; color:#dc2626;">${formatMoney(remaining)}</div><div style="font-size:9px; color:#555;">(${i.payee} ${ref ? '- '+ref : ''}${bankTag})</div></div>`; 
                    }); 
                } else {
                    outflowHTML = "-";
                }
            } else { 
                outflowHTML = "-"; 
            }
            
            if (inflowHTML !== "-" || outflowHTML !== "-") {
                const acumClass = day.accumulated >= 0 ? 'green-acum' : 'red-acum';
                bodyHTML += `
                    <tr>
                        <td class="date-col">${new Date(day.dateKey+'T00:00:00').toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' })}</td>
                        <td style="text-align:right;">${inflowHTML}</td>
                        <td style="text-align:right;">${outflowHTML}</td>
                        <td class="amount ${acumClass}">${formatMoney(day.accumulated)}</td>
                    </tr>
                `;
            }
        });
        
        bodyHTML += `</tbody></table>`;
        handleReportAction(`Reporte Mensual - ${monthName}`, bodyHTML, action, `Calendario_${monthName.replace(/\s+/g, '_')}`);
    };
    
    const triggerRangeReport = (action) => {
        const { startDate, endDate } = rangeReportModal;
        if (!startDate || !endDate) return alert("Selecciona ambas fechas.");
        if (startDate > endDate) return alert("La fecha de inicio debe ser menor o igual a la fecha de fin.");

        const mappedPay = payItems.map(i => ({ ...i, reportType: 'PAGO', isPositive: false }));
        const mappedExp = expenseItems.map(i => ({ ...i, reportType: 'GASTO', isPositive: false }));
        const mappedCol = collectItems.map(i => ({ ...i, reportType: 'COBRO', isPositive: true }));
        const mappedWal = walletItems.map(i => ({ ...i, reportType: 'CARTERA', isPositive: true }));

        const combined = [...mappedPay, ...mappedExp, ...mappedCol, ...mappedWal]
            .filter(i => i.status !== 'paid' && i.dueDate && i.dueDate >= startDate && i.dueDate <= endDate)
            .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

        if (combined.length === 0) return alert("No hay movimientos pendientes en este rango de fechas.");

        let totalPos = 0;
        let totalNeg = 0;
        
        const bTotals = {};
        combined.forEach(item => {
            if (item.reportType === 'PAGO' && item.status !== 'paid') {
                const bankName = item.bank || 'Sin Banco Especificado';
                if (!bTotals[bankName]) bTotals[bankName] = 0;
                bTotals[bankName] += (item.amount - (item.paidAmount || 0));
            }
        });

        let bodyHTML = `
            <h1>Reporte de Movimientos Pendientes por Fecha</h1>
            <p class="meta">Período: ${new Date(startDate+'T00:00:00').toLocaleDateString('es-AR')} al ${new Date(endDate+'T00:00:00').toLocaleDateString('es-AR')} • Generado: ${new Date().toLocaleDateString('es-AR')}</p>
        `;

        if (Object.keys(bTotals).length > 0) {
            bodyHTML += `
                <div style="margin-bottom:20px; padding:10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px;">
                    <h3 style="margin-top:0; font-size:12px; color:#334155; border-bottom:1px solid #cbd5e1; padding-bottom:4px;">Totales de Pagos Pendientes por Banco (En este rango)</h3>
                    <ul style="margin:0; padding-left:20px; font-size:11px; font-family:monospace;">
            `;
            Object.entries(bTotals).sort((a,b)=>b[1]-a[1]).forEach(([bank, total]) => {
                bodyHTML += `<li><strong>${bank}:</strong> ${formatMoney(total)}</li>`;
            });
            bodyHTML += `</ul></div>`;
        }

        bodyHTML += `
            <table>
                <thead>
                    <tr>
                        <th style="width:15%">Fecha</th>
                        <th style="width:45%">Concepto / Cliente</th>
                        <th style="width:10%">Tipo</th>
                        <th style="text-align:right; width:15%">Ingreso (Pendiente)</th>
                        <th style="text-align:right; width:15%">Egreso (Pendiente)</th>
                    </tr>
                </thead>
                <tbody>
        `;

        combined.forEach(item => {
            const pendingAmount = item.amount - (item.paidAmount || 0);
            
            if (item.isPositive) totalPos += pendingAmount;
            else totalNeg += pendingAmount;

            const bankTag = (!item.isPositive && item.bank) ? `<br/><span style="color:#0284c7;font-size:9px;font-weight:bold;">🏦 ${item.bank}</span>` : '';

            bodyHTML += `
                <tr>
                    <td class="date">${new Date(item.dueDate+'T00:00:00').toLocaleDateString('es-AR')}</td>
                    <td><strong>${item.payee}</strong> ${item.number ? `<br/><span style="color:#666;font-size:9px">Ref: ${item.number}</span>` : ''}${bankTag}</td>
                    <td style="font-size:10px">${item.reportType}</td>
                    <td class="amount green">${item.isPositive ? formatMoney(pendingAmount) : '-'}</td>
                    <td class="amount red">${!item.isPositive ? formatMoney(pendingAmount) : '-'}</td>
                </tr>
            `;
        });

        const balance = totalPos - totalNeg;
        const balanceColor = balance >= 0 ? 'green' : 'red';

        bodyHTML += `
                </tbody>
            </table>
            <div style="margin-top:20px; display:flex; justify-content:space-between; gap:10px; page-break-inside: avoid;">
                <div style="flex:1; padding:15px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; text-align:center;">
                    <span style="display:block; font-size:10px; color:#166534; text-transform:uppercase; font-weight:bold; margin-bottom:5px;">Total Ingresos (Pendientes)</span>
                    <span style="font-size:16px; font-weight:900; color:#15803d;">${formatMoney(totalPos)}</span>
                </div>
                <div style="flex:1; padding:15px; background:#fef2f2; border:1px solid #fecaca; border-radius:8px; text-align:center;">
                    <span style="display:block; font-size:10px; color:#991b1b; text-transform:uppercase; font-weight:bold; margin-bottom:5px;">Total Egresos (Pendientes)</span>
                    <span style="font-size:16px; font-weight:900; color:#b91c1c;">${formatMoney(totalNeg)}</span>
                </div>
                <div style="flex:1; padding:15px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; text-align:center;">
                    <span style="display:block; font-size:10px; color:#334155; text-transform:uppercase; font-weight:bold; margin-bottom:5px;">Balance Neto Proyectado</span>
                    <span style="font-size:18px; font-weight:900;" class="${balanceColor}">${balance >= 0 ? '+' : ''}${formatMoney(balance)}</span>
                </div>
            </div>
        `;

        handleReportAction('Reporte Rango de Fechas', bodyHTML, action, `Reporte_Pendientes_${startDate}_al_${endDate}`);
    };

    // =====================================
    // MANEJADORES DE ACCIÓN
    // =====================================
    const addBankAction = async (e) => {
        e.preventDefault();
        if(!exigirConexion('agregar un banco'))return;
        if(!newBank.trim()) return;
        await addDoc(collection(db, 'bancos_sii', 'main_list', 'items'), { 
            name: newBank.trim(), 
            createdAt: new Date().toISOString() 
        });
        setNewBank("");
    };
    
    const deleteBankAction = async (id) => {
        if(!exigirConexion('eliminar un banco'))return;
        if(confirm("¿Eliminar este banco?")) {
            await deleteDoc(doc(db, 'bancos_sii', 'main_list', 'items', id));
        }
    };

    const handleAddAction = async (e) => {
        e.preventDefault();
        if(!exigirConexion('registrar o editar movimientos'))return;
        let targetCollection = 'cheques_public_shared';
        if(mode === 'collect') targetCollection = 'cobros_public_shared'; 
        if(mode === 'wallet') targetCollection = 'cartera_public_shared'; 
        if(mode === 'expenses') targetCollection = 'gastos_public_shared';
        
        const itemData = { 
            number: newItem.number, amount: parseFloat(newItem.amount), payee: newItem.payee, paidAmount: newItem.paidAmount || 0, 
            subtype: newItem.subtype || 'cheque', category: newItem.category || 'others', status: newItem.status || 'pending', bank: newItem.bank || '' 
        };
        
        if(mode==='collect'){
            try{
                const identidad=identidadFormularioCobro({
                    clienteId:newItem.clienteMaestroId||'',
                    clienteInicialId:newItem.clienteInicialId||'',
                    edicion:Boolean(editingId),clientes:maestroClientes.clientes,listo:maestroClientes.listo
                });
                // El nombre original de una factura histórica no se modifica.
                delete itemData.payee;
                Object.assign(itemData,identidad);
            }catch(err){alert(err?.message||String(err));return;}
        }
        if (editingId) { 
            await updateDoc(doc(db, targetCollection, 'main_list', 'items', editingId), { ...itemData, issueDate: newItem.issueDate, dueDate: newItem.dueDate, monthYear: newItem.monthYear || '' }); 
        } else { 
            if (mode === 'expenses' && newItem.isRecurring && newItem.installments > 1) {
                let baseDate = new Date(newItem.dueDate + 'T00:00:00'); 
                if (isNaN(baseDate.getTime())) baseDate = new Date(); 
                let [baseYear, baseMonth] = newItem.monthYear ? newItem.monthYear.split('-').map(Number) : [baseDate.getFullYear(), baseDate.getMonth() + 1];
                for (let i = 0; i < newItem.installments; i++) {
                    let nextMonth = baseMonth + i; let nextYear = baseYear;
                    while (nextMonth > 12) { nextMonth -= 12; nextYear++; }
                    const currentMonthYear = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
                    let nextDueDateStr = newItem.dueDate;
                    if (newItem.dueDate) { const d = new Date(newItem.dueDate + 'T00:00:00'); d.setMonth(d.getMonth() + i); nextDueDateStr = d.toISOString().split('T')[0]; }
                    const currentPayee = `${newItem.payee} (Cuota ${i + 1}/${newItem.installments})`;
                    const created=await addDoc(collection(db, targetCollection, 'main_list', 'items'), { ...itemData, payee: currentPayee, monthYear: currentMonthYear, dueDate: nextDueDateStr, issueDate: newItem.issueDate, createdAt: new Date().toISOString(), paymentHistory: [] });
                    if(mode==='collect'||mode==='pay')solicitarChequeoPush({kind:mode==='collect'?'cobro':'pago',id:created.id,action:'create'});
                }
            } else { 
                const created=await addDoc(collection(db, targetCollection, 'main_list', 'items'), { ...itemData, issueDate: newItem.issueDate, dueDate: newItem.dueDate, monthYear: newItem.monthYear || '', createdAt: new Date().toISOString(), paymentHistory: [] });
                if(mode==='collect'||mode==='pay')solicitarChequeoPush({kind:mode==='collect'?'cobro':'pago',id:created.id,action:'create'}); 
            }
        }
        setNewItem({ number: '', issueDate: '', dueDate: '', amount: '', payee: '', paidAmount: 0, subtype: 'cheque', category: 'others', status: 'pending', monthYear: '', cashType: 'income', bank: '', isRecurring: false, installments: 2 });
        setEditingId(null); setShowAddForm(false);
        // Cada alta notifica su propio ID. Editar otros datos no genera avisos.
    };

    const handleCashAddAction = async (e) => {
        e.preventDefault();
        if(!exigirConexion('registrar movimientos de caja'))return;
        let desc = newItem.payee; 
        if(newItem.cashType === 'close') {
            const sortedDesc = [...cashItems].sort((a, b) => new Date(b.date) - new Date(a.date));
            const lastOpen = sortedDesc.find(i => i.cashType === 'open');
            const start = lastOpen ? new Date(lastOpen.date).toLocaleDateString('es-AR') : 'Inicio';
            const end = new Date(newItem.issueDate).toLocaleDateString('es-AR');
            desc = `Cierre caja: ${start} al ${end}`;
        }
        await addDoc(collection(db, 'caja_public_shared', 'main_list', 'items'), { date: newItem.issueDate || new Date().toISOString().split('T')[0], description: desc, amount: parseFloat(newItem.amount) || 0, cashType: newItem.cashType, createdAt: new Date().toISOString() });
        setNewItem({ ...newItem, amount: '', payee: '', issueDate: '', cashType: 'income', isRecurring: false, installments: 2 });
        setShowAddForm(false);
    };

    const handleEditAction = (item) => {
        const clienteActual=mode==='collect'?(item.clienteMaestroId||item._siiClienteId||cobrosConCliente.find(c=>c.id===item.id)?._siiClienteId||''):'';
        setNewItem({ 
            number: item.number || '', 
            issueDate: item.issueDate || '', 
            dueDate: item.dueDate || '', 
            amount: item.amount, 
            payee: item.payee, 
            ...(mode==='collect'?{clienteMaestroId:clienteActual,clienteInicialId:clienteActual}:{}),
            paidAmount: item.paidAmount || 0, 
            subtype: item.subtype || (mode === 'collect' ? 'invoice' : 'cheque'), 
            category: item.category || 'others', 
            status: item.status || 'pending', 
            monthYear: item.monthYear || '', 
            bank: item.bank || '', 
            isRecurring: false, 
            installments: 2 
        });
        setEditingId(item.id); 
        setShowAddForm(true);
    };

    const confirmPaymentAction = async () => {
        if(!exigirConexion('confirmar un cobro'))return;
        if(!paymentModal.item) return; 
        const item = paymentModal.item;
        if(item.type==='collect'){
            if(cobroEnCurso.current||operandoCobro)return;
            cobroEnCurso.current=true;setOperandoCobro(true);
            try{
                const ref=doc(db,'cobros_public_shared','main_list','items',item.id);
                const fecha=new Date().toISOString();
                await runTransaction(db,async tx=>{
                    const s=await tx.get(ref);
                    if(!s.exists())throw Error('La factura ya no existe.');
                    tx.update(ref,prepararCobroSeguro(s.data(),item,paymentModal,fecha));
                });
                setPaymentModal({isOpen:false,item:null,method:'transfer',proof:'',type:'total',amount:''});
                solicitarChequeoPush({kind:'cobro',id:String(item.id),action:'payment'});
            }catch(err){alert('No se pudo confirmar el cobro: '+(err?.message||String(err)));}
            finally{cobroEnCurso.current=false;setOperandoCobro(false);}
            return;
        }
        let collectionName = 'gastos_public_shared'; 
        if(item.type === 'collect') collectionName = 'cobros_public_shared'; 
        if(item.type === 'wallet') collectionName = 'cartera_public_shared';
        
        let currentPaid = item.paidAmount || 0; let paidNow = 0; let newStatus = 'pending';
        if (paymentModal.type === 'total') { 
            paidNow = item.amount - currentPaid; currentPaid = item.amount; newStatus = 'paid'; 
        } else { 
            paidNow = parseFloat(paymentModal.amount); 
            if (!isNaN(paidNow)) { currentPaid += paidNow; if (currentPaid >= item.amount) { currentPaid = item.amount; newStatus = 'paid'; } else { newStatus = 'partial'; } } 
        }
        const historyRecord = { amount: paidNow, method: paymentModal.method, proof: paymentModal.proof, date: new Date().toISOString() };
        const newHistory = [...(item.paymentHistory || []), historyRecord];
        await updateDoc(doc(db, collectionName, 'main_list', 'items', item.id), { status: newStatus, paidAmount: currentPaid, paymentHistory: newHistory, paymentDetails: historyRecord });
        setPaymentModal({ isOpen: false, item: null, method: 'transfer', proof: '', type: 'total', amount: '' });
        if(item.type==='collect'||item.type==='pay'){
            solicitarChequeoPush({kind:item.type==='collect'?'cobro':'pago',id:String(item.id),action:'payment'});
        }
    };

    // Solo opera sobre facturas de Cobros. Un único documento en transacción.
    // Anular TODOS los movimientos reabre la factura y conserva auditoría.
    const anularCobroAction = async item => {
        if(!exigirConexion('anular un cobro'))return;
        if(operandoCobro || item.type!=='collect' || item.status!=='paid')return;
        if(!window.confirm('¿Anular todos los cobros de la factura '+(item.number||'sin número')+
            '? La factura volverá a Pendientes por su importe total. Se conservará el registro de la anulación.'))return;
        setOperandoCobro(true);setErrorCobro('');setAvisoCobro(null);
        try{
            const ref=doc(db,'cobros_public_shared','main_list','items',item.id);
            await runTransaction(db,async tx=>{
                const snapshot=await tx.get(ref);
                if(!snapshot.exists())throw Error('La factura ya no existe.');
                const cambios=anularCobrosDeFactura(snapshot.data(),auth.currentUser?.uid||'');
                tx.update(ref,cambios);
            });
            setHistoryModal({isOpen:false,item:null});
            setEdicionCobro(null);
            setAvisoCobro({tipo:'ok',mensaje:'Se anuló el cobro de la factura '+(item.number||'')+
                '. La factura volvió a estar pendiente por su importe total.'});
            // No solicitarChequeoPush: una anulación o corrección administrativa NO es un nuevo cobro.
        }catch(err){
            const mensaje='No se pudo anular el cobro: '+(err?.message||String(err));
            setErrorCobro(mensaje);setAvisoCobro({tipo:'error',mensaje});
        }finally{setOperandoCobro(false);}
    };
    const abrirEdicionCobro = (item,indice) => {
        if(operandoCobro || item?.type!=='collect')return;
        const pago=item.paymentHistory?.[indice];
        if(!pago)return;
        setEdicionCobro({
            id:item.id,numero:item.number||'',payee:item.payee||'',indice,totalFactura:item.amount,
            anterior:{date:pago.date,amount:pago.amount,method:pago.method,proof:pago.proof||''},
            method:pago.method||'transfer',proof:String(pago.proof||''),
            amount:Number(pago.amount||0).toFixed(2)
        });
        setErrorCobro('');
    };
    const guardarEdicionCobro = async () => {
        if(!exigirConexion('corregir un cobro'))return;
        if(!edicionCobro || operandoCobro)return;
        const importeNuevoCentavos=Math.round(Number(edicionCobro.amount)*100);
        const importeAnteriorCentavos=Math.round(Number(edicionCobro.anterior.amount)*100);
        if(!Number.isSafeInteger(importeNuevoCentavos)||importeNuevoCentavos<=0){
            setErrorCobro('Ingresá un importe mayor a cero.');
            return;
        }
        if(edicionCobro.method===edicionCobro.anterior.method &&
            edicionCobro.proof.trim()===String(edicionCobro.anterior.proof||'').trim() &&
            importeNuevoCentavos===importeAnteriorCentavos){
            setEdicionCobro(null);
            setAvisoCobro({tipo:'ok',mensaje:'No había cambios para guardar en el cobro.'});
            return;
        }
        setOperandoCobro(true);setErrorCobro('');
        try{
            const ref=doc(db,'cobros_public_shared','main_list','items',edicionCobro.id);
            await runTransaction(db,async tx=>{
                const snapshot=await tx.get(ref);
                if(!snapshot.exists())throw Error('La factura ya no existe.');
                const cambios=corregirMovimientoCobro(snapshot.data(),edicionCobro.indice,
                    edicionCobro.anterior,{method:edicionCobro.method,proof:edicionCobro.proof,
                        amount:importeNuevoCentavos/100},auth.currentUser?.uid||'');
                tx.update(ref,cambios);
            });
            setEdicionCobro(null);
            setAvisoCobro({tipo:'ok',mensaje:'Cobro actualizado en la factura '+
                (edicionCobro.numero||'')+'. Se recalcularon el total abonado y el saldo. No se enviaron notificaciones.'});
        }catch(err){setErrorCobro('No se pudo corregir el cobro: '+(err?.message||String(err)));}
        finally{setOperandoCobro(false);}
    };
    const historialMostrado=historyModal.item?.type==='collect'
        ?collectItems.find(x=>x.id===historyModal.item.id)||historyModal.item
        :historyModal.item;

    // Abrir con el saldo confirmado por el servidor, incluso justo después de un parcial.
    const abrirFormularioCobro = async (item,type) => {
        if(item.type!=='collect'){setPaymentModal({isOpen:true,item,method:'transfer',proof:'',type,amount:''});return;}
        if(aperturaCobro.current||cobroEnCurso.current||operandoCobro||!exigirConexion('consultar el saldo de la factura'))return;
        aperturaCobro.current=true;
        try{
            const snapshot=await getDocFromServer(doc(db,'cobros_public_shared','main_list','items',item.id));
            if(!snapshot.exists()||snapshot.metadata.hasPendingWrites)throw Error('No se pudo confirmar el estado actual de la factura.');
            const data=snapshot.data();
            const vigente={...data,id:snapshot.id,type:'collect',dueDate:data.dueDate||data.date,subtype:data.subtype||'invoice'};
            if(vigente.status==='paid'||Math.round(Number(vigente.amount)*100)<=Math.round(Number(vigente.paidAmount||0)*100))throw Error('Esta factura ya no tiene saldo pendiente.');
            setPaymentModal({isOpen:true,item:vigente,method:'transfer',proof:'',type,amount:''});
        }catch(err){alert('No se pudo abrir el cobro: '+(err?.message||String(err)));}
        finally{aperturaCobro.current=false;}
    };
    const markFullPaymentAction = item=>abrirFormularioCobro(item,'total');
    const markPartialPaymentAction = item=>abrirFormularioCobro(item,'partial');
    
    const deleteItemAction = async (item) => {
        if(!exigirConexion('eliminar un movimiento'))return;
        if(!confirm('¿Eliminar?')) return;
        let collectionName = 'cobros_public_shared'; 
        if(item.type === 'wallet') collectionName = 'cartera_public_shared'; 
        if(item.type === 'expense') collectionName = 'gastos_public_shared'; 
        if(item.type === 'cash') collectionName = 'caja_public_shared';
        await deleteDoc(doc(db, collectionName, 'main_list', 'items', item.id));
        // Borrar no dispara una lectura global de Cobros/Pagos.
    };

    const changeMode = (newMode) => {
        setMode(newMode);
        setPayTab('pendientes');
        setShowAddForm(false);
        setEditingId(null);
        setShowNotifPanel(false);
        if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
    };
    const crearDesdeAccesoRapido=(accion)=>{
      if(accion==='quote'){changeMode('quotesPDF');return;}
      if(accion==='remito'){changeMode('remitos');return;}
      if(accion==='collect'){
        changeMode('collect');
        setNewItem({number:'',issueDate:'',dueDate:'',amount:'',payee:'',paidAmount:0,
          subtype:'invoice',category:'others',status:'pending',monthYear:'',
          cashType:'income',bank:'',isRecurring:false,installments:2});
        setShowAddForm(true);
        return;
      }
      if(accion==='cash'){
        changeMode('cashbox');
        setNewItem(prev=>({...prev,amount:'',payee:'',cashType:'income'}));
        setShowAddForm(true);
      }
    };
    const seleccionarResultadoBusqueda=(item)=>{
      if(!item)return;
      if(item.mode==='quotesPDF'){
        setBusquedaCotizacionExterna({texto:item.clave||item.titulo,version:Date.now()});
        changeMode('quotesPDF');
      }else if(item.mode==='collect'){
        changeMode('collect');
        setActiveFilter('all');
        setSelectedDateFilter(null);
        setSearchTerm(String(item.clave||item.titulo||'').slice(0,140));
      }else if(item.mode==='pay'){
        changeMode('pay');
        setFocoPago(String(item.clave||item.titulo||'').slice(0,140));
      }
    };

    // La campanita lleva a la sección y, cuando hay una referencia disponible,
    // la busca en el listado correspondiente. No modifica registros financieros.
    const abrirDesdeNotificacion = (aviso) => {
        if(aviso?.categoria === 'new_quote' || aviso?.tipo === 'presupuesto'){
            changeMode('quotesPDF');
            return;
        }
        if(aviso?.tipo === 'cobro' || aviso?.categoria?.includes('collect')){
            changeMode('collect');
            setActiveFilter('all');
            setSelectedDateFilter(null);
            const item=collectItems.find(x=>String(x.id)===String(aviso.movimientoId||''));
            const pista=item?.number || item?.payee || (aviso.detalle||'').split(' · ')[0];
            setSearchTerm(String(pista||'').slice(0,100));
        } else {
            changeMode('pay');
            const pista=(aviso.detalle||'').split(' · ')[0]||aviso.movimientoId||'';
            setFocoPago(String(pista).slice(0,100));
        }
    };

    useEffect(()=>{
        if(mode!=='pay'||!focoPago)return undefined;
        const enviar=()=>pagosIframeRef.current?.contentWindow?.postMessage({
            type:'SII_FOCUS_PAYMENT_V1',text:focoPago
        },window.location.origin);
        const id=setTimeout(enviar,250);
        return ()=>clearTimeout(id);
    },[mode,focoPago]);

    useEffect(()=>{
        const recibirReporte=event=>{
            if(event.origin!==window.location.origin ||
               event.source!==pagosIframeRef.current?.contentWindow ||
               event.data?.type!=='SII_PRINT_REPORT_V1')return;
            const html=String(event.data.html||'').slice(0,350000);
            if(!html)return;
            abrirVisorImpresion({
                titulo:String(event.data.titulo||'Reporte de Pagos').slice(0,110),
                contenido:html,nombreArchivo:String(event.data.nombre||'Pagos').slice(0,100),
                css:'body,.report-container{font-family:Arial,sans-serif;color:#1f2937;font-size:12px;line-height:1.5;background:#fff}h2{font-size:17px;color:#174f9b;margin-bottom:12px}table{width:100%;border-collapse:collapse;margin-top:14px}th,td{border-bottom:1px solid #dbe3ed;padding:7px;text-align:left;vertical-align:top}th{background:#eff6ff;font-weight:bold}.no-print,button,.close-modal{display:none!important}.amount{text-align:right}.modal-content,.modal-body{padding:8px;width:100%;box-shadow:none;border:0}'
            });
        };
        window.addEventListener('message',recibirReporte);
        return ()=>window.removeEventListener('message',recibirReporte);
    },[]);

    // Abre el registro exacto desde el desglose de IVA, sin crear otra factura.
    const abrirFacturaDesdeFacturacion = (factura) => {
        changeMode('collect');
        setActiveFilter('all');
        setSelectedDateFilter(null);
        setSearchTerm('');
        handleEditAction(factura);
    };

    useEffect(() => {
        if (mode === 'collect' && showAddForm && editingId) {
            document.getElementById('sii-movimiento-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, [mode, showAddForm, editingId]);

    const cerrarSesionSii=async()=>{
        if(!online){
            window.alert('Para cerrar sesión y desvincular las notificaciones de este equipo, conectate primero a Internet.');
            return;
        }
        try{
            await desvincularPushDeEsteEquipo();
        }catch(error){
            const seguir=window.confirm('No se pudieron desactivar las notificaciones en este equipo: '+
              (error?.message||'Error')+'. Si cerrás sesión podrían seguir llegando avisos. ¿Cerrar de todos modos?');
            if(!seguir)return;
        }
        await signOut(auth);
        setUser(null);
        setMode('home');
    };

    // Mantener el acceso anterior hasta que se aprovisione Firebase y se habilite
    // VITE_SII_LOGIN_REQUIRED en Netlify. No bloquear usuarios por una cuenta inexistente.
    if(LOGIN_REQUIRED&&!authReady)return <div className="min-h-[100dvh] flex items-center justify-center text-slate-600">Verificando acceso seguro…</div>;
    if(LOGIN_REQUIRED&&!EMAILS_AUTORIZADOS.length)return <div role="alert" className="p-6 text-rose-700 font-bold">
      El acceso de SII PALLETS todavía no está configurado en Netlify (VITE_SII_ALLOWED_EMAILS).
    </div>;
    if(LOGIN_REQUIRED&&!user)return <LoginSii/>;

    // EL TRUCO 100% PANTALLA COMPLETA: w-full min-h-screen sin límites
    return (
        <div className={'sii-pro-app sii-erp-shell w-full min-h-screen relative pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-8'+(sidebarMinimizado?' sii-sidebar-collapsed':'')}>
            <ProWorkspace mode={mode} onNavigate={changeMode} onOpenNotification={abrirDesdeNotificacion}
               onQuickAction={crearDesdeAccesoRapido} onSelectSearch={seleccionarResultadoBusqueda}
              user={LOGIN_REQUIRED?user:null} onLogout={cerrarSesionSii} online={online}
              collectItems={collectItems} payItems={payItems} pagosAvanzados={pagosAvanzados}
              searchTerm={searchTerm} setSearchTerm={setSearchTerm}
              sidebarMinimizado={sidebarMinimizado} setSidebarMinimizado={setSidebarMinimizado} />
            {/* Contenedor sin márgenes estrictos */}
            <div className="sii-pro-main">
                {!online&&<div role="status" className="mb-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 p-3 sm:p-4 text-sm">
                    <strong className="block">Sin conexión · Modo consulta</strong>
                    Estás viendo los datos que se sincronizaron previamente en este dispositivo.
                    Podés buscar registros, consultar saldos, preparar una cotización como borrador local e imprimir remitos con los datos disponibles en este equipo.
                    Para confirmar cobros, pagos, anulaciones o emitir cotizaciones oficiales necesitás Internet.
                </div>}
                
                <Suspense fallback={<div role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-semibold text-slate-600 shadow-sm">Cargando sección de SII PALLETS…</div>}>
                {/* Inicio gerencial: solo lectura de los registros que la app ya cargó. */}
                {mode === 'home' && <InicioGestion
                    collectItems={collectItems} pagosAvanzados={pagosAvanzados}
                    onNavigate={changeMode} onQuickAction={crearDesdeAccesoRapido} online={online}/>}
                {/* PORTAL A PANTALLA COMPLETA: APLICACIÓN AVANZADA DE PAGOS */}
                {mode === 'pay' && (online?
                    <div className="w-full h-[calc(100dvh-190px)] min-h-[320px] md:h-[calc(100vh-140px)] bg-white sm:rounded-2xl shadow-xl overflow-hidden animate-fade-in border-0 sm:border border-gray-200">
                        <iframe ref={pagosIframeRef} src="/pagos.html" title="Control de Pagos Avanzado" onLoad={()=>{if(focoPago)pagosIframeRef.current?.contentWindow?.postMessage({type:'SII_FOCUS_PAYMENT_V1',text:focoPago},window.location.origin);}} className="w-full h-full border-none outline-none bg-[#f8fafc]"></iframe>
                    </div>:
                    <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 shadow-sm space-y-3">
                        <h2 className="font-black text-xl text-slate-900">Pagos · Consulta sin Internet</h2>
                        <p className="text-sm text-slate-600">Listado local de los últimos datos de Pagos disponibles. No se pueden registrar, editar ni cancelar pagos sin conexión.</p>
                        {pagosAvanzados.error&&<p className="text-sm text-amber-800">{pagosAvanzados.error}</p>}
                        {!pagosAvanzados.items.length?<p className="text-sm text-slate-500">No hay pagos almacenados en este dispositivo. Abrí Pagos una vez con Internet para descargarlos.</p>:
                            <div className="max-h-[65dvh] overflow-auto divide-y divide-slate-100">
                                {pagosAvanzados.items.map((p,i)=><div key={p.id||i} className="flex flex-wrap justify-between gap-2 py-3">
                                    <div className="min-w-0">
                                        <strong className="text-sm text-slate-900">{p.nombre||p.proveedor||'Sin proveedor'}</strong>
                                        <p className="text-xs text-slate-500">N.º {p.nro||'—'} · {p.fechaVencimiento||p.fecha||'Sin fecha'} · {p.estado||'Pendiente'}</p>
                                    </div>
                                    <strong className="text-sm text-slate-900">{formatMoney(Number(p.importe)||0)}</strong>
                                </div>)}
                            </div>}
                    </section>
                )}

                {mode === 'quotesPDF' && <PresupuestosPDF externalSearch={busquedaCotizacionExterna}/>}
                {mode === 'remitos' && <Remitos />}
                {mode === 'migration' && <TransferenciaFirestore rol="destino" exportarOrigenes={conectarBasesOriginales} />}

                {mode === 'billing' && (
                    <Facturacion 
                        collectItems={collectItems} 
                        theme={theme} 
                        onEditInvoice={abrirFacturaDesdeFacturacion} 
                    />
                )}

                {mode === 'pallets' && (
                    <Pallets 
                        theme={theme}
                        produccionMensual={produccionMensual}
                        costosMadres={costosMadres}
                        palletsTemplates={palletsTemplates}
                        presupuestos={presupuestos}
                    />
                )}

                {mode === 'cashbox' && (
                    <Caja 
                        cashData={cashData}
                        showAddForm={showAddForm}
                        setShowAddForm={setShowAddForm}
                        newItem={newItem}
                        setNewItem={setNewItem}
                        handleCashAdd={handleCashAddAction}
                    />
                )}

                {mode === 'balance' && (
                    <Balance pagosAvanzados={pagosAvanzados} collectItems={collectItems}/>
                )}

                {/* Movimientos Viejos (Solo se renderiza para Cobros, Gastos y Cartera) */}
                {(mode === 'collect' || mode === 'wallet' || mode === 'expenses') && (
                    <Movimientos 
                        mode={mode}
                        theme={theme}
                        payTab={payTab}
                        setPayTab={setPayTab}
                        totalRealizados={totalRealizados}
                        balanceData={balanceData}
                        dashboardData={dashboardData}
                        activeFilter={activeFilter}
                        setActiveFilter={setActiveFilter}
                        triggerMainReport={triggerMainReport}
                        showAddForm={showAddForm}
                        setShowAddForm={setShowAddForm}
                        setEditingId={setEditingId}
                        editingId={editingId}
                        newItem={newItem}
                        setNewItem={setNewItem}
                        handleAdd={handleAddAction}
                        banks={banks}
                        getDays={getDays}
                        markFullPayment={markFullPaymentAction}
                        markPartialPayment={markPartialPaymentAction}
                        setHistoryModal={setHistoryModal}
                        anularCobro={anularCobroAction}
                        operandoCobro={operandoCobro}
                        avisoCobro={avisoCobro}
                        deleteItem={deleteItemAction}
                        handleEdit={handleEditAction}
                        groupedView={groupedView}
                        expandedGroups={expandedGroups}
                        setExpandedGroups={setExpandedGroups}
                        triggerClientReport={triggerClientReport}
                        collectItems={mode==='collect'?cobrosConCliente:collectItems}
                        maestroClientes={maestroClientes}
                        online={online}
                        selectedDateFilter={selectedDateFilter}
                        setSelectedDateFilter={setSelectedDateFilter}
                        newBank={newBank}
                        setNewBank={setNewBank}
                        addBank={addBankAction}
                        deleteBank={deleteBankAction}
                    />
                )}
                </Suspense>
            </div>
            <NavegacionMovil modo={mode} cambiarModo={changeMode}/>

            {/* MODALES GLOBALES */}
            {paymentModal.isOpen && (
                <div className="fixed inset-0 modal-overlay z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm max-h-[90dvh] overflow-y-auto animate-fade-in">
                        <h3 className="text-lg font-bold text-gray-800 mb-4">Confirmar {paymentModal.item.type === 'collect' ? 'Cobro' : 'Pago'}</h3>
                        <div className="bg-gray-50 p-3 rounded-lg mb-4 text-sm text-gray-600">
                            <p><strong>{paymentModal.item.payee}</strong></p>
                            <p>Nº: {paymentModal.item.number || '-'}</p>
                            <p>Vencimiento: {new Date(paymentModal.item.dueDate+'T00:00:00').toLocaleDateString('es-AR')}</p>
                            {(() => {
                                const d = getDays(paymentModal.item.dueDate);
                                if (d < 0) return <p className="text-red-500 font-bold mt-1">(Vencida hace {Math.abs(d)} días)</p>;
                                return null;
                            })()}
                            <div className="mt-2 pt-2 border-t border-gray-200">
                                Total Original: {formatMoney(paymentModal.item.amount)}<br/>
                                <span className="text-red-500 font-bold">Resta Cancelar: {formatMoney(paymentModal.item.amount - (paymentModal.item.paidAmount||0))}</span>
                            </div>
                        </div>
                        <div className="space-y-4">
                            <div className="flex gap-2">
                                <button onClick={() => setPaymentModal({...paymentModal, type: 'total'})} className={`flex-1 py-2 rounded-lg border font-bold text-xs transition-colors ${paymentModal.type === 'total' ? 'bg-blue-100 border-blue-500 text-blue-700' : 'bg-gray-50 border-gray-200 text-gray-500'}`}>TOTAL</button>
                                <button onClick={() => setPaymentModal({...paymentModal, type: 'partial'})} className={`flex-1 py-2 rounded-lg border font-bold text-xs transition-colors ${paymentModal.type === 'partial' ? 'bg-blue-100 border-blue-500 text-blue-700' : 'bg-gray-50 border-gray-200 text-gray-500'}`}>PARCIAL</button>
                            </div>
                            {paymentModal.type === 'partial' && (
                                <div>
                                    <label className="text-xs text-gray-500 block mb-1">Monto a Ahora</label>
                                    <input type="number" step="0.01" className="w-full p-2 border rounded-lg font-bold text-gray-800 focus:ring-2 focus:ring-blue-500 outline-none" placeholder="$ 0.00" value={paymentModal.amount} onChange={e => setPaymentModal({...paymentModal, amount: e.target.value})}/>
                                </div>
                            )}
                            <div>
                                <label className="text-xs text-gray-500 block mb-1">Medio</label>
                                {paymentModal.item.type==='collect'?<SelectorMedioCobro valor={paymentModal.method} catalogo={catalogoMedios} disabled={operandoCobro}
                                    onChange={method=>setPaymentModal(v=>({...v,method}))}/>:
                                <select className="w-full p-2 border rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none" value={paymentModal.method} onChange={e => setPaymentModal({...paymentModal, method: e.target.value})}>
                                    <option value="transfer">Transferencia</option>
                                    <option value="cheque">Cheque</option>
                                    <option value="echeq">E-Cheq</option>
                                    <option value="cash">Efectivo</option>
                                </select>}
                            </div>
                            <div>
                                <label className="text-xs text-gray-500 block mb-1">Nº Comprobante / Nota</label>
                                <input type="text" className="w-full p-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Opcional" value={paymentModal.proof} onChange={e => setPaymentModal({...paymentModal, proof: e.target.value})}/>
                            </div>
                        </div>
                        <div className="mt-6 flex gap-2">
                            <button onClick={() => setPaymentModal({isOpen:false, item:null, method:'transfer', proof:'', type: 'total', amount: ''})} className="flex-1 py-2 border rounded-lg text-gray-500 hover:bg-gray-50 font-bold transition-colors">Cancelar</button>
                            <button onClick={confirmPaymentAction} disabled={operandoCobro} className="flex-1 py-2 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 transition-colors">Confirmar</button>
                        </div>
                    </div>
                </div>
            )}

            {historyModal.isOpen && historialMostrado && (
                <div className="fixed inset-0 modal-overlay z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md max-h-[90dvh] overflow-y-auto animate-fade-in relative">
                        <button onClick={() => setHistoryModal({isOpen: false, item: null})} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"><IconX className="w-5 h-5"/></button>
                        <h3 className="text-lg font-bold text-gray-800 mb-2 flex items-center gap-2"><IconEye className="text-purple-500"/> Historial de Cobros y Pagos</h3>
                        <p className="text-sm font-bold text-gray-600 mb-4">{historialMostrado.payee} {historialMostrado.number && <span className="font-mono text-gray-400 ml-2">#{historialMostrado.number}</span>}</p>
                        <div className="bg-gray-50 rounded-xl p-4 mb-4 flex justify-between text-sm shadow-inner border border-gray-200">
                            <div><span className="block text-[10px] uppercase text-gray-500">Total Original</span><span className="font-bold">{formatMoney(historialMostrado.amount)}</span></div>
                            <div><span className="block text-[10px] uppercase text-gray-500">Abonado</span><span className="font-bold text-green-600">{formatMoney(historialMostrado.paidAmount || 0)}</span></div>
                            <div className="text-right"><span className="block text-[10px] uppercase text-gray-500">Saldo Pendiente</span><span className="font-bold text-red-500">{formatMoney(historialMostrado.amount - (historialMostrado.paidAmount || 0))}</span></div>
                        </div>
                        <div className="max-h-60 overflow-y-auto space-y-2">
                            {(!historialMostrado.paymentHistory || historialMostrado.paymentHistory.length === 0) ? (
                                <p className="text-center text-gray-400 text-xs py-4 italic">No hay pagos registrados para este comprobante.</p>
                            ) : (
                                historialMostrado.paymentHistory.map((h, i) => (
                                    <div key={i} className="flex flex-wrap justify-between items-center gap-2 p-3 border border-gray-100 rounded-lg bg-white shadow-sm hover:shadow transition-shadow">
                                        <div>
                                            <p className="text-xs font-bold text-gray-800">{new Date(h.date).toLocaleDateString('es-AR')} <span className="text-gray-400 font-normal ml-1">• {nombreMedioCobro(h.method)}</span></p>
                                            {h.proof && <p className="text-[10px] text-gray-500 mt-0.5">Ref/Comprobante: <span className="font-mono text-gray-700">{h.proof}</span></p>}
                                        </div>
                                        <div className="flex items-center flex-wrap gap-2">
                                            <div className="font-black text-green-600">{formatMoney(h.amount)}</div>
                                            {historialMostrado.type==='collect' && <button type="button" disabled={operandoCobro}
                                                onClick={()=>abrirEdicionCobro(historialMostrado,i)}
                                                className="rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-40">
                                                Editar cobro
                                            </button>}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                        {historialMostrado.type==='collect' &&
                            (historialMostrado.historialAnulacionesCobro||[]).length>0&&
                            <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200">
                                <p className="text-xs font-extrabold text-amber-900 mb-2">Anulaciones anteriores</p>
                                {(historialMostrado.historialAnulacionesCobro||[]).slice().reverse().map((anulacion,index)=>
                                    <p key={index} className="text-xs text-amber-900 border-t border-amber-200 py-2">
                                        {new Date(anulacion.fecha).toLocaleDateString('es-AR')} · {formatMoney(anulacion.importeAnulado)} anulado · {anulacion.pagos?.length||0} movimiento(s)
                                    </p>)}
                            </div>}
                        {historialMostrado.type==='collect'&&historialMostrado.status==='paid'&&
                            <button type="button" disabled={operandoCobro} onClick={()=>anularCobroAction(historialMostrado)}
                                className="w-full mt-4 px-4 py-3 rounded-xl border border-rose-300 bg-rose-50 font-bold text-sm text-rose-800 hover:bg-rose-100 disabled:opacity-50">
                                Anular todos los cobros y volver a pendiente
                            </button>}
                        {errorCobro&&<p role="alert" className="text-xs text-rose-800 bg-rose-50 p-3 mt-3 rounded-lg">{errorCobro}</p>}
                        <div className="mt-6">
                            <button onClick={() => setHistoryModal({isOpen: false, item: null})} className="w-full py-3 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition-colors">Cerrar</button>
                        </div>
                    </div>
                </div>
            )}

            {edicionCobro&&<div className="fixed inset-0 bg-slate-950/60 z-[80] flex items-center justify-center p-3">
                <section role="dialog" aria-modal="true" aria-label="Editar importe y datos del cobro"
                    className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4">
                    <div>
                        <h3 className="font-black text-lg text-slate-900">Editar cobro registrado</h3>
                        <p className="text-sm text-slate-600 mt-1">{edicionCobro.payee} · Factura {edicionCobro.numero}</p>
                        <p className="text-xs text-slate-500 mt-1">Total de la factura: {formatMoney(edicionCobro.totalFactura)} · El saldo se recalcula al guardar.</p>
                    </div>
                    <label className="block text-sm font-bold text-slate-700">Importe del cobro
                        <input type="number" inputMode="decimal" min="0.01" step="0.01" required
                            value={edicionCobro.amount}
                            onChange={e=>setEdicionCobro(v=>({...v,amount:e.target.value}))}
                            className="block w-full mt-2 bg-white rounded-xl border border-slate-300 p-3"/>
                    </label>
                    <div className="space-y-2"><p className="text-sm font-bold text-slate-700">Medio de cobro</p>
                        <SelectorMedioCobro valor={edicionCobro.method} catalogo={catalogoMedios} disabled={operandoCobro}
                            onChange={method=>setEdicionCobro(v=>v?({...v,method}):v)}/>
                    </div>
                    <label className="block text-sm font-bold text-slate-700">N.º de comprobante / Nota (opcional)
                        <input type="text" maxLength={180} value={edicionCobro.proof}
                            onChange={e=>setEdicionCobro(v=>({...v,proof:e.target.value}))}
                            className="block w-full mt-2 bg-white rounded-xl border border-slate-300 p-3"/>
                    </label>
                    <p className="text-xs text-slate-500">La diferencia se suma o resta del total abonado. No podrás superar el importe original de la factura. Se guarda auditoría y no se envían notificaciones push.</p>
                    {errorCobro&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{errorCobro}</p>}
                    <div className="flex gap-2">
                        <button type="button" disabled={operandoCobro} onClick={()=>{setEdicionCobro(null);setErrorCobro('');}}
                            className="flex-1 rounded-xl bg-slate-100 text-slate-800 px-4 py-3 text-sm font-bold disabled:opacity-50">Cancelar</button>
                        <button type="button" disabled={operandoCobro} onClick={guardarEdicionCobro}
                            className="flex-1 rounded-xl bg-blue-800 text-white px-4 py-3 text-sm font-bold disabled:opacity-50">
                            {operandoCobro?'Guardando…':'Guardar corrección'}
                        </button>
                    </div>
                </section>
            </div>}
            {rangeReportModal.isOpen && (
                <div className="fixed inset-0 modal-overlay z-50 flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2"><IconFileText className="text-blue-500 w-5 h-5"/> Reporte por Fechas</h3>
                            <button onClick={() => setRangeReportModal({...rangeReportModal, isOpen: false})} className="text-gray-400 hover:text-gray-600"><IconX className="w-5 h-5"/></button>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label className="text-xs text-gray-500 block mb-1 font-bold">Fecha Inicio</label>
                                <input type="date" className="w-full p-3 bg-gray-50 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-gray-700" value={rangeReportModal.startDate} onChange={e => setRangeReportModal({...rangeReportModal, startDate: e.target.value})} />
                            </div>
                            <div>
                                <label className="text-xs text-gray-500 block mb-1 font-bold">Fecha Fin</label>
                                <input type="date" className="w-full p-3 bg-gray-50 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-gray-700" value={rangeReportModal.endDate} onChange={e => setRangeReportModal({...rangeReportModal, endDate: e.target.value})} />
                            </div>
                            <div className="flex gap-2 mt-4 pt-2 border-t">
                                <button onClick={() => {triggerRangeReport('download'); setRangeReportModal({...rangeReportModal, isOpen: false});}} className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 py-3 rounded-xl font-bold flex justify-center items-center gap-2 transition-colors"><IconDownload className="w-4 h-4"/> PDF</button>
                                <button onClick={() => {triggerRangeReport('print'); setRangeReportModal({...rangeReportModal, isOpen: false});}} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold flex justify-center items-center gap-2 transition-colors"><IconPrinter className="w-4 h-4"/> Imprimir</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {showCalendar && (
                <div className="fixed inset-0 modal-overlay z-50 flex items-center justify-center p-2">
                    <div className="bg-white w-full h-full max-w-4xl rounded-xl shadow-2xl flex flex-col overflow-hidden animate-fade-in">
                        <div className="bg-violet-600 text-white p-4 flex justify-between items-center shadow-md z-10">
                            <h2 className="font-bold text-lg flex items-center gap-2"><IconCalendar className="w-6 h-6"/> Calendario Financiero</h2>
                            <div className="flex gap-2">
                                <button onClick={() => triggerCalendarReport('print')} className="p-2 bg-white/20 rounded-full hover:bg-white/30 transition-colors" title="Imprimir Calendario"><IconPrinter className="w-5 h-5"/></button>
                                <button onClick={() => triggerCalendarReport('download')} className="p-2 bg-white/20 rounded-full hover:bg-white/30 transition-colors" title="Descargar Calendario PDF"><IconDownload className="w-5 h-5"/></button>
                                <div className="w-px bg-white/30 mx-1"></div>
                                <button onClick={() => setShowCalendar(false)} className="p-2 bg-red-500/80 rounded-full hover:bg-red-500 transition-colors"><IconX className="w-5 h-5"/></button>
                            </div>
                        </div>
                        <div className="flex justify-between items-center p-4 bg-gray-50 border-b">
                            <button onClick={() => changeMonth(-1)} className="p-2 rounded hover:bg-gray-200"><IconChevronLeft className="w-6 h-6 text-gray-600"/></button>
                            <span className="font-black text-xl text-gray-700 capitalize">{currentCalDate.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</span>
                            <button onClick={() => changeMonth(1)} className="p-2 rounded hover:bg-gray-200"><IconChevronRight className="w-6 h-6 text-gray-600"/></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-2 sm:p-4 bg-gray-100">
                            <div className="calendar-grid mb-2">
                                {['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'].map(d => ( <div key={d} className="text-center text-xs font-bold text-gray-400 uppercase py-1">{d}</div> ))}
                            </div>
                            <div className="calendar-grid">
                                {generateCalendarDays().map((day, i) => {
                                    if (!day) return <div key={i} className="bg-transparent"></div>;
                                    const isToday = new Date().toDateString() === new Date(day.dateKey+'T00:00:00').toDateString();
                                    const hasActivity = day.inflow > 0 || day.outflow > 0;
                                    return (
                                        <button key={i} onClick={() => { setSelectedDateFilter(day.dateKey); setShowCalendar(false); }} className={`calendar-day bg-white rounded-lg border border-gray-200 p-1 flex flex-col justify-between hover:border-violet-400 hover:shadow-md transition-all ${isToday ? 'ring-2 ring-violet-500 bg-violet-50' : ''}`}>
                                            <div className={`text-right font-bold ${isToday ? 'text-violet-700' : 'text-gray-400'} mb-1`}>{day.day}</div>
                                            {hasActivity ? (
                                                <>
                                                    <div className="flex justify-between items-center text-[9px] mb-0.5"><span className="text-emerald-600 font-bold">In</span><span className="text-emerald-600">{day.inflow > 0 ? formatMoney(day.inflow).replace('$','') : '-'}</span></div>
                                                    <div className="flex justify-between items-center text-[9px] mb-1"><span className="text-red-500 font-bold">Out</span><span className="text-red-500">{day.outflow > 0 ? formatMoney(day.outflow).replace('$','') : '-'}</span></div>
                                                    <div className={`text-center font-bold text-[10px] border-t pt-1 ${day.net >= 0 ? 'text-green-700' : 'text-red-700'}`}>{day.net > 0 ? '+' : ''}{formatMoney(day.net).replace('$','')}</div>
                                                </>
                                            ) : ( <div className="text-center text-gray-300 text-[10px] mb-2">-</div> )}
                                            <div className={`text-center text-[10px] font-black mt-auto pt-1 border-t border-dashed border-gray-200 ${day.accumulated >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatMoney(day.accumulated).replace('$','')}</div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="p-3 bg-white border-t flex justify-end">
                             <button onClick={() => setShowCalendar(false)} className="bg-gray-200 text-gray-700 px-6 py-2 rounded-xl font-bold hover:bg-gray-300 transition-colors">Volver</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
