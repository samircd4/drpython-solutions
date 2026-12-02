import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = defineConfig([
  ...nextVitals,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // Legacy dashboard code that loads data with fetch + setState inside useEffect.
  // Redesign phases 2-4 (docs/01-prd.md §8) replace it with TanStack Query
  // (.claude/skills/data-fetching), which removes these effects. Until then the
  // rule warns here instead of failing. Take a file OFF this list once it is
  // migrated; every other file (and every new file) still gets the error.
  {
    files: [
      "app/admin/billing/page.jsx",
      "app/admin/cms/page.jsx",
      "app/admin/communications/page.jsx",
      "app/admin/projects/page.jsx",
      "app/admin/reviews/page.jsx",
      "app/admin/services/page.jsx",
      "components/dashboard/Billing.jsx",
      "components/dashboard/Communications.jsx",
      "components/dashboard/ProjectSidebar.jsx",
      "components/dashboard/SecuritySettings.jsx",
      "components/dashboard/SellerBlogTab.jsx",
      "components/dashboard/SellerPortfolioTab.jsx",
      "components/dashboard/SellerProjectDrawer.jsx",
      "components/dashboard/SellerProjectsTab.jsx",
      "components/dashboard/SellerServicesTab.jsx",
      "components/dashboard/Sidebar.jsx",
      "components/dashboard/TabPanels.jsx",
      "components/dashboard/Topbar.jsx",
      "components/dashboard/project-detail/ReviewSection.jsx",
      "components/services/ServiceForm.jsx",
      "components/ui/DatePicker.jsx",
      "hooks/useAdminCommsUnread.js",
      "hooks/useAdminDashboard.js",
      "hooks/useAdminLeadsUnread.js",
      "hooks/useAdminReviewsUnread.js",
      "hooks/useBillingData.js",
      "hooks/useBuyerCommsUnread.js",
      "hooks/useDashboardNavigation.js",
      "hooks/useSettings.js",
    ],
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
]);

export default eslintConfig;
