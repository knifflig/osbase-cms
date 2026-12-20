"use client";

// Reopens the consent preferences; the consent manager loads only when clicked or already active.
export function PrivacySettingsButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => void import("@/lib/consent/manager").then((m) => m.openPreferences())}
      className="underline-offset-4 hover:text-foreground hover:underline"
    >
      {label}
    </button>
  );
}
