import { useCallback, useRef, useState } from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import { Button, Modal } from './AdminUI';

// A confirm dialog in the admin's own Modal, instead of window.confirm.
//
//   const [confirm, confirmDialog] = useConfirm();
//   if (!(await confirm({ title: 'Delete this photo?', confirmLabel: 'Delete' }))) return;
//   ...
//   return <>{confirmDialog} ...</>;
//
// Resolves true on confirm, false on cancel / close / Escape.
export default function useConfirm() {
  const [options, setOptions] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        // a dialog already open counts as cancelled
        resolver.current?.(false);
        resolver.current = resolve;
        setOptions(opts || {});
      }),
    [],
  );

  const finish = useCallback((answer) => {
    resolver.current?.(answer);
    resolver.current = null;
    setOptions(null);
  }, []);

  const cancel = useCallback(() => finish(false), [finish]);

  const danger = (options?.tone ?? 'danger') === 'danger';
  const dialog = (
    <Modal
      open={Boolean(options)}
      onClose={cancel}
      icon={<FiAlertTriangle />}
      tone={danger ? 'danger' : 'neutral'}
      title={options?.title || 'Are you sure?'}
      description={options?.description}
      size="sm"
      footer={
        <>
          <Button onClick={cancel}>{options?.cancelLabel || 'Cancel'}</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            onClick={() => finish(true)}
            autoFocus
          >
            {options?.confirmLabel || 'Confirm'}
          </Button>
        </>
      }
    />
  );

  return [confirm, dialog];
}
