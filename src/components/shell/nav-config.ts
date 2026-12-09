import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  Folder,
  FolderKanban,
  Gauge,
  GraduationCap,
  Home,
  Inbox,
  LineChart,
  ListChecks,
  Mail,
  PieChart,
  Receipt,
  Repeat,
  Scale,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";

/** Keys for live counts shown beside a nav item (see useNavCounts in sidebar.tsx). */
export type NavCountKey =
  | "sessionsToReview"
  | "draftInvoices"
  | "overdueInvoices"
  | "newRegistrations"
  | "newApplications"
  | "newMessages"
  | "openExceptions";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Live count shown as a pill (nothing when zero). */
  count?: NavCountKey;
  /** true = the count is urgent (red), else neutral. */
  urgent?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Standalone item shown above the grouped navigation. */
export const dashboardItem: NavItem = { title: "Home", href: "/dashboard", icon: Home };

/** The sidebar, grouped by how the week actually runs. */
export const navGroups: NavGroup[] = [
  {
    label: "Tutoring",
    items: [
      { title: "Sessions", href: "/tutoring/sessions", icon: CalendarDays, count: "sessionsToReview" },
      { title: "Students", href: "/tutoring/students", icon: GraduationCap },
      { title: "Assignments", href: "/tutoring/assignments", icon: ClipboardList },
      { title: "Families", href: "/crm/clients", icon: Users },
      { title: "Tutors", href: "/workforce", icon: UserCog },
    ],
  },
  {
    label: "Billing",
    items: [
      { title: "Invoices", href: "/finance/invoices", icon: FileText, count: "draftInvoices" },
      { title: "Payments", href: "/finance/payments", icon: CreditCard },
      { title: "Receivables", href: "/finance/receivables", icon: Wallet, count: "overdueInvoices", urgent: true },
      { title: "Tutor Payroll", href: "/workforce/compensation", icon: Receipt },
    ],
  },
  {
    label: "Growth",
    items: [
      { title: "Registrations", href: "/crm/leads", icon: Target, count: "newRegistrations" },
      { title: "Pipeline", href: "/crm/pipeline", icon: Folder },
      { title: "Tutor Applications", href: "/inbox/applications", icon: UserPlus, count: "newApplications" },
      { title: "Messages", href: "/inbox/messages", icon: Mail, count: "newMessages" },
    ],
  },
  {
    label: "Business",
    items: [
      { title: "Finance Overview", href: "/finance", icon: Gauge },
      { title: "Revenue", href: "/finance/revenue", icon: TrendingUp },
      { title: "Expenses", href: "/finance/expenses", icon: Receipt },
      { title: "Profit & Loss", href: "/finance/profit-loss", icon: Scale },
      { title: "Payables", href: "/finance/payables", icon: Wallet },
      { title: "Subscriptions", href: "/operations/subscriptions", icon: Repeat },
      { title: "Vendors", href: "/operations/vendors", icon: Building2 },
      { title: "Calendar", href: "/operations/calendar", icon: CalendarDays },
    ],
  },
  {
    label: "Reports",
    items: [
      { title: "Analytics", href: "/analytics", icon: Sparkles },
      { title: "Financial", href: "/finance/financial-analytics", icon: LineChart },
      { title: "Sales", href: "/crm/sales-analytics", icon: PieChart },
      { title: "Tutors", href: "/workforce/workforce-analytics", icon: BarChart3 },
    ],
  },
  {
    label: "System",
    items: [
      { title: "Exceptions", href: "/system/exceptions", icon: AlertTriangle, count: "openExceptions", urgent: true },
      { title: "Automation Log", href: "/system/automation", icon: Workflow },
      { title: "Business Rules", href: "/system/rules", icon: SlidersHorizontal },
      { title: "Users", href: "/admin/users", icon: Inbox },
      { title: "Roles", href: "/admin/roles", icon: ShieldCheck },
      { title: "Audit Log", href: "/admin/audit-log", icon: FileText },
      { title: "App Settings", href: "/admin/settings", icon: Settings },
    ],
  },
];

/**
 * Pages that still exist but are kept out of the sidebar: the template pages
 * with no data yet, and pages reached from a button elsewhere.
 */
export const hiddenItems: NavItem[] = [
  { title: "Projects", href: "/operations/projects", icon: FolderKanban },
  { title: "Tasks", href: "/operations/tasks", icon: ListChecks },
  { title: "Documents", href: "/operations/documents", icon: FileText },
  { title: "SOPs", href: "/operations/sops", icon: ClipboardList },
  { title: "Record Tutor Payment", href: "/workforce/payments/new", icon: CreditCard },
];

/** Every route the shell knows, for the active-item and page-title lookups. */
export const allNavItems: NavItem[] = [dashboardItem, ...navGroups.flatMap((g) => g.items), ...hiddenItems];

/** The group a route belongs to (for the header breadcrumb). */
export function groupFor(href: string): string | undefined {
  return navGroups.find((g) => g.items.some((i) => i.href === href))?.label;
}

export const brandIcon = GraduationCap;
