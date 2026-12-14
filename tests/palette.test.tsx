import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App';
import { HostProvider } from '../src/app/HostProvider';
import { createMockAdapter, resetMockProject } from '../src/lib/host/mockAdapter';
import { favoritesStore, presetsStore, recentsStore } from '../src/lib/store/stores';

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
    expect(screen.getByText('Open the palette with one key')).toBeTruthy();
    expect(screen.getByTitle('Copy menu name').textContent).toContain('PRE Quick Apply – Palette');
  });
});
