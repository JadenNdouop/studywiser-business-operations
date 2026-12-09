"use client";

import * as React from "react";

import { useCrm } from "@/lib/crm/store";
import { today } from "@/lib/finance/reporting";
import { useFinance } from "@/lib/finance/store";
import { useOffice } from "@/lib/office/store";
import { opsSignals, type OpsSignals } from "@/lib/reporting/ops-signals";
import { useTutoring } from "@/lib/tutoring/store";

/** Live attention counts and cards from every store (see lib/reporting/ops-signals). */
export function useOpsSignals(): OpsSignals & { ready: boolean } {
  const crm = useCrm();
  const finance = useFinance();
  const tutoring = useTutoring();
  const office = useOffice();
  const ready = crm.ready && finance.ready && tutoring.ready && office.ready;
  const signals = React.useMemo(
    () =>
      opsSignals(
        {
          sessions: tutoring.sessions,
          invoices: finance.invoices,
          leads: crm.leads,
          applications: office.applications,
          contacts: office.contacts,
          exceptions: office.exceptions,
          automationLog: office.automationLog,
        },
        today(),
      ),
    [tutoring.sessions, finance.invoices, crm.leads, office.applications, office.contacts, office.exceptions, office.automationLog],
  );
  return { ...signals, ready };
}
