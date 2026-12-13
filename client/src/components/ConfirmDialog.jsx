import { useEffect, useRef } from 'react';

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  confirmingLabel = 'Working…',
  confirmBusy = false,
  onCancel,
  onConfirm,
}) {
  const dialogRef = useRef(null);
  const previousFocus = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    previousFocus.current = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus.current instanceof HTMLElement && document.contains(previousFocus.current)) {
        previousFocus.current.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !confirmBusy) {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key !== 'Tab') return;

    const buttons = dialogRef.current?.querySelectorAll('button:not(:disabled)');
    if (!buttons?.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-forest/40 p-3 backdrop-blur-[2px] sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !confirmBusy) onCancel();
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        aria-busy={confirmBusy}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-line bg-white p-6 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:p-7"
      >
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-xl font-bold text-red-700" aria-hidden="true">!</div>
        <h2 id="confirm-dialog-title" className="text-2xl text-forest">{title}</h2>
        <p id="confirm-dialog-description" className="mt-2 text-sm leading-6 text-muted">{description}</p>
        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn-outline w-full sm:w-auto"
            onClick={onCancel}
            disabled={confirmBusy}
          >
            Keep it
          </button>
          <button
            type="button"
            className="btn w-full bg-red-700 text-white hover:bg-red-800 sm:w-auto"
            onClick={onConfirm}
            disabled={confirmBusy}
          >
            {confirmBusy ? confirmingLabel : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
