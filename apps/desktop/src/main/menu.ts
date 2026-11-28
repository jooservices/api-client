import type { MenuItemConstructorOptions } from 'electron';

/** The application menu: standard edit and window roles plus Help > About. */
export function buildMenuTemplate(showAbout: () => void): MenuItemConstructorOptions[] {
  return [
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    { role: 'help', submenu: [{ label: 'About API Client', click: showAbout }] },
  ];
}
