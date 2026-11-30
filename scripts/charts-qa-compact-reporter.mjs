// Keep hosted QA logs bounded without changing Node's test exit status.
const oneLine = (value, limit = 500) => String(value ?? '').split(/\r?\n/, 1)[0].slice(0, limit);
export default async function* compactReporter(source) {
  for await (const {type, data} of source) {
    if (type === 'test:fail') {
      const error = data.details?.error;
      const cause = error?.cause ?? error;
      const location = [data.file, data.line, data.column].filter(v => v != null).join(':');
      yield `FAIL ${oneLine(data.name)} [${location}]\n`;
      yield `  ${oneLine(cause?.code ?? error?.code ?? 'TEST_FAILURE', 80)}: ${oneLine(cause?.message ?? error?.message)}\n`;
      if (cause?.operator) yield `  operator: ${oneLine(cause.operator, 80)}\n`;
      const frame = String(cause?.stack ?? '').split('\n').find(line => /^\s*at\s/.test(line) && !line.includes('node:internal'));
      if (frame) yield `  ${oneLine(frame.trim())}\n`;
    } else if (type === 'test:summary' && !data.file) {
      const c = data.counts;
      yield `QA SUMMARY tests=${c.tests} passed=${c.passed} failed=${c.failed} cancelled=${c.cancelled} skipped=${c.skipped} todo=${c.todo} success=${data.success}\n`;
    }
  }
}
