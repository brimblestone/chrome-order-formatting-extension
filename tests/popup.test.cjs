const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('review form previews and sends a selected pack without a network call', async () => {
  const elements = {};
  const make = id => ({id,value:'',textContent:'',hidden:false,disabled:false,children:[],focus(){},addEventListener(type,fn){this['on'+type]=fn},appendChild(child){this.children.push(child)}});
  for (const id of ['name','cas','pack','unit','custom-unit','custom-unit-label','quantity','price','location','url','preview','status','clientId','channel','redirect','options','options-label','save','connect','disconnect','form','send','toast','toast-detail','toast-close','conn-state','version','update','reread']) elements[id]=make(id);
  elements.quantity.value='1';
  const data={token:'test-token',channel:'C123',location:'Lab shelf'};
  const sent=[];
  const document={getElementById:id=>elements[id],createElement:()=>make('option')};
  const chrome={
    storage:{local:{get:async keys=>Object.fromEntries(keys.map(key=>[key,data[key]])),set:async values=>Object.assign(data,values),remove:async()=>{}}},
    identity:{getRedirectURL:()=> 'https://example.chromiumapp.org/slack'},
    tabs:{query:async()=>[{id:1}]},
    scripting:{executeScript:async()=>[{result:{name:'Example chemical',cas:'123-45-6',url:'https://vendor.example/product',packs:[{size:'25g',price:'50.00'}]}}]}
  };
  const fetch=async(url,options)=>{sent.push({url,options});return {ok:true,json:async()=>({ok:true})}};
  const context={document,chrome,fetch,setTimeout,clearTimeout,URLSearchParams,URL,TextEncoder,console,crypto:require('node:crypto').webcrypto,btoa:s=>Buffer.from(s,'binary').toString('base64')};
  vm.runInNewContext(fs.readFileSync('popup.js','utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.name.value,'Example chemical');
  assert.equal(elements['options-label'].hidden,false);
  assert.equal(elements.options.children.length,1);
  elements.options.value=elements.options.children[0].value;
  elements.options.onchange();
  assert.equal(elements.pack.value,'25');
  assert.equal(elements.unit.value,'g');
  assert.equal(data.unit,'g');
  elements.quantity.value='2';elements.quantity.oninput();
  assert.equal(elements.preview.value,'Please order Example chemical | 2 × 25g | 123-45-6 | $100 | for Lab shelf | https://vendor.example/product');
  await elements.form.onsubmit({preventDefault(){}});
  assert.equal(sent.length,1);
  assert.equal(sent[0].url,'https://slack.com/api/chat.postMessage');
  assert.equal(sent[0].options.body.get('text'),elements.preview.value);
  assert.equal(elements.status.textContent,'Order sent to Slack.');
  assert.equal(elements.toast.hidden,false);
  assert.match(elements['toast-detail'].textContent,/Example chemical.*2 × 25g.*C123/);
  elements['toast-close'].onclick();
  assert.equal(elements.toast.hidden,true);
  await elements.form.onsubmit({preventDefault(){}});
  assert.equal(sent.length,1);
  assert.match(elements.status.textContent,/already sent/);
});


test('remembers a chosen unit and supports a custom unit', async () => {
  const elements = {};
  const make = id => ({id,value:'',textContent:'',hidden:false,disabled:false,children:[],focus(){},addEventListener(type,fn){this['on'+type]=fn},appendChild(child){this.children.push(child)}});
  for (const id of ['name','cas','pack','unit','custom-unit','custom-unit-label','quantity','price','location','url','preview','status','clientId','channel','redirect','options','options-label','save','connect','disconnect','form','send','toast','toast-detail','toast-close','conn-state','version','update','reread']) elements[id]=make(id);
  const data={unit:'mL'};
  const chrome={storage:{local:{get:async keys=>Object.fromEntries(keys.map(k=>[k,data[k]])),set:async values=>Object.assign(data,values)}},identity:{getRedirectURL:()=>''},tabs:{query:async()=>{throw Error('unavailable')}}};
  const context={document:{getElementById:id=>elements[id]},chrome,console,setTimeout,clearTimeout};
  vm.runInNewContext(fs.readFileSync('popup.js','utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.unit.value,'mL');
  elements.pack.value='25'; elements.quantity.value='1'; elements.unit.value='other'; elements.unit.onchange();
  assert.equal(elements['custom-unit-label'].hidden,false);
  assert.equal(elements['custom-unit'].required,true);
  elements['custom-unit'].value='mmol'; elements['custom-unit'].oninput();
  assert.equal(data.customUnit,'mmol');
  assert.match(elements.preview.value,/25mmol/);
});

test('escapes Slack control sequences and revokes the token on disconnect', async () => {
  const elements = {};
  const make = id => ({id,value:'',textContent:'',hidden:false,disabled:false,children:[],focus(){},addEventListener(type,fn){this['on'+type]=fn},appendChild(child){this.children.push(child)}});
  for (const id of ['name','cas','pack','unit','custom-unit','custom-unit-label','quantity','price','location','url','preview','status','clientId','channel','redirect','options','options-label','save','connect','disconnect','form','send','toast','toast-detail','toast-close','conn-state','version','update','reread']) elements[id]=make(id);
  const data={token:'test-token',channel:'C123'};
  const sent=[];
  const chrome={storage:{local:{get:async keys=>Object.fromEntries(keys.map(k=>[k,data[k]])),set:async values=>Object.assign(data,values),remove:async keys=>keys.forEach(k=>delete data[k])}},identity:{getRedirectURL:()=>''},tabs:{query:async()=>{throw Error('unavailable')}}};
  const fetch=async(url,options)=>{sent.push({url,options});return {ok:true,json:async()=>({ok:true})}};
  vm.runInNewContext(fs.readFileSync('popup.js','utf8'),{document:{getElementById:id=>elements[id]},chrome,fetch,URLSearchParams,URL,console,setTimeout,clearTimeout});
  await new Promise(resolve=>setImmediate(resolve));
  elements.name.value='Evil <!channel> & <https://x.example|y>'; elements.cas.value='64-17-5'; elements.pack.value='1'; elements.unit.value='g';
  elements.quantity.value='1'; elements.price.value='5'; elements.url.value='javascript:alert(1)';
  await elements.form.onsubmit({preventDefault(){}});
  assert.equal(sent.length,0);
  assert.match(elements.status.textContent,/http/);
  elements.url.value='https://vendor.example/p?a=1&b=2';
  await elements.form.onsubmit({preventDefault(){}});
  const text=sent[0].options.body.get('text');
  assert.ok(!text.includes('<') && !text.includes('>'));
  assert.match(text,/&lt;!channel&gt; &amp; &lt;https/);
  await elements.disconnect.onclick();
  assert.equal(sent[1].url,'https://slack.com/api/auth.revoke');
  assert.equal(data.token,undefined);
});

test('choosing a pack without a readable price prompts for manual entry', async () => {
  const elements = {};
  const make = id => ({id,value:'',textContent:'',hidden:false,disabled:false,children:[],focus(){this.focused=true},addEventListener(type,fn){this['on'+type]=fn},appendChild(child){this.children.push(child)}});
  for (const id of ['name','cas','pack','unit','custom-unit','custom-unit-label','quantity','price','location','url','preview','status','clientId','channel','redirect','options','options-label','save','connect','disconnect','form','send','toast','toast-detail','toast-close','conn-state','version','update','reread']) elements[id]=make(id);
  const data={};
  const chrome={storage:{local:{get:async keys=>Object.fromEntries(keys.map(k=>[k,data[k]])),set:async v=>Object.assign(data,v)}},identity:{getRedirectURL:()=>''},tabs:{query:async()=>[{id:1}]},scripting:{executeScript:async()=>[{result:{name:'X',cas:'53293-00-8',url:'https://www.ambeed.com/products/53293-00-8.html',packs:[{size:'5g',price:''}]}}]}};
  vm.runInNewContext(fs.readFileSync('popup.js','utf8'),{document:{getElementById:id=>elements[id],createElement:()=>make('option')},chrome,console,setTimeout,clearTimeout});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(elements.options.children[0].textContent,/enter price/);
  elements.options.value=elements.options.children[0].value; elements.options.onchange();
  assert.equal(elements.pack.value,'5'); assert.equal(elements.price.value,'');
  assert.equal(elements.price.focused,true);
  assert.match(elements.status.textContent,/Copy the price/);
});

test('shows the version and an update notice only when GitHub has a newer one', async () => {
  const run = async (installed, latest) => {
    const elements = {};
    const make = id => ({id,value:'',textContent:'',hidden:id==='update',disabled:false,children:[],focus(){},addEventListener(type,fn){this['on'+type]=fn},appendChild(child){this.children.push(child)}});
    for (const id of ['name','cas','pack','unit','custom-unit','custom-unit-label','quantity','price','location','url','preview','status','clientId','channel','redirect','options','options-label','save','connect','disconnect','form','send','toast','toast-detail','toast-close','conn-state','version','update','reread']) elements[id]=make(id);
    const data={}; const urls=[];
    const chrome={runtime:{getManifest:()=>({version:installed})},storage:{local:{get:async keys=>Object.fromEntries(keys.map(k=>[k,data[k]])),set:async v=>Object.assign(data,v)}},identity:{getRedirectURL:()=>''},tabs:{query:async()=>{throw Error('x')}}};
    const fetch=async url=>{urls.push(url);return {ok:true,json:async()=>({version:latest})}};
    vm.runInNewContext(fs.readFileSync('popup.js','utf8'),{document:{getElementById:id=>elements[id]},chrome,fetch,URLSearchParams,URL,console,setTimeout,clearTimeout,Date});
    await new Promise(resolve=>setTimeout(resolve,20));
    return {elements,data,urls};
  };
  let r = await run('1.0.1','1.0.2');
  assert.equal(r.elements.version.textContent,'v1.0.1');
  assert.equal(r.elements.update.hidden,false);
  assert.match(r.elements.update.textContent,/1\.0\.2/);
  assert.match(r.urls[0],/^https:\/\/raw\.githubusercontent\.com\//);
  r = await run('1.0.10','1.0.9');
  assert.equal(r.elements.update.hidden,true);
  r = await run('1.0.1','<script>');
  assert.equal(r.elements.update.hidden,true);
  assert.equal(r.data.updateCheck,undefined);
});

test('keeps re-reading a slow page until packs appear without overwriting user edits', async () => {
  const elements = {};
  const make = id => ({id,value:'',textContent:'',hidden:false,disabled:false,children:[],focus(){},addEventListener(type,fn){this['on'+type]=fn},appendChild(child){this.children.push(child)}});
  for (const id of ['name','cas','pack','unit','custom-unit','custom-unit-label','quantity','price','location','url','preview','status','clientId','channel','redirect','options','options-label','save','connect','disconnect','form','send','toast','toast-detail','toast-close','conn-state','version','update','reread']) elements[id]=make(id);
  const data={}; let reads=0;
  const chrome={storage:{local:{get:async keys=>Object.fromEntries(keys.map(k=>[k,data[k]])),set:async v=>Object.assign(data,v)}},identity:{getRedirectURL:()=>''},tabs:{query:async()=>[{id:1}]},scripting:{executeScript:async()=>{reads++; if(reads===1) elements.name.value='Typed by user'; return [{result:{name:'Page name',cas:'1-1-1',url:'https://v.example/p',packs:reads<3?[]:[{size:'10g',price:'12'}]}}];}}};
  vm.runInNewContext(fs.readFileSync('popup.js','utf8'),{document:{getElementById:id=>elements[id],createElement:()=>make('option')},chrome,console,setTimeout:fn=>setImmediate(fn),clearTimeout});
  for (let i=0;i<20;i++) await new Promise(resolve=>setImmediate(resolve));
  assert.ok(reads>=3);
  assert.equal(elements.options.children.length,1);
  assert.equal(elements['options-label'].hidden,false);
  assert.equal(elements.name.value,'Typed by user');
  assert.equal(elements.status.textContent,'Review the details and choose or enter the pack and price.');
  elements.reread.onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.options.children.length,1);
});
