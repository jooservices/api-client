import { serializeRequest, type HttpRequest } from '@api-client/requests';
import { useState, type ReactNode } from 'react';
import type { ExamplesApi } from '../features/examples/api.js';
import { ExamplesPanel } from '../features/examples/examples-panel.js';
import type { PresetsApi } from '../features/request/presets-api.js';
import type { ResponseView } from '../features/response/response-summary.js';
import type * as store from './tab-store.js';
import { requestOfTab } from './use-drafts.js';

type ResponseSaver = (response: ResponseView, body: string) => void;

export interface ExampleSupport {
  /**
   * Save Response > Save as example for the request of a tab: the request as it is and the response as it came back.
   * Without examples in the window there is no saver, and the menu item is listed as unavailable.
   */
  readonly saverFor: (tab: store.Tab, drafts: Readonly<Record<string, HttpRequest>>) => ResponseSaver | undefined;
  /** The Examples panel of a saved request, or nothing for a request that is not saved. */
  readonly panel: (tab: store.Tab | undefined) => ReactNode;
  /** What the last Save as example did, or why it could not. */
  readonly notice: ReactNode;
}

export interface ExampleInputs {
  readonly api: ExamplesApi | undefined;
  readonly customMethods: readonly string[];
  readonly onRememberMethod: (method: string) => void;
  readonly presets: PresetsApi | undefined;
  readonly chooseFiles: (multiple: boolean) => Promise<readonly string[]>;
  /** Opens the request of an example in a new tab and sends it. */
  readonly onTry: (example: { readonly title: string; readonly request: string }) => void;
}

/** The examples of the window: Save as example from a response and the Examples panel of the open saved request. */
export function useExamples(inputs: ExampleInputs): ExampleSupport {
  const { api } = inputs;
  const [text, setText] = useState('');
  const [refresh, setRefresh] = useState(0);
  const save = (
    api: ExamplesApi,
    requestId: string,
    request: HttpRequest,
    response: ResponseView,
    body: string,
  ): void => {
    void api
      .fromResponse({
        requestId,
        request: serializeRequest(request),
        response: {
          status: response.statusCode,
          statusText: response.statusMessage,
          headers: response.headers.map((header) => ({ key: header.name, value: header.value })),
          body,
        },
      })
      .then((result) => {
        setText(result.ok ? `Saved as example "${result.value.name}".` : result.message);
        setRefresh((current) => current + 1);
      });
  };
  return {
    saverFor: (tab, drafts) =>
      api === undefined
        ? undefined
        : (response, body) => {
            if (tab.elementId === undefined) setText('Save the request first, then save the response as an example.');
            else save(api, tab.elementId, drafts[tab.id] ?? requestOfTab(tab), response, body);
          },
    panel: (tab) =>
      api === undefined || tab?.elementId === undefined ? null : (
        <ExamplesPanel
          key={tab.elementId}
          api={api}
          requestId={tab.elementId}
          refreshKey={refresh}
          customMethods={inputs.customMethods}
          onRememberMethod={inputs.onRememberMethod}
          presets={inputs.presets}
          chooseFiles={inputs.chooseFiles}
          onTry={inputs.onTry}
        />
      ),
    notice: text === '' ? null : <p role="status">{text}</p>,
  };
}
