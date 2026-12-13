import { useEffect, useRef, useState } from 'react';
import { Download, FileUp, Plus, Search } from 'lucide-react';
import type { MemoryFact } from '../../gateway/src/scoped-memory.mjs';
import { MAX_MEMORY_PROJECTS, ProjectMemoryWorkspace, memoryError, readMemoryFile, type MemoryArchive, type MemoryProject } from '../services/projectMemoryService';
import '../styles/project-memory.css';

const empty = { text: '', topics: '', source: '', days: '0' };
function downloadMemory(workspace: ProjectMemoryWorkspace, project: MemoryProject) {
  const url = URL.createObjectURL(new Blob([workspace.export(project.id)], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `eclipse-memory-${project.id.slice(0, 8)}.json`;
  anchor.click(); URL.revokeObjectURL(url);
}

function FactEditor({ project, workspace, onChange, onDraftChange }: { project: MemoryProject; workspace: ProjectMemoryWorkspace; onChange: () => void; onDraftChange: (dirty: boolean) => void }) {
  const [rows, setRows] = useState(() => project.scope.snapshot());
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<Readonly<MemoryFact> | null>(null);
  const [removed, setRemoved] = useState<{ fact: Readonly<MemoryFact>; revision: number } | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<readonly { id: string; revision: number }[]>([]);
  const [packet, setPacket] = useState(''); const [error, setError] = useState(''); const [status, setStatus] = useState('');
  const [copying, setCopying] = useState(false);
  const [errorAtForm, setErrorAtForm] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const packetRef = useRef<HTMLTextAreaElement>(null);
  const refresh = () => { setRows(project.scope.snapshot()); setSelected([]); setPacket(''); onChange(); };
  useEffect(() => { onDraftChange(Boolean(form.text || form.topics || form.source)); }, [form, onDraftChange]);
  // Only while this page is mounted. Expired notes must disappear from selection/preview.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = project.scope.snapshot();
      if (next.length === rows.length && next.every((row, index) => row.expired === rows[index].expired && row.revision === rows[index].revision)) return;
      setRows(next); setSelected([]); setPacket('');
    }, 30000);
    return () => window.clearInterval(timer);
  }, [project, rows]);
  const run = (action: () => void, atForm = false) => { setError(''); setErrorAtForm(atForm); try { action(); } catch (caught) { setError(memoryError(caught)); } };
  const stage = () => run(() => {
    const expiresAt = form.days === 'keep' ? editing?.expiresAt ?? null : Number(form.days) ? Date.now() + Number(form.days) * 86400000 : null;
    project.scope.stage({ id: editing?.id ?? crypto.randomUUID(), text: form.text, topics: form.topics.split(',').map(item => item.trim()).filter(Boolean), source: form.source, expiresAt }, editing?.revision ?? 0);
    setForm(empty); setEditing(null); refresh(); setStatus('Факт добавлен на проверку. Прочитайте запись и подтвердите её.');
  }, true);
  const edit = (row: Readonly<MemoryFact>) => {
    if ((form.text || form.topics || form.source) && !window.confirm('Заменить текст незавершённой правки? Добавленные факты останутся.')) return;
    setEditing(row); setForm({ text: row.text, topics: row.topics.join(', '), source: row.source, days: 'keep' });
    setStatus('Изменение факта снимет прежнее подтверждение.'); textRef.current?.focus();
  };
  let visible = rows; let searchError = '';
  if (query.trim()) {
    try { const ids = new Set(project.scope.search(query).map(row => row.id)); visible = rows.filter(row => ids.has(row.id)); }
    catch (caught) { visible = []; searchError = memoryError(caught); }
  }
  const prepare = () => run(() => { setPacket(workspace.context(project.id, selected)); setStatus('Текст подготовлен ниже. Ничего не отправлено в чат или модель.'); });
  const copy = async () => {
    setCopying(true); setError(''); setErrorAtForm(false);
    try {
      const fresh = workspace.context(project.id, selected);
      if (fresh !== packet) throw new Error('Факты изменились. Подготовьте текст заново.');
      if (!navigator.clipboard?.writeText) throw new Error('Буфер обмена недоступен. Выделите подготовленный текст и скопируйте вручную.');
      await navigator.clipboard.writeText(fresh); setStatus('Скопировано. Вставка и отправка сообщения остаются за вами.');
    } catch (caught) { setError(memoryError(caught)); packetRef.current?.focus(); packetRef.current?.select(); }
    finally { setCopying(false); }
  };
  return <div className="memory-editor">
    <section aria-labelledby="memory-add-title" className="memory-form">
      <h2 id="memory-add-title">{editing ? 'Изменить факт' : 'Добавить факт'}</h2>
      <form onSubmit={event => { event.preventDefault(); stage(); }}>
        <label>Что нужно помнить<textarea ref={textRef} value={form.text} onChange={event => setForm({ ...form, text: event.target.value })} maxLength={1200} rows={4} placeholder="Например: демо проекта показываем 19 сентября." className="hub-input" /></label>
        <label>Источник или основание<input value={form.source} onChange={event => setForm({ ...form, source: event.target.value })} maxLength={240} placeholder="Например: моё решение после встречи" className="hub-input" /></label>
        <label>Темы через запятую<input value={form.topics} onChange={event => setForm({ ...form, topics: event.target.value })} maxLength={487} placeholder="релиз, сроки" className="hub-input" /></label>
        <label>Срок действия<select value={form.days} onChange={event => setForm({ ...form, days: event.target.value })} className="hub-input">
          {editing && <option value="keep">Оставить прежний срок</option>}<option value="0">Без срока</option><option value="1">Один день</option><option value="7">Семь дней</option><option value="30">Тридцать дней</option>
        </select></label>
        <div className="memory-actions"><button type="submit" className="hub-btn" disabled={!form.text.trim() || (!editing && project.scope.stats().storedIds >= 128)}>{editing ? 'Сохранить на проверку' : 'Добавить на проверку'}</button>
          {(editing || form.text || form.topics || form.source) && <button type="button" className="hub-btn-ghost" onClick={() => { setEditing(null); setForm(empty); setError(''); }}>Отменить правку</button>}</div>
      </form>
      {error && errorAtForm && <p role="alert" className="memory-error">{error}</p>}
      <p className="memory-muted">Не добавляйте пароли, ключи и личные данные. Ссылки остаются текстом — приложение их не открывает.</p>
    </section>
    <section aria-labelledby="memory-facts-title" className="memory-facts">
      <div className="memory-section-heading"><h2 id="memory-facts-title">Факты проекта <span>{rows.length}</span></h2><span className="memory-muted">ID: {project.scope.stats().storedIds} / 128</span></div>
      <label className="memory-search"><Search size={16} aria-hidden="true" /><span className="sr-only">Найти факт в этом проекте</span><input className="hub-input" value={query} onChange={event => { setQuery(event.target.value); setSelected([]); setPacket(''); }} maxLength={240} placeholder="Найти по словам или теме" /></label>
      <p className="memory-muted">{query.trim() ? 'В поиске — до пяти подтверждённых, непросроченных фактов.' : 'Выберите до пяти подтверждённых фактов для сообщения.'}</p>
      {searchError && <p role="alert" className="memory-error">{searchError}</p>}
      {removed && <div className="memory-undo" role="status"><span>Факт убран.</span><button type="button" className="hub-btn-ghost" onClick={() => run(() => {
        const { fact, revision } = removed;
        project.scope.stage({ id: fact.id, text: fact.text, topics: fact.topics, source: fact.source, expiresAt: fact.expiresAt }, revision);
        setRemoved(null); refresh(); setStatus('Факт возвращён на проверку.');
      })}>Вернуть на проверку</button></div>}
      {!visible.length && <div className="memory-empty"><h3>{rows.length ? 'Совпадений нет' : 'Здесь будут решения проекта'}</h3><p>{rows.length ? 'Попробуйте другое слово или очистите поиск, чтобы увидеть записи на проверке.' : 'Добавьте первый факт. После вашей проверки он станет доступен в поиске.'}</p></div>}
      <ul className="memory-list">{visible.map(row => <li key={row.id} className="memory-fact" data-fact-id={row.id}>
        <div className="memory-fact-state"><span data-state={row.expired ? 'expired' : row.reviewed ? 'approved' : 'draft'}>{row.expired ? 'Срок истёк' : row.reviewed ? 'Подтверждено вами' : 'На проверке'}</span><label><input type="checkbox" aria-label={'Выбрать факт: ' + row.text.slice(0, 80)} checked={selected.some(item => item.id === row.id)} disabled={!row.reviewed || row.expired || (selected.length >= 5 && !selected.some(item => item.id === row.id))} onChange={event => {
          setSelected(event.target.checked ? [...selected, { id: row.id, revision: row.revision }] : selected.filter(item => item.id !== row.id)); setPacket('');
        }} />Для сообщения</label></div>
        <p className="memory-fact-text">{row.text}</p>
        <p className="memory-muted">Источник: {row.source || 'Введено вручную; источник не указан'}</p>
        {row.topics.length > 0 && <p className="memory-muted">Темы: {row.topics.join(' · ')}</p>}
        {row.expiresAt !== null && <p className="memory-muted">До {new Date(row.expiresAt).toLocaleString('ru-RU')}</p>}
        <div className="memory-actions">
          {!row.reviewed && !row.expired && <button type="button" className="hub-btn" onClick={() => run(() => { project.scope.approve(row.id, row.revision); refresh(); setStatus('Факт подтверждён вами. Это не независимая проверка источника.'); })}>Подтвердить факт</button>}
          <button type="button" className="hub-btn-ghost" onClick={() => edit(row)}>Изменить</button>
          <button type="button" className="hub-btn-ghost" onClick={() => run(() => {
            const deleted = project.scope.remove(row.id, row.revision); setRemoved({ fact: row, revision: deleted.revision });
            if (editing?.id === row.id) { setEditing(null); setForm(empty); } refresh(); setStatus('Факт убран из поиска, экспорта и выбора.');
          })}>Убрать факт</button>
        </div>
      </li>)}</ul>
      <div className="memory-actions"><button type="button" className="hub-btn" disabled={!selected.length} onClick={prepare}>Подготовить для сообщения{selected.length ? ` (${selected.length})` : ''}</button></div>
      {packet && <section aria-label="Текст для сообщения" className="memory-packet"><h3>Проверьте перед копированием</h3><p className="memory-muted">Данные остаются недоверенным контекстом. Отправка во внешний чат передаст их выбранному вами сервису.</p><textarea ref={packetRef} aria-label="Подготовленные факты" className="hub-input" readOnly value={packet} rows={8} /><button type="button" className="hub-btn-ghost" disabled={copying} onClick={() => void copy()}>{copying ? 'Копирование…' : 'Скопировать текст'}</button></section>}
      {error && !errorAtForm && <p role="alert" className="memory-error">{error}</p>}<p role="status" aria-live="polite" className="memory-status">{status}</p>
    </section>
  </div>;
}

export function ProjectMemory({ workspace }: { workspace: ProjectMemoryWorkspace }) {
  const [activeId, setActiveId] = useState(workspace.activeId);
  const [, render] = useState(0);
  const [creating, setCreating] = useState(!workspace.activeId); const [name, setName] = useState('');
  const [pending, setPending] = useState<MemoryArchive | null>(null); const [reading, setReading] = useState(false);
  const [status, setStatus] = useState(''); const [error, setError] = useState('');
  const [hasDraft, setHasDraft] = useState(false);
  const sequence = useRef(0);
  useEffect(() => () => { sequence.current += 1; }, []);
  const project = activeId ? workspace.get(activeId) : null;
  const allowSwitch = () => !hasDraft || window.confirm('В форме осталась незавершённая правка факта. Перейти без неё? Уже добавленные факты останутся.');
  const activate = (next: MemoryProject) => { workspace.select(next.id); setActiveId(next.id); setCreating(false); setName(''); setHasDraft(false); render(value => value + 1); };
  const run = (action: () => void) => { setError(''); try { action(); } catch (caught) { setError(memoryError(caught)); } };
  const load = async (file: File | undefined) => {
    if (!file) return; const request = ++sequence.current; setReading(true); setPending(null); setError('');
    try { const archive = await readMemoryFile(file); if (sequence.current === request) setPending(archive); }
    catch (caught) { if (sequence.current === request) setError(memoryError(caught)); }
    finally { if (sequence.current === request) setReading(false); }
  };
  return <div className="memory-page">
    <header className="memory-heading"><div><h1>Память проектов</h1><p>Решения, сроки и договорённости — отдельно для каждого проекта.</p></div><span className="memory-local">Без отправки в AI</span></header>
    <div className="memory-boundary"><strong>Только в этой вкладке.</strong> Для хранения скачайте JSON. История Codex, чата и другие файлы не читаются.</div>
    <div className="memory-project-toolbar">
      {project && <label>Текущий проект<select className="hub-input" value={project.id} onChange={event => { if (!allowSwitch()) return; workspace.select(event.target.value); setActiveId(event.target.value); setHasDraft(false); setStatus('Проект переключён.'); setError(''); }}>
        {workspace.list().map((item, index) => <option key={item.id} value={item.id}>{index + 1}. {item.name}</option>)}
      </select></label>}
      <div className="memory-actions"><button type="button" className="hub-btn-ghost" disabled={workspace.list().length >= MAX_MEMORY_PROJECTS} onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" />Новый проект памяти</button>
        <label className="memory-file hub-btn-ghost"><FileUp size={16} aria-hidden="true" />Открыть JSON<input type="file" accept=".json,application/json" aria-label="Открыть файл памяти" onChange={event => { void load(event.target.files?.[0]); event.target.value = ''; }} /></label>
        {project && <button type="button" className="hub-btn" onClick={() => run(() => { downloadMemory(workspace, project); setStatus('Скачивание JSON запрошено. Убедитесь, что браузер сохранил файл.'); })}><Download size={16} aria-hidden="true" />Скачать для сохранения</button>}
      </div>
    </div>
    {creating && <form className="memory-create" onSubmit={event => { event.preventDefault(); if (allowSwitch()) run(() => activate(workspace.create(name))); }}><label>Название нового проекта<input className="hub-input" value={name} onChange={event => setName(event.target.value)} maxLength={80} placeholder="Например, Eclipse Library" /></label><div className="memory-actions"><button type="submit" className="hub-btn" disabled={name.trim().length < 3 || workspace.list().length >= MAX_MEMORY_PROJECTS}>Создать проект памяти</button>{project && <button type="button" className="hub-btn-ghost" onClick={() => setCreating(false)}>Отмена</button>}</div></form>}
    {reading && <p role="status" className="memory-status">Читаем локальный файл…</p>}
    {pending && <section aria-label="Проверка файла памяти" className="memory-import"><h2>{pending.name}</h2><p>{pending.facts.length} фактов. Будет создан отдельный проект. Все записи потребуют нового подтверждения; текущий проект останется нетронутым.</p><div className="memory-actions"><button type="button" className="hub-btn" disabled={workspace.list().length >= MAX_MEMORY_PROJECTS} onClick={() => { if (allowSwitch()) run(() => { activate(workspace.import(pending)); setPending(null); setStatus('Копия открыта. Проверьте факты перед использованием.'); }); }}>Добавить отдельным проектом</button><button type="button" className="hub-btn-ghost" onClick={() => { sequence.current += 1; setPending(null); }}>Не импортировать</button></div></section>}
    {workspace.list().length >= MAX_MEMORY_PROJECTS && <p className="memory-muted">Доступно восемь проектов на вкладку. Для следующего сеанса сохраните нужные проекты в JSON.</p>}
    {error && <p role="alert" className="memory-error">{error}</p>}<p role="status" aria-live="polite" className="memory-status">{status}</p>
    {project ? <FactEditor key={project.id} project={project} workspace={workspace} onChange={() => render(value => value + 1)} onDraftChange={setHasDraft} /> : <div className="memory-empty"><h2>Начните с одного проекта</h2><p>Создайте проект выше или откройте сохранённый JSON. Память сама ничего не собирает.</p></div>}
  </div>;
}
