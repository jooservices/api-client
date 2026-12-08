import { EMBEDDED_PREFIX, fileName, isAbsolutePath } from '@api-client/requests';
import { useI18n } from '@api-client/ui';
import { createContext, useContext, type ReactNode } from 'react';

/** What the window can do with a file chosen for a request beyond choosing it. */
export interface FileActions {
  /** Asks for files and copies them into the database; the answer refers to the embedded copies. */
  readonly embedFiles: (multiple: boolean) => Promise<readonly string[]>;
}

const FileActionsContext = createContext<FileActions | undefined>(undefined);

export const FileActionsProvider = FileActionsContext.Provider;

/** The file actions of the window; undefined where the window offers none (the Embed file button is then hidden). */
export const useFileActions = (): FileActions | undefined => useContext(FileActionsContext);

/** True for a reference that points outside the working directory: a stored absolute path (inside ones are relative). */
const isOutsideReference = (path: string): boolean => !path.startsWith(EMBEDDED_PREFIX) && isAbsolutePath(path);

/** The warning shown next to a file that lives outside the working directory; nothing for any other file. */
export function OutsideWarning({
  path,
  scope,
}: {
  readonly path: string;
  readonly scope: 'body' | 'formData';
}): ReactNode {
  const { t } = useI18n();
  if (!isOutsideReference(path)) return null;
  const name = fileName(path);
  return (
    <small role="note">
      {scope === 'body' ? t('body.outsideWarning', { name }) : t('formData.outsideWarning', { name })}
    </small>
  );
}
