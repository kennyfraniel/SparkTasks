// ---------------------
// Utilidades y estado
// ---------------------
const $$ = (sel, root=document)=>[...root.querySelectorAll(sel)];
const $ = (sel, root=document)=>root.querySelector(sel);
const storeKey = 'kanban_tasks_v1';
const themeKey = 'kanban_theme';

/** @type {Array<{id:string,title:string,desc:string,due?:string,priority:1|2|3,tags:string[],status:'todo'|'doing'|'done',created:number}>} */
let tasks = [];

const uid = ()=> Math.random().toString(36).slice(2,9) + Date.now().toString(36).slice(-4);

const save = ()=> localStorage.setItem(storeKey, JSON.stringify(tasks));
const load = ()=> {
  try{ tasks = JSON.parse(localStorage.getItem(storeKey)||'[]'); }
  catch{ tasks = []; }
}
const formatDate = (iso)=>{
  if(!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString(undefined, { day:'2-digit', month:'short' });
}

// ---------------------
// Render del tablero
// ---------------------
function render(filterFn = null){
  const lists = { todo: $('#list-todo'), doing: $('#list-doing'), done: $('#list-done') };
  Object.values(lists).forEach(list=> list.innerHTML = '');

  const term = $('#search').value.trim().toLowerCase();
  const filtered = tasks.filter(t=>{
    const matchesTerm = term
      ? (t.title+ ' ' + (t.desc||'') + ' ' + (t.tags||[]).join(' ')).toLowerCase().includes(term)
         || (term.startsWith('#') && t.tags?.some(tag=> ('#'+tag.toLowerCase()).includes(term)))
      : true;
    const extra = filterFn ? filterFn(t) : true;
    return matchesTerm && extra;
  });

  for(const t of filtered){
    const node = buildTaskNode(t);
    lists[t.status].appendChild(node);
  }

  // contadores
  $('#count-todo').textContent = tasks.filter(t=>t.status==='todo').length;
  $('#count-doing').textContent = tasks.filter(t=>t.status==='doing').length;
  $('#count-done').textContent = tasks.filter(t=>t.status==='done').length;
  $('#statusCount').textContent = `${tasks.length} tareas`;

  attachDnD();
}

function buildTaskNode(t){
  const tpl = $('#taskTemplate');
  const el = tpl.content.firstElementChild.cloneNode(true);
  el.dataset.id = t.id;
  $('h4', el).textContent = t.title;
  const desc = $('.desc', el);
  if(t.desc){ desc.style.display='block'; desc.textContent = t.desc; }

  const meta = $('.meta', el);
  if(t.due){ meta.append(badge(`📅 ${formatDate(t.due)}`)); }
  const p = badge(t.priority===1?'🔥 Alta': t.priority===2?'⚖️ Media':'🧊 Baja');
  p.classList.add(`prio-${t.priority}`); meta.append(p);
  if(t.tags?.length){ t.tags.forEach(tag=> meta.append(badge('#'+tag))); }

  // acciones
  el.addEventListener('dblclick', ()=>openEdit(t.id));
  el.addEventListener('keydown', e=>{ if(e.key==='Enter'){ openEdit(t.id); }});
  el.querySelector('[data-action="edit"]').addEventListener('click', ()=>openEdit(t.id));
  el.querySelector('[data-action="delete"]').addEventListener('click', ()=>removeTask(t.id));

  return el;
}

function badge(text){
  const span = document.createElement('span');
  span.className = 'tag';
  span.textContent = text;
  return span;
}

// ---------------------
// Drag & Drop
// ---------------------
function attachDnD(){
  $$('.task').forEach(card=>{
    card.addEventListener('dragstart', e=>{
      card.classList.add('dragging');
      e.dataTransfer.setData('text/plain', card.dataset.id);
      e.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', ()=> card.classList.remove('dragging'));
  });

  $$('.task-list').forEach(list=>{
    list.addEventListener('dragover', e=>{
      e.preventDefault();
      const after = getDragAfterElement(list, e.clientY);
      toggleIndicator(list, after, true);
    });
    list.addEventListener('dragleave', ()=> toggleIndicator(list, null, false));
    list.addEventListener('drop', e=>{
      e.preventDefault();
      const id = e.dataTransfer.getData('text/plain');
      const task = tasks.find(t=>t.id===id);
      if(!task) return;
      const after = getDragAfterElement(list, e.clientY);
      task.status = list.parentElement.dataset.status;

      // reordenar dentro de la misma lista
      const idsInList = [...list.querySelectorAll('.task')].map(n=>n.dataset.id).filter(x=>x!==id);
      const insertIndex = after? idsInList.indexOf(after.dataset.id) : idsInList.length;
      const oldIndex = tasks.findIndex(t=>t.id===id);
      const [moved] = tasks.splice(oldIndex,1);
      if(after){
        const globalIdx = tasks.findIndex(t=>t.id===after.dataset.id);
        tasks.splice(globalIdx,0,moved);
      } else {
        tasks.push(moved);
      }
      save();
      render(currentFilter);
    });
  });
}

function getDragAfterElement(container, y){
  const els = [...container.querySelectorAll('.task:not(.dragging)')];
  return els.reduce((closest, child)=>{
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height/2;
    if(offset < 0 && offset > closest.offset){
      return { offset, element: child };
    } else { return closest; }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function toggleIndicator(list, after, show){
  $$('.drop-indicator', list).forEach(i=> i.classList.remove('show'));
  if(!show) return;
  const indicator = after ? $('.drop-indicator', after) : null;
  if(indicator) indicator.classList.add('show');
}

// ---------------------
// CRUD tareas
// ---------------------
function upsertTask(data){
  if(data.id){
    const idx = tasks.findIndex(t=>t.id===data.id);
    if(idx>-1){ tasks[idx] = { ...tasks[idx], ...data }; }
  } else {
    tasks.push({ ...data, id: uid(), created: Date.now() });
  }
  save();
  render(currentFilter);
}

function removeTask(id){
  tasks = tasks.filter(t=>t.id!==id);
  save(); render(currentFilter);
}

function openNew(){
  $('#taskForm').reset();
  $('#taskId').value = '';
  $('#modalTitle').textContent = 'Nueva tarea';
  $('#taskModal').showModal();
  setTimeout(()=> $('#title').focus(), 50);
}
function openEdit(id){
  const t = tasks.find(x=>x.id===id); if(!t) return;
  $('#modalTitle').textContent = 'Editar tarea';
  $('#taskId').value = t.id;
  $('#title').value = t.title;
  $('#desc').value = t.desc||'';
  $('#due').value = t.due||'';
  $('#priority').value = String(t.priority||2);
  $('#tags').value = t.tags?.join(', ')||'';
  $('#status').value = t.status;
  $('#taskModal').showModal();
  setTimeout(()=> $('#title').focus(), 50);
}

// ---------------------
// Import/Export JSON
// ---------------------
function exportJSON(){
  const data = JSON.stringify(tasks, null, 2);
  const blob = new Blob([data], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'kanban_tasks.json';
  a.click();
  URL.revokeObjectURL(a.href);
}

function importJSON(file){
  if(!file) return;
  const reader = new FileReader();
  reader.onload = ()=>{
    try{
      const data = JSON.parse(reader.result);
      if(Array.isArray(data)){
        tasks = data.map(t=>({
          id: t.id || uid(),
          title: t.title||'Sin título', desc: t.desc||'',
          due: t.due||'', priority: t.priority||2,
          tags: Array.isArray(t.tags)? t.tags : (t.tags? String(t.tags).split(',').map(s=>s.trim()).filter(Boolean):[]),
          status: ['todo','doing','done'].includes(t.status)? t.status:'todo',
          created: t.created||Date.now()
        }));
        save(); render(currentFilter);
      }
    }catch(err){ alert('Archivo JSON inválido'); }
  };
  reader.readAsText(file);
}

// ---------------------
// Filtros & búsqueda
// ---------------------
let currentFilter = null;
function setQuickFilter(type){
  currentFilter = null;
  if(type==='today'){
    const today = new Date(); today.setHours(0,0,0,0);
    currentFilter = (t)=> t.due && (new Date(t.due) - today === 0);
  } else if(type==='overdue'){
    const today = new Date(); today.setHours(0,0,0,0);
    currentFilter = (t)=> t.due && (new Date(t.due) < today) && t.status!=='done';
  } else if(type==='high'){
    currentFilter = (t)=> t.priority===1;
  }
  render(currentFilter);
}

// ---------------------
// Tema
// ---------------------
function applyTheme(theme){
  document.querySelector('.app').dataset.theme = theme;
  $('#themeSwitch').checked = theme==='light';
  localStorage.setItem(themeKey, theme);
}

// ---------------------
// Event Listeners
// ---------------------
window.addEventListener('DOMContentLoaded', ()=>{
  load();
  // demo inicial si está vacío
  if(tasks.length===0){
    tasks = [
      {id:uid(), title:'Diseñar sección Hero', desc:'Tipografías, espaciados y CTA', due: future(0), priority:1, tags:['ui','landing'], status:'todo', created:Date.now()},
      {id:uid(), title:'Carrusel responsive', desc:'GSAP / IntersectionObserver', due: future(2), priority:2, tags:['animaciones'], status:'doing', created:Date.now()},
      {id:uid(), title:'Botón WhatsApp', desc:'Flujo de checkout desde carrito', due: future(1), priority:3, tags:['ecommerce'], status:'done', created:Date.now()},
    ];
    save();
  }
  render();

  // búsqueda
  $('#search').addEventListener('input', ()=> render(currentFilter));
  document.addEventListener('keydown', (e)=>{
    if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k'){
      e.preventDefault(); $('#search').focus();
    }
    if(e.key.toLowerCase()==='n' && !$('dialog[open]')){ e.preventDefault(); openNew(); }
  });

  // nuevo
  $('#newTaskBtn').addEventListener('click', openNew);

  // guardar modal
  $('#taskForm').addEventListener('submit', (e)=>{
    e.preventDefault();
    const data = {
      id: $('#taskId').value || null,
      title: $('#title').value.trim(),
      desc: $('#desc').value.trim(),
      due: $('#due').value || '',
      priority: parseInt($('#priority').value,10),
      tags: $('#tags').value.split(',').map(s=>s.trim()).filter(Boolean),
      status: $('#status').value
    };
    if(!data.title){ alert('El título es requerido'); return; }
    upsertTask(data);
    $('#taskModal').close();
  });

  // filtros rápidos
  $('#quickFilters').addEventListener('click', (e)=>{
    const btn = e.target.closest('.chip'); if(!btn) return;
    $$('.chip', $('#quickFilters')).forEach(c=> c.dataset.active = 'false');
    btn.dataset.active = 'true';
    setQuickFilter(btn.dataset.filter);
  });

  // tema
  const savedTheme = localStorage.getItem(themeKey) || 'dark';
  applyTheme(savedTheme);
  $('#themeSwitch').checked = savedTheme==='light';
  $('#themeSwitch').addEventListener('change', (e)=> applyTheme(e.target.checked? 'light':'dark'));
  $('#themeToggle').addEventListener('click', ()=> applyTheme(document.querySelector('.app').dataset.theme==='dark'? 'light':'dark'));

  // import/export
  $('#exportBtn').addEventListener('click', exportJSON);
  $('#importBtn').addEventListener('click', ()=> $('#importFile').click());
  $('#importFile').addEventListener('change', (e)=> importJSON(e.target.files[0]));
});

function future(days){ const d = new Date(); d.setDate(d.getDate()+days); return d.toISOString().slice(0,10); }

// Template que espera el renderer (en el HTML)
// Nota: el template está en index.html
