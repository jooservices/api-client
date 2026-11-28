import { Popover } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { ExecutionResultMessage } from '../../../shared/execution-channels.js';
import { formatBytes, phasesOf, sizeBreakdown, statusClass, statusMeaning, type StatusClass } from './stats.js';

export type ResponseView = NonNullable<ExecutionResultMessage['response']>;

const COLORS: Readonly<Record<StatusClass, string>> = {
  info: 'var(--color-muted)',
  success: 'var(--color-success)',
  redirect: 'var(--color-warning)',
  'client-error': 'var(--color-danger)',
  'server-error': 'var(--color-danger)',
};

function Row({ name, value }: { readonly name: string; readonly value: string }): ReactNode {
  return (
    <tr>
      <th scope="row" style={{ textAlign: 'left', paddingRight: 'var(--space-3)' }}>
        {name}
      </th>
      <td>{value}</td>
    </tr>
  );
}

function TimeDetails({ response }: { readonly response: ResponseView }): ReactNode {
  const phases = phasesOf(response.timings, response.totalMs);
  const total = Math.max(1, response.totalMs);
  return (
    <>
      <div
        role="img"
        aria-label="Time by phase"
        style={{ display: 'flex', height: 10, marginBottom: 'var(--space-2)' }}
      >
        {phases.map((phase, index) => (
          <span
            key={phase.name}
            title={`${phase.name}: ${String(phase.ms)} ms`}
            style={{
              width: `${String((phase.ms / total) * 100)}%`,
              background: `hsl(${String(index * 55)} 60% 50%)`,
            }}
          />
        ))}
      </div>
      <table>
        <tbody>
          {phases.map((phase) => (
            <Row key={phase.name} name={phase.name} value={`${String(phase.ms)} ms`} />
          ))}
          <Row name="Total" value={`${String(response.totalMs)} ms`} />
        </tbody>
      </table>
    </>
  );
}

function SizeDetails({ response }: { readonly response: ResponseView }): ReactNode {
  const size = sizeBreakdown(response);
  return (
    <table>
      <tbody>
        <Row name="Headers" value={formatBytes(size.headerBytes)} />
        <Row name="Body (as received)" value={formatBytes(size.bodyBytes)} />
        <Row name="Body (uncompressed)" value={formatBytes(size.bodyBytes)} />
        <Row name="Compressed" value={size.compressed ? 'Yes' : 'No'} />
        <Row name="Total" value={formatBytes(size.totalBytes)} />
      </tbody>
    </table>
  );
}

type NetworkView = NonNullable<ResponseView['network']>;

function TlsRows({ network }: { readonly network: NetworkView }): ReactNode {
  const { certificate } = network;
  return (
    <>
      {network.tlsProtocol === undefined ? null : <Row name="TLS protocol" value={network.tlsProtocol} />}
      {network.cipher === undefined ? null : <Row name="Cipher" value={network.cipher} />}
      {certificate === undefined ? null : (
        <>
          <Row name="Certificate subject" value={certificate.subject} />
          <Row name="Certificate issuer" value={certificate.issuer} />
          <Row name="Valid from" value={certificate.validFrom} />
          <Row name="Valid to" value={certificate.validTo} />
          <Row name="Fingerprint" value={certificate.fingerprint} />
        </>
      )}
    </>
  );
}

function NetworkDetails({ response }: { readonly response: ResponseView }): ReactNode {
  const { network } = response;
  return (
    <table>
      <tbody>
        <Row name="HTTP version" value={`HTTP/${response.httpVersion}`} />
        {network?.localAddress === undefined ? null : <Row name="Local address" value={network.localAddress} />}
        {network?.remoteAddress === undefined ? null : <Row name="Remote address" value={network.remoteAddress} />}
        {network === undefined ? null : <TlsRows network={network} />}
      </tbody>
    </table>
  );
}

/** Status, time, size and network information of a response; each has details on hover, focus or click. */
export function ResponseSummary({ response }: { readonly response: ResponseView }): ReactNode {
  const kind = statusClass(response.statusCode);
  return (
    <div style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'center' }}>
      <Popover
        label="Status"
        summary={
          <span title={statusMeaning(response.statusCode)} style={{ color: COLORS[kind] }} data-status-class={kind}>
            {String(response.statusCode)} {response.statusMessage}
          </span>
        }
      >
        <p>{statusMeaning(response.statusCode)}</p>
      </Popover>
      <Popover label="Time" summary={`${String(response.totalMs)} ms`}>
        <TimeDetails response={response} />
      </Popover>
      <Popover label="Size" summary={formatBytes(sizeBreakdown(response).totalBytes)}>
        <SizeDetails response={response} />
      </Popover>
      <Popover label="Network" summary="Network">
        <NetworkDetails response={response} />
      </Popover>
    </div>
  );
}
