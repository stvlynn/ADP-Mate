type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const isDev = process.env.NODE_ENV !== 'production';

const shouldLog = (level: LogLevel) => {
  if (level === 'error' || level === 'warn') {
    return true;
  }
  return isDev;
};

const buildLogger = () => {
  const emit = (level: LogLevel, args: unknown[]) => {
    if (!shouldLog(level)) return;
    const method = level === 'debug' ? 'debug' : level;
    const consoleMethod = (console as any)[method] || console.log;
    consoleMethod(...args);
  };

  return {
    debug: (...args: unknown[]) => emit('debug', args),
    info: (...args: unknown[]) => emit('info', args),
    warn: (...args: unknown[]) => emit('warn', args),
    error: (...args: unknown[]) => emit('error', args)
  };
};

const logger = buildLogger();

export default logger;
