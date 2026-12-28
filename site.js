'use strict';
const one = selector => document.querySelector(selector);
const toast = one('#toast');
let dismiss;
function notify(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(dismiss);
  dismiss = setTimeout(()=>toast.classList.remove('show'),2100);
}

one('.top').onclick=()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});

const themes=['Сиреневый','Синий','Розовый','Графитовый'];
try { document.body.dataset.theme = localStorage.getItem('zdkrr-palette') || '0' } catch {}
one('.palette').onclick=()=>{
  const number=((Number(document.body.dataset.theme)||0)+1)%themes.length;
  document.body.dataset.theme=number;
  try { localStorage.setItem('zdkrr-palette', number) } catch {}
  notify(themes[number]+' фон');
};
const dialog=one('dialog');
const field=one('dialog input');
function showUrl(url){
  field.value=url;
  if (!dialog.open) dialog.showModal();
  field.select();
}
async function copy(url,button){
  try{
    await navigator.clipboard.writeText(url);
  }catch{
    showUrl(url);
    one('.save').textContent='Выделить ссылку';
    one('.save').onclick=()=>{ field.focus();field.select() };
    return;
  }
  dialog.close();
  notify('Ссылка скопирована');
  if (button){
    const icon=button.querySelector('use');
    icon.setAttribute('href','#check');
    clearTimeout(button.revert);
    button.revert=setTimeout(()=>icon.setAttribute('href','#copy'),1800);
  }
}
one('.save').onclick=()=>copy(field.value);
one('.share').onclick=async()=>{
  const url=location.origin+location.pathname;
  if (navigator.share) {
    try {await navigator.share({title:document.title,url});return}
    catch (e) {if(e.name==='AbortError')return}
  }
  showUrl(url);
};
dialog.addEventListener('click',e=>{
  if(e.target===dialog && !dialog.matches(':hover')) dialog.close();
});
document.addEventListener('click', event => {
  const button = event.target.closest('button.copy');
  if (button) copy(button.closest('.row').querySelector('a').href, button);
});

const main = one('main');
const content = one('#page-content');
const initialHome = {title: document.title, html: content.innerHTML};
function cleanSectionArtifacts() {
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const stale = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.textContent.includes('ion>')) stale.push(node);
  }
  for (const textNode of stale) textNode.remove();
}
new MutationObserver(cleanSectionArtifacts).observe(content, {childList:true,subtree:true});
cleanSectionArtifacts();
const artifactSweep = setInterval(cleanSectionArtifacts, 300);
window.addEventListener('pagehide', () => clearInterval(artifactSweep), {once:true});
const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)');
function updateNavIndicator() {
  const nav = document.querySelector('.site-nav');
  const active = nav?.querySelector('a[aria-current="page"]');
  if (!nav || !active) return;
  const navRect = nav.getBoundingClientRect();
  const linkRect = active.getBoundingClientRect();
  nav.style.setProperty('--nav-left', (linkRect.left - navRect.left) + 'px');
  nav.style.setProperty('--nav-width', linkRect.width + 'px');
}
window.addEventListener('resize', updateNavIndicator, {passive:true});
function animatePage(render) {
  // Avoid applying a filter to the whole page during client-side swaps.
  // The persistent glass navigation supplies the motion cue without blurring content.
  content.classList.remove('page-leave','page-enter');
  render();
}// Keep refraction work close to the viewport, including after client-side navigation.
const queued = new Set();
let frame = 0;
function mountEffect(el) {
  queued.delete(el);
  if (!el.isConnected || el.hasAttribute('data-glass')) return;
  nearScreen.unobserve(el);
  // Keep the content on the stable CSS glass fallback. The Liquid Glass runtime
  // stays enabled for the persistent top bar and control buttons only.
  if (el.closest('#page-content')) return;
  el.dataset.glass = el.dataset.effect;
}
function disposeContentGlass() {
  for (const el of content.querySelectorAll('[data-glass]')) {
    try { LiquidGlass?.glass?.remove(el); } catch {}
    el.removeAttribute('data-glass');
  }
  for (const layer of document.querySelectorAll('lg-layer')) {
    if (!layer.closest('.topbar')) layer.remove();
  }
}
function nextEffect() {
  frame = 0;
  const el = queued.values().next().value;
  if (el) mountEffect(el);
  if (queued.size) frame = requestAnimationFrame(nextEffect);
}
const nearScreen = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (isIntersecting && target.isConnected) queued.add(target);
    else queued.delete(target);
  }
  if (queued.size && !frame) frame = requestAnimationFrame(nextEffect);
}, {rootMargin:'320px 0px'});
function watchEffects() {
  nearScreen.disconnect();
  queued.clear();
  content.querySelectorAll('[data-effect]').forEach(el => nearScreen.observe(el));
}
// Plain menu behavior keeps project links independent from the optional glass runtime.
watchEffects();
updateNavIndicator();
// Resolve persistent links once so history changes work under any repository name.
const siteRoot = new URL('.', document.currentScript.src);
const routes = ['', 'zcore/', 'projects/'].map(path => new URL(path,siteRoot).pathname);
for (const el of document.querySelectorAll('.site-nav a, head link[href]')) {
  el.href = el.href;
}
const pages = new Map();
let sequence = 0;
function readPage(path) {
  if (path === routes[0]) return Promise.resolve(initialHome);
  if (!pages.has(path)) {
    const requestUrl = path + (path.includes('?') ? '&' : '?') + 'nav=' + Date.now();
    const request = fetch(requestUrl, {cache:'no-store'}).then(async response => {
      if (!response.ok) throw Error(response.status);
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      const body = doc.querySelector('#page-content');
      if (!body) throw Error('Missing page');
      return { title: doc.title, html: body.innerHTML };
    });
    pages.set(path, request);
  }
  return pages.get(path);
}
async function navigate(url, push) {
  const current = ++sequence;
  try {
    const page = await readPage(url.pathname);
    if (current !== sequence) return;
    if (push) history.pushState({}, '', url);
    animatePage(() => {
      document.title = page.title;
      main.classList.toggle('project-page', url.pathname === routes[1]);
      for (const link of document.querySelectorAll('.site-nav a')) {
        if (link.pathname === url.pathname) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      }
      disposeContentGlass();
      content.innerHTML = page.html.replace(/\s*ion>\s*(?=<section)/g, '');
      updateNavIndicator();
      window.scrollTo({top:0,left:0,behavior:'instant'});
      watchEffects();
      initPlainMenus(content);
      cleanSectionArtifacts();
      window.setTimeout(disposeContentGlass, 0);
      setTimeout(cleanSectionArtifacts, 420);
    });
  } catch {
    if (current === sequence) location.assign(url.href);
  }
}
function closeOpenMenus() {
  for (const button of document.querySelectorAll('.release-picker > button[aria-expanded="true"]')) {
    button.setAttribute('aria-expanded', 'false');
    const menu = button._plainMenu;
    if (!menu) continue;
    menu.hidden = true;
    const marker = button._plainMenuMarker;
    if (marker?.parentNode) {
      marker.parentNode.insertBefore(menu, marker);
      marker.remove();
    }
    button._plainMenuMarker = null;
    menu.classList.remove('release-menu-floating');
  }
}
function initPlainMenus(root=document) {
  root.querySelectorAll('.release-picker > button').forEach(button => {
    const menu = button.parentElement?.querySelector('.release-platforms');
    if (!menu || button.dataset.menuReady) return;
    button.dataset.menuReady = '1';
    button._plainMenu = menu;
    menu.hidden = true;
    menu.setAttribute('role','menu');
    menu.querySelectorAll('a').forEach(link => link.setAttribute('role','menuitem'));
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const open = button.getAttribute('aria-expanded') === 'true';
      closeOpenMenus();
      if (!open) {
        if (button.closest('.release') && !button._plainMenuMarker) {
          const marker = document.createComment('release-menu-anchor');
          menu.parentNode.insertBefore(marker, menu);
          button._plainMenuMarker = marker;
          document.body.appendChild(menu);
          menu.classList.add('release-menu-floating');
        }
        button.setAttribute('aria-expanded','true');
        menu.hidden = false;
      }
    });
  });
}
document.addEventListener('click', event => {
  if (!event.target.closest('.release-picker')) closeOpenMenus();
});
initPlainMenus();
document.querySelector('.site-nav')?.addEventListener('click', event => {
  if (event.target.closest('a')) closeOpenMenus();
}, true);
// Internal navigation uses normal document loads so each page starts with a clean glass layer.

window.addEventListener('popstate', () => navigate(new URL(location.href), false));
