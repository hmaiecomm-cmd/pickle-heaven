/**
 * Logger utility
 *
 * Provides structured logging for server-side operations.
 * In development, logs to console.
 * In production, can be extended to use a logging service.
 */

type LogLevel = 'info' | 'warn' | 'error' | 'debug'

interface LogData {
  [key: string]: unknown
}

class Logger {
  private formatTimestamp(): string {
    return new Date().toISOString()
  }

  private formatLog(level: LogLevel, message: string, data?: LogData): void {
    const timestamp = this.formatTimestamp()
    const prefix = `[${timestamp}] [${level.toUpperCase()}]`

    if (data && Object.keys(data).length > 0) {
      const logFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log
      logFn(`${prefix} ${message}`, data)
    } else {
      const logFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log
      logFn(`${prefix} ${message}`)
    }
  }

  info(message: string, data?: LogData): void {
    this.formatLog('info', message, data)
  }

  warn(message: string, data?: LogData): void {
    this.formatLog('warn', message, data)
  }

  error(message: string, data?: LogData): void {
    this.formatLog('error', message, data)
  }

  debug(message: string, data?: LogData): void {
    if (process.env.DEBUG === 'true') {
      this.formatLog('debug', message, data)
    }
  }
}

export const logger = new Logger()
