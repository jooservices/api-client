// electron-builder hook: set the Electron fuses of the packaged binary (architecture 14.2).
const path = require('node:path');
const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');

function executable(context) {
  const { electronPlatformName: platform, appOutDir } = context;
  const name = context.packager.platformSpecificBuildOptions.executableName ?? context.packager.appInfo.productFilename;
  if (platform === 'darwin') {
    const product = context.packager.appInfo.productFilename;
    return path.join(appOutDir, `${product}.app`, 'Contents', 'MacOS', product);
  }
  return path.join(appOutDir, platform === 'win32' ? `${name}.exe` : name);
}

// Playwright attaches through --inspect, so only the end-to-end build keeps that fuse on.
const inspectable = () => process.env.APICLIENT_E2E_BUILD === '1';

exports.default = async (context) => {
  await flipFuses(executable(context), {
    version: FuseVersion.V1,
    resetAdHocDarwinSignature: context.electronPlatformName === 'darwin',
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableCookieEncryption]: true,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: inspectable(),
    [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
    [FuseV1Options.OnlyLoadAppFromAsar]: true,
  });
};
exports.executable = executable;
