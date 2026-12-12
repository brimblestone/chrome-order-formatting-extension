const $ = id => document.getElementById(id);
const fields = ['name','cas','pack','quantity','price','location','url'];
const status = (message, kind = 'info') => { $('status').textContent = message; $('status').className = kind; };
let toastTimer, lastSent = '';
function showToast(detail) {
  $('toast-detail').textContent = detail;
  $('toast').hidden = false;
  $('toast-close').focus?.();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}
function hideToast() { $('toast').hidden = true; clearTimeout(toastTimer); }
$('toast-close').onclick = hideToast;
$('toast').onclick = event => { if (event.target === $('toast')) hideToast(); };
document.addEventListener?.('keydown', event => { if (event.key === 'Escape') hideToast(); });
const CLIENT_ID_RE = /^\d+\.\d+$/, CHANNEL_RE = /^[CGD][A-Z0-9]{8,}$/;
const AUTH_ERRORS = ['invalid_auth','token_revoked','token_expired','account_inactive','not_authed'];
const FRIENDLY = {not_in_channel:'You are not a member of that channel. Join it in Slack first.',channel_not_found:'Slack could not find that channel ID. Check the ID in Slack connection settings.',ratelimited:'Slack is rate limiting requests. Wait a moment and try again.',is_archived:'That channel is archived.',msg_too_long:'The message is too long for Slack.',missing_scope:'The Slack app is missing the chat:write user scope.'};
async function setConnected() {
  const {token} = await chrome.storage.local.get(['token']);
  $('conn-state').textContent = token ? 'Connected' : 'Not connected';
  $('conn-state').className = token ? 'pill ok' : 'pill';
}
function message() {
  const n = Number($('quantity').value), price = Number($('price').value);
  const unit = $('unit').value === 'other' ? $('custom-unit').value.trim() : $('unit').value;
  const pack = $('pack').value.trim() + unit;
  const amount = n === 1 ? pack : `${n} × ${pack}`;
  const total = Number.isFinite(price * n) ? (price * n).toFixed(2).replace(/\.00$/, '') : '';
  return `Please order ${$('name').value.trim()} | ${amount} | ${$('cas').value.trim()} | $${total} | for ${$('location').value.trim()} | ${$('url').value.trim()}`;
}
// Slack treats <...> as mentions (<!channel>) or links, so escape control characters in the posted text.
const slackEscape = text => text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function preview(){ $('preview').value = message(); }
fields.forEach(id => $(id).addEventListener('input',preview));
function updateUnit() {
  const custom = $('unit').value === 'other';
  $('custom-unit-label').hidden = !custom;
  $('custom-unit').required = custom;
  preview();
}
function rememberUnit() {
  const unit = $('unit').value;
  const customUnit = $('custom-unit').value.trim();
  chrome.storage.local.set({unit, customUnit});
  updateUnit();
}
$('unit').addEventListener('change', rememberUnit);
$('custom-unit').addEventListener('input', rememberUnit);
function readPage(){
  const clean = s => (s || '').replace(/\s+/g,' ').trim();
  const meta = key => document.querySelector(`meta[property="${key}"],meta[name="${key}"]`)?.content || '';
  const text = document.body?.innerText || '';
  const host = location.hostname.toLowerCase();
  const isStrem = /(^|\.)strem\.com$/.test(host) && /^\/product\//.test(location.pathname);
  const stremCasHeading = isStrem ? [...document.querySelectorAll('h3')].find(h => /^CAS Number\s*:/i.test(clean(h.innerText))) : null;
  const isProduct = !/\/(?:search|search-results)(?:\/|$)/i.test(location.pathname)
    && !(/(^|\.)combi-blocks\.com$/.test(host) && /^\/blocks\//i.test(location.pathname));
  const casMatches = [...text.matchAll(/\bCAS\s*(?:RN|Number|No\.?|#)?\s*[:：]?\s*(\d{2,7}-\d{2}-\d)\b/gi)].map(match => match[1]);
  const isOakwood = /(^|\.)oakwoodchemical\.com$/.test(host) && /\/(?:ProductsList|product)\.aspx$/i.test(location.pathname);
  const oakwoodSingle = isOakwood && new Set(casMatches).size === 1;
  const uniqueCas = [...new Set(casMatches)];
  // Multiple different labeled CAS numbers may indicate a page with related products.
  // Do not select the first one unless the URL itself identifies a product CAS.
  const labeled = stremCasHeading ? clean(stremCasHeading.innerText).match(/\b\d{2,7}-\d{2}-\d\b/)?.[0] || '' : uniqueCas.length === 1 ? uniqueCas[0] : '';
  const pathCAS = /(^|\.)(ambeed\.com|aablocks\.com|chemscene\.com|bldpharm\.com)$/.test(host) ? location.pathname.match(/(?:^|\/)(\d{2,7}-\d{2}-\d)(?:\.html)?\/?$/)?.[1] || '' : '';
  // A mismatched path and page label can indicate a redirect or unrelated product.
  // Leave the field for the user to resolve rather than silently choosing one.
  let cas = isProduct && !(pathCAS && labeled && pathCAS !== labeled)
    ? labeled || (pathCAS && (!uniqueCas.length || uniqueCas.includes(pathCAS)) ? pathCAS : '') : '';
  let nameFromTable = '';
  if (/(^|\.)ambeed\.com$/.test(host)) {
    for (const row of document.querySelectorAll('table.pro_table tr')) {
      const cells = row.querySelectorAll('td');
      if (cells.length === 2 && /^English Name\s*:/i.test(clean(cells[0].innerText))) nameFromTable = clean(cells[1].innerText);
    }
  }
  const stremHeading = stremCasHeading ? clean([...document.querySelectorAll('h2')].filter(h => h.compareDocumentPosition(stremCasHeading) & 4).pop()?.innerText) : '';
  const bldHeading = /(^|\.)bldpharm\.com$/.test(host) && /^\/products\//.test(location.pathname)
    ? clean(document.querySelector('h2')?.innerText).replace(/\s*\*Cold-chain transportation\s*$/i,'') : '';
  const heading = document.querySelector('h1');
  let headingName = clean(heading?.innerText);
  if (/(^|\.)aablocks\.com$/.test(host) && /^\/prod\/\d{2,7}-\d{2}-\d\/?$/i.test(location.pathname)) {
    headingName = headingName.replace(/^\d{2,7}-\d{2}-\d\s*\|\s*/, '');
  }
  if (isOakwood) headingName = oakwoodSingle ? clean(document.title).replace(/\s*[|–]\s*Oakwood.*$/i,'') : '';
  if (/(^|\.)scbt\.com$/.test(host) && /^\/p\//i.test(location.pathname)) {
    headingName = headingName.replace(/\s*\(\s*CAS\s+\d{2,7}-\d{2}-\d\s*\)\s*$/i, '');
  }
  if (/(^|\.)chemimpex\.com$/.test(host) && /^\/products\//i.test(location.pathname) && !headingName) {
    headingName = clean(document.title).replace(/&(?:micro|#181|#x0*b5);/gi, 'µ').replace(/\s*[|–—-]\s*Chem[- ]?Impex.*$/i, '');
  }
  if (/(^|\.)aksci\.com$/.test(host) && /\/(?:item_detail\.php|products\/[^/]+)$/i.test(location.pathname) && !headingName) {
    headingName = clean(document.title).replace(/^\d{2,7}-\d{2}-\d\s+/, '').replace(/\s+AKSci\s+[A-Z0-9-]+\s*$/i, '');
  }
  if (/(^|\.)sigmaaldrich\.com$/.test(host) && /^\/US\/en\/product\//i.test(location.pathname)) {
    const descriptor = document.querySelector('[data-testid="product-description"]') || heading?.nextElementSibling;
    if (descriptor?.tagName === 'H2') {
      const detail = clean(descriptor.innerText);
      if (detail && !headingName.toLowerCase().includes(detail.toLowerCase())) headingName += `, ${detail}`;
    }
  }
  let title = isProduct && (!isOakwood || oakwoodSingle) ? clean(nameFromTable || (isStrem ? stremHeading : headingName) || bldHeading || meta('og:title')).replace(/\s*[|–]\s*(Ambeed|Sigma.*|Thermo.*|TCI.*|BLD.*)$/i,'') : '';
  if (isProduct && /(^|\.)combi-blocks\.com$/.test(host) && /^\/cgi-bin\/find\.cgi$/i.test(location.pathname)) {
    const query = (location.search || '').slice(1);
    const rows = /^[A-Z]{2}-\d{4}$/i.test(query) ? [...document.querySelectorAll('tr.clickable-row')].filter(row => clean(row.querySelector('td')?.innerText).toUpperCase() === query.toUpperCase()) : [];
    const description = rows.length === 1 ? rows[0].querySelector('td.desc') : null;
    const rowName = clean(description?.querySelector('b')?.innerText);
    const rowCAS = clean(description?.innerText).match(/\[(\d{2,7}-\d{2}-\d)\]/)?.[1] || '';
    title = rowName && rowCAS ? rowName : '';
    cas = rowName && rowCAS ? rowCAS : '';
  }
  const packs = [];
  if (isProduct && /(^|\.)aablocks\.com$/.test(host) && /^\/prod\/\d{2,7}-\d{2}-\d\/?$/i.test(location.pathname) && /Price\s*\(USD\)/i.test(text)) {
    for (const row of document.querySelectorAll('div.layui-row.pack')) {
      const cells = row.children;
      if (cells.length < 4 || !/^in stock\b/i.test(clean(cells[2].innerText))) continue;
      const size = clean(cells[0].innerText).replace(/\s+/g,'');
      const priceText = [...cells[3].childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join(' ');
      const prices = [...priceText.matchAll(/\$\s*([\d,]+(?:\.\d{2})?)/g)];
      const price = prices.length === 1 ? prices[0][1].replace(/,/g,'') : '';
      if (/^\d+(?:\.\d+)?(?:mg|kg|g|mL|L)$/i.test(size) && Number(price) > 0 && !packs.some(pack => pack.size.toLowerCase() === size.toLowerCase())) packs.push({size,price});
    }
  }
  if (isProduct && /(^|\.)aksci\.com$/.test(host) && /^\/products\/[^/]+\/?$/i.test(location.pathname)) {
    for (const row of document.querySelectorAll('tr')) {
      const value = clean(row.innerText);
      const match = value.match(/^(\d+(?:\.\d+)?\s*(?:mg|kg|g|mL|L))\s+\$\s*([\d,]+(?:\.\d{2})?)\b/i);
      const prices = [...value.matchAll(/\$\s*[\d,]+(?:\.\d{2})?/g)];
      if (match && prices.length === 1 && /\bin stock\b/i.test(value) && !/[€£]|out of stock|unavailable|quote/i.test(value) && Number(match[2].replace(/,/g,'')) > 0) {
        const size = match[1].replace(/\s+/g,''), price = match[2].replace(/,/g,'');
        if (!packs.some(pack => pack.size.toLowerCase() === size.toLowerCase())) packs.push({size,price});
      }
    }
  }
  const usPriceRows = /(^|\.)(sigmaaldrich\.com|tcichemicals\.com)$/.test(host) && /^\/US\/en\//i.test(location.pathname);
  if (isProduct && (usPriceRows || /(^|\.)ambeed\.com$/.test(host))) {
    const relatedHeading = /(^|\.)tcichemicals\.com$/.test(host)
      ? [...document.querySelectorAll('h2,h3,h4')].find(heading => /^related products\s*$/i.test(clean(heading.innerText)))
      : null;
    for (const row of document.querySelectorAll('tr')) {
      if (relatedHeading && (relatedHeading.compareDocumentPosition(row) & 4)) continue;
      const value = clean(row.innerText);
      const sizes = [...value.matchAll(/(?<![\w-])(?:\d+\s*[x×]\s*)?\d+(?:\.\d+)?\s*(?:mg|kg|g|mL|L)\b/gi)];
      const prices = [...value.matchAll(/\$\s*([\d,]+(?:\.\d{2})?)/g)];
      if (sizes.length === 1 && prices.length === 1 && !/[€£]|\{\[/.test(value)) {
        const size = sizes[0][0].replace(/\s+/g,'');
        const price = prices[0][1].replace(/,/g,'');
        if (Number(price) > 0 && !packs.some(p => p.size === size && p.price === price)) packs.push({size,price});
      }
    }
  }
  if (isProduct && /(^|\.)ambeed\.com$/.test(host)) {
    for (const row of document.querySelectorAll('tr.size_item:not(.disabled)')) {
      const size = clean(row.querySelector('[data_td_title="Size"]')?.innerText).replace(/\s+/g,'');
      if (/^\d+(?:\.\d+)?(?:mg|kg|g|mL|L)$/i.test(size) && !packs.some(pack => pack.size.toLowerCase() === size.toLowerCase())) {
        packs.push({size,price:''});
      }
    }
  }
  if (isProduct && /(^|\.)fishersci\.com$/.test(host) && /^\/shop\/products\//i.test(location.pathname)) {
    const sku = location.pathname.split('/').filter(Boolean).pop();
    const selectedSku = clean(document.querySelector('#qa_prod_code_labl')?.innerText);
    if (selectedSku === sku) {
      const selectedSizes = [...document.querySelectorAll('#spec_and_desc1 tr')].map(row => {
        const cells = row.querySelectorAll('td');
        return cells.length === 2 && /^Quantity$/i.test(clean(cells[0].innerText)) ? clean(cells[1].innerText).replace(/\s+/g,'') : '';
      }).filter(size => /^\d+(?:\.\d+)?(?:mg|kg|g|mL|L)$/i.test(size));
      const priceText = clean(document.querySelector('#pricing_container')?.innerText);
      const prices = [...priceText.matchAll(/\$\s*([\d,]+(?:\.\d{2})?)/g)];
      if (selectedSizes.length === 1) {
        const price = prices.length === 1 && !/save|discount|sale|inquir/i.test(priceText) ? prices[0][1].replace(/,/g,'') : '';
        packs.push({size:selectedSizes[0],price:Number(price)>0 ? price : ''});
      }
    }
    for (const row of document.querySelectorAll('tr')) {
      const value = clean(row.innerText);
      const words = value.split(/\s+/);
      const sizes = [...value.matchAll(/(?<![\w-])(?:\d+\s*[x×]\s*)?\d+(?:\.\d+)?\s*(?:mg|kg|g|mL|L)\b/gi)];
      if (!packs.length && words.includes(sku) && sizes.length === 1) {
        packs.push({size:sizes[0][0].replace(/\s+/g,''),price:''});
        break;
      }
    }
  }
  if (isProduct && /(^|\.)thermofisher\.com$/.test(host) && /^\/order\/catalog\/product\//i.test(location.pathname)) {
    const rawSku = location.pathname.split('/').filter(Boolean).pop();
    let sku = rawSku;
    try { sku = decodeURIComponent(rawSku); } catch {}
    const displayedSku = clean(document.querySelector('.pdp-commerce-box--catalog-number-value')?.innerText);
    if (displayedSku === sku) {
      const sizes = [...document.querySelectorAll('.pdp-ordering-attribute')].filter(row => /^Quantity\s*:?$/i.test(clean(row.querySelector('.pdp-ordering-attribute__label')?.innerText))).map(row => clean(row.querySelector('.pdp-ordering-attribute__value')?.innerText).replace(/\s+/g,''));
      const prices = [...document.querySelectorAll('.pdp-price:not(.sticky)')].map(box => ({label:clean(box.querySelector('.pdp-price__price-label')?.innerText),value:clean(box.querySelector('.pdp-price-orderable__value')?.innerText)})).filter(p => /^Price\s*\(USD\)$/i.test(p.label) && /^[\d,]+(?:\.\d{2})?$/.test(p.value));
      if (sizes.length === 1 && /^\d+(?:\.\d+)?(?:mg|kg|g|mL|L)$/i.test(sizes[0])) {
        const price = prices.length === 1 ? prices[0].value.replace(/,/g,'') : '';
        packs.push({size:sizes[0],price:Number(price)>0 ? price : ''});
      }
    }
  }
  if (isProduct && /(^|\.)scbt\.com$/.test(host) && /^\/p\//i.test(location.pathname)) {
    const usd = [...document.querySelectorAll('button[aria-haspopup="listbox"]')].some(button => /^US Dollars$/i.test(clean(button.innerText)));
    if (usd) for (const row of document.querySelectorAll('#orderingInfo tr')) {
      const cells = row.querySelectorAll('td');
      if (cells.length < 4) continue;
      const size = clean(cells[2].innerText).replace(/\s+/g,'');
      const price = clean(cells[3].innerText).match(/^\$\s*([\d,]+(?:\.\d{2})?)$/)?.[1]?.replace(/,/g,'') || '';
      if (/^\d+(?:\.\d+)?(?:mg|kg|g|mL|L)$/i.test(size) && Number(price)>0) packs.push({size,price});
    }
  }
  if (isProduct && /(^|\.)chemscene\.com$/.test(host) && /^\/product\//i.test(location.pathname)) {
    for (const row of document.querySelectorAll('tr[data-bind="visible: $data.isValid"]')) {
      const cells = [...row.children].filter(cell => cell.tagName === 'TD');
      if (cells.length < 4 || /^inquiry$/i.test(clean(cells[1].innerText))) continue;
      const size = clean(cells[0].innerText).replace(/\s+/g,'');
      const current = clean(cells[3].querySelector('span')?.innerText);
      const price = current.match(/^USD\s+([\d,]+(?:\.\d{2})?)$/i)?.[1]?.replace(/,/g,'') || '';
      if (/^\d+(?:\.\d+)?(?:mg|kg|g|mL|L)$/i.test(size) && Number(price)>0) packs.push({size,price});
    }
  }
  if (isProduct && isStrem && stremCasHeading) {
    for (const row of document.querySelectorAll('c-b2b-product-detail-variants-child .table-container-child')) {
      const cells = row.querySelectorAll('.table-column-child');
      const size = clean(cells[0]?.innerText).replace(/\s+/g,'');
      if (/^\d+(?:\.\d+)?(?:mg|kg|g|mL|L)$/i.test(size) && !packs.some(pack=>pack.size.toLowerCase()===size.toLowerCase())) packs.push({size,price:''});
    }
  }
  if (oakwoodSingle) {
    for (const row of document.querySelectorAll('tr')) {
      const value = clean(row.innerText);
      const matches = [...value.matchAll(/\b\d{4,}-((?:\d+(?:\.\d+)?)(?:mg|kg|g|ml|l))\b/gi)];
      if (matches.length === 1 && /\b(?:Regular Price|Discounted Price)\b/i.test(value)) {
        const size = matches[0][1];
        const prices = [...value.matchAll(/\$\s*([\d,]+(?:\.\d{2})?)/g)];
        const price = prices.length === 1 && !/discount|sale|inquir/i.test(value) ? prices[0][1].replace(/,/g,'') : '';
        if (!packs.some(pack => pack.size.toLowerCase() === size.toLowerCase())) packs.push({size,price:Number(price)>0 ? price : ''});
      }
    }
  }
  if (isProduct && /(^|\.)chemimpex\.com$/.test(host) && /^\/products\//i.test(location.pathname)) {
    const usd = /\bUSD\b/i.test(clean(document.querySelector('#footer-localization-country-button')?.innerText));
    for (const input of document.querySelectorAll('input.js-option[name$="-size-option"]')) {
      const size = clean(input.value).replace(/\s+/g,'');
      const label = input.labels?.[0];
      const availability = clean(label?.querySelector('.opt-availability')?.innerText);
      const rawPrice = clean(label?.querySelector('.opt-price')?.innerText);
      const price = usd && !/quote|inquiry|unavailable|out of stock/i.test(availability) ? rawPrice.match(/^\$\s*([\d,]+(?:\.\d{2})?)$/)?.[1]?.replace(/,/g,'') || '' : '';
      if (!input.disabled && /^\d+(?:\.\d+)?(?:mg|kg|g|mL|L)$/i.test(size) && !packs.some(pack => pack.size.toLowerCase() === size.toLowerCase())) packs.push({size,price:Number(price)>0?price:''});
    }
    for (const option of document.querySelectorAll('select[name="id"] option')) {
      const value = clean(option.innerText);
      const match = value.match(/^(\d+(?:\.\d+)?\s*(?:mg|kg|g|mL|L))\s*[-–]/i);
      if (match && !option.disabled) {
        const size = match[1].replace(/\s+/g,'');
        if (!packs.some(pack => pack.size.toLowerCase() === size.toLowerCase())) packs.push({size,price:''});
      }
    }
  }
  return {name:title,cas,url:location.href.split('#')[0],packs};
}
async function init(){
  const saved = await chrome.storage.local.get(['location','clientId','channel','token','unit','customUnit']);
  $('location').value = saved.location || ''; $('clientId').value = saved.clientId || ''; $('channel').value = saved.channel || '';
  $('unit').value = saved.unit || ''; $('custom-unit').value = saved.customUnit || ''; updateUnit();
  $('redirect').textContent = `OAuth redirect URL: ${chrome.identity.getRedirectURL('slack')}`;
  let readable = true;
  try { const page = await readTab(); applyPage(page); status(page.packs.length ? FOUND : 'Review the details. No pack sizes found yet; waiting for the page to finish loading…'); }
  catch { readable = false; status('This page could not be read. Enter the details manually.', 'warn'); }
  preview();
  // Some vendors (Sigma-Aldrich, Strem) show prices a few seconds after the page loads.
  for (let attempt = 0; readable && attempt < 8 && !packOptions().length; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    if (await reread(false)) return;
  }
  if (readable && !packOptions().length) status('No pack sizes were found. Enter the pack and price manually, or click Re-read page after the page finishes loading.', 'warn');
}
const packOptions = () => [...$('options').children].filter(option => option.value);
async function readTab() {
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  const [result] = await chrome.scripting.executeScript({target:{tabId:tab.id},func:readPage});
  return result.result;
}
// Fills blank fields and adds any packs not already listed, so a re-read never overwrites what the user typed.
function applyPage({packs, ...values}) {
  Object.entries(values).forEach(([k, v]) => { if (v && !$(k).value) $(k).value = v; });
  const known = new Set(packOptions().map(option => option.value));
  let added = 0;
  for (const pack of packs) {
    const value = JSON.stringify(pack);
    if (known.has(value)) continue;
    const option = document.createElement('option');
    option.value = value;
    option.textContent = pack.price ? `${pack.size} — $${pack.price}` : `${pack.size} — enter price`;
    $('options').appendChild(option);
    added++;
  }
  $('options-label').hidden = !packOptions().length;
  preview();
  return added;
}
const FOUND = 'Review the details and choose or enter the pack and price.';
let rereading = false;
async function reread(manual) {
  if (rereading) return false;
  rereading = true;
  try {
    const added = applyPage(await readTab());
    if (added) status(FOUND);
    else if (manual) status('No new pack sizes found on this page yet. Scroll the page to load prices, or enter them manually.', 'warn');
    return added > 0;
  } catch { if (manual) status('This page could not be read. Enter the details manually.', 'warn'); return false; }
  finally { rereading = false; }
}
$('reread').onclick = () => reread(true);
$('options').onchange=()=>{ if (!$('options').value) return; const pack=JSON.parse($('options').value); const match = pack.size.match(/^(.*?)(kg|mg|g|mL|L)$/i); if (match) { const units = {kg:'kg',mg:'mg',g:'g',ml:'mL',l:'L'}; $('pack').value=match[1]; $('unit').value=units[match[2].toLowerCase()]; rememberUnit(); } else { $('pack').value=pack.size; } $('price').value=pack.price; preview(); if (!pack.price) { status('This site does not expose its price to the extension. Copy the price for this pack from the page into Price per pack.','warn'); $('price').focus?.(); } };
function base64(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
async function api(method, data, token){const response=await fetch(`https://slack.com/api/${method}`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',...(token?{Authorization:`Bearer ${token}`}:{})},body:new URLSearchParams(data)}); let json; try { json=await response.json(); } catch { throw Error(`Unexpected response from Slack (HTTP ${response.status})`); } if(!response.ok||!json.ok) throw Error(json.error || `HTTP ${response.status}`); return json;}
function validateSettings(clientId, channel, needClient) {
  if (needClient && !CLIENT_ID_RE.test(clientId)) throw Error('Slack client ID should look like 1234567890.1234567890.');
  if (channel && !CHANNEL_RE.test(channel)) throw Error('Channel ID should look like C0123456789 (not the channel name).');
}
$('save').onclick=async()=>{try{const clientId=$('clientId').value.trim(),channel=$('channel').value.trim(); validateSettings(clientId,channel,!!clientId); await chrome.storage.local.set({clientId,channel}); status('Slack settings saved.','ok');}catch(e){status(e.message,'error');}};
$('connect').onclick=async()=>{try {const clientId=$('clientId').value.trim(), channel=$('channel').value.trim(); if(!clientId) throw Error('Enter your Slack client ID first.'); validateSettings(clientId,channel,true); await chrome.storage.local.set({clientId,channel}); const verifier=base64(crypto.getRandomValues(new Uint8Array(32))); const challenge=base64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))); const state=base64(crypto.getRandomValues(new Uint8Array(24))); const redirect=chrome.identity.getRedirectURL('slack'); const url=new URL('https://slack.com/oauth/v2/authorize'); Object.entries({client_id:clientId,user_scope:'chat:write',redirect_uri:redirect,code_challenge:challenge,code_challenge_method:'S256',state}).forEach(([k,v])=>url.searchParams.set(k,v)); const result=new URL(await chrome.identity.launchWebAuthFlow({url:url.href,interactive:true})); if(result.searchParams.get('state')!==state) throw Error('Slack authorization state did not match.'); if(result.searchParams.has('error')) throw Error(result.searchParams.get('error')); const code=result.searchParams.get('code'); if(!code) throw Error('Slack did not return an authorization code.'); const data=await api('oauth.v2.access',{client_id:clientId,code,code_verifier:verifier,redirect_uri:redirect}); if(!data.authed_user?.access_token) throw Error('Slack did not return a user token.'); await chrome.storage.local.set({token:data.authed_user.access_token,refreshToken:data.authed_user.refresh_token||'',expiresAt:data.authed_user.expires_in ? Date.now()+data.authed_user.expires_in*1000 : 0}); await setConnected(); status('Slack connected.','ok');}catch(e){status(/user did not approve|canceled|cancelled/i.test(e.message)?'Slack sign-in was cancelled.':`Connection failed: ${e.message}`,'error');}};
$('disconnect').onclick=async()=>{const {token}=await chrome.storage.local.get(['token']); let revoked=false; if(token){try{await api('auth.revoke',{},token); revoked=true;}catch{}} await chrome.storage.local.remove(['token','refreshToken','expiresAt']); lastSent=''; await setConnected(); status(token && !revoked ? 'Local Slack credentials removed, but Slack could not confirm the token was revoked.' : 'Slack disconnected from this extension.', token && !revoked ? 'error' : 'info');};
$('form').onsubmit=async event=>{event.preventDefault(); const button=$('send'); if(button.disabled) return; button.disabled=true; try {let {token,refreshToken,expiresAt,clientId,channel}=await chrome.storage.local.get(['token','refreshToken','expiresAt','clientId','channel']); if(!token||!channel) throw Error('Connect Slack and save a channel ID first.'); let link; try { link=new URL($('url').value.trim()); } catch { link=null; } if(!link||!/^https?:$/.test(link.protocol)) throw Error('Product link must start with http:// or https://.'); if(link.username||link.password) throw Error('Product link must not contain a username or password.'); const text=message(); if(text===lastSent) throw Error('This exact order was already sent. Change a field to send another.'); if(expiresAt && Date.now()>expiresAt-60000){if(!refreshToken) throw Error('Slack authorization expired; reconnect.'); const refreshed=await api('oauth.v2.access',{grant_type:'refresh_token',refresh_token:refreshToken,client_id:clientId}); const user=refreshed.authed_user || refreshed; token=user.access_token; if(!token) throw Error('Slack did not return a refreshed token; reconnect.'); await chrome.storage.local.set({token,refreshToken:user.refresh_token||refreshToken,expiresAt:user.expires_in?Date.now()+user.expires_in*1000:0});} await api('chat.postMessage',{channel,text:slackEscape(text)},token); lastSent=text; await chrome.storage.local.set({location:$('location').value.trim()}); status('Order sent to Slack.','ok'); showToast(`${$('name').value.trim()} · ${$('quantity').value} × ${$('pack').value.trim()}${$('unit').value==='other'?$('custom-unit').value.trim():$('unit').value} → channel ${channel}`);}catch(e){ if(AUTH_ERRORS.includes(e.message)){await chrome.storage.local.remove(['token','refreshToken','expiresAt']); await setConnected(); status('Slack no longer accepts this connection. Open Slack connection and reconnect.','error');} else status(`Could not send: ${FRIENDLY[e.message]||e.message}`,'error');}finally{button.disabled=false;}};
const VERSION_URL = 'https://raw.githubusercontent.com/brimblestone/chrome-order-formatting-extension/main/manifest.json';
const VERSION_RE = /^\d+(?:\.\d+){0,3}$/;
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };
// Shows the installed version and, at most once a day, checks GitHub for a newer one. Sends no user data and fails silently.
async function checkUpdate() {
  const current = chrome.runtime?.getManifest?.().version;
  if (!current) return;
  $('version').textContent = `v${current}`;
  try {
    let {updateCheck} = await chrome.storage.local.get(['updateCheck']);
    if (!updateCheck || Date.now() - updateCheck.at > 86400000) {
      const response = await fetch(VERSION_URL, {cache: 'no-store'});
      const latest = (await response.json()).version;
      if (!response.ok || !VERSION_RE.test(latest)) return;
      updateCheck = {at: Date.now(), latest};
      await chrome.storage.local.set({updateCheck});
    }
    if (VERSION_RE.test(updateCheck.latest) && newer(updateCheck.latest, current)) {
      $('update').textContent = `Version ${updateCheck.latest} is available — see how to update`;
      $('update').hidden = false;
    }
  } catch {}
}
checkUpdate();
setConnected();
init();
