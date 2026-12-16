// ============================================================
// NikNote 6.0 — App Entry (Mobile Touch Safe + Asta Ultra AI)
// ============================================================

import { useEffect, lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Capacitor } from '@capacitor/core';
import { AuthProvider } from "@/contexts/AuthContext";
import { PremiumProvider } from "@/contexts/PremiumContext";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import { InstallBanner } from "@/components/InstallBanner";
import { PricingPopup } from "@/components/premium/PricingPopup";
import { HandwritingDNAProvider } from "@/contexts/HandwritingDNAContext";
import { TouchHealthGuard } from "@/components/mobile/TouchHealthGuard";
import { AppDock } from "@/components/AppDock";
import { CookieConsent } from "./components/CookieConsent";
import { SeoHead } from "@/components/seo/SeoHead";
import { useIsMobile } from '@/hooks/use-mobile';
import { MobileExperience } from '@/components/mobile/MobileExperience';
import '@/components/mobile/mobile.css';
import '@/components/mobile/mobile-brand.css';
import { NiknoteLoader } from '@/components/motion/NiknoteLoader';
import { initNativeShell } from '@/lib/nativeNav';
import { initTracking, trackRouteView } from '@/lib/tracking';

// Lazy load secondary, admin & heavy pages — keeps initial entry bundle fast
const Welcome = lazy(() => import("./pages/Welcome"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Upgrade = lazy(() => import("./pages/Upgrade"));
const Donate = lazy(() => import("./pages/Donate"));
const Payment = lazy(() => import("./pages/Payment"));
const Admin = lazy(() => import("./pages/Admin"));
const AdminPanelNikhil = lazy(() => import("./pages/AdminPanelNikhil"));
const AdminSeo = lazy(() => import("./pages/AdminSeo"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const AdminDiagnostics = lazy(() => import("./pages/AdminDiagnostics"));
const History = lazy(() => import("./pages/History"));
const Account = lazy(() => import("./pages/Account"));
const DesktopSettings = lazy(() => import("./pages/DesktopSettings"));
const Achievements = lazy(() => import("./pages/Achievements"));
const MyNotebooks = lazy(() => import("./pages/MyNotebooks"));
const PremiumLanding = lazy(() => import("./pages/PremiumLanding"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const LegalPage = lazy(() => import("./pages/LegalPage"));
const AstaAIWorkspace = lazy(() => import("@/components/asta/AstaAIWorkspace"));
const AISolverPage = lazy(() =>
  import("@/components/ai/AISolverPage").then(m => ({ default: m.AISolverPage }))
);
const AI4Page = lazy(() =>
  import("@/components/ai4/AI4Page").then(m => ({ default: m.AI4Page }))
);
const DocumentIntelligence = lazy(() =>
  import("@/components/document-intelligence/DocumentIntelligence").then(m => ({ default: m.default }))
);
const PdfStudioPage = lazy(() => import("@/components/pdf-studio/PdfStudio"));
const PdfToolsPage = lazy(() => import("@/components/pdf-tools/PdfTools"));
const CheckupPage = lazy(() => import("@/pages/Checkup"));
const SkillsStudioPage = lazy(() => import("@/pages/SkillsStudio"));
const IntegrationsHubPage = lazy(() => import("@/pages/IntegrationsHub"));
const MarketplacePage = lazy(() => import("@/pages/MarketplacePage"));
const WorkflowBuilderPage = lazy(() => import("@/pages/WorkflowBuilder"));
const AgentPlanPage = lazy(() => import("@/pages/AgentPlanPage"));
const ScanNotesPage = lazy(() => import("@/pages/ScanNotes"));
const StudyStudioPage = lazy(() => import("@/pages/StudyStudio"));
const QAPage = lazy(() =>
  import("@/pages/QA").then(m => ({ default: m.default }))
);
const BlogPage = lazy(() =>
  import("@/pages/Blog").then(m => ({ default: m.default }))
);
const B2BPage = lazy(() =>
  import("@/pages/B2BLanding").then(m => ({ default: m.default }))
);
const FeedbackPage = lazy(() =>
  import("@/pages/Feedback").then(m => ({ default: m.default }))
);
const HandbookPage = lazy(() => import("@/pages/Handbook"));
const FeaturesPage = lazy(() => import("@/pages/FeaturesPage"));
const AgentConsolePage = lazy(() => import("@/pages/AgentConsole"));
const AuditReportsPage = lazy(() => import("@/pages/AuditReports"));
const FlashcardsPage = lazy(() => import("@/pages/Flashcards"));
const HubPage = lazy(() => import("@/pages/Hub"));
const MoneyTrackerPage = lazy(() => import("@/pages/MoneyTracker"));
const BoardPageRoute = lazy(() => import("@/pages/Board"));
const RoutineTrackerPage = lazy(() => import("@/pages/RoutineTracker"));
const NikHabitPage = lazy(() => import("@/pages/RoutineApp"));
const PlaygroundPage = lazy(() => import("@/pages/Playground"));
// Desktop workspace (Notion-style enhanced UI) — desktop routes only;
// mobile keeps rendering MobileExperience exactly as before.
const DesktopHome = lazy(() => import("@/pages/DesktopHome"));
const DesktopHabit = lazy(() => import("@/pages/DesktopHabit"));
const DesktopMoney = lazy(() => import("@/pages/DesktopMoney"));
// These used to be eager imports, which pulled the whole marketing homepage,
// the auth bundle, Index and NotFound into the entry chunk that *every* route
// downloads before first paint — 1.9 MB of JS on a page with no charts and no
// PDF tooling. They are routes, so let the router fetch them.
const SiteHomePage = lazy(() => import("@/pages/SiteHome"));
const IndexPage = lazy(() => import("@/pages/Index"));
const NotFoundPage = lazy(() => import("@/pages/NotFound"));
const LoginPage = lazy(() => import("@/pages/Login"));
const SignupPage = lazy(() => import("@/pages/Signup"));
const AuthPageLazy = lazy(() =>
  import("@/components/auth/AuthPage").then((m) => ({ default: m.AuthPage })),
);
const DesktopNotes = lazy(() => import("@/pages/DesktopNotes"));
const DesktopTemplates = lazy(() => import("@/pages/DesktopTemplates"));
const DesktopCalendar = lazy(() => import("@/pages/DesktopCalendar"));
const DesktopTasks = lazy(() => import("@/pages/DesktopTasks"));
const DesktopTrash = lazy(() => import("@/pages/DesktopTrash"));
const DesktopShared = lazy(() => import("@/pages/DesktopShared"));
const DesktopFocus = lazy(() => import("@/pages/DesktopFocus"));
const DownloadPage = lazy(() => import("@/pages/Download"));

const PageLoader = () => <NiknoteLoader />;

import { registerServiceWorker } from "@/hooks/useServiceWorkerRegistration";
import { checkReferral } from "@/utils/referral";

const queryClient = new QueryClient();

const DOCK_ROUTES = ["/notebooks","/flashcards","/history","/account","/achievements","/ai-solver","/documents","/handbook","/feedback","/upgrade","/pdf-editor","/pdf-tools","/money","/habit"];
function GlobalDock() {
  const { pathname } = useLocation();
  const mobile = useIsMobile();
  if (mobile && ['/', '/hub', '/notebooks', '/notes', '/ai', '/nikai', '/account', '/appearance', '/templates'].includes(pathname)) return null;
  if (!DOCK_ROUTES.includes(pathname)) return null;
  return <><div className="h-24 md:hidden" aria-hidden /><AppDock /></>;
}

/**
 * Routes whose mobile screen IS MobileExperience.
 *
 * Everything else wrapped in ResponsivePage renders its own page on a phone.
 * That distinction did not exist before: ResponsivePage unconditionally
 * swapped in MobileExperience, so tapping "Money Tracker" or "Daily Tracker"
 * on a phone navigated to /money or /habit and rendered the HOME screen again.
 * The toggle looked dead because the destination never rendered at all.
 */
const MOBILE_SHELL_ROUTES = ['/', '/home', '/hub', '/notes'];

function ResponsivePage({ children }: { children: React.ReactNode }) {
  const mobile = useIsMobile();
  const { pathname } = useLocation();
  if (mobile && MOBILE_SHELL_ROUTES.includes(pathname)) return <MobileExperience />;
  return <>{children}</>;
}
function EditorRoute() {
  const { documentId = 'new' } = useParams();
  return <Suspense fallback={<PageLoader />}><IndexPage routeDocumentId={documentId} /></Suspense>;
}
export function legacyEditorTarget(search: string) {
  const params = new URLSearchParams(search);
  const noteId = params.get('notebook');
  if (noteId) return `/editor/${encodeURIComponent(noteId)}`;
  const panel = params.get('panel');
  return `/editor/new${panel ? `?panel=${encodeURIComponent(panel)}` : ''}`;
}
export function legacyWorkspaceTarget(search: string) {
  const params = new URLSearchParams(search);
  return params.has('notebook') || params.has('editor') || params.get('new') === '1' || params.has('panel')
    ? legacyEditorTarget(search)
    : '/home';
}
function LegacyWorkspaceRedirect() {
  const { search } = useLocation();
  return <Navigate to={legacyWorkspaceTarget(search)} replace />;
}
function RootRoute() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const hasLegacyWorkspaceIntent =
    params.has('notebook') || params.has('editor') || params.get('new') === '1' || params.has('panel');

  // Public web visits get the marketing homepage. Preserve legacy deep links
  // and keep the native shell on its workspace; PWAs start at /home via manifest.
  return Capacitor.isNativePlatform() || hasLegacyWorkspaceIntent
    ? <Navigate to={legacyWorkspaceTarget(search)} replace />
    : <SiteHomePage />;
}
function LegacyEditorRedirect() {
  const { search } = useLocation();
  return <Navigate to={legacyEditorTarget(search)} replace />;
}
const NIKAI_FULLSCREEN_ROUTES = ['/ai', '/nikai', '/ai-workspace', '/agents'];

function GlobalCookieConsent() {
  const { pathname } = useLocation();
  if (NIKAI_FULLSCREEN_ROUTES.includes(pathname)) return null;
  return <CookieConsent />;
}

function RouteAnalytics() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    trackRouteView(pathname, search);
  }, [pathname, search]);
  return null;
}

function NativeWidgetRouterBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    const nativeWindow = window as Window & { __NIKNOTE_PENDING_WIDGET_ACTION?: string };
    const routeAction = (action?: string) => {
      if (action === 'new-note') navigate('/editor/new');
      else if (action === 'focus') navigate('/focus');
      else return;
      delete nativeWindow.__NIKNOTE_PENDING_WIDGET_ACTION;
    };
    const onWidgetAction = (event: Event) => {
      routeAction((event as CustomEvent<{ action?: string }>).detail?.action);
    };
    window.addEventListener('niknote:widget-action', onWidgetAction);
    routeAction(nativeWindow.__NIKNOTE_PENDING_WIDGET_ACTION);
    return () => window.removeEventListener('niknote:widget-action', onWidgetAction);
  }, [navigate]);
  return null;
}

const App = () => {
  useEffect(() => {
    // Android hardware Back (no-op on web)
    void initNativeShell();
    initTracking();

    if (import.meta.env.PROD) {
      registerServiceWorker();
    }

    try { checkReferral(); } catch {
      // Referral attribution must never block application startup.
    }
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <PremiumProvider>
            <HandwritingDNAProvider>
              <TooltipProvider>
                <Toaster />
                <Sonner />
                <BrowserRouter>
                  <SeoHead />
                  <TouchHealthGuard />
                  <RouteAnalytics />
                  <NativeWidgetRouterBridge />
                  <Suspense fallback={<PageLoader />}>
                    <RouteErrorBoundary>
                      <Routes>
                        <Route path="/" element={<RootRoute />} />
                        <Route path="/home" element={<ResponsivePage><DesktopHome /></ResponsivePage>} />
                        <Route path="/study" element={<StudyStudioPage />} />
                        <Route path="/editor" element={<LegacyEditorRedirect />} />
                        <Route path="/editor/:documentId" element={<EditorRoute />} />
                        <Route path="/studio" element={<LegacyEditorRedirect />} />
                        <Route path="/app" element={<LegacyEditorRedirect />} />
                        <Route path="/account-details" element={<Account />} />
                        <Route path="/ai" element={<AstaAIWorkspace />} />
                        <Route path="/nikai" element={<AstaAIWorkspace />} />
                        <Route path="/ai-workspace" element={<AstaAIWorkspace />} />
                        <Route path="/ai-classic" element={<AI4Page />} />
                        <Route path="/appearance" element={<ResponsivePage><DesktopSettings /></ResponsivePage>} />
                        <Route path="/settings" element={<ResponsivePage><DesktopSettings /></ResponsivePage>} />
                        <Route path="/templates" element={<ResponsivePage><DesktopTemplates /></ResponsivePage>} />
                        <Route path="/calendar" element={<ResponsivePage><DesktopCalendar /></ResponsivePage>} />
                        <Route path="/tasks" element={<ResponsivePage><DesktopTasks /></ResponsivePage>} />
                        <Route path="/focus" element={<ResponsivePage><DesktopFocus /></ResponsivePage>} />
                        <Route path="/trash" element={<ResponsivePage><DesktopTrash /></ResponsivePage>} />
                        <Route path="/shared" element={<ResponsivePage><DesktopShared /></ResponsivePage>} />
                        <Route path="/welcome" element={<Welcome />} />
                        <Route path="/onboarding" element={<Onboarding />} />
                        <Route path="/login" element={<Suspense fallback={<PageLoader />}><LoginPage /></Suspense>} />
                        <Route path="/signup" element={<Suspense fallback={<PageLoader />}><SignupPage /></Suspense>} />
                        <Route path="/reset-password" element={<ResetPassword />} />
                        <Route path="/auth" element={<Suspense fallback={<PageLoader />}><AuthPageLazy /></Suspense>} />
                        <Route path="/upgrade" element={<Upgrade />} />
                        <Route path="/donate" element={<Donate />} />
                        <Route path="/payment" element={<Payment />} />
                        <Route path="/admin" element={<Admin />} />
                        <Route path="/admin-login" element={<AdminLogin />} />
                        <Route path="/admin-diagnostics" element={<AdminDiagnostics />} />
                        <Route path="/admin-panel-nikhil" element={<AdminPanelNikhil />} />
                        <Route path="/admin/seo" element={<AdminSeo />} />
                        <Route path="/admin-email" element={<Navigate to="/admin-panel-nikhil?tab=email" replace />} />
                        <Route path="/ai-solver" element={<AISolverPage />} />
                        <Route path="/documents" element={<DocumentIntelligence />} />
                        <Route path="/pdf-editor" element={<PdfStudioPage />} />
                        <Route path="/pdf" element={<PdfStudioPage />} />
                        <Route path="/pdf-tools" element={<PdfToolsPage />} />
                        <Route path="/scan-notes" element={<ScanNotesPage />} />
                        <Route path="/checkup" element={<CheckupPage />} />
                        <Route path="/qa" element={<QAPage />} />
                        {/* Inert legacy URLs: never a dead end. /faq is a real
                            section on the marketing home, and support routes to
                            the page that actually answers billing questions. */}
                        <Route path="/faq" element={<Navigate to="/#faq" replace />} />
                        <Route path="/support" element={<Navigate to="/refunds" replace />} />
                        <Route path="/blog" element={<BlogPage />} />
                        <Route path="/blog/:slug" element={<BlogPage />} />
                        <Route path="/history" element={<History />} />
                        <Route path="/account" element={<ResponsivePage><Account /></ResponsivePage>} />
                        <Route path="/achievements" element={<Achievements />} />
                        <Route path="/notebooks" element={<ResponsivePage><DesktopNotes /></ResponsivePage>} />
                        <Route path="/notes" element={<ResponsivePage><DesktopNotes /></ResponsivePage>} />
                        <Route path="/notebooks-classic" element={<ResponsivePage><MyNotebooks /></ResponsivePage>} />
                        <Route path="/landing" element={<PremiumLanding />} />
                        <Route path="/schools" element={<Suspense fallback={<PageLoader />}><B2BPage /></Suspense>} />
                        <Route path="/institutions" element={<Suspense fallback={<PageLoader />}><B2BPage /></Suspense>} />
                        <Route path="/feedback" element={<Suspense fallback={<PageLoader />}><FeedbackPage /></Suspense>} />
                        <Route path="/handbook" element={<HandbookPage />} />
                        <Route path="/features" element={<Suspense fallback={<PageLoader />}><FeaturesPage /></Suspense>} />
                        <Route path="/download" element={<Suspense fallback={<PageLoader />}><DownloadPage /></Suspense>} />
                        <Route path="/agents" element={<AstaAIWorkspace />} />
                        <Route path="/audit" element={<AuditReportsPage />} />
                        <Route path="/flashcards" element={<FlashcardsPage />} />
                        <Route path="/skills" element={<Suspense fallback={<PageLoader />}><SkillsStudioPage /></Suspense>} />
                        <Route path="/integrations" element={<Suspense fallback={<PageLoader />}><IntegrationsHubPage /></Suspense>} />
                        <Route path="/marketplace" element={<Suspense fallback={<PageLoader />}><MarketplacePage /></Suspense>} />
                        <Route path="/workflows" element={<Suspense fallback={<PageLoader />}><WorkflowBuilderPage /></Suspense>} />
                        <Route path="/agents/plan" element={<Suspense fallback={<PageLoader />}><AgentPlanPage /></Suspense>} />
                        <Route path="/hub" element={<ResponsivePage><HubPage /></ResponsivePage>} />
                        <Route path="/playground" element={<PlaygroundPage />} />
                        <Route path="/board" element={<Suspense fallback={<PageLoader />}><BoardPageRoute /></Suspense>} />
                        <Route path="/money" element={<ResponsivePage><Suspense fallback={<PageLoader />}><DesktopMoney /></Suspense></ResponsivePage>} />
                        <Route path="/routine" element={<RoutineTrackerPage />} />
                        <Route path="/habit" element={<ResponsivePage><Suspense fallback={<PageLoader />}><DesktopHabit /></Suspense></ResponsivePage>} />
                        <Route path="/privacy" element={<LegalPage policy="privacy" />} />
                        <Route path="/terms" element={<LegalPage policy="terms" />} />
                        <Route path="/refunds" element={<LegalPage policy="refunds" />} />
                        <Route path="*" element={<Suspense fallback={<PageLoader />}><NotFoundPage /></Suspense>} />
                      </Routes>
                    </RouteErrorBoundary>
                    <GlobalDock />
                    <GlobalCookieConsent />
                    {/* InstallBanner calls useLocation(), so it MUST stay inside
                        the router. Mounting it outside threw "useLocation() may
                        be used only in the context of a <Router> component" on
                        every route and sent the whole app to the global error
                        screen. See src/lib/appShell.test.tsx. */}
                    <InstallBanner />
                    {/* Pricing offer. Lives inside the router because it reads
                        useLocation/useNavigate, and inside AuthProvider because
                        it asks usePremium() whether this visitor already pays.
                        It suppresses itself on checkout, auth and B2B routes and
                        remembers a dismissal for a week. */}
                    <PricingPopup />
                  </Suspense>
                </BrowserRouter>
              </TooltipProvider>
            </HandwritingDNAProvider>
          </PremiumProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
