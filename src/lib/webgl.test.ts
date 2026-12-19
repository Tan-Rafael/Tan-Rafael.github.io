import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasWebGL } from './webgl';

type GetContext = (type: string) => unknown;

function stubGetContext(impl: GetContext) {
  return vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(impl as never);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('hasWebGL', () => {
  it('false bila tidak ada konteks WebGL sama sekali', () => {
    const spy = stubGetContext(() => null);
    expect(hasWebGL()).toBe(false);
    expect(spy.mock.calls.map((c) => c[0])).toEqual(['webgl2', 'webgl']);
  });

  it('true bila webgl2 tersedia, dan konteks uji dilepas', () => {
    const loseContext = vi.fn();
    const spy = stubGetContext((type) => (type === 'webgl2' ? { getExtension: () => ({ loseContext }) } : null));
    expect(hasWebGL()).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it('jatuh ke webgl (v1) bila webgl2 tidak ada', () => {
    const loseContext = vi.fn();
    const spy = stubGetContext((type) => (type === 'webgl' ? { getExtension: () => ({ loseContext }) } : null));
    expect(hasWebGL()).toBe(true);
    expect(spy.mock.calls.map((c) => c[0])).toEqual(['webgl2', 'webgl']);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it('tetap true bila ekstensi pelepas konteks tidak ada', () => {
    stubGetContext(() => ({ getExtension: () => null }));
    expect(hasWebGL()).toBe(true);
  });

  it('false (tanpa melempar) bila pembuatan konteks melempar error', () => {
    stubGetContext(() => {
      throw new Error('SecurityError');
    });
    expect(hasWebGL()).toBe(false);
  });

  it('memakai kanvas sekali pakai yang tidak ikut ke dokumen', () => {
    const before = document.querySelectorAll('canvas').length;
    stubGetContext(() => null);
    hasWebGL();
    expect(document.querySelectorAll('canvas').length).toBe(before);
  });
});
