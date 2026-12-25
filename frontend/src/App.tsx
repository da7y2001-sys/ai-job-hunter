import { useState } from "react";
import { SidebarLayout } from "./components/layout/SidebarLayout";
import { DashboardPage } from "./pages/DashboardPage";
import { HistoryPage } from "./pages/HistoryPage";
import { ProfilePage } from "./pages/ProfilePage";
import { TailorPage } from "./pages/TailorPage";
import type { NavSection, TailoredApplicationResponse } from "./types";

export function App() {
  const [activeSection, setActiveSection] = useState<NavSection>("dashboard");
  const [selectedApplication, setSelectedApplication] =
    useState<TailoredApplicationResponse | null>(null);

  const handleOpenApplication = (app: TailoredApplicationResponse) => {
    setSelectedApplication(app);
    setActiveSection("tailor");
  };

  return (
    <SidebarLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
    >
      {activeSection === "dashboard" && (
        <DashboardPage onNavigate={setActiveSection} />
      )}
      {activeSection === "profile" && <ProfilePage />}
      {activeSection === "tailor" && (
        <TailorPage
          initialApplication={selectedApplication}
          onClearSelection={() => setSelectedApplication(null)}
        />
      )}
      {activeSection === "history" && (
        <HistoryPage onOpenApplication={handleOpenApplication} />
      )}
    </SidebarLayout>
  );
}

export default App;
