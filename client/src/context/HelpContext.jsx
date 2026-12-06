import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const HelpContext = createContext({
  isOpen: false,
  activeEntryId: null,
  activeCase: null,
  openHelp: () => {},
  closeHelp: () => {},
  registerCaseContext: () => {},
  triggerNextStepAction: () => {},
  triggerButtonRef: { current: null },
});

export function HelpProvider({ children }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeEntryId, setActiveEntryId] = useState(null);
  const [activeCase, setActiveCase] = useState(null);
  const actionHandlerRef = useRef(null);
  const triggerButtonRef = useRef(null);
  const lastFocusedBeforeOpenRef = useRef(null);

  const openHelp = useCallback((entryId = null) => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      lastFocusedBeforeOpenRef.current = document.activeElement;
    }
    setActiveEntryId(entryId || null);
    setIsOpen(true);
  }, []);

  const closeHelp = useCallback(() => {
    setIsOpen(false);
    setActiveEntryId(null);
    const restoreTarget = lastFocusedBeforeOpenRef.current || triggerButtonRef.current;
    if (restoreTarget && typeof restoreTarget.focus === 'function') {
      setTimeout(() => {
        restoreTarget.focus();
      }, 0);
    }
  }, []);

  const registerCaseContext = useCallback((caseRecord, onNextStepAction) => {
    setActiveCase(caseRecord || null);
    actionHandlerRef.current = onNextStepAction || null;
  }, []);

  const triggerNextStepAction = useCallback(
    (guidance) => {
      closeHelp();
      if (actionHandlerRef.current) {
        actionHandlerRef.current(guidance);
      }
    },
    [closeHelp]
  );

  const value = useMemo(
    () => ({
      isOpen,
      activeEntryId,
      activeCase,
      openHelp,
      closeHelp,
      registerCaseContext,
      triggerNextStepAction,
      triggerButtonRef,
    }),
    [
      isOpen,
      activeEntryId,
      activeCase,
      openHelp,
      closeHelp,
      registerCaseContext,
      triggerNextStepAction,
    ]
  );

  return <HelpContext.Provider value={value}>{children}</HelpContext.Provider>;
}

export function useHelp() {
  return useContext(HelpContext);
}
