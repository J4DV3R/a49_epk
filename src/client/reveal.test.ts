import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyRevealState, REVEAL_RATIO, REVEAL_SELECTOR, revealState } from './reveal';
import { VIEWPORT_OPTIONS } from './viewport';

/** Elemento mínimo: solo la lista de clases. */
function fakeElement(...initial: string[]) {
  const classes = new Set(initial);
  return {
    classes,
    classList: {
      add: (name: string) => classes.add(name),
      toggle: (name: string, force: boolean) => (force ? classes.add(name) : classes.delete(name)),
    },
  };
}

function entry(intersectionRatio: number, isIntersecting: boolean, top: number) {
  return { intersectionRatio, isIntersecting, boundingClientRect: { top } };
}

describe('revealState()', () => {
  it('entra a partir del 12 % visible', () => {
    expect(REVEAL_RATIO).toBe(0.12);
    expect(revealState(entry(0.12, true, 500))).toBe('in');
    expect(revealState(entry(1, true, 0))).toBe('in');
  });

  it('al salir, queda arriba o abajo según por dónde salió', () => {
    expect(revealState(entry(0, false, -300))).toBe('above');
    expect(revealState(entry(0, false, 900))).toBe('below');
  });

  it('entre el 0 y el 12 % no cambia nada', () => {
    expect(revealState(entry(0.05, true, 700))).toBeNull();
  });
});

describe('applyRevealState()', () => {
  it('pone y quita las clases en ambos sentidos', () => {
    const element = fakeElement();
    applyRevealState(element as unknown as Element, 'in');
    expect([...element.classes]).toEqual(['in']);
    applyRevealState(element as unknown as Element, 'above');
    expect([...element.classes]).toEqual(['above']);
    applyRevealState(element as unknown as Element, null);
    expect([...element.classes]).toEqual(['above']);
    applyRevealState(element as unknown as Element, 'below');
    expect([...element.classes]).toEqual([]);
  });
});

describe('initReveal()', () => {
  const elements = [fakeElement('reveal'), fakeElement('clip')];
  const root = { querySelectorAll: vi.fn(() => elements) };
  let reduced = false;

  beforeEach(() => {
    vi.resetModules();
    for (const element of elements) element.classes.delete('in');
    reduced = false;
  });

  afterEach(() => vi.unstubAllGlobals());

  function stubWindow(observer?: unknown) {
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: reduced }),
      ...(observer ? { IntersectionObserver: observer } : {}),
    });
    if (observer) vi.stubGlobal('IntersectionObserver', observer);
  }

  it('sin IntersectionObserver lo muestra todo', async () => {
    stubWindow();
    const { initReveal } = await import('./reveal');
    initReveal(root as unknown as ParentNode);
    expect(root.querySelectorAll).toHaveBeenCalledWith(REVEAL_SELECTOR);
    expect(elements.every((element) => element.classes.has('in'))).toBe(true);
  });

  it('con menos movimiento lo muestra todo sin observar', async () => {
    const observe = vi.fn();
    reduced = true;
    stubWindow(
      class {
        observe = observe;
      },
    );
    const { initReveal } = await import('./reveal');
    initReveal(root as unknown as ParentNode);
    expect(observe).not.toHaveBeenCalled();
    expect(elements.every((element) => element.classes.has('in'))).toBe(true);
  });

  it('usa un único observador compartido con las opciones del original', async () => {
    const instances: { callback: IntersectionObserverCallback; observed: unknown[] }[] = [];
    const options: unknown[] = [];
    stubWindow(
      class {
        observed: unknown[] = [];
        constructor(callback: IntersectionObserverCallback, init: unknown) {
          instances.push({ callback, observed: this.observed });
          options.push(init);
        }
        observe(element: unknown) {
          this.observed.push(element);
        }
      },
    );
    const { initReveal } = await import('./reveal');
    initReveal(root as unknown as ParentNode);
    expect(instances).toHaveLength(1);
    expect(options[0]).toEqual(VIEWPORT_OPTIONS);
    expect(instances[0]?.observed).toEqual(elements);
    expect(elements.some((element) => element.classes.has('in'))).toBe(false);

    const [first, second] = elements;
    instances[0]?.callback(
      [
        { target: first, ...entry(0.5, true, 100) },
        { target: second, ...entry(0, false, -400) },
      ] as unknown as IntersectionObserverEntry[],
      {} as IntersectionObserver,
    );
    expect([...(first?.classes ?? [])]).toEqual(['reveal', 'in']);
    expect([...(second?.classes ?? [])]).toEqual(['clip', 'above']);
  });
});
