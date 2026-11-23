const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('popup.js', 'utf8');
const extractor = source.slice(source.indexOf('function readPage()'), source.indexOf('async function init()'));

function extract({ host, path, body = '', h1 = '', h2 = '', rows = [], canonical = '', title = '' }) {
  const location = { hostname: host, pathname: path, href: `https://${host}${path}` };
  const document = {
    title,
    body: { innerText: body },
    querySelector(selector) {
      if (selector === 'h1' && h1) return { innerText: h1 };
      if (selector === 'h2' && h2) return { innerText: h2 };
      if (selector === 'link[rel="canonical"]' && canonical) return { href: canonical };
      return null;
    },
    querySelectorAll(selector) { return selector === 'tr' ? rows.map(innerText => ({ innerText })) : []; }
  };
  return vm.runInNewContext(`${extractor}; readPage()`, { location, document });
}

test('AA Blocks removes the CAS prefix from its product heading', () => {
  const result = extract({host:'www.aablocks.com',path:'/prod/16385-59-4',h1:'16385-59-4 | Tetrabutylammonium Perrhenate',body:'CAS Number: 16385-59-4'});
  assert.equal(result.name,'Tetrabutylammonium Perrhenate');
  assert.equal(result.cas,'16385-59-4');
  assert.equal(result.packs.length,0);
});

test('AA Blocks pairs each in-stock pack with its current USD price, not its original price', () => {
  const makeRow = (size, stock, priceNodes) => ({children:[{innerText:size},{innerText:'98%'},{innerText:stock},{childNodes:priceNodes}]});
  const textNode = textContent => ({nodeType:3,textContent});
  const oldPrice = textContent => ({nodeType:1,textContent});
  const rows = [makeRow('1g','in stock',[oldPrice('$56.00'),textNode(' $40.00')]),makeRow('5g','in stock',[oldPrice('$275.00'),textNode(' $193.00')]),makeRow('10g','out of stock',[textNode('$300.00')]),makeRow('25g','in stock',[textNode('$10.00 $20.00')])];
  const document = {body:{innerText:'Price(USD) CAS Number: 16385-59-4'},querySelector:selector=>selector==='h1'?{innerText:'16385-59-4 | Tetrabutylammonium Perrhenate'}:null,querySelectorAll:selector=>selector==='div.layui-row.pack'?rows:[]};
  const location={hostname:'www.aablocks.com',pathname:'/prod/16385-59-4',href:'https://www.aablocks.com/prod/16385-59-4'};
  const result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.packs.length,2);
  assert.equal(result.packs[0].price,'40.00');
  assert.equal(result.packs[1].size,'5g');
  assert.equal(result.packs[1].price,'193.00');
});

test('AK Scientific offers unambiguous in-stock table prices', () => {
  const result = extract({host:'www.aksci.com',path:'/products/J99121',h1:'L-Phenylalanine benzyl ester p-toluenesulfonate salt',body:'CAS No. 1738-78-9\nCAS Number 1738-78-9',rows:['5g $12.00 In stock Not hazmat Not DG 0','25g $51.00 In stock Not hazmat Not DG 0','100g $86.00 $70.00 In stock','500g $220.00 Out of stock','1g $5.00 Availability unknown']});
  assert.equal(result.cas,'1738-78-9');
  assert.equal(result.packs.length,2);
  assert.equal(result.packs[1].price,'51.00');
});

test('BLD product heading and CAS work without price guessing', () => {
  const result = extract({ host: 'fr.bldpharm.com', path: '/products/623-03-0.html', body: 'CAS NO.： 623-03-0', h2: '4-Chlorobenzonitrile *Cold-chain transportation' });
  assert.equal(result.name, '4-Chlorobenzonitrile');
  assert.equal(result.cas, '623-03-0');
  assert.equal(result.packs.length, 0);
});

test('Sigma search results never select a chemical', () => {
  const result = extract({ host: 'www.sigmaaldrich.com', path: '/US/en/search/109-72-8', h1: 'Search', body: 'CAS Number: 109-72-8', rows: ['10 g $10.00'] });
  assert.equal(result.cas, '');
  assert.equal(result.name, '');
  assert.equal(result.packs.length, 0);
});

test('current product URL is retained even if canonical drops its variant', () => {
  const result = extract({ host: 'www.fishersci.com', path: '/shop/products/chemical/I03085G?foo=1', h1: 'Chemical', canonical: 'https://www.fishersci.com/shop/products/chemical' });
  assert.equal(result.url, 'https://www.fishersci.com/shop/products/chemical/I03085G?foo=1');
});

test('TCI US prices require a single positive price and retain multipack sizes', () => {
  const result = extract({ host: 'www.tcichemicals.com', path: '/US/en/p/T0751', h1: 'Trifluoromethanesulfonic Acid', body: 'CAS RN: 1493-13-6', rows: ['10G $34.00', '25G $56.00', '4 x 100 mL $200.00', '50G $0.00', '100G $10.00 $20.00'] });
  assert.equal(result.cas, '1493-13-6');
  assert.equal(result.packs.length, 3);
  assert.equal(result.packs[1].price, '56.00');
  assert.equal(result.packs[2].size, '4x100mL');
});

test('TCI live product rows retain prices despite stock columns', () => {
  const result = extract({host:'www.tcichemicals.com',path:'/US/en/p/T0751',h1:'Trifluoromethanesulfonic Acid',body:'CAS RN: 1493-13-6\nCAS RN 1493-13-6',rows:['10G\t$34.00\t32 \t21 \t≥40\tShipping Simulation','25G\t$56.00\t≥60\t23\t≥100\tShipping Simulation','250G\t$317.00\t30\t12\t≥40\tShipping Simulation']});
  assert.equal(result.cas, '1493-13-6');
  assert.equal(result.packs.length, 3);
  assert.equal(result.packs[2].size, '250G');
  assert.equal(result.packs[2].price, '317.00');
});

test('TCI does not offer packs from a related product section', () => {
  const heading = { innerText: 'Related Products', compareDocumentPosition: row => row.related ? 4 : 2 };
  const document = {
    body: { innerText: 'CAS RN: 106-96-7' },
    querySelector: selector => selector === 'h1' ? { innerText: 'Propargyl Bromide (80% in Toluene)' } : null,
    querySelectorAll: selector => selector === 'h2,h3,h4' ? [heading] : selector === 'tr' ? [
      { innerText: '100G $92.00', related: false },
      { innerText: '25G $120.00', related: true }
    ] : []
  };
  const location = { hostname: 'www.tcichemicals.com', pathname: '/US/en/p/P1272', href: 'https://www.tcichemicals.com/US/en/p/P1272' };
  const result = vm.runInNewContext(`${extractor}; readPage()`, { document, location });
  assert.equal(result.packs.length, 1);
  assert.equal(result.packs[0].size, '100G');
});

test('Sigma solution concentration and complete multipack remain attached', () => {
  const h1 = { innerText: 'n-Butyllithium solution', nextElementSibling: { tagName: 'H2', innerText: '1.6 M in hexanes' } };
  const document = {
    body: { innerText: 'CAS Number: 109-72-8' },
    querySelector: selector => selector === 'h1' ? h1 : null,
    querySelectorAll: selector => selector === 'tr' ? [{innerText: '4 x 100 mL 186171-4X100ML Available $206.00'}] : []
  };
  const location = { hostname: 'www.sigmaaldrich.com', pathname: '/US/en/product/aldrich/186171', href: 'https://www.sigmaaldrich.com/US/en/product/aldrich/186171' };
  const result = vm.runInNewContext(`${extractor}; readPage()`, { document, location });
  assert.equal(result.name, 'n-Butyllithium solution, 1.6 M in hexanes');
  assert.equal(result.packs[0].size, '4x100mL');
  assert.equal(result.packs[0].price, '206.00');
});

test('Sigma reads the live product-description element even when it is not adjacent to h1', () => {
  const h1 = {innerText:'n-Butyllithium solution'};
  const description = {tagName:'H2',innerText:'1.6 M in hexanes'};
  const document = {body:{innerText:'CAS Number: 109-72-8'},querySelector:selector=>selector==='h1'?h1:selector==='[data-testid="product-description"]'?description:null,querySelectorAll:selector=>selector==='tr'?[{innerText:'4 x 100 mL\n186171-4X100ML\tAvailable\t$206.00\n$175.10'}]:[]};
  const location={hostname:'www.sigmaaldrich.com',pathname:'/US/en/product/aldrich/186171',href:'https://www.sigmaaldrich.com/US/en/product/aldrich/186171'};
  const result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.name,'n-Butyllithium solution, 1.6 M in hexanes');
  assert.equal(result.packs.length,0);
});

test('Fisher offers only the pack matching the current catalog URL', () => {
  const result = extract({host:'www.fishersci.com', path:'/shop/products/trimethylsilyl-iodide/I03085G', h1:'Trimethylsilyl Iodide', body:'CAS 16029-98-4', rows:['I03085G 5 g', 'I030825G 25 g']});
  assert.equal(result.cas, '16029-98-4');
  assert.equal(result.packs.length, 1);
  assert.equal(result.packs[0].size, '5g');
  assert.equal(result.packs[0].price, '');
});

test('Oakwood uses catalog sizes without guessing which price applies', () => {
  const result = extract({host:'oakwoodchemical.com',path:'/ProductsList.aspx',title:'2,3-Dichlorophenyl isocyanate',body:'CAS Number: 41195-90-8',rows:['046929-1g Regular Price: $22.00 Your Discounted Price: $0.00','046929-5g Regular Price: $66.00 Your Discounted Price: $49.00']});
  assert.equal(result.name, '2,3-Dichlorophenyl isocyanate');
  assert.equal(result.cas, '41195-90-8');
  assert.equal(result.packs.length, 2);
  assert.equal(result.packs[0].size, '1g');
  assert.equal(result.packs[0].price, '');
  assert.equal(result.packs[1].price, '');
});

test('Oakwood multi-product results leave product fields blank', () => {
  const result = extract({host:'oakwoodchemical.com',path:'/ProductsList.aspx',title:'Search results',body:'CAS Number: 41195-90-8 CAS Number: 645-45-4',rows:['046929-1g Regular Price: $22.00 Your Discounted Price: $0.00']});
  assert.equal(result.name, '');
  assert.equal(result.cas, '');
  assert.equal(result.packs.length, 0);
});

test('Oakwood current product page offers an unambiguous regular price', () => {
  const result=extract({host:'oakwoodchemical.com',path:'/product.aspx',title:'N,N-Diisopropylethylamine',body:'CAS Number: 7087-68-5',rows:['005027-1g\nRegular Price: $10.00\nAdd to Cart\nIn Stock USA','005027-500ml\nRegular Price: $57.00\nAdd to Cart\nIn Stock USA']});
  assert.equal(result.name,'N,N-Diisopropylethylamine');
  assert.equal(result.cas,'7087-68-5');
  assert.equal(result.packs.length,2);
  assert.equal(result.packs[1].size,'500ml');
  assert.equal(result.packs[1].price,'57.00');
});

test('Santa Cruz separates the CAS suffix from the product name', () => {
  const result = extract({host:'www.scbt.com',path:'/p/cyanoacetic-acid-372-09-8',h1:'Cyanoacetic acid (CAS 372-09-8)',body:'CAS Number: 372-09-8'});
  assert.equal(result.name, 'Cyanoacetic acid');
  assert.equal(result.cas, '372-09-8');
});

test('Chem-Impex preserves resin loading and particle size in its title', () => {
  const result = extract({host:'www.chemimpex.com',path:'/products/48137',title:'TentaGel XV RAM (0.15 - 0.35 mmol/g, 100 - 200 µm) – Chem-Impex'});
  assert.equal(result.name, 'TentaGel XV RAM (0.15 - 0.35 mmol/g, 100 - 200 µm)');
  assert.equal(result.cas, '');
});

test('AK Scientific uses the chemical name in its product title', () => {
  const result = extract({host:'aksci.com',path:'/item_detail.php',title:'1738-78-9 L-Phenylalanine benzyl ester p-toluenesulfonate salt AKSci J99121',body:'CAS Number:1738-78-9'});
  assert.equal(result.name, 'L-Phenylalanine benzyl ester p-toluenesulfonate salt');
  assert.equal(result.cas, '1738-78-9');
});

test('Combi-Blocks catalogue lists do not imply a single chemical', () => {
  const result = extract({host:'www.combi-blocks.com',path:'/blocks/OT9.htm',h1:'Other Building Blocks',body:'CAS Number: 66222-29-5'});
  assert.equal(result.name, '');
  assert.equal(result.cas, '');
});

test('conflicting product path and labeled CAS are left for review', () => {
  const result = extract({host:'www.aablocks.com',path:'/prod/16385-59-4',h1:'Chemical',body:'CAS Number: 1777-03-3'});
  assert.equal(result.cas, '');
});

test('a matching product path and labeled CAS is retained', () => {
  const result = extract({host:'www.aablocks.com',path:'/prod/16385-59-4',h1:'Chemical',body:'CAS Number: 16385-59-4'});
  assert.equal(result.cas, '16385-59-4');
});

test('Chem-Impex variant choices expose sizes without guessing currency', () => {
  const document = {
    title:'TentaGel XV RAM (0.15 - 0.35 mmol/g, 100 - 200 µm) – Chem-Impex',
    body:{innerText:''}, querySelector:()=>null,
    querySelectorAll:selector=>selector==='select[name="id"] option' ? [
      {innerText:'1G - $93.75'}, {innerText:'5G - $354.00'}, {innerText:'25G - $1,425.00',disabled:true}
    ] : []
  };
  const location = {hostname:'www.chemimpex.com',pathname:'/products/48137',href:'https://www.chemimpex.com/products/48137'};
  const result = vm.runInNewContext(`${extractor}; readPage()`, {document,location});
  assert.equal(result.packs.length,2);
  assert.equal(result.packs[1].size,'5G');
  assert.equal(result.packs[1].price,'');
});

test('Chem-Impex title decodes a literal micro entity', () => {
  const result = extract({host:'www.chemimpex.com',path:'/products/48137',title:'TentaGel XV RAM (100 - 200 &micro;m) – Chem-Impex'});
  assert.equal(result.name,'TentaGel XV RAM (100 - 200 µm)');
});

test('several different labeled CAS values are not treated as one product', () => {
  const result = extract({host:'www.tcichemicals.com',path:'/US/en/p/P1272',h1:'Propargyl Bromide',body:'CAS RN: 106-96-7 Related product CAS RN: 79-37-8'});
  assert.equal(result.cas,'');
});

test('a CAS-bearing product path can identify its matching label among related products', () => {
  const result = extract({host:'www.bldpharm.com',path:'/products/623-03-0.html',h2:'4-Chlorobenzonitrile',body:'CAS NO. 623-03-0 Related product CAS NO. 79-37-8'});
  assert.equal(result.cas,'623-03-0');
});

test('an unrelated site cannot activate vendor-specific CAS path extraction', () => {
  const result=extract({host:'not-aablocks.com',path:'/prod/16385-59-4',h1:'Example'});
  assert.equal(result.cas,'');
});

test('a non-US TCI page does not turn dollar prices into USD offers', () => {
  const result=extract({host:'www.tcichemicals.com',path:'/CA/en/p/T0751',h1:'Trifluoromethanesulfonic Acid',body:'CAS RN: 1493-13-6',rows:['25G $56.00']});
  assert.equal(result.cas,'1493-13-6');
  assert.equal(result.packs.length,0);
});

test('Ambeed offers live size rows when price text uses a custom font', () => {
  const document={body:{innerText:'CAS No.: 53293-00-8'},querySelector:s=>s==='h1'?{innerText:'5-Hexynoic acid'}:null,querySelectorAll:s=>s==='tr.size_item:not(.disabled)'?[{querySelector:q=>q==='[data_td_title="Size"]'?{innerText:'5g'}:null},{querySelector:q=>q==='[data_td_title="Size"]'?{innerText:'25g'}:null}]:[]};
  const location={hostname:'www.ambeed.com',pathname:'/products/53293-00-8.html',href:'https://www.ambeed.com/products/53293-00-8.html'};
  const result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.packs.length,2);
  assert.equal(result.packs[0].size,'5g');
  assert.equal(result.packs[0].price,'');
});

test('Fisher selected SKU connects its specifications to its own displayed price', () => {
  const sku={innerText:'I03085G'},price={innerText:'$43.50 / Each of 1'};
  const row={querySelectorAll:s=>s==='td'?[{innerText:'Quantity'},{innerText:'5 g'}]:[]};
  const document={body:{innerText:'CAS 16029-98-4'},querySelector:s=>s==='h1'?{innerText:'Trimethylsilyl Iodide'}:s==='#qa_prod_code_labl'?sku:s==='#pricing_container'?price:null,querySelectorAll:s=>s==='#spec_and_desc1 tr'?[row]:[]};
  const location={hostname:'www.fishersci.com',pathname:'/shop/products/trimethylsilyl-iodide/I03085G',href:'https://www.fishersci.com/shop/products/trimethylsilyl-iodide/I03085G'};
  let result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.packs[0].size,'5g');assert.equal(result.packs[0].price,'43.50');
  price.innerText='$50.00 $43.50 Save $6.50';
  result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.packs[0].price,'');
  sku.innerText='I030825G';
  result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.packs.length,0);
});

test('Thermo selected catalog number associates current USD price with its quantity', () => {
  const row={querySelector:s=>s==='.pdp-ordering-attribute__label'?{innerText:'Quantity:'}:s==='.pdp-ordering-attribute__value'?{innerText:'100 g'}:null};
  const box={querySelector:s=>s==='.pdp-price__price-label'?{innerText:'Price (USD)'}:s==='.pdp-price-orderable__value'?{innerText:'77.65'}:null};
  const sku={innerText:'A13905.22'};
  const document={body:{innerText:'CAS: 80-59-1'},querySelector:s=>s==='h1'?{innerText:'Tiglic acid, 97+%'}:s==='.pdp-commerce-box--catalog-number-value'?sku:null,querySelectorAll:s=>s==='.pdp-ordering-attribute'?[row]:s==='.pdp-price:not(.sticky)'?[box]:[]};
  const location={hostname:'www.thermofisher.com',pathname:'/order/catalog/product/A13905.22',href:'https://www.thermofisher.com/order/catalog/product/A13905.22'};
  let result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.cas,'80-59-1');assert.equal(result.packs[0].size,'100g');assert.equal(result.packs[0].price,'77.65');
  sku.innerText='A13905.14';result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});assert.equal(result.packs.length,0);
});

test('Santa Cruz uses unit and price columns only when US Dollars are selected', () => {
  const currency={innerText:'US Dollars'};
  const row={querySelectorAll:s=>s==='td'?[{innerText:'Cyanoacetic acid, 25 g'},{innerText:'sc-239595'},{innerText:'25 g'},{innerText:'$ 28.00'}]:[]};
  const document={body:{innerText:'CAS Number: 372-09-8'},querySelector:s=>s==='h1'?{innerText:'Cyanoacetic acid (CAS 372-09-8)'}:null,querySelectorAll:s=>s==='button[aria-haspopup="listbox"]'?[currency]:s==='#orderingInfo tr'?[row]:[]};
  const location={hostname:'www.scbt.com',pathname:'/p/cyanoacetic-acid-372-09-8',href:'https://www.scbt.com/p/cyanoacetic-acid-372-09-8'};
  let result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.packs[0].size,'25g');assert.equal(result.packs[0].price,'28.00');
  currency.innerText='Canadian Dollars';result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});assert.equal(result.packs.length,0);
});

test('ChemScene takes current USD price from its product row, excluding inquiry packs', () => {
  const cell = text => ({tagName:'TD',innerText:text,querySelector:()=>null});
  const priceCell={tagName:'TD',innerText:'USD 17.10 USD 38.00',querySelector:s=>s==='span'?{innerText:'USD 17.10'}:null};
  const row={children:[cell('25g'),cell('In-stock'),cell('Inquiry In-stock'),priceCell]};
  const inquiry={children:[cell('500g'),cell('Inquiry'),cell('Inquiry'),priceCell]};
  const document={body:{innerText:'CAS No. 6515-58-8 CAS No. 148893-10-1'},querySelector:s=>s==='h1'?{innerText:'3-(Bromomethyl)benzoic acid'}:null,querySelectorAll:s=>s==='tr[data-bind="visible: $data.isValid"]'?[row,inquiry]:[]};
  const location={hostname:'www.chemscene.com',pathname:'/product/6515-58-8.html',href:'https://www.chemscene.com/product/6515-58-8.html'};
  const result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.cas,'6515-58-8');assert.equal(result.packs.length,1);assert.equal(result.packs[0].size,'25g');assert.equal(result.packs[0].price,'17.10');
});

test('Strem ignores cookie and stock headings and related-product CAS values', () => {
  const casHeading={innerText:'CAS Number: 603-33-8'};
  const cookie={innerText:'This website uses cookies',compareDocumentPosition:()=>4};
  const product={innerText:'Triphenylbismuth, 99%',compareDocumentPosition:()=>4};
  const document={body:{innerText:'CAS Number: 603-33-8 CAS # 7791-07-3'},querySelector:s=>s==='h1'?{innerText:'Check Available Stock'}:null,querySelectorAll:s=>s==='h3'?[casHeading]:s==='h2'?[cookie,product]:[]};
  const location={hostname:'www.strem.com',pathname:'/product/93-8350',href:'https://www.strem.com/product/93-8350'};
  const result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.name,'Triphenylbismuth, 99%');assert.equal(result.cas,'603-33-8');
});

test('Strem offers pack sizes from its dedicated variant component', () => {
  const casHeading={innerText:'CAS Number: 603-33-8'};
  const product={innerText:'Triphenylbismuth, 99%',compareDocumentPosition:()=>4};
  const row={querySelectorAll:s=>s==='.table-column-child'?[{innerText:'10g'},{innerText:'$154.00'}]:[]};
  const document={body:{innerText:'CAS Number: 603-33-8'},querySelector:()=>null,querySelectorAll:s=>s==='h3'?[casHeading]:s==='h2'?[product]:s==='c-b2b-product-detail-variants-child .table-container-child'?[row]:[]};
  const location={hostname:'www.strem.com',pathname:'/product/93-8350',href:'https://www.strem.com/product/93-8350'};
  const result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.packs.length,1);assert.equal(result.packs[0].size,'10g');assert.equal(result.packs[0].price,'');
});

test('Chem-Impex live variant controls pair size with USD price and avoid quote prices', () => {
  const label=(availability,price)=>({querySelector:s=>s==='.opt-availability'?{innerText:availability}:s==='.opt-price'?{innerText:price}:null});
  const inputs=[{value:'5G',labels:[label('Ships Tomorrow','$354.00')]},{value:'25G',labels:[label('Request Quote','$1,425.00')]}];
  const country={innerText:'United States (USD $)'};
  const document={title:'TentaGel – Chem-Impex',body:{innerText:''},querySelector:s=>s==='#footer-localization-country-button'?country:null,querySelectorAll:s=>s==='input.js-option[name$="-size-option"]'?inputs:[]};
  const location={hostname:'www.chemimpex.com',pathname:'/products/48137',href:'https://www.chemimpex.com/products/48137'};
  let result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.packs.length,2);assert.equal(result.packs[0].price,'354.00');assert.equal(result.packs[1].price,'');
  country.innerText='Canada (CAD $)';result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});assert.equal(result.packs[0].price,'');
});

test('Combi-Blocks resolves an exact catalog-number row to its own name and CAS', () => {
  const desc={innerText:'Tributylstannyliodomethane 96%, [66222-29-5], MFCD00161398',querySelector:s=>s==='b'?{innerText:'Tributylstannyliodomethane'}:null};
  const row={querySelector:s=>s==='td'?{innerText:'QB-2404'}:s==='td.desc'?desc:null};
  const document={body:{innerText:'Search Result'},querySelector:()=>null,querySelectorAll:s=>s==='tr.clickable-row'?[row]:[]};
  const location={hostname:'www.combi-blocks.com',pathname:'/cgi-bin/find.cgi',search:'?QB-2404',href:'https://www.combi-blocks.com/cgi-bin/find.cgi?QB-2404'};
  const result=vm.runInNewContext(`${extractor}; readPage()`,{document,location});
  assert.equal(result.name,'Tributylstannyliodomethane');assert.equal(result.cas,'66222-29-5');
});
