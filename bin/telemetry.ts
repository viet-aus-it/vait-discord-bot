import { DiagConsoleLogger, DiagLogLevel, diag } from '@opentelemetry/api';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, SimpleLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { BatchSpanProcessor, SimpleSpanProcessor, type SpanProcessor } from '@opentelemetry/sdk-trace-base';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { Result } from 'oxide.ts';

import { loadEnv } from '../src/shared/lib/load-env';
import { FilteringSpanProcessor } from '../src/shared/telemetry/filtering-span-processor';

const env = loadEnv();

let sdk: NodeSDK | undefined;
let traceExporter: OTLPTraceExporter | undefined;
let logExporter: OTLPLogExporter | undefined;

const getExporterHeaders = (): Record<string, string> => {
  if (env.NODE_ENV === 'production') {
    return {
      Authorization: `Bearer ${env.AXIOM_TOKEN || ''}`,
      'X-Axiom-Dataset': env.AXIOM_DATASET || '',
    };
  }
  return {};
};

const getLogRecordProcessor = (exporter: OTLPLogExporter) => {
  if (env.NODE_ENV === 'production') {
    return new BatchLogRecordProcessor({ exporter });
  }
  return new SimpleLogRecordProcessor({ exporter });
};

const getSpanProcessor = (exporter: OTLPTraceExporter): SpanProcessor => {
  if (env.NODE_ENV === 'production') {
    return new FilteringSpanProcessor({
      delegate: new BatchSpanProcessor(exporter),
      successRate: 0.01, // 1%
    });
  }

  return new SimpleSpanProcessor(exporter);
};

export const shutdownTelemetry = async (): Promise<void> => {
  const currentSdk = sdk;
  const currentTraceExporter = traceExporter;
  const currentLogExporter = logExporter;
  if (!currentSdk || !currentTraceExporter || !currentLogExporter) {
    return;
  }

  // Shutting exporters down concurrently with the SDK can reject the processors' final export.
  // Shutdown never throws because one-shot callers call process.exit right after awaiting it.
  const flushAndShutdown = async () => {
    await currentSdk.shutdown();
    await Promise.all([currentTraceExporter.forceFlush(), currentLogExporter.forceFlush()]);
    await Promise.all([currentTraceExporter.shutdown(), currentLogExporter.shutdown()]);
  };
  const result = await Result.safe(flushAndShutdown());

  if (result.isErr()) {
    console.error('Error shutting down telemetry SDK', result.unwrapErr());
    return;
  }

  console.log('Telemetry SDK shut down gracefully');
};

const startTelemetry = () => {
  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: env.OTEL_SERVICE_NAME,
    [ATTR_SERVICE_VERSION]: '1.0.0',
  });

  const instrumentations = getNodeAutoInstrumentations();

  if (env.OTEL_DEBUG) {
    diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.ALL);
  }

  const headers = getExporterHeaders();
  traceExporter = new OTLPTraceExporter({ headers });
  const spanProcessor = getSpanProcessor(traceExporter);
  logExporter = new OTLPLogExporter({ headers });
  const logRecordProcessor = getLogRecordProcessor(logExporter);

  sdk = new NodeSDK({
    resource,
    instrumentations: [instrumentations],
    spanProcessors: [spanProcessor],
    logRecordProcessors: [logRecordProcessor],
  });

  sdk.start();
};

// Startup runs after the definitions above: arrow consts are not hoisted, so calling
// startTelemetry before its declaration would throw at module evaluation.
if (env.ENABLE_OTEL) {
  console.log('Starting OpenTelemetry');
  startTelemetry();
} else {
  console.log('Skip enabling OpenTelemetry');
}
