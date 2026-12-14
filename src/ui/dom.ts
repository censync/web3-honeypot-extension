/**
 * Tiny DOM helpers. Text is always set via `textContent` (never innerHTML), so
 * untrusted host names from statistics can never inject markup.
 */

interface ElOptions {
  className?: string;
  text?: string;
  title?: string;
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElOptions = {},
  children: readonly Node[] = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className !== undefined) {
    node.className = options.className;
  }
  if (options.text !== undefined) {
    node.textContent = options.text;
  }
  if (options.title !== undefined) {
    node.title = options.title;
  }
  for (const child of children) {
    node.appendChild(child);
  }
  return node;
}

export function button(
  label: string,
  onClick: (event: MouseEvent) => void,
  className = 'btn'
): HTMLButtonElement {
  const node = el('button', { text: label, className });
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
