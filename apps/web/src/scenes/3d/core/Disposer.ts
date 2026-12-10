/**
 * Учёт всего, что нужно освободить.
 *
 * Геометрии, материалы и текстуры Three.js живут в памяти видеокарты, и
 * сборщик мусора JavaScript их не видит: забытая геометрия остаётся в
 * видеопамяти, пока не закроют вкладку. На странице, куда возвращаются
 * десятки раз за сессию, это мегабайты на каждый переход.
 *
 * Поэтому всё создаётся через `track()` — и одним `dispose()` уходит.
 * Забыть освободить что-то можно, только если создать это мимо `track()`.
 */
export interface Disposable {
  dispose(): void
}

export class Disposer {
  private readonly items = new Set<Disposable>()

  track<T extends Disposable>(item: T): T {
    this.items.add(item)
    return item
  }

  dispose(): void {
    this.items.forEach((item) => item.dispose())
    this.items.clear()
  }
}
