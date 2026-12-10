import { defaultSnippetRegistry } from '@api-client/interop/snippet';
import type { ManageProfile, SessionService } from '@api-client/profiles';
import type { Certificates, CookieJarService, HeaderPresets, ProxyCredentials } from '@api-client/network';
import { guardedIo, type CustomMethods, type History } from '@api-client/requests';
import { ConsoleService } from '@api-client/scripting';
import { HomeService, type WorkspaceService } from '@api-client/workspaces';
import { Router } from '@api-client/ipc';
import { sqliteVersion } from '@api-client/storage';
import { app, ipcMain } from 'electron';
import {
  appearanceChannel,
  declineRecoveryChannel,
  discardAndQuitChannel,
  recoverChannel,
  sessionChannel,
  startGuestChannel,
  versionsChannel,
} from '../shared/channels.js';
import { requestMethodsListChannel, requestMethodsRememberChannel } from '../shared/request-channels.js';
import {
  profilesCheckChannel,
  profilesCreateChannel,
  profilesListChannel,
  profilesResetPasswordChannel,
  profilesSignInChannel,
  sessionAutoLockChannel,
  sessionLockChannel,
  sessionSaveLayoutChannel,
  sessionSignOutChannel,
  sessionStayChannel,
  sessionUnlockChannel,
} from '../shared/profile-channels.js';
import type { Versions } from './about.js';
import { APP_ORIGIN } from './app-protocol.js';
import { appearance } from './appearance.js';
import { createAuthResolver, registerAuthChannels, registerKeyFileChannel } from './auth-ipc.js';
import { createTlsResolver, registerCertificateChannels } from './certificate-ipc.js';
import { cookieExchange, registerCookieChannels } from './cookie-ipc.js';
import { createProxyResolver, registerProxyChannels, type SystemProxyLookup } from './proxy-ipc.js';
import { registerNetworkChannels } from './network-ipc.js';
import { registerEnvironmentChannels } from './environments-ipc.js';
import { createMaskingResolver, createMessageResolver, registerVariableChannels } from './variables-ipc.js';
import { registerSnippetChannels } from './snippet-ipc.js';
import type { CollectionServices } from './composition.js';
import { registerCollectionChannels } from './collections-ipc.js';
import { registerChangelogChannels } from './changelog-ipc.js';
import { registerExampleChannels } from './examples-ipc.js';
import { registerSavedRequestChannels } from './saved-requests-ipc.js';
import { createConsoleObserver, registerConsoleChannels } from './console-ipc.js';
import { registerManageProfileChannels, type ArchiveFiles } from './manage-profile-ipc.js';
import { registerSaveSessionChannels } from './save-session-ipc.js';
import { registerSettingsChannels, type AboutSource } from './settings-ipc.js';
import type { SettingsService } from '@api-client/settings';
import { registerHomeChannels } from './home-ipc.js';
import { registerSearchChannels } from './search-ipc.js';
import { registerWorkspaceChannels } from './workspaces-ipc.js';
import { SkipToday } from '@api-client/execution';
import { registerExecution, type ExecutionHost } from './execution-ipc.js';
import { createFileAccess, registerFileChannels, type FileServices } from './files-ipc.js';
import { createProtectionResolver, registerProtectionChannels, type ProtectionServices } from './protection-ipc.js';
import { createSendObserver, registerHistoryChannels } from './history-ipc.js';
import { ResponseBodies } from './response-bodies.js';
import type { ExecutorClient } from './executor/client.js';

export function versions(): Versions {
  return {
    app: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    chromium: process.versions.chrome,
    sqlite: sqliteVersion(),
  };
}

/** The profile of the running session, or none when nobody is signed in or the session is locked. */
function openProfileId(session: SessionService): string | undefined {
  const { profile, state } = session.snapshot();
  return state === 'locked' ? undefined : profile?.id;
}

/** The profile of the running session; request data is always scoped to it. */
function profileId(session: SessionService): string {
  const id = openProfileId(session);
  if (id === undefined) throw new Error('There is no open session.');
  return id;
}

/** Registers every IPC channel behind one router that validates the sender and the request. */
export function registerIpc(
  devOrigin: string | undefined,
  session: SessionService,
  methods: CustomMethods,
  workspaces: WorkspaceService,
  presets: HeaderPresets,
  execution: { readonly executor: ExecutorClient; readonly host: ExecutionHost },
  collections: CollectionServices,
  history: History,
  account: {
    readonly manage: ManageProfile;
    readonly files: ArchiveFiles;
    readonly settings: SettingsService;
    readonly cookies: CookieJarService;
    readonly certificates: Certificates;
    readonly proxyCredentials: ProxyCredentials;
    /** What the operating system says about the proxy of a URL. */
    readonly systemProxy: SystemProxyLookup;
    readonly about: AboutSource;
    readonly fileServices: FileServices;
  },
): void {
  const router = new Router({
    isTrustedSender: (sender) =>
      typeof sender === 'string' && (sender.startsWith(APP_ORIGIN) || sender.startsWith(devOrigin ?? APP_ORIGIN)),
    onRejected: (channel, code) => {
      console.error(`ipc rejected ${channel}: ${code}`);
    },
  });
  router.register(versionsChannel, () => Promise.resolve(versions()));
  router.register(appearanceChannel, () => Promise.resolve({ appearance: appearance() }));
  router.register(sessionChannel, () => Promise.resolve(session.snapshot()));
  router.register(startGuestChannel, () => Promise.resolve(session.startGuest()));
  router.register(recoverChannel, () => Promise.resolve(session.recover()));
  router.register(declineRecoveryChannel, () => Promise.resolve(session.declineRecovery()));
  router.register(profilesListChannel, () => Promise.resolve({ profiles: session.listProfiles() }));
  router.register(profilesCheckChannel, (form) => Promise.resolve(session.checkForm(form)));
  router.register(profilesCreateChannel, (input) => session.createProfile(input));
  router.register(profilesSignInChannel, ({ profileId, password }) => session.signIn(profileId, password));
  router.register(profilesResetPasswordChannel, ({ profileId, recoveryKey, newPassword }) =>
    session.resetPassword(profileId, recoveryKey, newPassword),
  );
  router.register(sessionLockChannel, () => Promise.resolve(session.lock()));
  router.register(sessionUnlockChannel, ({ password }) => session.unlock(password));
  router.register(sessionSignOutChannel, () => Promise.resolve(session.signOut()));
  router.register(sessionStayChannel, ({ enabled }) => session.setStaySignedIn(enabled));
  router.register(sessionAutoLockChannel, ({ minutes }) => Promise.resolve(session.setAutoLock(minutes ?? undefined)));
  router.register(sessionSaveLayoutChannel, ({ layout }) => {
    session.saveLayout(layout);
    return Promise.resolve({});
  });
  router.register(requestMethodsListChannel, () => Promise.resolve({ methods: methods.list(profileId(session)) }));
  router.register(requestMethodsRememberChannel, ({ method }) =>
    Promise.resolve({ methods: methods.remember(profileId(session), method) }),
  );
  registerWorkspaceChannels(router, workspaces, () => profileId(session));
  registerNetworkChannels(router, presets, () => profileId(session));
  const profile = (): string => profileId(session);
  registerHomeChannels(router, new HomeService({ elements: collections.recent, workspaces, providers: [] }), profile);
  const access = createFileAccess(account.settings, profile, account.fileServices.defaultDirectory);
  const bodies = new ResponseBodies();
  const requestConsole = new ConsoleService();
  const protection: ProtectionServices = {
    variables: collections.variableServices,
    skip: new SkipToday(),
    now: () => new Date(),
  };
  const cookiesOf = cookieExchange(account.cookies, account.settings, () => openProfileId(session));
  const recordHistory = createSendObserver(history, profile, execution.host);
  const recordConsole = createConsoleObserver(requestConsole, execution.host);
  registerExecution(
    router,
    execution.executor,
    execution.host,
    bodies,
    async (message, result, input, notes) => {
      await recordHistory(message, result);
      await recordConsole(message, result, input, notes);
    },
    createMessageResolver(collections.variableServices),
    createProtectionResolver(protection),
    createAuthResolver(collections.auth),
    guardedIo(execution.host, access, account.fileServices.embedded.readerFor(profile)),
    cookiesOf,
    createTlsResolver(
      account.certificates,
      account.settings,
      () => openProfileId(session),
      execution.host.readFile.bind(execution.host),
    ),
    createProxyResolver(
      account.settings,
      account.proxyCredentials,
      () => openProfileId(session),
      process.env,
      account.systemProxy,
    ),
  );
  registerSnippetChannels(router, {
    registry: defaultSnippetRegistry(),
    authRegistry: collections.auth.registry,
    authorize: createAuthResolver(collections.auth),
    resolve: createMaskingResolver(collections.variableServices),
    cookies: cookiesOf,
    settings: account.settings,
    profileId: profile,
  });
  registerAuthChannels(router, collections.auth);
  registerKeyFileChannel(router, execution.host);
  registerFileChannels(router, execution.host, account.fileServices, access, profile);
  registerCookieChannels(router, account.cookies, account.settings, profile);
  registerCertificateChannels(router, account.certificates, execution.host, profile);
  registerProxyChannels(router, account.proxyCredentials, profile);
  registerProtectionChannels(router, protection);
  registerVariableChannels(router, collections.variableServices);
  registerEnvironmentChannels(router, collections.variableServices);
  registerConsoleChannels(router, requestConsole);
  registerHistoryChannels(router, history, profile, bodies, execution.host);
  const author = (): string => session.snapshot().profile?.name ?? 'Guest';
  registerCollectionChannels(router, collections, author);
  registerSavedRequestChannels(router, collections, author);
  registerExampleChannels(router, collections.examples);
  registerChangelogChannels(router, collections, author);
  registerSearchChannels(router, collections, author);
  registerSettingsChannels(router, account.settings, profile, account.about);
  registerSaveSessionChannels(router, session);
  registerManageProfileChannels(router, session, account.manage, account.files);
  router.register(discardAndQuitChannel, () => {
    const snapshot = session.discard();
    setImmediate(() => {
      app.quit();
    });
    return Promise.resolve(snapshot);
  });
  ipcMain.handle('ipc', (event, channel: string, request: unknown) =>
    router.handle(channel, event.senderFrame?.url ?? '', request),
  );
}
