'use client';

import { useState } from 'react';

// A second click for forms whose action can't easily be undone. Wrap the
// submit handler: the first valid submit only shows the confirm row
// (FormActions `confirm`), the second runs the action.
export function useConfirmStep<T>(message: string, action: (values: T) => Promise<void>) {
  const [active, setActive] = useState(false);

  async function submit(values: T) {
    if (!active) {
      setActive(true);
      return;
    }
    await action(values);
    setActive(false);
  }

  return { submit, confirm: { message, active, cancel: () => setActive(false) } };
}
