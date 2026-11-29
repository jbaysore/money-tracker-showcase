"use client";

// Inline "Settings" trigger for use inside server-rendered copy. Dispatches a
// window event that AppNav listens for to open the settings menu — no route.
export function OpenSettingsLink({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("open-settings"))}
      className={`cursor-pointer bg-transparent p-0 text-inherit ${className ?? ""}`}
    >
      {children}
    </button>
  );
}
