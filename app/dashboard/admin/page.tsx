import { PulseView } from "@/components/templates/personal-brand/slices/admin/pulse/PulseView";
import { GettingStartedCard } from "@/components/onboarding/getting-started/getting-started-card";
import { WelcomeDialog } from "@/components/onboarding/welcome-dialog";

export default function Page() {
  return (
    <>
      <GettingStartedCard />
      <PulseView />
      <WelcomeDialog />
    </>
  );
}
