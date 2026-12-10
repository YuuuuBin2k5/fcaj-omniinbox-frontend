import { MotionConfig } from "motion/react";
import LandingNav from "./LandingNav.jsx";
import HeroDispatchStage from "./HeroDispatchStage.jsx";
import ManifestoScrollBand from "./ManifestoScrollBand.jsx";
import PinnedStoryShowcase from "./PinnedStoryShowcase.jsx";
import EditorialChannelSection from "./EditorialChannelSection.jsx";
import CloudArchitectureBand from "./CloudArchitectureBand.jsx";
import ClosingBand from "./ClosingBand.jsx";

export default function LandingPage({
  authed = false,
  theme = "light",
  onToggleTheme,
  onOpenLogin,
  onEnterApp,
  onOpenSimulator,
  onOpenPalette,
}) {
  const handlePrimaryAction = () => {
    if (authed) {
      onEnterApp?.();
    } else {
      onOpenLogin?.();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <LandingNav
          authed={authed}
          theme={theme}
          onToggleTheme={onToggleTheme}
          onPrimaryAction={handlePrimaryAction}
          onOpenSimulator={onOpenSimulator}
          onOpenPalette={onOpenPalette}
        />

        <main>
          <HeroDispatchStage
            authed={authed}
            theme={theme}
            onPrimaryAction={handlePrimaryAction}
            onOpenSimulator={onOpenSimulator}
          />
          <ManifestoScrollBand />
          <PinnedStoryShowcase />
          <EditorialChannelSection theme={theme} />
          <CloudArchitectureBand />
          <ClosingBand
            authed={authed}
            theme={theme}
            onPrimaryAction={handlePrimaryAction}
            onOpenSimulator={onOpenSimulator}
          />
        </main>
      </div>
    </MotionConfig>
  );
}
