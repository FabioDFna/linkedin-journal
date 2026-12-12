/* Modali accessibili condivise: apertura da bottoni, focus, Escape/backdrop,
   conferma se ci sono modifiche non salvate e ritorno del focus. */
(function () {
  const openers = new WeakMap();
  const snapshots = new WeakMap();

  function formSnapshot(dialog) {
    return [...dialog.querySelectorAll('form')].map((form) => {
      const values = [];
      for (const element of form.elements) {
        if (!element.name || element.type === 'button' || element.type === 'submit') continue;
        values.push([
          element.name,
          element.type === 'checkbox' || element.type === 'radio'
            ? String(element.checked)
            : element.value
        ]);
      }
      return values;
    });
  }

  function isDirty(dialog) {
    if (!snapshots.has(dialog)) return false;
    return JSON.stringify(formSnapshot(dialog)) !== JSON.stringify(snapshots.get(dialog));
  }

  function clearModalError(dialog) {
    for (const error of dialog.querySelectorAll('.modal-error')) {
      error.hidden = true;
      error.textContent = '';
    }
  }

  function showModalError(target, message) {
    const dialog = target instanceof Element
      ? (target.tagName === 'DIALOG' ? target : target.closest('dialog'))
      : null;
    if (!dialog || !dialog.open) return false;
    let error = dialog.querySelector('.modal-error');
    if (!error) {
      error = document.createElement('p');
      error.className = 'modal-error';
      error.setAttribute('role', 'alert');
      const form = dialog.querySelector('form');
      if (form) form.prepend(error);
      else dialog.prepend(error);
    }
    error.textContent = message;
    error.hidden = false;
    error.scrollIntoView({ block: 'nearest' });
    return true;
  }

  function markModalClean(dialog) {
    if (dialog) snapshots.set(dialog, formSnapshot(dialog));
  }

  function openAppModal(id, trigger) {
    const dialog = typeof id === 'string' ? document.getElementById(id) : id;
    if (!dialog) return null;
    if (trigger) openers.set(dialog, trigger);
    clearModalError(dialog);
    if (!dialog.open) dialog.showModal();
    markModalClean(dialog);
    const focusTarget = dialog.querySelector('[data-autofocus]') ||
      dialog.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])') ||
      dialog.querySelector('button:not([disabled])');
    window.requestAnimationFrame(() => {
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    });
    return dialog;
  }

  function closeAppModal(id, { force = false } = {}) {
    const dialog = typeof id === 'string' ? document.getElementById(id) : id;
    if (!dialog || !dialog.open) return true;
    if (!force && dialog.dataset.confirmDirty !== 'false' && isDirty(dialog)) {
      const confirmed = window.confirm(
        'Ci sono modifiche non salvate. Chiudere comunque? I valori resteranno nel form finché non lo azzeri o salvi.'
      );
      if (!confirmed) return false;
    }
    dialog.close();
    return true;
  }

  document.addEventListener('click', (event) => {
    const opener = event.target instanceof Element
      ? event.target.closest('[data-open-modal]')
      : null;
    if (opener) {
      openAppModal(opener.dataset.openModal, opener);
      return;
    }
    const closer = event.target instanceof Element
      ? event.target.closest('[data-close-modal]')
      : null;
    if (closer) {
      const dialog = closer.closest('dialog');
      if (dialog) closeAppModal(dialog);
    }
  });

  for (const dialog of document.querySelectorAll('dialog.app-modal')) {
    dialog.addEventListener('cancel', (event) => {
      if (dialog.dataset.confirmDirty !== 'false' && isDirty(dialog)) {
        event.preventDefault();
        closeAppModal(dialog);
      }
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeAppModal(dialog);
    });
    dialog.addEventListener('close', () => {
      const opener = openers.get(dialog);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll(
        'button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      )].filter((element) => element.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  window.openAppModal = openAppModal;
  window.closeAppModal = closeAppModal;
  window.markModalClean = markModalClean;
  window.showModalError = showModalError;
  window.clearModalError = clearModalError;
})();
