import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../../public/wheel-scroll.js',import.meta.url),'utf8');
function preparar(){
  const handlers={};
  const windowScroll=[];
  const elementScroll=[];
  class FakeElement{}
  const container=new FakeElement();
  Object.assign(container,{
    parentElement:null,scrollHeight:1800,clientHeight:700,scrollTop:0,
    scrollBy:args=>{elementScroll.push(args);container.scrollTop+=args.top;}
  });
  runInNewContext(source,{
    document:{addEventListener:(name,handler,opts)=>{handlers[name]={handler,opts};}},
    window:{innerHeight:800,scrollBy:args=>windowScroll.push(args)},
    Element:FakeElement,
    getComputedStyle:()=>({overflowY:'auto'})
  });
  const dispatch=(overrides={})=>{
    let prevented=false;
    const e={ctrlKey:false,metaKey:false,altKey:false,cancelable:true,deltaY:120,
      deltaMode:0,target:container,preventDefault:()=>{prevented=true;},...overrides};
    handlers.wheel.handler(e);
    return prevented;
  };
  return {handlers,container,elementScroll,windowScroll,dispatch};
}

test('la rueda común sigue intacta y el listener no bloquea el scroll natural',()=>{
  const p=preparar();
  assert.equal(p.handlers.wheel.opts.passive,false);
  assert.equal(p.dispatch(),false);
  assert.equal(p.elementScroll.length,0);
  assert.equal(p.windowScroll.length,0);
});

test('Ctrl+rueda se convierte en scroll vertical del contenedor, no zoom',()=>{
  const p=preparar();
  assert.equal(p.dispatch({ctrlKey:true,deltaY:90}),true);
  assert.equal(p.elementScroll[0].top,90);
  assert.equal(p.windowScroll.length,0);
});

test('la rueda desplazada en líneas funciona y al llegar al fondo sigue por la página',()=>{
  const p=preparar();
  assert.equal(p.dispatch({ctrlKey:true,deltaMode:1,deltaY:3}),true);
  assert.equal(p.elementScroll[0].top,48);
  p.container.scrollTop=1100;
  assert.equal(p.dispatch({ctrlKey:true,deltaY:90}),true);
  assert.equal(p.windowScroll[0].top,90);
});
