'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';

// Hands a step's current form values to the wizard when the step unmounts,
// however the user leaves it: Back, the step indicator, or the browser's
// Back button. Without this, anything typed since the last Continue is lost.
export function useReportOnLeave<T>(getValues: () => T, onLeave: ((values: T) => void) | undefined) {
  const latest = useRef({ getValues, onLeave });
  useLayoutEffect(() => {
    latest.current = { getValues, onLeave };
  });
  useEffect(
    () => () => {
      const { getValues: read, onLeave: report } = latest.current;
      report?.(read());
    },
    [],
  );
}
