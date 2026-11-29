// @vitest-environment jsdom
import { createRequest, settingsOf, type HttpRequest } from '@api-client/requests';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { RequestEditor } from './request-editor.js';
import { isOverridden } from './settings-panel.js';

afterEach(cleanup);

const held: { request: HttpRequest } = { request: createRequest('http') };

function Editor(): ReactNode {
  const [request, setRequest] = useState<HttpRequest>(createRequest('http'));
  return (
    <RequestEditor
      request={{ ...request, url: 'https://api.example.com/v1' }}
      customMethods={[]}
      onChange={(next) => {
        held.request = next;
        setRequest(next);
      }}
      onRememberMethod={() => undefined}
    />
  );
}

const openSettings = (): HTMLElement => {
  fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
  return screen.getByRole('group', { name: 'Request settings' });
};

describe('Settings tab', () => {
  it('Given the request, when the Settings tab opens, then the 14 settings are shown with their descriptions and the five that have a default link to Settings', () => {
    render(<Editor />);
    const group = openSettings();
    expect(group.querySelectorAll('[data-setting]')).toHaveLength(14);
    for (const label of [
      'HTTP version',
      'Verify the SSL certificate',
      'Automatically follow redirects',
      'Follow original HTTP method',
      'Follow Authorization header',
      'Remove referer header on redirect',
      'Enable strict HTTP parser',
      'Encode URL automatically',
      'Disable cookie jar',
      'Use server cipher suite order',
      'Maximum number of redirects',
      'TLS/SSL protocols disabled during handshake',
      'Cipher suites',
      'Request timeout in ms',
    ]) {
      expect(within(group).getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(within(group).getByText('Redirect with the original method instead of GET.')).toBeTruthy();
    expect(within(group).getAllByRole('button', { name: 'Default: Settings' })).toHaveLength(5);
  });

  it('Given the defaults, when read, then redirects follow up to 10, the version is auto and no override is shown', () => {
    render(<Editor />);
    const group = openSettings();
    expect(within(group).getByRole<HTMLSelectElement>('combobox').value).toBe('auto');
    expect(
      within(group).getByRole<HTMLInputElement>('checkbox', { name: 'Automatically follow redirects' }).checked,
    ).toBe(true);
    expect(within(group).queryByRole('button', { name: /^Reset/ })).toBeNull();
  });

  it('Given a toggle, when it is changed, then the request overrides it and Reset brings the default back', () => {
    render(<Editor />);
    const group = openSettings();
    fireEvent.click(within(group).getByRole('checkbox', { name: 'Automatically follow redirects' }));
    expect(held.request.settings).toEqual({ followRedirects: false });
    fireEvent.click(within(group).getByRole('button', { name: 'Reset Automatically follow redirects to the default' }));
    expect(held.request.settings).toEqual({});
    expect(
      within(group).getByRole<HTMLInputElement>('checkbox', { name: 'Automatically follow redirects' }).checked,
    ).toBe(true);
  });

  it('Given the two settings with their own fields, when changed and reset, then the request fields change', () => {
    render(<Editor />);
    const group = openSettings();
    fireEvent.click(within(group).getByRole('checkbox', { name: 'Encode URL automatically' }));
    fireEvent.click(within(group).getByRole('checkbox', { name: 'Verify the SSL certificate' }));
    expect(held.request).toMatchObject({ encodeUrlAutomatically: false, verifyTls: false });
    expect(isOverridden(held.request, 'encodeUrl')).toBe(true);
    expect(isOverridden(held.request, 'verifyTls')).toBe(true);
    fireEvent.click(within(group).getByRole('button', { name: 'Reset Verify the SSL certificate to the default' }));
    expect(held.request.verifyTls).toBe(true);
    expect(isOverridden(held.request, 'verifyTls')).toBe(false);
  });

  it('Given the HTTP version, when another is chosen, then the request overrides it', () => {
    render(<Editor />);
    const group = openSettings();
    fireEvent.change(within(group).getByRole('combobox'), { target: { value: 'http2' } });
    expect(settingsOf(held.request).httpVersion).toBe('http2');
  });

  it('Given a number field, when a valid number is typed it is applied, an invalid one is flagged and ignored, and leaving the field shows the stored value', () => {
    render(<Editor />);
    const group = openSettings();
    const redirects = within(group).getByRole<HTMLInputElement>('textbox', { name: 'Maximum number of redirects' });
    fireEvent.change(redirects, { target: { value: '3' } });
    expect(settingsOf(held.request).maxRedirects).toBe(3);
    fireEvent.change(redirects, { target: { value: '101' } });
    expect(within(group).getByRole('alert').textContent).toBe('Enter a whole number from 0 to 100.');
    expect(settingsOf(held.request).maxRedirects).toBe(3);
    fireEvent.change(redirects, { target: { value: 'x' } });
    expect(settingsOf(held.request).maxRedirects).toBe(3);
    fireEvent.blur(redirects);
    expect(redirects.value).toBe('3');
    expect(within(group).queryByRole('alert')).toBeNull();
    const timeout = within(group).getByRole('textbox', { name: 'Request timeout in ms' });
    fireEvent.change(timeout, { target: { value: '2500' } });
    expect(settingsOf(held.request).timeoutMs).toBe(2500);
    fireEvent.change(timeout, { target: { value: '-1' } });
    expect(within(group).getByRole('alert').textContent).toBe('Enter a whole number of milliseconds, 0 or more.');
  });

  it('Given the TLS protocols, when some are ticked and cleared, then the list follows', () => {
    render(<Editor />);
    const group = openSettings();
    fireEvent.click(within(group).getByRole('checkbox', { name: 'TLSv1' }));
    fireEvent.click(within(group).getByRole('checkbox', { name: 'TLSv1.1' }));
    expect(settingsOf(held.request).disabledTlsProtocols).toEqual(['TLSv1', 'TLSv1.1']);
    fireEvent.click(within(group).getByRole('checkbox', { name: 'TLSv1' }));
    expect(settingsOf(held.request).disabledTlsProtocols).toEqual(['TLSv1.1']);
  });

  it('Given the cipher suites, when a list is typed and the field loses the focus, then a valid list is applied in order and an invalid one is dropped', () => {
    render(<Editor />);
    const group = openSettings();
    const ciphers = within(group).getByRole<HTMLTextAreaElement>('textbox', { name: 'Cipher suites' });
    fireEvent.change(ciphers, { target: { value: 'ECDHE-RSA-AES256-GCM-SHA384\n\n  TLS_AES_128_GCM_SHA256 ' } });
    fireEvent.blur(ciphers);
    expect(settingsOf(held.request).cipherSuites).toEqual(['ECDHE-RSA-AES256-GCM-SHA384', 'TLS_AES_128_GCM_SHA256']);
    fireEvent.change(ciphers, { target: { value: 'not valid!' } });
    fireEvent.blur(ciphers);
    expect(settingsOf(held.request).cipherSuites).toEqual(['ECDHE-RSA-AES256-GCM-SHA384', 'TLS_AES_128_GCM_SHA256']);
    expect(ciphers.value).toBe('ECDHE-RSA-AES256-GCM-SHA384\nTLS_AES_128_GCM_SHA256');
    fireEvent.blur(ciphers);
    expect(settingsOf(held.request).cipherSuites).toHaveLength(2);
  });
});
