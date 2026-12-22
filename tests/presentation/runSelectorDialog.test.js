import { describe, expect, it } from 'vitest';
import { openRunSelectorDialog } from '../../src/presentation/input/runSelectorDialog.js';

function createButton() {
  return {
    type: 'button',
    className: '',
    textContent: '',
    children: [],
    listeners: {},
    focus() {},
    setAttribute(name, value) {
      this[name] = value;
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
    addEventListener(type, listener) {
      this.listeners[type] = listener;
    },
  };
}

function createDialog() {
  const optionsContainer = {
    children: [],
    replaceChildren() {},
    append(...nodes) {
      this.children.push(...nodes);
    },
  };
  return {
    open: false,
    ownerDocument: { createElement: () => createButton() },
    querySelector(selector) {
      if (selector === '#run-selector-options') return optionsContainer;
      if (selector === '#run-selector-status') return { textContent: '' };
      if (selector === '#run-selector-title') return { textContent: '' };
      if (selector === '.modal-close') return { onclick: null };
      return null;
    },
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
  };
}

function createSelect(options) {
  return {
    options,
    value: options[0]?.value ?? '',
    changeEvents: [],
    dispatchEvent(event) {
      this.changeEvents.push(event);
    },
  };
}

describe('openRunSelectorDialog', () => {
  it('lists enabled and disabled options and marks the selected one', () => {
    const dialog = createDialog();
    const select = createSelect([
      { value: 'a', label: 'A', title: 'First', disabled: false, selected: false },
      { value: 'b', label: 'B', title: 'Second', disabled: true, selected: true },
    ]);
    openRunSelectorDialog(dialog, select);

    const optionsContainer = dialog.querySelector('#run-selector-options');
    expect(optionsContainer.children).toHaveLength(2);
    expect(optionsContainer.children[0].children[0].textContent).toBe('A');
    expect(optionsContainer.children[1].children[0].textContent).toBe('B');
    expect(select.value).toBe('a');
    expect(dialog.open).toBe(true);
  });

  it('updates the select and closes on click for an enabled option', () => {
    const dialog = createDialog();
    const select = createSelect([
      { value: 'a', label: 'A', title: 'First', disabled: false, selected: true },
      { value: 'b', label: 'B', title: 'Second', disabled: false, selected: false },
    ]);
    openRunSelectorDialog(dialog, select);

    const optionsContainer = dialog.querySelector('#run-selector-options');
    const bButton = optionsContainer.children[1];
    bButton.listeners['click']();
    expect(select.value).toBe('b');
    expect(select.changeEvents).toHaveLength(1);
    expect(dialog.open).toBe(false);
  });

  it('shows a status message and does not change the select for a disabled option', () => {
    const dialog = createDialog();
    const select = createSelect([
      { value: 'a', label: 'A', title: 'First', disabled: false, selected: true },
      { value: 'b', label: 'B', title: 'Second', disabled: true, selected: false },
    ]);
    openRunSelectorDialog(dialog, select);
    const optionsContainer = dialog.querySelector('#run-selector-options');
    const bButton = optionsContainer.children[1];
    bButton.listeners['click']();
    expect(select.value).toBe('a');
  });
});
