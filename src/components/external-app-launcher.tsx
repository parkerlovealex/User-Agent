"use client";

export function ExternalAppLauncher({
  appName,
  destination,
  fallbackUrl,
}: {
  appName: string;
  destination: string;
  fallbackUrl: string;
}) {
  return (
    <div className="external-open-actions">
      <p className="small muted">
        Choose to open {appName}. Nothing will launch until you activate the button.
      </p>
      <div className="actions wrap">
        <a className="button" href={destination}>
          Open in app
        </a>
        <a className="button secondary" href={fallbackUrl}>
          Open in browser
        </a>
      </div>
    </div>
  );
}
