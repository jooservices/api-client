import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REQUEST_SETTINGS,
  InvalidSettingError,
  SETTING_DEFINITIONS,
  checkSetting,
  httpSendOptions,
  mergeSettings,
  newHttpRequest,
  parseSavedRequest,
  resetSetting,
  serializeRequest,
  settingsOf,
  updateRequestDraft,
  withSetting,
} from './index.js';

const failure = (action: () => unknown): InvalidSettingError => {
  try {
    action();
  } catch (error) {
    if (error instanceof InvalidSettingError) return error;
  }
  throw new Error('An InvalidSettingError was expected.');
};

describe('settings merge', () => {
  it('Given a request that overrides some settings, when merged with the defaults, then its values win and the rest follows the defaults', () => {
    const request = withSetting(withSetting(newHttpRequest(), 'maxRedirects', 3), 'httpVersion', 'http2');
    const settings = settingsOf(request);
    expect(settings.maxRedirects).toBe(3);
    expect(settings.httpVersion).toBe('http2');
    expect(settings.followRedirects).toBe(DEFAULT_REQUEST_SETTINGS.followRedirects);
  });

  it('Given different defaults, when a request overrides nothing, then every setting follows them', () => {
    const defaults = { ...DEFAULT_REQUEST_SETTINGS, timeoutMs: 5000, followRedirects: false };
    expect(settingsOf(newHttpRequest(), defaults)).toMatchObject({ timeoutMs: 5000, followRedirects: false });
    expect(mergeSettings(defaults, { timeoutMs: 1 }).timeoutMs).toBe(1);
  });

  it('Given the two settings that have their own fields, when changed and reset, then those fields change and settings stay empty', () => {
    const changed = withSetting(withSetting(newHttpRequest(), 'encodeUrl', false), 'verifyTls', false);
    expect(changed).toMatchObject({ encodeUrlAutomatically: false, verifyTls: false, settings: {} });
    expect(settingsOf(changed)).toMatchObject({ encodeUrl: false, verifyTls: false });
    const back = resetSetting(resetSetting(changed, 'encodeUrl'), 'verifyTls');
    expect(back).toMatchObject({ encodeUrlAutomatically: true, verifyTls: true });
  });

  it('Given an override, when it is reset, then the setting follows the default again and the other overrides stay', () => {
    const request = withSetting(withSetting(newHttpRequest(), 'maxRedirects', 3), 'timeoutMs', 500);
    const reset = resetSetting(request, 'maxRedirects');
    expect(reset.settings).toEqual({ timeoutMs: 500 });
    expect(settingsOf(reset).maxRedirects).toBe(DEFAULT_REQUEST_SETTINGS.maxRedirects);
  });

  it('Given draft changes of a setting and its reset, when applied, then the request follows them', () => {
    const changed = updateRequestDraft(newHttpRequest(), { kind: 'setting', name: 'strictParser', value: true });
    expect(changed.settings).toEqual({ strictParser: true });
    expect(updateRequestDraft(changed, { kind: 'resetSetting', name: 'strictParser' }).settings).toEqual({});
  });
});

describe('setting checks', () => {
  it('Given values that are not allowed, when checked, then each is refused with the name of the setting', () => {
    expect(failure(() => checkSetting('httpVersion', 'http3' as 'auto')).setting).toBe('httpVersion');
    expect(failure(() => checkSetting('maxRedirects', 101)).message).toContain('0 to 100');
    expect(failure(() => checkSetting('maxRedirects', 1.5)).setting).toBe('maxRedirects');
    expect(failure(() => checkSetting('timeoutMs', -1)).setting).toBe('timeoutMs');
    expect(failure(() => checkSetting('timeoutMs', 'x' as unknown as number)).setting).toBe('timeoutMs');
    expect(failure(() => checkSetting('disabledTlsProtocols', ['SSLv3' as 'TLSv1'])).setting).toBe(
      'disabledTlsProtocols',
    );
    expect(failure(() => checkSetting('cipherSuites', ['bad name'])).setting).toBe('cipherSuites');
  });

  it('Given allowed values, when checked, then they pass and lists lose repeats and spaces', () => {
    expect(checkSetting('httpVersion', 'http2')).toBe('http2');
    expect(checkSetting('maxRedirects', 0)).toBe(0);
    expect(checkSetting('timeoutMs', 0)).toBe(0);
    expect(checkSetting('verifyTls', false)).toBe(false);
    expect(checkSetting('disabledTlsProtocols', ['TLSv1', 'TLSv1.1', 'TLSv1'])).toEqual(['TLSv1', 'TLSv1.1']);
    expect(
      checkSetting('cipherSuites', [
        ' TLS_AES_128_GCM_SHA256 ',
        'TLS_AES_128_GCM_SHA256',
        'ECDHE-RSA-AES128-GCM-SHA256',
      ]),
    ).toEqual(['TLS_AES_128_GCM_SHA256', 'ECDHE-RSA-AES128-GCM-SHA256']);
  });
});

describe('what is sent and what is shown', () => {
  it('Given the settings in effect, when turned into adapter options, then the cookie jar flag is inverted and the rest is carried over', () => {
    expect(httpSendOptions({ ...DEFAULT_REQUEST_SETTINGS, disableCookieJar: true, maxRedirects: 2 })).toEqual({
      httpVersion: 'auto',
      followRedirects: true,
      followOriginalMethod: false,
      followAuthorization: false,
      removeReferer: false,
      strictParser: false,
      useCookieJar: false,
      serverCipherOrder: false,
      maxRedirects: 2,
      disabledTlsProtocols: [],
      cipherSuites: [],
    });
  });

  it('Given the list of settings, when read, then it has the 14 settings of FR-REQ-06-1 to FR-REQ-06-14 in order, each with a description', () => {
    expect(SETTING_DEFINITIONS.map((definition) => definition.reference)).toEqual(
      Array.from({ length: 14 }, (_, index) => `FR-REQ-06-${String(index + 1)}`),
    );
    expect(SETTING_DEFINITIONS.every((definition) => definition.description.length > 0)).toBe(true);
    expect(
      SETTING_DEFINITIONS.filter((definition) => definition.hasGlobalDefault).map((definition) => definition.name),
    ).toEqual(['httpVersion', 'verifyTls', 'followRedirects', 'disableCookieJar', 'timeoutMs']);
  });

  it('Given a saved request without settings and one with, when opened, then the first takes none and the second keeps its overrides', () => {
    const request = withSetting(newHttpRequest(), 'maxRedirects', 4);
    expect(parseSavedRequest(serializeRequest(request))?.settings).toEqual({ maxRedirects: 4 });
    const old = JSON.stringify({ version: 1, request: { method: 'GET', url: 'https://a.test' } });
    expect(parseSavedRequest(old)?.settings).toEqual({});
  });
});
