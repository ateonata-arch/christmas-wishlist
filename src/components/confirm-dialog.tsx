'use client';
import { useId, type ReactNode } from 'react';
import { Modal } from './modal';

export function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel = 'Not yet', tone = 'primary', busy, onConfirm, onClose }: {
  open: boolean; title: string; children: ReactNode; confirmLabel: string; cancelLabel?: string;
  tone?: 'primary' | 'danger'; busy?: boolean; onConfirm: () => void; onClose: () => void;
}) {
  const id = useId();
  return (
    <Modal open={open} onClose={busy ? () => {} : onClose} labelledBy={id}>
      <div className="p-5 sm:p-6">
        <h2 id={id} className="text-2xl text-pine mb-2">{title}</h2>
        <div className="text-[.97rem] leading-relaxed text-ink/90">{children}</div>
        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>{cancelLabel}</button>
          <button type="button" className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy} autoFocus>
            {busy ? 'One moment…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
