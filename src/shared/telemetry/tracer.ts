import { type Attributes, SpanStatusCode, trace } from '@opentelemetry/api';
import { ATTR_ERROR_TYPE } from '@opentelemetry/semantic-conventions';

export const tracer = trace.getTracer('discord-bot');

export const recordSpanError = (error: unknown, slug: string): void => {
  const span = trace.getActiveSpan();
  if (!span) return;
  span.setStatus({ code: SpanStatusCode.ERROR, message: String(error) });
  span.setAttribute(ATTR_ERROR_TYPE, slug);
};

export const setSpanAttributes = (attributes: Attributes): void => {
  const span = trace.getActiveSpan();
  if (!span) return;

  span.setAttributes(attributes);
};
