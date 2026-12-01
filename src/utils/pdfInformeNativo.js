/* PDF nativo para informes de SII PALLETS.
 * No rasteriza HTML: conserva números, facturas, texto y tablas seleccionables.
 * Evita PDFs vacíos producidos por html2canvas en Safari/PWA y con superposiciones.
 */
const normalizar=s=>String(s||'').replace(/\s+/g,' ').trim();
const textoCelda=celda=>{
  const partes=[];
  for(const nodo of celda.childNodes){
    if(nodo.nodeType===3){
      const s=normalizar(nodo.textContent);
      if(s)partes.push(s);
    }else if(nodo.nodeType===1){
      const t=normalizar(nodo.textContent);
      if(t)partes.push((nodo.classList?.contains('sii-pago-linea')?'\n':' ')+t);
    }
  }
  return partes.join(' ').replace(/ *\n */g,'\n').trim();
};
const tieneClase=(n,clase)=>Boolean(n?.classList?.contains(clase));

export async function generarPdfInformeNativo({titulo,contenido}){
  if(typeof document==='undefined')throw Error('El PDF solo se puede generar desde la aplicación.');
  const root=document.createElement('div');
  root.innerHTML=String(contenido||'');
  root.querySelectorAll('style,script').forEach(n=>n.remove());
  if(normalizar(root.textContent).length<12)throw Error('El informe no contiene datos suficientes para generar el PDF.');

  const {jsPDF}=await import('jspdf');
  const tablas=[...root.querySelectorAll('table')];
  const maxCols=Math.max(0,...tablas.flatMap(t=>[...t.querySelectorAll('tr')].map(r=>
    [...r.children].reduce((n,c)=>n+Math.max(1,Number(c.getAttribute('colspan'))||1),0))));
  const landscape=Boolean(root.querySelector('.sii-cuenta-cliente'))||maxCols>=6;
  const pdf=new jsPDF({orientation:landscape?'landscape':'portrait',unit:'mm',format:'a4',compress:true});
  const pageW=pdf.internal.pageSize.getWidth(),pageH=pdf.internal.pageSize.getHeight();
  const left=12,right=12,top=15,bottom=14,width=pageW-left-right;
  let y=top;
  let contentRows=0;

  const setText=(size=9,bold=false,color=[30,41,59])=>{
    pdf.setFont('helvetica',bold?'bold':'normal');
    pdf.setFontSize(size);pdf.setTextColor(...color);
  };
  const newPage=()=>{
    pdf.addPage();y=top;
    setText(7,true,[100,116,139]);
    pdf.text('SII PALLETS · INFORME',left,9);
  };
  const ensure=h=>{if(y+h>pageH-bottom)newPage();};
  const wrap=(t,w,size)=>{
    setText(size);
    const out=[];
    for(const linea of String(t||'').split('\n')){
      const v=pdf.splitTextToSize(linea||' ',Math.max(5,w));
      out.push(...(v.length?v:[' ']));
    }
    return out;
  };
  const drawText=(t,{size=9,bold=false,color=[30,41,59],spaceBefore=1,spaceAfter=2,align='left'}={})=>{
    const lines=wrap(normalizar(t),width,size);
    const lh=size*.41+1.1;
    const h=lines.length*lh+spaceBefore+spaceAfter;
    ensure(h);
    y+=spaceBefore;
    setText(size,bold,color);
    for(const line of lines){
      if(align==='right')pdf.text(line,pageW-right,y,{align:'right'});
      else pdf.text(line,left,y);
      y+=lh;
    }
    y+=spaceAfter;
  };
  const drawBand=(t,{font=9,color=[30,58,138],bg=[219,234,254]}={})=>{
    const lines=wrap(normalizar(t),width-7,font);
    const lh=font*.4+1.2,h=Math.max(9,lines.length*lh+4);
    ensure(h+5);
    pdf.setFillColor(...bg);pdf.roundedRect(left,y,width,h,1.5,1.5,'F');
    setText(font,true,color);
    let lineY=y+4.4;
    for(const line of lines){pdf.text(line,left+3.5,lineY);lineY+=lh;}
    y+=h+3;
  };
  const drawTable=table=>{
    const rows=[...table.querySelectorAll('tr')];
    if(!rows.length)return;
    const count=Math.max(1,...rows.map(r=>[...r.children].reduce((n,c)=>n+Math.max(1,Number(c.getAttribute('colspan'))||1),0)));
    let widths=Array(count).fill(width/count);
    if(tieneClase(table,'sii-cuenta-detalle')&&count===6)
      widths=[.17,.125,.175,.17,.18,.18].map(n=>n*width);
    else if(count===6)
      widths=[.15,.14,.19,.17,.17,.18].map(n=>n*width);
    else if(count===5)
      widths=[.25,.17,.2,.19,.19].map(n=>n*width);
    const head=rows.filter(r=>r.closest('thead'));
    const headers=head.length?head:rows.slice(0,1).filter(r=>r.querySelector('th'));
    const drawRow=(row,repeat=false)=>{
      const header=Boolean(row.closest('thead')||row.querySelector('th'));
      const subtotal=tieneClase(row,'sii-subtotal')||tieneClase(row,'total-row')||Boolean(row.closest('tfoot'));
      const cells=[...row.children];
      let colIndex=0;
      const mapped=cells.map(cell=>{
        const span=Math.min(count-colIndex,Math.max(1,Number(cell.getAttribute('colspan'))||1));
        const cw=widths.slice(colIndex,colIndex+span).reduce((a,b)=>a+b,0);
        const x=left+widths.slice(0,colIndex).reduce((a,b)=>a+b,0);
        colIndex+=span;
        const text=textoCelda(cell);
        const font=header?7.5:7.7;
        const lines=wrap(text,cw-3,font);
        return{cell,x,cw,lines,font,span};
      });
      const lh=4.0;
      const h=Math.max(header?8:7,...mapped.map(a=>a.lines.length*lh+3));
      if(!repeat&&y+h>pageH-bottom){
        newPage();
        if(!header&&headers.length){
          headers.forEach(r=>drawRow(r,true));
        }
      }
      const rowBg=header?[226,232,240]:subtotal?[239,246,255]:null;
      for(const m of mapped){
        if(rowBg){pdf.setFillColor(...rowBg);pdf.rect(m.x,y,m.cw,h,'F');}
        pdf.setDrawColor(219,227,236);pdf.setLineWidth(.15);pdf.rect(m.x,y,m.cw,h,'S');
        const red=tieneClase(m.cell,'red')||tieneClase(m.cell,'sii-vencida')||
          Boolean(m.cell.querySelector('.sii-vencida'));
        setText(m.font,header||subtotal||red,red?[185,28,28]:[30,41,59]);
        const right=tieneClase(m.cell,'amount')||m.cell.getAttribute('align')==='right';
        let yy=y+3.4;
        for(const line of m.lines){
          if(right)pdf.text(line,m.x+m.cw-1.6,yy,{align:'right'});
          else pdf.text(line,m.x+1.6,yy);
          yy+=lh;
        }
      }
      y+=h;
      if(!header)contentRows++;
    };
    ensure(12);rows.forEach(row=>drawRow(row));
    y+=5;
  };
  const drawNode=node=>{
    if(node.nodeType!==1)return;
    const tag=node.tagName.toLowerCase();
    if(['style','script','button'].includes(tag))return;
    if(tag==='table'){drawTable(node);return;}
    if(tag==='h1'){drawText(node.textContent,{size:15,bold:true,color:[23,68,127],spaceAfter:4});return;}
    if(['h2','h3','h4'].includes(tag)){drawText(node.textContent,{size:11,bold:true});return;}
    if(tieneClase(node,'sii-cliente-cabecera')){
      drawBand(node.textContent,{font:10});
      return;
    }
    if(tieneClase(node,'sii-total-general')){
      drawBand(node.textContent,{font:11,bg:[219,234,254]});return;
    }
    if(tieneClase(node,'total-box')||tieneClase(node,'client-info')||
       tieneClase(node,'periodo')||tieneClase(node,'sii-finance-summary')){
      drawBand(node.textContent,{font:9,bg:[241,245,249]});return;
    }
    if(tag==='p'){drawText(node.textContent,{size:tieneClase(node,'meta')?8:9,
      color:tieneClase(node,'meta')?[100,116,139]:[30,41,59]});return;}
    if(tag==='section'||tag==='div'||tag==='article'||tag==='main'){
      const kids=[...node.children].filter(ch=>!['STYLE','SCRIPT'].includes(ch.tagName));
      if(kids.length&&kids.some(ch=>['TABLE','SECTION','DIV','H1','H2','H3','H4','P'].includes(ch.tagName))){
        kids.forEach(drawNode);
      }else if(normalizar(node.textContent))drawText(node.textContent);
      return;
    }
    if(['ul','ol'].includes(tag)){[...node.children].forEach(drawNode);return;}
    if(tag==='li'){drawText('· '+node.textContent);return;}
  };

  // El HTML que se imprime es la fuente única del documento exportado.
  // No se usa un canvas escondido detrás de la vista previa.
  for(const node of root.children)drawNode(node);
  if(!contentRows && y<=top+3)throw Error('No se pudo agregar contenido al PDF.');
  const pages=pdf.getNumberOfPages();
  for(let p=1;p<=pages;p++){
    pdf.setPage(p);
    pdf.setDrawColor(226,232,240);pdf.line(left,pageH-11,pageW-right,pageH-11);
    setText(7,false,[100,116,139]);
    pdf.text(String(titulo||'Informe SII PALLETS').slice(0,85),left,pageH-7);
    pdf.text('Página '+p+' / '+pages,pageW-right,pageH-7,{align:'right'});
  }
  const blob=pdf.output('blob');
  if(!(blob instanceof Blob)||blob.size<500)throw Error('La exportación produjo un PDF vacío.');
  return blob;
}
