import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { RESET_PALETTE, launcherStatus } from '../src/lib/host/windowsHotkey';
import { HostProvider } from '../src/app/HostProvider';
import { createMockAdapter, resetMockProject } from '../src/lib/host/mockAdapter';
import { favoritesStore, presetsStore, recentsStore, settingsStore, updateSettings, setSlot } from '../src/lib/store/stores';

function setup(palette = false) {
  const host = createMockAdapter({ latency: 0, palette });
  render(
    <HostProvider host={host}>
      <App />
    </HostProvider>,
  );
  return screen.getAllByRole('combobox', { name: /search effects/i })[0] as HTMLInputElement;
}

beforeEach(() => {
  resetMockProject();
  favoritesStore.reset();
  settingsStore.reset();
  recentsStore.reset();
  presetsStore.reset();
});

describe('command palette (UI)', () => {
  it('type "g b" + Enter applies Gaussian Blur to the selected clip', async () => {
    const demo = resetMockProject();
    const input = setup();
    fireEvent.change(input, { target: { value: 'g b' } });
    const first = screen.getAllByRole('option')[0];
    expect(first.textContent).toContain('Gaussian Blur');
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(demo.sim.sequence!.vTracks[1].items[0].component('AE.ADBE Gaussian Blur 2')).toBeDefined());
    await waitFor(() => expect(recentsStore.get()[0]?.id).toBe('vfx.gaussian-blur'));
  });

  it('Enter right after typing uses the fresh results (no stale-row race)', async () => {
    const demo = resetMockProject();
    const input = setup();
    fireEvent.change(input, { target: { value: 'gaus' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(demo.sim.log.join('\n')).toContain('addVideoEffect Gaussian Blur'));
    expect(demo.sim.log.join('\n')).not.toContain('Cross Dissolve');
  });

  it('arrow keys move the selection; Ctrl+D toggles favorite', () => {
    const input = setup();
    fireEvent.change(input, { target: { value: 'blur' } });
    const before = screen.getAllByRole('option').findIndex((o) => o.getAttribute('aria-selected') === 'true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const after = screen.getAllByRole('option').findIndex((o) => o.getAttribute('aria-selected') === 'true');
    expect(after).toBe(before + 1);
    fireEvent.keyDown(input, { key: 'd', code: 'KeyD', ctrlKey: true });
    expect(favoritesStore.get()).toHaveLength(1);
  });

  it('Tab cycles filters and Escape clears the query', () => {
    const input = setup();
    fireEvent.change(input, { target: { value: 'dissolve' } });
    fireEvent.keyDown(input, { key: 'Tab' }); // → Video
    fireEvent.keyDown(input, { key: 'Tab' }); // → Audio
    fireEvent.keyDown(input, { key: 'Tab' }); // → Transitions
    const names = screen.getAllByRole('option').map((o) => o.textContent ?? '');
    expect(names.every((n) => n.includes('Transition'))).toBe(true);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('');
  });

  it('runs the VFX difference check from the palette command', async () => {
    const demo = resetMockProject();
    const input = setup();
    fireEvent.change(input, { target: { value: 'difference check' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => {
      const v2 = demo.sim.sequence!.vTracks[1].items[0];
      expect(v2.startTicks).toBe(0);
      expect(v2.component('AE.ADBE Opacity')!.param('Blend Mode')).toBe(23);
    });
  });

  it('Alt+D / Alt+R global shortcuts run and restore the check', async () => {
    const demo = resetMockProject();
    setup();
    await act(async () => {
      fireEvent.keyDown(window, { key: '∂', code: 'KeyD', altKey: true });
    });
    const blend = () => demo.sim.sequence!.vTracks[1].items[0].component('AE.ADBE Opacity')!.param('Blend Mode');
    await waitFor(() => expect(blend()).toBe(23));
    await act(async () => {
      fireEvent.keyDown(window, { key: '®', code: 'KeyR', altKey: true });
    });
    await waitFor(() => expect(blend()).toBe(0));
  });

  it('palette window mode renders only the palette (no tabs, header or filter chips)', () => {
    setup(true);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('PRE Quick Apply')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Transitions' })).toBeNull();
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(screen.getByText('Close')).toBeTruthy();
  });

  it('Ctrl+K Quick Apply hides header and tabs; Esc brings the panel back', async () => {
    setup();
    fireEvent.click(screen.getByRole('tab', { name: 'VFX Check' }));
    expect(screen.getByRole('tablist')).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(window, { key: 'k', code: 'KeyK', ctrlKey: true });
    });
    expect(screen.getByRole('dialog', { name: 'Quick apply' })).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('PRE Quick Apply')).toBeNull();
    const input = screen.getByRole('combobox', { name: /search effects/i });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.getByRole('tablist')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'VFX Check' }).getAttribute('aria-selected')).toBe('true');
  });

  it('rows show a single-line Effects-panel path and an Apply badge on the active row', () => {
    const input = setup(true);
    fireEvent.change(input, { target: { value: 'g b' } });
    const first = screen.getAllByRole('option')[0];
    expect(first.getAttribute('aria-selected')).toBe('true');
    expect(first.textContent).toContain('Video Effects > Blur & Sharpen');
    expect(first.textContent).toContain('Apply');
    expect(screen.getAllByRole('option')[1].textContent).not.toContain('Apply');
  });

  it('footer explains how to bind a Premiere keyboard shortcut', () => {
    setup(true);
    fireEvent.click(screen.getByRole('button', { name: /keyboard shortcut/i }));
    expect(screen.getByText(/Timeline \/ Program Monitor/)).toBeTruthy();
    expect(screen.getByTitle('Copy menu name').textContent).toBe('PRE Quick Apply');
  });

  it('toggles and focuses Quick Apply from docked search, ignores repeats and IME', () => {
    const input = setup();
    const chord = { code: 'KeyC', key: 'C', shiftKey: true };
    fireEvent.keyDown(input, { ...chord, isComposing: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(input, chord);
    const search = screen.getByRole('combobox');
    expect(document.activeElement).toBe(search);
    fireEvent.keyDown(search, { ...chord, repeat: true });
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(search, chord);
    expect(screen.queryByRole('dialog')).toBeNull();
    const docked = screen.getByRole('combobox');
    fireEvent.change(docked, { target: { value: 'a' } });
    expect(fireEvent.keyDown(docked, chord)).toBe(true);
    fireEvent.keyDown(docked, { key: 'Enter', isComposing: true });
    expect(recentsStore.get()).toHaveLength(0);
  });

  it('records, rejects conflicts, persists, dispatches and resets shortcuts without triggering actions during capture', async () => {
    setup();
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
    const field = await screen.findByLabelText('Quick Apply shortcut') as HTMLInputElement;
    expect(field.value).toBe('Shift+C');
    act(() => field.focus());
    fireEvent.keyDown(field, { key: 'd', code: 'KeyD', altKey: true });
    expect(screen.getByRole('alert').textContent).toContain('Already used');
    expect(settingsStore.get().shortcuts['palette.open']).toBe('Shift+C');
    fireEvent.keyDown(field, { key: 'F8', code: 'F8' });
    expect(JSON.parse(localStorage.getItem('pqa:settings')!).shortcuts['palette.open']).toBe('F8');
    expect(field.value).toBe('F8');
    fireEvent.keyDown(window, { code: 'KeyC', shiftKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(screen.getByLabelText('Adjustment layer item name'), { code: 'F8' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(window, { code: 'F8' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    fireEvent.click(screen.getByLabelText('Reset Quick Apply shortcut'));
    expect(settingsStore.get().shortcuts['palette.open']).toBe('Shift+C');
    for (const [label, code] of [['Run Difference Check', 'F6'], ['Preset slot 9', 'F7']]) {
      const field = screen.getByLabelText(label + ' shortcut');
      act(() => field.focus());
      fireEvent.keyDown(field, { code, key: code });
    }
    expect(settingsStore.get().shortcuts).toMatchObject({ 'diff.run': 'F6', 'preset.8': 'F7' });
    fireEvent.click(screen.getByText('Reset all shortcuts'));
    expect(settingsStore.get().shortcuts).toMatchObject({ 'diff.run': 'Alt+D', 'preset.8': 'Alt+9' });
  });

  it('routes rebound preset and VFX keys to the selected V2 edit', async () => {
    const demo = resetMockProject();
    setSlot(8, { name: 'Blur', effects: [{ kind: 'video-effect', name: 'Gaussian Blur', matchName: '', params: [] }] });
    updateSettings({ shortcuts: { ...settingsStore.get().shortcuts, 'preset.8': 'F6', 'diff.run': 'Shift+F9' } });
    setup();
    const clip = demo.sim.sequence!.vTracks[1].items[0];
    await act(async () => { fireEvent.keyDown(window, { code: 'F6' }); });
    expect(clip.component('AE.ADBE Gaussian Blur 2')).toBeDefined();
    await act(async () => { fireEvent.keyDown(window, { code: 'F9', shiftKey: true }); });
    expect(clip.component('AE.ADBE Opacity')!.param('Blend Mode')).toBe(23);
  });

  function renderWindow() {
    const close = vi.fn();
    const resizeWindow = vi.fn();
    const host = { ...createMockAdapter({ latency: 0, palette: true }), kind: 'cep' as const, close, resizeWindow };
    render(<HostProvider host={host}><App /></HostProvider>);
    return { close, resizeWindow };
  }

  it('shows Windows launcher status and persists the opt-out without a Premiere menu binding', () => {
    const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    const cep = window.__adobe_cep__;
    try {
      window.__adobe_cep__ = {} as NonNullable<typeof window.__adobe_cep__>;
      launcherStatus.set('ready');
      renderWindow();
      fireEvent.click(screen.getByRole('button', { name: /keyboard shortcut/i }));
      expect(screen.getByText(/Ready · Press/)).toBeTruthy();
      expect(screen.queryByTitle('Copy menu name')).toBeNull();
      fireEvent.click(screen.getByRole('switch', { name: 'Enable in Premiere on Windows' }));
      expect(JSON.parse(localStorage.getItem('pqa:settings')!).windowsHotkey).toBe(false);
    } finally {
      platform.mockRestore();
      window.__adobe_cep__ = cep;
      act(() => launcherStatus.reset());
    }
  });

  it('opens straight into focused search and dismisses the native window on Esc or the shortcut', () => {
    const { close, resizeWindow } = renderWindow();
    const input = screen.getByRole('combobox');
    expect(document.activeElement).toBe(input);
    expect(resizeWindow).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('tablist')).toBeNull();
    fireEvent.keyDown(input, { key: 'C', shiftKey: true, code: 'KeyC' });
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.change(input, { target: { value: 'blur' } });
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('keeps failed applies open and honors the close preference after successful applies', async () => {
    const demo = resetMockProject();
    const { close } = renderWindow();
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'g b' } });
    const apply = () => act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    demo.sim.clearSelection();
    act(() => updateSettings({ fallbackPlayhead: false }));
    await apply();
    expect(close).not.toHaveBeenCalled();
    demo.sim.sequence!.vTracks[1].items[0].setSelected(true);
    act(() => updateSettings({ closePaletteOnApply: false }));
    await apply();
    expect(close).not.toHaveBeenCalled();
    act(() => updateSettings({ closePaletteOnApply: true }));
    await apply();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('resets a resident CEP palette synchronously, including selection, filter, scroll and tools', () => {
    renderWindow();
    const input = screen.getByRole('combobox') as HTMLInputElement;
    const list = screen.getByRole('listbox');
    fireEvent.keyDown(input, { key: 'Tab' });
    fireEvent.change(input, { target: { value: 'blur' } });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    list.scrollTop = 120;
    input.blur();
    fireEvent(window, new Event(RESET_PALETTE));
    expect(screen.getByRole('combobox')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('');
    expect(list.scrollTop).toBe(0);
    expect(screen.getAllByRole('option')[0].getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByTitle(/Filter \(Tab/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent(window, new Event(RESET_PALETTE));
    expect(document.activeElement).toBe(screen.getByRole('combobox'));
  });

  it('refocuses search on native menu activation and leaves pointer visits on the current tab', async () => {
    const { resizeWindow, close } = renderWindow();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(resizeWindow).toHaveBeenLastCalledWith(false);
    const field = await screen.findByLabelText('Adjustment layer item name');
    fireEvent.focus(window);
    fireEvent.pointerDown(field);
    fireEvent.pointerUp(field);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    expect(screen.queryByRole('combobox')).toBeNull();
    fireEvent.focus(window);
    const search = await screen.findByRole('combobox');
    await waitFor(() => expect(document.activeElement).toBe(search));
    expect(resizeWindow).toHaveBeenLastCalledWith(true);
    expect(close).not.toHaveBeenCalled();
  });
});
