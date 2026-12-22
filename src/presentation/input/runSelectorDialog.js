/**
 * Opens a controller-friendly view of a run selector. The native select remains
 * the source of truth for the available options and the confirmed value.
 * @param {HTMLDialogElement} dialog
 * @param {HTMLSelectElement} select
 */
export function openRunSelectorDialog(dialog, select) {
  const options = dialog.querySelector('#run-selector-options');
  const status = dialog.querySelector('#run-selector-status');
  const label = select.labels?.[0]?.querySelector('span')?.textContent ?? 'Run options';
  dialog.querySelector('#run-selector-title').textContent = label;
  dialog.querySelector('.modal-close').onclick = () => dialog.close();
  status.textContent = '';
  options.replaceChildren();

  let selectedButton = null;
  for (const option of select.options) {
    const button = dialog.ownerDocument.createElement('button');
    button.type = 'button';
    button.className = 'weapon-option run-selector-option';
    if (option.disabled) button.setAttribute('aria-disabled', 'true');
    if (option.selected) {
      button.setAttribute('aria-current', 'true');
      selectedButton = button;
    }

    const name = dialog.ownerDocument.createElement('strong');
    name.textContent = option.label;
    button.append(name);
    if (option.title) {
      const description = dialog.ownerDocument.createElement('span');
      description.textContent = option.title;
      button.append(description);
    }

    button.addEventListener('click', () => {
      if (option.disabled) {
        status.textContent = 'This option is locked. Unlock it in Permanent Progression.';
        return;
      }
      if (select.value !== option.value) {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      dialog.close();
    });
    options.append(button);
  }

  dialog.showModal();
  (selectedButton ?? options.firstElementChild)?.focus();
}
