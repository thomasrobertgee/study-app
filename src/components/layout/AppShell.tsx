import { FeedbackProvider } from "@/components/feedback/FeedbackProvider";
import { DesktopSidebar } from "@/components/layout/DesktopSidebar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { MobileHeader } from "@/components/layout/MobileHeader";

interface AppShellProps {
  userEmail: string;
  isAdmin: boolean;
  children: React.ReactNode;
}

export function AppShell({ userEmail, isAdmin, children }: AppShellProps) {
  return (
    <FeedbackProvider>
      <div className="flex min-h-screen bg-surface-950 text-ink-primary">
        <DesktopSidebar userEmail={userEmail} isAdmin={isAdmin} />

        <div className="flex min-w-0 flex-1 flex-col">
          <MobileHeader />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-8">
            {children}
          </main>
          <MobileBottomNav isAdmin={isAdmin} />
        </div>
      </div>
    </FeedbackProvider>
  );
}
