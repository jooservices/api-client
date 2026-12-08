import { useEffect } from 'react';

/** The property the header reads (ui AppShell); it is set while a workspace with a theme colour is open. */
export const WORKSPACE_COLOUR_PROPERTY = '--color-workspace';

/** Applies the theme colour of the open workspace and removes it when the workspace is left or has none. */
export function useWorkspaceColour(colour: string | undefined): void {
  useEffect(() => {
    if (colour === undefined) return undefined;
    document.documentElement.style.setProperty(WORKSPACE_COLOUR_PROPERTY, colour);
    return () => {
      document.documentElement.style.removeProperty(WORKSPACE_COLOUR_PROPERTY);
    };
  }, [colour]);
}
