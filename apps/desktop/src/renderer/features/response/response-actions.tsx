import { headersAsText, rawHttpMessage } from '@api-client/execution';
import { MenuButton, useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import { decodeBody, headerValue } from './format.js';
import type { ResponseView } from './response-summary.js';
import { DEFAULT_MAX_BODY_BYTES, type BodyApi } from './use-body.js';

export interface ResponseActionsProps {
  readonly api: BodyApi;
  readonly requestId: string;
  readonly response: ResponseView;
  readonly onClear: () => void;
  /** Save as example; without it the item is listed as unavailable. */
  readonly onSaveAsExample?: ((response: ResponseView, body: string) => void) | undefined;
  /** More actions after Clear response, such as Compare with previous. */
  readonly extra?: ReactNode;
}

/** The text of the body, read when a copy is asked for; an empty text when the body is gone or too large. */
async function bodyText(props: ResponseActionsProps): Promise<string> {
  const reply = await props.api.readBody(props.requestId, DEFAULT_MAX_BODY_BYTES);
  if (reply.status !== 'ok') return '';
  return decodeBody(reply.bytes, headerValue(props.response.headers, 'content-type')).text;
}

const copy = (text: string): void => {
  void navigator.clipboard.writeText(text);
};

/** Save Response, Copy and Clear response, above the tabs of the response. */
export function ResponseActions(props: ResponseActionsProps): ReactNode {
  const { t } = useI18n();
  const { response } = props;
  return (
    <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
      <MenuButton
        label={t('response.saveMenu')}
        items={[
          {
            label: 'Save response to file',
            onSelect: () => {
              void props.api.saveBody(props.requestId);
            },
          },
          props.onSaveAsExample === undefined
            ? { label: 'Save as example', disabled: true }
            : {
                label: 'Save as example',
                onSelect: () => {
                  void bodyText(props).then((body) => {
                    props.onSaveAsExample?.(response, body);
                  });
                },
              },
        ]}
      >
        {t('response.saveButton')}
      </MenuButton>
      <MenuButton
        label={t('response.copyMenu')}
        items={[
          {
            label: 'Copy body',
            onSelect: () => {
              void bodyText(props).then(copy);
            },
          },
          {
            label: 'Copy headers',
            onSelect: () => {
              copy(headersAsText(response.headers));
            },
          },
          {
            label: 'Copy raw HTTP message',
            onSelect: () => {
              void bodyText(props).then((body) => {
                copy(rawHttpMessage(response, response.headers, body));
              });
            },
          },
        ]}
      >
        {t('response.copyButton')}
      </MenuButton>
      <button type="button" onClick={props.onClear}>
        {t('response.clear')}
      </button>
      {props.extra}
    </div>
  );
}
