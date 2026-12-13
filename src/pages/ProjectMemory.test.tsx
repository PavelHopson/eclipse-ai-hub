import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { ProjectMemory } from './ProjectMemory';
import { ProjectMemoryWorkspace } from '../services/projectMemoryService';
let host: HTMLDivElement; let root: ReturnType<typeof createRoot>; let workspace: ProjectMemoryWorkspace;
const button = (name: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find(item => item.textContent === name)!;
const field = (name: string) => [...host.querySelectorAll('label')].find(item => item.textContent?.startsWith(name))!.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input,textarea,select')!;
async function fill(name: string, value: string) { await act(async () => {
  const el = field(name); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}); }
async function click(name: string) { await act(async () => button(name).click()); }
beforeEach(async () => { workspace = new ProjectMemoryWorkspace(); host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => root.render(<ProjectMemory workspace={workspace} />)); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });
async function setup() { await fill('Название нового проекта', 'Eclipse Library'); await click('Создать проект памяти'); await fill('Что нужно помнить', 'Релиз 19 сентября'); await fill('Темы через запятую', 'релиз'); await click('Добавить на проверку'); }
describe('memory workspace UI', () => {
  it('starts empty and requires human review before preparing a message', async () => {
    expect(host.textContent).toContain('Начните с одного проекта'); await setup();
    let checkbox = host.querySelector<HTMLInputElement>('.memory-fact input[type=checkbox]')!;
    expect(checkbox.disabled).toBe(true); expect(host.textContent).toContain('На проверке');
    await click('Подтвердить факт'); checkbox = host.querySelector<HTMLInputElement>('.memory-fact input[type=checkbox]')!;
    await act(async () => checkbox.click()); await click('Подготовить для сообщения (1)');
    expect(host.querySelector<HTMLTextAreaElement>('[aria-label="Подготовленные факты"]')!.value).toContain('Релиз 19 сентября');
    await click('Изменить'); await fill('Что нужно помнить', 'Релиз 26 сентября'); await click('Сохранить на проверку');
    expect(host.querySelector('[aria-label="Подготовленные факты"]')).toBeNull(); expect(host.textContent).toContain('На проверке');
  });
  it('can remove and restore a fact without automatically restoring review', async () => {
    await setup(); await click('Подтвердить факт'); await click('Убрать факт');
    expect(host.querySelectorAll('.memory-fact')).toHaveLength(0); expect(workspace.export(workspace.activeId!)).not.toContain('Релиз');
    await click('Вернуть на проверку'); expect(host.querySelectorAll('.memory-fact')).toHaveLength(1);
    expect(host.querySelector<HTMLInputElement>('.memory-fact input')!.disabled).toBe(true);
  });
  it('keeps the projects separate and lets the user cancel a dirty switch', async () => {
    await setup(); const first = workspace.activeId!;
    await click('Новый проект памяти'); await fill('Название нового проекта', 'Второй проект'); await click('Создать проект памяти');
    const second = workspace.activeId!; expect(host.querySelectorAll('.memory-fact')).toHaveLength(0);
    await fill('Что нужно помнить', 'Незавершённая правка'); const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await fill('Текущий проект', first); expect(workspace.activeId).toBe(second); expect(field('Что нужно помнить').value).toBe('Незавершённая правка');
    confirm.mockReturnValue(true); await fill('Текущий проект', first); expect(host.querySelectorAll('.memory-fact')).toHaveLength(1);
    expect(field('Что нужно помнить').value).toBe('');
  });
  it('renders hostile-looking content as text and reports validation inline', async () => {
    await setup(); await fill('Что нужно помнить', 'sk-' + 'x'.repeat(25)); await click('Добавить на проверку');
    expect(host.querySelector('.memory-form [role=alert]')).not.toBeNull(); expect(host.querySelectorAll('.memory-fact')).toHaveLength(1);
    await fill('Что нужно помнить', '<img src=x onerror=alert(1)>'); await click('Добавить на проверку');
    expect(host.querySelector('img')).toBeNull(); expect(host.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});
