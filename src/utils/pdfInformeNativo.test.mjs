import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resumirSaldosCuentasCorrientes,htmlSaldosCuentasCorrientes} from './saldosCuentasCorrientes.js';

const src=path=>readFileSync(new URL(path,import.meta.url),'utf8');

test('los botones Guardar y Compartir usan el mismo PDF nativo que el contenido del visor',()=>{
  const visor=src('./visorImpresion.js');
  const motor=src('./pdfInformeNativo.js');
  const helpers=src('./helpers.js');
  assert.match(visor,/generarPdfInformeNativo\(\{titulo,contenido\}\)/);
  assert.match(visor,/operate\('share'\)/);
  assert.match(visor,/operate\('save'\)/);
  assert.match(visor,/preparedPdf\|\|await prepare\(\)/);
  assert.match(visor,/navigator\.share\(\{title:/);
  assert.match(motor,/import\('jspdf'\)/);
  assert.match(motor,/pdf\.text\(/);
  assert.match(motor,/for\(const node of root\.children\)drawNode\(node\)/);
  assert.match(motor,/pdf\.output\('blob'\)/);
  assert.match(motor,/blob\.size<500/);
  assert.doesNotMatch(visor,/import\('html2pdf.js'\)|\.outputPdf\(|\.from\(element\)/);
  assert.doesNotMatch(helpers,/window\.html2pdf|opacity: '0'|zIndex: '-9999'/);
  assert.match(helpers,/action === 'print' \|\| action === 'download'/);
});

test('el informe entregado al exportador incluye facturas, pagos parciales y total general',()=>{
  const lista=[{
    payee:'Empresa Centro',number:'FC-200',amount:1500,paidAmount:500,
    status:'partial',dueDate:'2026-11-20',
    paymentHistory:[{amount:500,method:'transfer',date:'2026-11-28T12:00:00Z',proof:'TR-55'}]
  }];
  const reporte=resumirSaldosCuentasCorrientes(lista);
  const html=htmlSaldosCuentasCorrientes(reporte,'01/12/2026','2026-12-01');
  assert.match(html,/Empresa Centro/);
  assert.match(html,/FC-200/);
  assert.match(html,/VENCIDA · 11 días/);
  assert.match(html,/Transferencia/);
  assert.match(html,/TR-55/);
  assert.match(html,/TOTAL GENERAL DE TODAS LAS CUENTAS/);
});
